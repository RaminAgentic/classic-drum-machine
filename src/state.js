/**
 * State Layer — single mutable state object with pub/sub notification.
 * Architecture: plain JS module, explicit render() calls via notify().
 */

export const state = {
  bpm: 120,
  isPlaying: false,
  currentStep: 0,
  instruments: ['Kick', 'Snare', 'Hi-Hat C', 'Hi-Hat O', 'Clap', 'Tom', 'Rim', 'Cymbal'],
  // steps[instrument][step] — 8 instruments × 8 steps
  steps: Array.from({ length: 8 }, () => Array(8).fill(false)),
  volumes: Array(8).fill(0.8),
  mutes: Array(8).fill(false),
  solos: Array(8).fill(false),
  buffers: Array(8).fill(null), // AudioBuffer references — populated by audioEngine.init()
  // Trim support
  trimStart: Array(8).fill(0),
  trimEnd: Array(8).fill(0), // will be set to buffer.duration once loaded
  // Recording state (Sprint 2)
  recordingIndex: null,               // 0..7 while recording, else null
  recordingError: null,               // last error string for UI banner
  customSample: Array(8).fill(false), // true once row has a user-recorded buffer
  focusedRow: 0,                      // keyboard navigation focus
};

const subscribers = new Set();

/**
 * Subscribe to state changes. Returns an unsubscribe function.
 * @param {(state: typeof state) => void} fn
 * @returns {() => void}
 */
export function subscribe(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

/**
 * Notify all subscribers that state has changed.
 */
export function notify() {
  for (const fn of subscribers) {
    fn(state);
  }
}
