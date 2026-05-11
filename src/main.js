/**
 * Classic Drum Machine — Main Entry Point
 * Wires state → audio engine → UI components on DOMContentLoaded.
 */
import './styles/main.css';
import { state, subscribe, notify } from './state.js';
import { audioEngine } from './audio/audioEngine.js';
import { recorder } from './audio/recorder.js';
import { renderTransport } from './components/transport.js';
import { renderSequencerGrid } from './components/sequencerGrid.js';
import { initWaveformEditor, open as openTrimEditor } from './components/waveformEditor.js';
import { initOscilloscope } from './components/oscilloscope.js';
import { initKeyboard } from './input/keyboard.js';

function init() {
  const app = document.getElementById('app');
  if (!app) return;

  // Render transport controls
  const transportEl = app.querySelector('#transport');
  if (transportEl) {
    renderTransport(transportEl, audioEngine, state, notify);
  }

  // Render the 8×8 sequencer grid
  const sequencerEl = app.querySelector('#sequencer');
  if (sequencerEl) {
    renderSequencerGrid(sequencerEl, audioEngine, state, notify);
  }

  // Initialize the waveform trim editor
  initWaveformEditor();

  // Initialize the live oscilloscope
  const scopeCanvas = document.getElementById('scope');
  if (scopeCanvas) {
    initOscilloscope(scopeCanvas);
  }

  // Initialize keyboard shortcuts
  initKeyboard();

  // Wire recorder events → trim editor
  recorder.on('stop', ({ instrumentIndex, audioBuffer }) => {
    if (audioBuffer) {
      openTrimEditor(instrumentIndex, audioBuffer);
    }
  });

  // Wire recorder errors → UI feedback
  recorder.on('error', ({ error }) => {
    console.warn('Recording error:', error);
  });

  // Subscribe to state changes for general UI updates
  subscribe((s) => {
    // Components manage their own subscriptions internally
  });

  // Add save/load to transport (import/export)
  addIOControls(transportEl);

  console.log('Classic Drum Machine initialized. Press Space to play/stop, R to record.');
}

/**
 * Add Save/Load (export/import) buttons to the transport bar.
 */
function addIOControls(transportEl) {
  if (!transportEl) return;

  const ioGroup = document.createElement('div');
  ioGroup.className = 'io-group';

  // Save button
  const saveBtn = document.createElement('button');
  saveBtn.className = 'brass-button io-btn';
  saveBtn.textContent = 'Save';
  saveBtn.setAttribute('aria-label', 'Export beat pattern to JSON file');
  saveBtn.addEventListener('click', exportSession);
  ioGroup.appendChild(saveBtn);

  // Load button
  const loadBtn = document.createElement('button');
  loadBtn.className = 'brass-button io-btn';
  loadBtn.textContent = 'Load';
  loadBtn.setAttribute('aria-label', 'Import beat pattern from JSON file');
  loadBtn.addEventListener('click', importSession);
  ioGroup.appendChild(loadBtn);

  transportEl.appendChild(ioGroup);
}

/**
 * Export the current session to a JSON file download.
 */
function exportSession() {
  const exportData = {
    version: 2,
    bpm: state.bpm,
    steps: state.steps.map(row => [...row]),
    volumes: [...state.volumes],
    mutes: [...state.mutes],
    solos: [...state.solos],
    trimStart: [...state.trimStart],
    trimEnd: [...state.trimEnd],
    customSample: state.customSample ? [...state.customSample] : Array(8).fill(false),
    instruments: [...state.instruments],
    exportedAt: new Date().toISOString(),
    note: 'Custom recorded samples are not included in this export. Only step patterns and settings are saved.',
  };

  const json = JSON.stringify(exportData, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `drum-pattern-${Date.now()}.json`;
  a.click();

  URL.revokeObjectURL(url);
  console.log('Session exported.');
}

/**
 * Import a session from a JSON file.
 */
function importSession() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';

  input.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      // Validate required fields
      if (!data.steps || !Array.isArray(data.steps)) {
        throw new Error('Invalid file: missing "steps" array.');
      }
      if (data.steps.length !== 8) {
        throw new Error('Invalid file: expected 8 instrument rows.');
      }
      for (const row of data.steps) {
        if (!Array.isArray(row) || row.length !== 8) {
          throw new Error('Invalid file: each row must have 8 steps.');
        }
      }

      // Apply values with validation
      state.steps = data.steps.map(row => row.map(v => Boolean(v)));
      state.bpm = Math.max(40, Math.min(240, parseInt(data.bpm, 10) || 120));

      if (Array.isArray(data.volumes) && data.volumes.length === 8) {
        state.volumes = data.volumes.map(v => Math.max(0, Math.min(1, parseFloat(v) || 0.8)));
      }
      if (Array.isArray(data.mutes) && data.mutes.length === 8) {
        state.mutes = data.mutes.map(v => Boolean(v));
      }
      if (Array.isArray(data.solos) && data.solos.length === 8) {
        state.solos = data.solos.map(v => Boolean(v));
      }
      if (Array.isArray(data.trimStart) && data.trimStart.length === 8) {
        state.trimStart = data.trimStart.map(v => parseFloat(v) || 0);
      }
      if (Array.isArray(data.trimEnd) && data.trimEnd.length === 8) {
        state.trimEnd = data.trimEnd.map(v => parseFloat(v) || 0);
      }

      // Update BPM in engine
      audioEngine.setBPM(state.bpm);

      // Apply volume/mute/solo to engine gain nodes
      for (let i = 0; i < 8; i++) {
        audioEngine.setVolume(i, state.volumes[i]);
        audioEngine.setMute(i, state.mutes[i]);
        audioEngine.setSolo(i, state.solos[i]);
      }

      notify();
      console.log('Session imported successfully.');
    } catch (err) {
      console.error('Import error:', err);
      alert(`Failed to load pattern: ${err.message}`);
    }
  });

  input.click();
}

document.addEventListener('DOMContentLoaded', init);
