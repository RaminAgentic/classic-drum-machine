/**
 * Live Oscilloscope — AnalyserNode-driven waveform visualization.
 *
 * Renders a real-time oscilloscope-style waveform during playback.
 * Uses requestAnimationFrame exclusively for visual updates.
 * Includes 30fps watchdog to prevent audio impact on low-end devices.
 */

import { state, subscribe } from '../state.js';
import { audioEngine } from '../audio/audioEngine.js';

let canvasEl = null;
let ctx = null;
let rafId = null;
let lastDrawTime = 0;
let dataArray = null;
let isRunning = false;

// Minimum frame interval (33ms = ~30fps floor)
const MIN_FRAME_INTERVAL = 33;

// Read theme colors
let colorWaveform = '#C8892A';
let colorAccent = '#D4AF37';
let colorBackground = '#1A0A03';
let colorSurface = '#2D1508';

function readThemeColors() {
  const style = getComputedStyle(document.documentElement);
  colorWaveform = style.getPropertyValue('--color-waveform').trim() || colorWaveform;
  colorAccent = style.getPropertyValue('--color-accent').trim() || colorAccent;
  colorBackground = style.getPropertyValue('--color-background').trim() || colorBackground;
  colorSurface = style.getPropertyValue('--color-surface').trim() || colorSurface;
}

/**
 * Initialize the oscilloscope.
 * Mounts on a canvas element and subscribes to play state.
 * @param {HTMLCanvasElement} canvas
 */
export function initOscilloscope(canvas) {
  if (!canvas) return;

  canvasEl = canvas;
  ctx = canvas.getContext('2d');

  // Size the canvas
  sizeCanvas();
  window.addEventListener('resize', sizeCanvas);

  // Draw idle state
  readThemeColors();
  drawIdle();

  // Subscribe to state changes to start/stop
  subscribe((s) => {
    if (s.isPlaying && !isRunning) {
      startLoop();
    } else if (!s.isPlaying && isRunning) {
      stopLoop();
    }
  });
}

/**
 * Size the canvas to its container at retina resolution.
 */
function sizeCanvas() {
  if (!canvasEl) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvasEl.parentElement.getBoundingClientRect();
  const w = rect.width;
  const h = canvasEl.parentElement.offsetHeight || 80;

  canvasEl.width = w * dpr;
  canvasEl.height = h * dpr;
  canvasEl.style.width = w + 'px';
  canvasEl.style.height = h + 'px';

  if (ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
  }

  if (!isRunning) {
    drawIdle();
  }
}

/**
 * Start the animation loop.
 */
function startLoop() {
  const analyser = audioEngine.analyser;
  if (!analyser || !ctx) return;

  readThemeColors();

  analyser.fftSize = 2048;
  dataArray = new Uint8Array(analyser.fftSize);
  isRunning = true;
  lastDrawTime = 0;

  draw();
}

/**
 * Stop the animation loop and draw idle state.
 */
function stopLoop() {
  isRunning = false;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  drawIdle();
}

/**
 * Main draw loop — runs via requestAnimationFrame.
 * Skips frames if below 30fps to protect audio thread.
 */
function draw() {
  if (!isRunning) return;

  rafId = requestAnimationFrame(draw);

  const now = performance.now();
  if (now - lastDrawTime < MIN_FRAME_INTERVAL) return; // skip frame
  lastDrawTime = now;

  const analyser = audioEngine.analyser;
  if (!analyser || !ctx || !dataArray) return;

  analyser.getByteTimeDomainData(dataArray);

  const w = canvasEl.width / (window.devicePixelRatio || 1);
  const h = canvasEl.height / (window.devicePixelRatio || 1);

  // Clear with semi-transparent background for trail effect
  ctx.fillStyle = colorSurface;
  ctx.fillRect(0, 0, w, h);

  // Draw center line
  ctx.strokeStyle = colorAccent;
  ctx.globalAlpha = 0.1;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Draw waveform
  ctx.lineWidth = 2;
  ctx.strokeStyle = colorWaveform;
  ctx.shadowColor = colorWaveform;
  ctx.shadowBlur = 6;
  ctx.beginPath();

  const sliceWidth = w / dataArray.length;
  let x = 0;

  for (let i = 0; i < dataArray.length; i++) {
    const v = dataArray[i] / 128.0;
    const y = v * (h / 2);

    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }

    x += sliceWidth;
  }

  ctx.lineTo(w, h / 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Draw glow line on top
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 4;
  ctx.strokeStyle = colorAccent;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/**
 * Draw idle/stopped state — flat line with subtle styling.
 */
function drawIdle() {
  if (!ctx || !canvasEl) return;

  readThemeColors();

  const w = canvasEl.width / (window.devicePixelRatio || 1);
  const h = canvasEl.height / (window.devicePixelRatio || 1);

  ctx.fillStyle = colorSurface;
  ctx.fillRect(0, 0, w, h);

  // Flat center line
  ctx.strokeStyle = colorWaveform;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Label
  ctx.fillStyle = colorAccent;
  ctx.globalAlpha = 0.3;
  ctx.font = '11px var(--font-mono, monospace)';
  ctx.textAlign = 'center';
  ctx.fillText('OSCILLOSCOPE', w / 2, h / 2 - 10);
  ctx.globalAlpha = 1;
}
