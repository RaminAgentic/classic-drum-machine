/**
 * Transport Component — Play, Stop, and BPM controls.
 *
 * Layout: [ Play ] [ Stop ] | BPM: [120] [──●──────]
 * First Play click triggers audioEngine.init() for autoplay-policy unlock.
 */

import { subscribe } from '../state.js';

let engineInitialized = false;

/**
 * Render transport controls into the given container element.
 * @param {HTMLElement} container
 * @param {import('../audio/audioEngine.js').audioEngine} engine
 * @param {import('../state.js').state} state
 * @param {() => void} notify
 */
export function renderTransport(container, engine, state, notify) {
  container.innerHTML = '';
  container.classList.add('transport-bar');

  // ─── Play Button ───
  const playBtn = document.createElement('button');
  playBtn.className = 'brass-button transport-btn play-btn';
  playBtn.setAttribute('aria-pressed', 'false');
  playBtn.setAttribute('aria-label', 'Play');
  playBtn.innerHTML = '<span class="transport-icon">&#9654;</span> Play';

  // ─── Stop Button ───
  const stopBtn = document.createElement('button');
  stopBtn.className = 'brass-button transport-btn stop-btn';
  stopBtn.setAttribute('aria-label', 'Stop');
  stopBtn.innerHTML = '<span class="transport-icon">&#9632;</span> Stop';

  // ─── BPM Controls ───
  const bpmGroup = document.createElement('div');
  bpmGroup.className = 'bpm-group';

  const bpmLabel = document.createElement('label');
  bpmLabel.className = 'bpm-label';
  bpmLabel.textContent = 'BPM';

  const bpmDisplay = document.createElement('input');
  bpmDisplay.type = 'number';
  bpmDisplay.className = 'brass-readout bpm-display';
  bpmDisplay.min = '40';
  bpmDisplay.max = '240';
  bpmDisplay.step = '1';
  bpmDisplay.value = state.bpm;
  bpmDisplay.setAttribute('aria-label', 'Tempo in BPM');

  const bpmSlider = document.createElement('input');
  bpmSlider.type = 'range';
  bpmSlider.className = 'bpm-slider';
  bpmSlider.min = '40';
  bpmSlider.max = '240';
  bpmSlider.step = '1';
  bpmSlider.value = state.bpm;
  bpmSlider.setAttribute('aria-label', 'Tempo slider');

  bpmGroup.appendChild(bpmLabel);
  bpmGroup.appendChild(bpmDisplay);
  bpmGroup.appendChild(bpmSlider);

  // ─── Assemble ───
  const buttonsGroup = document.createElement('div');
  buttonsGroup.className = 'transport-buttons';
  buttonsGroup.appendChild(playBtn);
  buttonsGroup.appendChild(stopBtn);

  container.appendChild(buttonsGroup);
  container.appendChild(bpmGroup);

  // ─── Event Handlers ───

  playBtn.addEventListener('click', async () => {
    // First gesture: initialize AudioContext + load samples
    if (!engineInitialized) {
      playBtn.disabled = true;
      playBtn.textContent = 'Loading...';
      try {
        await engine.init();
        engineInitialized = true;
      } catch (err) {
        console.error('Failed to initialize audio engine:', err);
        playBtn.disabled = false;
        playBtn.innerHTML = '<span class="transport-icon">&#9654;</span> Play';
        return;
      }
      playBtn.disabled = false;
    }

    if (engine.isPlaying) {
      engine.stop();
    } else {
      engine.start();
    }
  });

  stopBtn.addEventListener('click', () => {
    if (engine.isPlaying) {
      engine.stop();
    }
  });

  // Two-way BPM binding
  bpmDisplay.addEventListener('input', () => {
    let val = parseInt(bpmDisplay.value, 10);
    if (isNaN(val)) return;
    val = Math.max(40, Math.min(240, val));
    engine.setBPM(val);
    bpmSlider.value = val;
  });

  bpmDisplay.addEventListener('blur', () => {
    // Clamp on blur in case user typed an out-of-range value
    let val = parseInt(bpmDisplay.value, 10);
    if (isNaN(val)) val = 120;
    val = Math.max(40, Math.min(240, val));
    bpmDisplay.value = val;
    engine.setBPM(val);
  });

  bpmSlider.addEventListener('input', () => {
    const val = parseInt(bpmSlider.value, 10);
    engine.setBPM(val);
    bpmDisplay.value = val;
  });

  // ─── State Subscription ───

  subscribe((s) => {
    // Update play button state
    if (s.isPlaying) {
      playBtn.setAttribute('aria-pressed', 'true');
      playBtn.innerHTML = '<span class="transport-icon">&#10074;&#10074;</span> Pause';
      playBtn.classList.add('active');
    } else {
      playBtn.setAttribute('aria-pressed', 'false');
      playBtn.innerHTML = '<span class="transport-icon">&#9654;</span> Play';
      playBtn.classList.remove('active');
    }

    // Sync BPM display if changed externally
    if (document.activeElement !== bpmDisplay) {
      bpmDisplay.value = s.bpm;
    }
    if (document.activeElement !== bpmSlider) {
      bpmSlider.value = s.bpm;
    }
  });
}
