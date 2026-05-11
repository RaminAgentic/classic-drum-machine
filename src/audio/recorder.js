/**
 * Recorder Service — getUserMedia + MediaRecorder pipeline.
 *
 * Captures microphone audio, decodes it to an AudioBuffer,
 * and emits events so the trim editor can process the result.
 *
 * Usage:
 *   import { recorder } from './recorder.js';
 *   await recorder.startRecording(0);  // instrument index
 *   const { audioBuffer, blob } = await recorder.stopRecording();
 */

import { state, notify } from '../state.js';
import { audioEngine } from './audioEngine.js';

// ─── Internal State ───
let mediaStream = null;
let mediaRecorder = null;
let chunks = [];
let activeInstrument = null;
let _isRecording = false;

// Simple event emitter
const listeners = {};

function emit(event, data) {
  if (listeners[event]) {
    listeners[event].forEach(fn => fn(data));
  }
}

/**
 * Pick the best supported MIME type for MediaRecorder.
 * Cascade: webm/opus (Chrome/Firefox) → mp4 (Safari) → webm → undefined (let UA pick).
 */
function pickMime() {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/mp4',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return undefined; // let the UA pick
}

/**
 * Check if the environment supports recording.
 */
function checkSupport() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return { supported: false, reason: 'getUserMedia is not available. Use HTTPS or localhost.' };
  }
  if (typeof MediaRecorder === 'undefined') {
    return { supported: false, reason: 'MediaRecorder is not supported in this browser.' };
  }
  // Check for HTTPS (getUserMedia requires secure context)
  if (location.protocol === 'http:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    return { supported: false, reason: 'Microphone recording requires HTTPS or localhost.' };
  }
  return { supported: true, reason: null };
}

// ─── Public API ───

export const recorder = {
  /**
   * Subscribe to recorder events.
   * Events: 'start', 'stop', 'error', 'permission-denied'
   * @param {string} event
   * @param {Function} handler
   * @returns {() => void} unsubscribe
   */
  on(event, handler) {
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(handler);
    return () => {
      listeners[event] = listeners[event].filter(fn => fn !== handler);
    };
  },

  /**
   * Start recording audio for a specific instrument index.
   * @param {number} instrumentIndex 0..7
   */
  async startRecording(instrumentIndex) {
    // Guard: already recording
    if (_isRecording) {
      console.warn('Already recording. Stop the current recording first.');
      return;
    }

    // Guard: browser support
    const support = checkSupport();
    if (!support.supported) {
      state.recordingError = support.reason;
      notify();
      emit('error', { instrumentIndex, error: support.reason });
      return;
    }

    try {
      // Request microphone — no echo cancellation / noise suppression for clean capture
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        }
      });
    } catch (err) {
      let errorMsg;
      if (err.name === 'NotAllowedError') {
        errorMsg = 'Microphone permission denied. Please allow access and try again.';
        emit('permission-denied', { instrumentIndex, error: err });
      } else if (err.name === 'NotFoundError') {
        errorMsg = 'No microphone found. Please connect a microphone and try again.';
      } else {
        errorMsg = `Microphone error: ${err.message}`;
      }
      state.recordingError = errorMsg;
      state.recordingIndex = null;
      notify();
      emit('error', { instrumentIndex, error: errorMsg });
      return;
    }

    // Clear previous error
    state.recordingError = null;
    state.recordingIndex = instrumentIndex;
    activeInstrument = instrumentIndex;
    _isRecording = true;
    chunks = [];

    // Create MediaRecorder with best available MIME
    const mimeType = pickMime();
    const options = mimeType ? { mimeType } : {};

    try {
      mediaRecorder = new MediaRecorder(mediaStream, options);
    } catch (err) {
      // Fallback: no options
      console.warn('MediaRecorder with options failed, trying without:', err);
      mediaRecorder = new MediaRecorder(mediaStream);
    }

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
      }
    };

    mediaRecorder.onerror = (e) => {
      const errorMsg = `Recording error: ${e.error?.message || 'unknown'}`;
      state.recordingError = errorMsg;
      _isRecording = false;
      state.recordingIndex = null;
      notify();
      cleanupStream();
      emit('error', { instrumentIndex, error: errorMsg });
    };

    mediaRecorder.start(100); // 100ms chunks for responsive data collection
    notify();
    emit('start', { instrumentIndex });
    console.log(`Recording started for instrument ${instrumentIndex} (${state.instruments[instrumentIndex]})`);
  },

  /**
   * Stop recording and return the decoded AudioBuffer.
   * @returns {Promise<{audioBuffer: AudioBuffer, blob: Blob}>}
   */
  async stopRecording() {
    if (!_isRecording || !mediaRecorder) {
      console.warn('Not currently recording.');
      return null;
    }

    const instrumentIndex = activeInstrument;

    return new Promise((resolve, reject) => {
      mediaRecorder.onstop = async () => {
        cleanupStream();

        const blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        chunks = [];

        try {
          // Ensure audio engine is initialized (need the AudioContext)
          await audioEngine.init();
          const arrayBuffer = await blob.arrayBuffer();
          const audioBuffer = await audioEngine.context.decodeAudioData(arrayBuffer);

          _isRecording = false;
          state.recordingIndex = null;
          state.recordingError = null;
          notify();

          console.log(`Recording stopped. Buffer: ${audioBuffer.duration.toFixed(2)}s, ${audioBuffer.sampleRate}Hz`);
          emit('stop', { instrumentIndex, audioBuffer, blob });
          resolve({ audioBuffer, blob, instrumentIndex });
        } catch (err) {
          const errorMsg = `Failed to decode recording: ${err.message}`;
          state.recordingError = errorMsg;
          _isRecording = false;
          state.recordingIndex = null;
          notify();
          emit('error', { instrumentIndex, error: errorMsg });
          reject(new Error(errorMsg));
        }
      };

      mediaRecorder.stop();
    });
  },

  /**
   * Cancel an active recording without producing a buffer.
   */
  cancel() {
    if (!_isRecording) return;

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.onstop = null; // prevent the stop handler
      mediaRecorder.stop();
    }
    cleanupStream();
    chunks = [];

    const instrumentIndex = activeInstrument;
    _isRecording = false;
    activeInstrument = null;
    state.recordingIndex = null;
    state.recordingError = null;
    notify();

    console.log('Recording cancelled.');
    emit('cancel', { instrumentIndex });
  },

  get isRecording() {
    return _isRecording;
  },

  get activeInstrument() {
    return activeInstrument;
  },
};

/**
 * Stop all media tracks and clear the stream reference.
 */
function cleanupStream() {
  if (mediaStream) {
    mediaStream.getTracks().forEach(t => t.stop());
    mediaStream = null;
  }
  mediaRecorder = null;
}

// Safety: cancel recording if page unloads
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    if (_isRecording) {
      recorder.cancel();
    }
  });
}
