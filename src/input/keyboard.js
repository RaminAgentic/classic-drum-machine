/**
 * Keyboard Shortcuts Module — global keyboard controls for the drum machine.
 *
 * Bindings:
 *   Space   — Play/Stop transport
 *   1–8     — Toggle step in focused row
 *   R       — Start/stop recording on focused row
 *   Escape  — Cancel recording or close trim modal
 *   Up/Down — Navigate between instrument rows
 */

import { state, notify } from '../state.js';
import { audioEngine } from '../audio/audioEngine.js';
import { recorder } from '../audio/recorder.js';
import { close as closeTrimEditor, isEditorOpen } from '../components/waveformEditor.js';

let initialized = false;

/**
 * Initialize keyboard shortcuts.
 * Call once from main.js after all components are mounted.
 */
export function initKeyboard() {
  if (initialized) return;
  initialized = true;

  document.addEventListener('keydown', handleKeyDown);
}

/**
 * Check if the event target is an input-like element that should capture keystrokes.
 */
function isInputTarget(e) {
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (e.target.isContentEditable) return true;
  return false;
}

/**
 * Main keydown handler.
 */
function handleKeyDown(e) {
  const key = e.key;

  // ─── Escape — close modal or cancel recording ───
  if (key === 'Escape') {
    if (isEditorOpen()) {
      closeTrimEditor();
      e.preventDefault();
      return;
    }
    if (recorder.isRecording) {
      recorder.cancel();
      e.preventDefault();
      return;
    }
    return;
  }

  // Don't intercept when user is typing in an input
  if (isInputTarget(e)) return;

  // ─── Space — Play/Stop ───
  if (key === ' ' || key === 'Space') {
    e.preventDefault();
    togglePlayback();
    return;
  }

  // ─── 1–8 — Toggle steps in focused row ───
  if (key >= '1' && key <= '8') {
    const stepIndex = parseInt(key, 10) - 1;
    audioEngine.toggleStep(state.focusedRow, stepIndex);
    e.preventDefault();
    return;
  }

  // ─── R — Record toggle ───
  if (key === 'r' || key === 'R') {
    e.preventDefault();
    toggleRecording();
    return;
  }

  // ─── Arrow Up/Down — Navigate rows ───
  if (key === 'ArrowUp') {
    e.preventDefault();
    moveFocus(-1);
    return;
  }

  if (key === 'ArrowDown') {
    e.preventDefault();
    moveFocus(1);
    return;
  }
}

/**
 * Toggle playback.
 */
async function togglePlayback() {
  await audioEngine.init();
  if (audioEngine.isPlaying) {
    audioEngine.stop();
  } else {
    audioEngine.start();
  }
}

/**
 * Toggle recording on the focused row.
 */
async function toggleRecording() {
  await audioEngine.init();

  if (recorder.isRecording && recorder.activeInstrument === state.focusedRow) {
    try {
      await recorder.stopRecording();
    } catch (err) {
      console.error('Recording stop error:', err);
    }
  } else if (!recorder.isRecording) {
    await recorder.startRecording(state.focusedRow);
  }
}

/**
 * Move row focus up or down.
 * @param {number} direction -1 for up, 1 for down
 */
function moveFocus(direction) {
  const newRow = Math.max(0, Math.min(7, state.focusedRow + direction));
  if (newRow === state.focusedRow) return;

  state.focusedRow = newRow;
  notify();

  // Focus the row element
  const row = document.querySelector(`.row[data-instrument="${newRow}"]`);
  if (row) {
    row.focus({ preventScroll: false });
    row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

/**
 * Clean up keyboard listener.
 */
export function destroyKeyboard() {
  document.removeEventListener('keydown', handleKeyDown);
  initialized = false;
}
