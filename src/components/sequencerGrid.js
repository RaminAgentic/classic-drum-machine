/**
 * Sequencer Grid Component — 8×8 step grid with per-instrument controls.
 *
 * Each row: instrument label | controls (volume, mute, solo, record) | 8 step buttons
 * Uses event delegation on the grid container for step clicks.
 * Playhead: subscribes to state.currentStep and toggles .is-playing class.
 */

import { subscribe } from '../state.js';
import { recorder } from '../audio/recorder.js';

// Store references for external access
let _engine = null;
let _state = null;
let _notify = null;
let _grid = null;

/**
 * Render the 8×8 sequencer grid into the given container element.
 * @param {HTMLElement} container
 * @param {import('../audio/audioEngine.js').audioEngine} engine
 * @param {import('../state.js').state} state
 * @param {() => void} notify
 */
export function renderSequencerGrid(container, engine, state, notify) {
  _engine = engine;
  _state = state;
  _notify = notify;

  container.innerHTML = '';
  container.classList.add('sequencer-grid');

  // Build the grid
  const grid = document.createElement('div');
  grid.className = 'grid';
  _grid = grid;

  for (let i = 0; i < 8; i++) {
    const row = createRow(i, state, engine, notify);
    grid.appendChild(row);
  }

  container.appendChild(grid);

  // Event delegation for step buttons
  grid.addEventListener('click', (e) => {
    const stepBtn = e.target.closest('.step');
    if (!stepBtn) return;

    const inst = parseInt(stepBtn.dataset.instrument, 10);
    const step = parseInt(stepBtn.dataset.step, 10);
    engine.toggleStep(inst, step);
  });

  // Subscribe to state changes for UI sync
  subscribe((s) => {
    updateGrid(grid, s);
  });

  // Set initial focused row
  updateFocusedRow(grid, state.focusedRow);
}

/** Expose grid ref for keyboard module */
export function getGrid() {
  return _grid;
}

/**
 * Create a single instrument row.
 */
function createRow(instrumentIndex, state, engine, notify) {
  const row = document.createElement('div');
  row.className = 'row';
  row.dataset.instrument = instrumentIndex;

  // ─── Label ───
  const label = document.createElement('div');
  label.className = 'row-label';
  label.textContent = state.instruments[instrumentIndex];
  row.appendChild(label);

  // ─── Controls ───
  const controls = document.createElement('div');
  controls.className = 'row-controls';

  // Volume slider
  const volumeWrap = document.createElement('div');
  volumeWrap.className = 'volume-wrap';

  const volumeSlider = document.createElement('input');
  volumeSlider.type = 'range';
  volumeSlider.className = 'volume-slider';
  volumeSlider.min = '0';
  volumeSlider.max = '1';
  volumeSlider.step = '0.01';
  volumeSlider.value = state.volumes[instrumentIndex];
  volumeSlider.dataset.instrument = instrumentIndex;
  volumeSlider.setAttribute('aria-label', `${state.instruments[instrumentIndex]} volume`);

  volumeSlider.addEventListener('input', (e) => {
    engine.setVolume(instrumentIndex, parseFloat(e.target.value));
  });
  volumeWrap.appendChild(volumeSlider);
  controls.appendChild(volumeWrap);

  // Mute button
  const muteBtn = document.createElement('button');
  muteBtn.className = 'mute-btn';
  muteBtn.textContent = 'M';
  muteBtn.setAttribute('aria-pressed', 'false');
  muteBtn.setAttribute('aria-label', `Mute ${state.instruments[instrumentIndex]}`);
  muteBtn.dataset.instrument = instrumentIndex;

  muteBtn.addEventListener('click', () => {
    engine.setMute(instrumentIndex, !state.mutes[instrumentIndex]);
  });
  controls.appendChild(muteBtn);

  // Solo button
  const soloBtn = document.createElement('button');
  soloBtn.className = 'solo-btn';
  soloBtn.textContent = 'S';
  soloBtn.setAttribute('aria-pressed', 'false');
  soloBtn.setAttribute('aria-label', `Solo ${state.instruments[instrumentIndex]}`);
  soloBtn.dataset.instrument = instrumentIndex;

  soloBtn.addEventListener('click', () => {
    engine.setSolo(instrumentIndex, !state.solos[instrumentIndex]);
  });
  controls.appendChild(soloBtn);

  row.appendChild(controls);

  // ─── Steps ───
  const stepsContainer = document.createElement('div');
  stepsContainer.className = 'row-steps';

  for (let s = 0; s < 8; s++) {
    const stepBtn = document.createElement('button');
    stepBtn.className = 'step';
    stepBtn.dataset.instrument = instrumentIndex;
    stepBtn.dataset.step = s;
    stepBtn.setAttribute('aria-pressed', state.steps[instrumentIndex][s] ? 'true' : 'false');
    stepBtn.setAttribute('aria-label', `${state.instruments[instrumentIndex]} step ${s + 1}`);
    stepsContainer.appendChild(stepBtn);
  }

  row.appendChild(stepsContainer);

  return row;
}

/**
 * Update the grid DOM to reflect current state.
 * Called on every state notification.
 */
function updateGrid(grid, state) {
  const rows = grid.querySelectorAll('.row');

  const anySoloed = state.solos.some(Boolean);

  rows.forEach((row) => {
    const i = parseInt(row.dataset.instrument, 10);

    // Mute/solo visual state
    row.dataset.muted = state.mutes[i] ? 'true' : 'false';
    row.dataset.soloed = state.solos[i] ? 'true' : 'false';
    row.dataset.anySoloActive = anySoloed ? 'true' : 'false';

    // Determine if this row is effectively silenced
    const silenced = state.mutes[i] || (anySoloed && !state.solos[i]);
    row.dataset.silenced = silenced ? 'true' : 'false';

    // Update mute/solo button aria-pressed
    const muteBtn = row.querySelector('.mute-btn');
    if (muteBtn) muteBtn.setAttribute('aria-pressed', state.mutes[i] ? 'true' : 'false');

    const soloBtn = row.querySelector('.solo-btn');
    if (soloBtn) soloBtn.setAttribute('aria-pressed', state.solos[i] ? 'true' : 'false');

    // Update volume slider
    const volumeSlider = row.querySelector('.volume-slider');
    if (volumeSlider && document.activeElement !== volumeSlider) {
      volumeSlider.value = state.volumes[i];
    }

    // Update step buttons
    const steps = row.querySelectorAll('.step');
    steps.forEach((stepBtn) => {
      const s = parseInt(stepBtn.dataset.step, 10);
      stepBtn.setAttribute('aria-pressed', state.steps[i][s] ? 'true' : 'false');

      // Playhead indicator
      if (state.isPlaying && s === state.currentStep) {
        stepBtn.classList.add('is-playing');
      } else {
        stepBtn.classList.remove('is-playing');
      }
    });
  });
}
