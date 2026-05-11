/**
 * Classic Drum Machine — Main Entry Point
 * Wires state → audio engine → UI components on DOMContentLoaded.
 */
import './styles/main.css';
import { state, subscribe, notify } from './state.js';
import { audioEngine } from './audio/audioEngine.js';
import { renderTransport } from './components/transport.js';
import { renderSequencerGrid } from './components/sequencerGrid.js';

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

  // Subscribe to state changes for UI updates
  subscribe((s) => {
    // Transport and grid components manage their own subscriptions internally
  });

  console.log('Classic Drum Machine initialized.');
}

document.addEventListener('DOMContentLoaded', init);
