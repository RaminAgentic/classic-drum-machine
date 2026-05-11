/**
 * Waveform Editor — Canvas-based trim UI for recorded audio buffers.
 *
 * Opens as a modal overlay after recording completes.
 * Renders a peak-style waveform with draggable start/end trim handles.
 * Preview plays only the trimmed region through the instrument's gain node.
 */

import { audioEngine } from '../audio/audioEngine.js';
import { state, notify } from '../state.js';

let modalEl = null;
let canvasEl = null;
let ctx = null;
let overlayCanvas = null;
let overlayCtx = null;
let currentBuffer = null;
let currentInstrument = null;
let trimStartRatio = 0;
let trimEndRatio = 1;
let isDragging = null; // 'start' | 'end' | null
let previewSource = null;
let isOpen = false;

// Cache computed styles for theme colors
let colorWaveform = '#C8892A';
let colorAccent = '#D4AF37';
let colorBackground = '#1A0A03';
let colorSurface = '#2D1508';
let colorText = '#F0D9A8';

function readThemeColors() {
  const style = getComputedStyle(document.documentElement);
  colorWaveform = style.getPropertyValue('--color-waveform').trim() || colorWaveform;
  colorAccent = style.getPropertyValue('--color-accent').trim() || colorAccent;
  colorBackground = style.getPropertyValue('--color-background').trim() || colorBackground;
  colorSurface = style.getPropertyValue('--color-surface').trim() || colorSurface;
  colorText = style.getPropertyValue('--color-text').trim() || colorText;
}

/**
 * Initialize the waveform editor.
 * Sets up the modal DOM and event listeners.
 */
export function initWaveformEditor() {
  modalEl = document.getElementById('trim-modal');
  if (!modalEl) {
    console.warn('Trim modal mount point (#trim-modal) not found.');
    return;
  }

  modalEl.innerHTML = `
    <div class="trim-modal-backdrop"></div>
    <div class="trim-modal-content lounge-panel">
      <div class="trim-modal-header">
        <h3>Trim Sample</h3>
        <span class="trim-instrument-name"></span>
        <button class="trim-close-btn brass-button" aria-label="Close trim editor">&times;</button>
      </div>
      <div class="trim-canvas-wrap">
        <canvas class="trim-waveform-canvas"></canvas>
        <canvas class="trim-overlay-canvas"></canvas>
        <div class="trim-handle trim-handle-start" data-handle="start">
          <div class="trim-handle-grip"></div>
        </div>
        <div class="trim-handle trim-handle-end" data-handle="end">
          <div class="trim-handle-grip"></div>
        </div>
      </div>
      <div class="trim-info">
        <span class="trim-time-start">0.00s</span>
        <span class="trim-time-duration">Duration: 0.00s</span>
        <span class="trim-time-end">0.00s</span>
      </div>
      <div class="trim-actions">
        <button class="brass-button trim-preview-btn">Preview</button>
        <button class="brass-button trim-revert-btn" style="display:none">Revert to Default</button>
        <div class="trim-actions-right">
          <button class="brass-button trim-cancel-btn">Cancel</button>
          <button class="brass-button trim-confirm-btn">Apply Trim</button>
        </div>
      </div>
      <div class="trim-error" style="display:none"></div>
    </div>
  `;

  // Cache DOM references
  canvasEl = modalEl.querySelector('.trim-waveform-canvas');
  ctx = canvasEl.getContext('2d');
  overlayCanvas = modalEl.querySelector('.trim-overlay-canvas');
  overlayCtx = overlayCanvas.getContext('2d');

  // Event listeners
  modalEl.querySelector('.trim-close-btn').addEventListener('click', close);
  modalEl.querySelector('.trim-cancel-btn').addEventListener('click', close);
  modalEl.querySelector('.trim-confirm-btn').addEventListener('click', confirmTrim);
  modalEl.querySelector('.trim-preview-btn').addEventListener('click', previewTrim);
  modalEl.querySelector('.trim-modal-backdrop').addEventListener('click', close);

  const revertBtn = modalEl.querySelector('.trim-revert-btn');
  revertBtn.addEventListener('click', () => {
    if (currentInstrument !== null) {
      audioEngine.revertToDefault(currentInstrument);
      close();
    }
  });

  // Handle dragging for trim handles
  setupHandleDrag();

  // Expose global open function for edit button
  window.__openTrimEditor = open;
}

/**
 * Open the trim editor for a specific instrument.
 * @param {number} instrumentIndex
 * @param {AudioBuffer} audioBuffer
 */
export function open(instrumentIndex, audioBuffer) {
  if (!modalEl || !audioBuffer) return;

  readThemeColors();

  currentBuffer = audioBuffer;
  currentInstrument = instrumentIndex;

  // Use existing trim values if available, otherwise full buffer
  const existingStart = state.trimStart[instrumentIndex] || 0;
  const existingEnd = state.trimEnd[instrumentIndex] || audioBuffer.duration;
  trimStartRatio = existingStart / audioBuffer.duration;
  trimEndRatio = existingEnd / audioBuffer.duration;

  // Update UI
  modalEl.querySelector('.trim-instrument-name').textContent =
    state.instruments[instrumentIndex];

  // Show revert button if this is a custom sample
  const revertBtn = modalEl.querySelector('.trim-revert-btn');
  revertBtn.style.display = (state.customSample && state.customSample[instrumentIndex]) ? 'inline-flex' : 'none';

  // Show modal
  modalEl.hidden = false;
  modalEl.classList.add('is-open');
  isOpen = true;

  // Size canvases and draw
  requestAnimationFrame(() => {
    sizeCanvases();
    drawWaveform();
    drawOverlay();
    updateTimeDisplay();
  });
}

/**
 * Close the trim editor.
 */
export function close() {
  if (!modalEl) return;
  stopPreview();
  modalEl.hidden = true;
  modalEl.classList.remove('is-open');
  isOpen = false;
  currentBuffer = null;
  currentInstrument = null;
}

/**
 * Check if the editor is currently open.
 */
export function isEditorOpen() {
  return isOpen;
}

/**
 * Size canvases to match their container at retina resolution.
 */
function sizeCanvases() {
  const wrap = modalEl.querySelector('.trim-canvas-wrap');
  const rect = wrap.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const w = rect.width;
  const h = rect.height - 10; // leave room for handles

  for (const c of [canvasEl, overlayCanvas]) {
    c.width = w * dpr;
    c.height = h * dpr;
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    c.getContext('2d').scale(dpr, dpr);
  }
}

/**
 * Draw the static peak-style waveform.
 * Scans min/max per pixel column for performance.
 */
function drawWaveform() {
  if (!currentBuffer || !ctx) return;

  const channelData = currentBuffer.getChannelData(0);
  const w = canvasEl.width / (window.devicePixelRatio || 1);
  const h = canvasEl.height / (window.devicePixelRatio || 1);
  const samplesPerPixel = Math.floor(channelData.length / w);

  ctx.clearRect(0, 0, w, h);

  // Background
  ctx.fillStyle = colorSurface;
  ctx.fillRect(0, 0, w, h);

  // Center line
  ctx.strokeStyle = colorAccent;
  ctx.globalAlpha = 0.15;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Draw peaks
  const midY = h / 2;
  ctx.fillStyle = colorWaveform;

  for (let x = 0; x < w; x++) {
    const start = x * samplesPerPixel;
    const end = Math.min(start + samplesPerPixel, channelData.length);

    let min = 1;
    let max = -1;
    for (let j = start; j < end; j++) {
      const val = channelData[j];
      if (val < min) min = val;
      if (val > max) max = val;
    }

    // Outside trim range: dimmed
    const ratio = x / w;
    if (ratio < trimStartRatio || ratio > trimEndRatio) {
      ctx.globalAlpha = 0.2;
    } else {
      ctx.globalAlpha = 0.85;
    }

    const yMin = midY + min * midY;
    const yMax = midY + max * midY;
    ctx.fillRect(x, yMax, 1, yMin - yMax || 1);
  }

  ctx.globalAlpha = 1;
}

/**
 * Draw the trim overlay (highlighted region + handle lines).
 */
function drawOverlay() {
  if (!overlayCtx) return;

  const w = overlayCanvas.width / (window.devicePixelRatio || 1);
  const h = overlayCanvas.height / (window.devicePixelRatio || 1);

  overlayCtx.clearRect(0, 0, w, h);

  // Dim regions outside trim
  overlayCtx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  overlayCtx.fillRect(0, 0, trimStartRatio * w, h);
  overlayCtx.fillRect(trimEndRatio * w, 0, (1 - trimEndRatio) * w, h);

  // Trim boundary lines
  overlayCtx.strokeStyle = colorAccent;
  overlayCtx.lineWidth = 2;

  // Start line
  overlayCtx.beginPath();
  overlayCtx.moveTo(trimStartRatio * w, 0);
  overlayCtx.lineTo(trimStartRatio * w, h);
  overlayCtx.stroke();

  // End line
  overlayCtx.beginPath();
  overlayCtx.moveTo(trimEndRatio * w, 0);
  overlayCtx.lineTo(trimEndRatio * w, h);
  overlayCtx.stroke();

  // Update handle positions
  const startHandle = modalEl.querySelector('.trim-handle-start');
  const endHandle = modalEl.querySelector('.trim-handle-end');
  if (startHandle) startHandle.style.left = `${trimStartRatio * 100}%`;
  if (endHandle) endHandle.style.left = `${trimEndRatio * 100}%`;
}

/**
 * Update the time display below the waveform.
 */
function updateTimeDisplay() {
  if (!currentBuffer) return;
  const duration = currentBuffer.duration;
  const startTime = trimStartRatio * duration;
  const endTime = trimEndRatio * duration;
  const trimDuration = endTime - startTime;

  const startEl = modalEl.querySelector('.trim-time-start');
  const endEl = modalEl.querySelector('.trim-time-end');
  const durEl = modalEl.querySelector('.trim-time-duration');

  if (startEl) startEl.textContent = `${startTime.toFixed(2)}s`;
  if (endEl) endEl.textContent = `${endTime.toFixed(2)}s`;
  if (durEl) durEl.textContent = `Duration: ${trimDuration.toFixed(2)}s`;
}

/**
 * Set up pointer event handlers for trim handle dragging.
 */
function setupHandleDrag() {
  const wrap = modalEl.querySelector('.trim-canvas-wrap');

  wrap.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.trim-handle');
    if (!handle) return;

    isDragging = handle.dataset.handle; // 'start' or 'end'
    handle.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  wrap.addEventListener('pointermove', (e) => {
    if (!isDragging) return;

    const rect = wrap.getBoundingClientRect();
    let ratio = (e.clientX - rect.left) / rect.width;
    ratio = Math.max(0, Math.min(1, ratio));

    const minGap = 0.01; // minimum 1% gap between handles

    if (isDragging === 'start') {
      trimStartRatio = Math.min(ratio, trimEndRatio - minGap);
    } else {
      trimEndRatio = Math.max(ratio, trimStartRatio + minGap);
    }

    // Only update overlay + handles, not the full waveform (performance)
    requestAnimationFrame(() => {
      drawWaveform();
      drawOverlay();
      updateTimeDisplay();
    });
  });

  wrap.addEventListener('pointerup', () => {
    isDragging = null;
  });

  wrap.addEventListener('pointercancel', () => {
    isDragging = null;
  });
}

/**
 * Preview the trimmed region through the instrument's audio chain.
 */
function previewTrim() {
  stopPreview();

  if (!currentBuffer || currentInstrument === null) return;

  const ctx = audioEngine.context;
  if (!ctx) return;

  previewSource = ctx.createBufferSource();
  previewSource.buffer = currentBuffer;

  const startTime = trimStartRatio * currentBuffer.duration;
  const duration = (trimEndRatio - trimStartRatio) * currentBuffer.duration;

  // Connect through the instrument's gain node for matched levels
  previewSource.connect(ctx.destination);
  previewSource.start(0, startTime, duration);

  previewSource.onended = () => {
    previewSource = null;
  };
}

/**
 * Stop any active preview playback.
 */
function stopPreview() {
  if (previewSource) {
    try {
      previewSource.stop();
    } catch (e) {
      // already stopped
    }
    previewSource = null;
  }
}

/**
 * Confirm the trim and apply to the instrument.
 */
function confirmTrim() {
  if (!currentBuffer || currentInstrument === null) return;

  const startTime = trimStartRatio * currentBuffer.duration;
  const endTime = trimEndRatio * currentBuffer.duration;

  audioEngine.replaceSample(currentInstrument, currentBuffer, startTime, endTime);
  console.log(`Trim applied: instrument ${currentInstrument}, ${startTime.toFixed(3)}s–${endTime.toFixed(3)}s`);

  close();
}
