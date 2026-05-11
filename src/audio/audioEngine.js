/**
 * Audio Engine — Web Audio API core with lookahead scheduler.
 *
 * Audio graph:
 *   BufferSourceNode (per trigger) → trackGain[i] → masterGain → analyser → destination
 *
 * Scheduler: Chris Wilson lookahead pattern.
 *   setInterval(scheduler, 25ms) pre-queues audio events within 100ms lookahead.
 *   Actual timing comes from AudioContext.currentTime — sample-accurate.
 *
 * Future Sprint 2 hook: setBuffer(i, audioBuffer, trimStart, trimEnd) for recording.
 */

import { state, notify } from '../state.js';

// ─── Constants ───
const SCHEDULE_INTERVAL_MS = 25;  // How often the scheduler runs (ms)
const LOOKAHEAD_SEC = 0.1;        // How far ahead to schedule (seconds)
const GAIN_RAMP_TIME = 0.005;     // 5ms ramp to avoid clicks
const DEFAULT_SAMPLE_NAMES = [
  'kick', 'snare', 'hh-closed', 'hh-open', 'clap', 'tom', 'rim', 'cymbal'
];

// ─── Internal State ───
let audioContext = null;
let masterGain = null;
let analyserNode = null;
let trackGains = [];       // GainNode per instrument
let sampleBuffers = [];    // AudioBuffer per instrument
let defaultBuffers = [];   // Backup of original default samples for revert
let schedulerTimer = null;
let nextStepTime = 0;      // AudioContext time of next step
let currentStep = 0;
let isPlaying = false;
let _initialized = false;

// rAF-based playhead sync queue
let scheduledSteps = [];   // [{step, time}]
let rafId = null;

/**
 * Calculate the effective gain for an instrument considering mute/solo.
 */
function effectiveGain(i) {
  if (state.mutes[i]) return 0;
  const anySoloed = state.solos.some(Boolean);
  if (anySoloed && !state.solos[i]) return 0;
  return state.volumes[i];
}

/**
 * Calculate seconds per step from current BPM.
 * Treating 8 steps as 8 eighth-notes = 1 bar at the given BPM.
 * secondsPerStep = 60 / bpm / 2  (each step = one eighth note)
 */
function secondsPerStep() {
  return 60 / state.bpm / 2;
}

/**
 * Trigger a single instrument at a scheduled time.
 */
function triggerSample(instrumentIndex, time) {
  const buffer = state.buffers[instrumentIndex] || sampleBuffers[instrumentIndex];
  if (!buffer) return;

  const source = audioContext.createBufferSource();
  source.buffer = buffer;

  // Apply trim offsets (Sprint 2: trimStart/trimEnd)
  const trimStart = state.trimStart[instrumentIndex] || 0;
  const trimEnd = state.trimEnd[instrumentIndex] || buffer.duration;
  const duration = trimEnd - trimStart;

  source.connect(trackGains[instrumentIndex]);

  // Apply the effective gain with a smooth ramp
  const gain = effectiveGain(instrumentIndex);
  trackGains[instrumentIndex].gain.setTargetAtTime(gain, time, GAIN_RAMP_TIME);

  source.start(time, trimStart, duration > 0 ? duration : undefined);
}

/**
 * The lookahead scheduler — runs via setInterval.
 * Schedules all steps that fall within the lookahead window.
 */
function scheduler() {
  while (nextStepTime < audioContext.currentTime + LOOKAHEAD_SEC) {
    // Schedule all active instruments for this step
    for (let i = 0; i < 8; i++) {
      if (state.steps[i][currentStep]) {
        triggerSample(i, nextStepTime);
      }
    }

    // Push to rAF queue for playhead sync
    scheduledSteps.push({ step: currentStep, time: nextStepTime });

    // Advance
    nextStepTime += secondsPerStep();
    currentStep = (currentStep + 1) % 8;
  }
}

/**
 * rAF loop for syncing playhead UI to audio timing.
 * Decoupled from audio scheduler — visualization never blocks audio.
 */
function playheadSync() {
  if (!isPlaying) return;

  const now = audioContext.currentTime;
  while (scheduledSteps.length > 0 && scheduledSteps[0].time <= now) {
    const { step } = scheduledSteps.shift();
    state.currentStep = step;
    notify();
  }

  rafId = requestAnimationFrame(playheadSync);
}

/**
 * Generate a procedural drum sample using OfflineAudioContext.
 * Fallback when .wav files are not available.
 */
async function synthesizeSample(name) {
  const sampleRate = 44100;
  const duration = 0.5;
  const offline = new OfflineAudioContext(1, sampleRate * duration, sampleRate);

  const osc = offline.createOscillator();
  const gain = offline.createGain();
  osc.connect(gain);
  gain.connect(offline.destination);

  switch (name) {
    case 'kick':
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, 0);
      osc.frequency.exponentialRampToValueAtTime(30, 0.15);
      gain.gain.setValueAtTime(1.0, 0);
      gain.gain.exponentialRampToValueAtTime(0.001, 0.4);
      break;
    case 'snare': {
      // Noise burst + tone
      const bufferSize = sampleRate * duration;
      const noiseBuffer = offline.createBuffer(1, bufferSize, sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const noiseSource = offline.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      const noiseGain = offline.createGain();
      noiseGain.gain.setValueAtTime(0.8, 0);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, 0.2);
      noiseSource.connect(noiseGain);
      noiseGain.connect(offline.destination);
      noiseSource.start(0);
      // Tone component
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(200, 0);
      osc.frequency.exponentialRampToValueAtTime(50, 0.05);
      gain.gain.setValueAtTime(0.6, 0);
      gain.gain.exponentialRampToValueAtTime(0.001, 0.1);
      break;
    }
    case 'hh-closed':
      osc.type = 'square';
      osc.frequency.setValueAtTime(6000, 0);
      gain.gain.setValueAtTime(0.3, 0);
      gain.gain.exponentialRampToValueAtTime(0.001, 0.05);
      break;
    case 'hh-open':
      osc.type = 'square';
      osc.frequency.setValueAtTime(6000, 0);
      gain.gain.setValueAtTime(0.3, 0);
      gain.gain.exponentialRampToValueAtTime(0.001, 0.25);
      break;
    case 'clap': {
      const bufSize = sampleRate * duration;
      const nBuf = offline.createBuffer(1, bufSize, sampleRate);
      const nData = nBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) nData[i] = Math.random() * 2 - 1;
      const nSrc = offline.createBufferSource();
      nSrc.buffer = nBuf;
      const nGain = offline.createGain();
      nGain.gain.setValueAtTime(0, 0);
      // Multiple bursts for clap effect
      for (let b = 0; b < 3; b++) {
        const t = b * 0.01;
        nGain.gain.setValueAtTime(0.6, t);
        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
      }
      nGain.gain.setValueAtTime(0.5, 0.03);
      nGain.gain.exponentialRampToValueAtTime(0.001, 0.15);
      nSrc.connect(nGain);
      nGain.connect(offline.destination);
      nSrc.start(0);
      // Suppress the osc for clap
      gain.gain.setValueAtTime(0, 0);
      osc.frequency.setValueAtTime(1, 0);
      break;
    }
    case 'tom':
      osc.type = 'sine';
      osc.frequency.setValueAtTime(200, 0);
      osc.frequency.exponentialRampToValueAtTime(60, 0.2);
      gain.gain.setValueAtTime(0.8, 0);
      gain.gain.exponentialRampToValueAtTime(0.001, 0.3);
      break;
    case 'rim':
      osc.type = 'square';
      osc.frequency.setValueAtTime(800, 0);
      gain.gain.setValueAtTime(0.5, 0);
      gain.gain.exponentialRampToValueAtTime(0.001, 0.05);
      break;
    case 'cymbal':
      osc.type = 'square';
      osc.frequency.setValueAtTime(4000, 0);
      osc.frequency.setValueAtTime(3000, 0.01);
      gain.gain.setValueAtTime(0.3, 0);
      gain.gain.exponentialRampToValueAtTime(0.001, 0.4);
      break;
    default:
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, 0);
      gain.gain.setValueAtTime(0.5, 0);
      gain.gain.exponentialRampToValueAtTime(0.001, 0.2);
  }

  osc.start(0);
  osc.stop(duration);

  return offline.startRendering();
}

/**
 * Load a sample from file, falling back to synthesis if unavailable.
 */
async function loadSample(name) {
  try {
    const response = await fetch(`./samples/${name}.wav`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const arrayBuffer = await response.arrayBuffer();
    return await audioContext.decodeAudioData(arrayBuffer);
  } catch {
    console.warn(`Sample "${name}.wav" not found, synthesizing fallback.`);
    return synthesizeSample(name);
  }
}

// ─── Public API ───

export const audioEngine = {
  /**
   * Initialize the AudioContext and load all samples.
   * MUST be called from a user gesture (click/tap) to satisfy autoplay policy.
   */
  async init() {
    if (_initialized) {
      // Just resume if already initialized
      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }
      return;
    }

    audioContext = new (window.AudioContext || window.webkitAudioContext)();

    // Master gain → analyser → destination
    masterGain = audioContext.createGain();
    masterGain.gain.value = 1.0;

    analyserNode = audioContext.createAnalyser();
    analyserNode.fftSize = 2048;

    masterGain.connect(analyserNode);
    analyserNode.connect(audioContext.destination);

    // Per-instrument gain nodes
    trackGains = [];
    for (let i = 0; i < 8; i++) {
      const gainNode = audioContext.createGain();
      gainNode.gain.value = state.volumes[i];
      gainNode.connect(masterGain);
      trackGains.push(gainNode);
    }

    // Load all default samples
    const loadPromises = DEFAULT_SAMPLE_NAMES.map(name => loadSample(name));
    sampleBuffers = await Promise.all(loadPromises);

    // Store buffer references in state and set default trim ends
    for (let i = 0; i < 8; i++) {
      state.buffers[i] = sampleBuffers[i];
      state.trimEnd[i] = sampleBuffers[i] ? sampleBuffers[i].duration : 0;
    }

    _initialized = true;
    console.log('Audio engine initialized with 8 instruments.');
  },

  /**
   * Start playback — begins the lookahead scheduler + playhead sync loop.
   */
  start() {
    if (!audioContext || isPlaying) return;

    isPlaying = true;
    state.isPlaying = true;
    currentStep = 0;
    state.currentStep = 0;
    nextStepTime = audioContext.currentTime + 0.05; // slight buffer
    scheduledSteps = [];

    schedulerTimer = setInterval(scheduler, SCHEDULE_INTERVAL_MS);
    rafId = requestAnimationFrame(playheadSync);

    notify();
  },

  /**
   * Stop playback — halts scheduler, resets playhead.
   */
  stop() {
    isPlaying = false;
    state.isPlaying = false;
    state.currentStep = 0;
    currentStep = 0;
    scheduledSteps = [];

    if (schedulerTimer !== null) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }

    notify();
  },

  /**
   * Set BPM — clamps to 40–240 per requirements.
   * Takes effect within the current or next beat cycle.
   */
  setBPM(bpm) {
    state.bpm = Math.max(40, Math.min(240, Math.round(bpm)));
    notify();
  },

  /**
   * Set volume for instrument i (0..1).
   * Uses setTargetAtTime to avoid pops.
   */
  setVolume(i, v) {
    const vol = Math.max(0, Math.min(1, v));
    state.volumes[i] = vol;
    if (trackGains[i] && audioContext) {
      const gain = effectiveGain(i);
      trackGains[i].gain.setTargetAtTime(gain, audioContext.currentTime, GAIN_RAMP_TIME);
    }
    notify();
  },

  /**
   * Set mute state for instrument i.
   */
  setMute(i, m) {
    state.mutes[i] = m;
    // Update gain immediately with ramp
    if (trackGains[i] && audioContext) {
      const gain = effectiveGain(i);
      trackGains[i].gain.setTargetAtTime(gain, audioContext.currentTime, GAIN_RAMP_TIME);
    }
    notify();
  },

  /**
   * Set solo state for instrument i.
   * Multi-solo: multiple instruments can be soloed simultaneously.
   */
  setSolo(i, s) {
    state.solos[i] = s;
    // Update ALL track gains when solo changes
    if (audioContext) {
      for (let t = 0; t < 8; t++) {
        if (trackGains[t]) {
          const gain = effectiveGain(t);
          trackGains[t].gain.setTargetAtTime(gain, audioContext.currentTime, GAIN_RAMP_TIME);
        }
      }
    }
    notify();
  },

  /**
   * Toggle a step on/off for instrument i at step position.
   */
  toggleStep(i, step) {
    state.steps[i][step] = !state.steps[i][step];
    notify();
  },

  /**
   * Replace the sample for instrument i with a recorded + trimmed buffer.
   * @param {number} i Instrument index 0..7
   * @param {AudioBuffer} audioBuffer The new audio buffer
   * @param {number} trimStart Start time in seconds
   * @param {number|null} trimEnd End time in seconds (defaults to full duration)
   */
  replaceSample(i, audioBuffer, trimStart = 0, trimEnd = null) {
    // Store backup for revert
    if (!defaultBuffers[i]) {
      defaultBuffers[i] = sampleBuffers[i];
    }
    state.buffers[i] = audioBuffer;
    sampleBuffers[i] = audioBuffer;
    state.trimStart[i] = trimStart;
    state.trimEnd[i] = trimEnd ?? audioBuffer.duration;
    state.customSample = state.customSample || Array(8).fill(false);
    state.customSample[i] = true;
    notify();
  },

  /**
   * Revert instrument i back to its original default sample.
   * @param {number} i Instrument index 0..7
   */
  revertToDefault(i) {
    if (defaultBuffers[i]) {
      state.buffers[i] = defaultBuffers[i];
      sampleBuffers[i] = defaultBuffers[i];
      state.trimStart[i] = 0;
      state.trimEnd[i] = defaultBuffers[i].duration;
      if (state.customSample) state.customSample[i] = false;
      notify();
    }
  },

  get isPlaying() {
    return isPlaying;
  },

  get currentStep() {
    return state.currentStep;
  },

  /** Expose the AnalyserNode for live visualization (Sprint 2). */
  get analyser() {
    return analyserNode;
  },

  /** Expose AudioContext for recording (Sprint 2). */
  get context() {
    return audioContext;
  },
};
