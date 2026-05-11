/* ============================================
   CLASSIC DRUM MACHINE — App Controller
   ============================================ */

(function () {
  'use strict';

  // ── Instrument Definitions ──
  const INSTRUMENTS = [
    { name: 'Kick',    freq: 60,  type: 'kick' },
    { name: 'Snare',   freq: 200, type: 'snare' },
    { name: 'Hi-Hat',  freq: 800, type: 'hihat' },
    { name: 'Clap',    freq: 400, type: 'clap' },
    { name: 'Tom',     freq: 120, type: 'tom' },
    { name: 'Rim',     freq: 600, type: 'rim' },
    { name: 'Cowbell', freq: 900, type: 'cowbell' },
    { name: 'Perc',    freq: 500, type: 'perc' }
  ];

  const STEPS = 8;

  // ── Application State ──
  const state = {
    bpm: 120,
    swing: 0,
    playing: false,
    currentStep: -1,
    selectedTrack: 0,
    steps: Array.from({ length: INSTRUMENTS.length }, () => Array(STEPS).fill(false)),
    volumes: Array(INSTRUMENTS.length).fill(0.75),
    mutes: Array(INSTRUMENTS.length).fill(false),
    solos: Array(INSTRUMENTS.length).fill(false),
    recording: false,
    recordingTrack: -1
  };

  // ── Audio Context (initialized on first interaction) ──
  let audioCtx = null;
  let masterGain = null;
  let analyser = null;
  let trackGains = [];
  let schedulerInterval = null;
  let nextStepTime = 0;
  let lookAhead = 0.1; // 100ms
  let scheduleAheadTime = 0.05;
  let animationId = null;

  // ── DOM References ──
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const dom = {
    grid: $('#sequencerGrid'),
    indicators: $('#stepIndicators'),
    masterCanvas: $('#masterWaveform'),
    trimCanvas: $('#trimWaveform'),
    btnPlay: $('#btnPlay'),
    btnStop: $('#btnStop'),
    bpmValue: $('#bpmValue'),
    bpmSlider: $('#bpmSlider'),
    bpmUp: $('#bpmUp'),
    bpmDown: $('#bpmDown'),
    swingSlider: $('#swingSlider'),
    swingValue: $('#swingValue'),
    audioStatus: $('#audioStatus'),
    recordModal: $('#recordModal'),
    recordModalClose: $('#recordModalClose'),
    btnRecord: $('#btnRecord'),
    btnPreview: $('#btnPreview'),
    btnApplyTrim: $('#btnApplyTrim'),
    btnStopRecord: $('#btnStopRecord'),
    recordingTrackName: $('#recordingTrackName'),
    recordingTime: $('#recordingTime'),
    recordingCanvas: $('#recordingWaveform'),
    recordingIndicator: $('#recordingIndicator'),
    trimInstrumentName: $('#trimInstrumentName'),
    trimStartTime: $('#trimStartTime'),
    trimEndTime: $('#trimEndTime'),
    trimDuration: $('#trimDuration'),
    mixerTracks: $('#mixerTracks'),
    btnResetMix: $('#btnResetMix'),
    btnExport: $('#btnExport'),
    fileImport: $('#fileImport'),
    toast: $('#toast')
  };

  // ── Initialize Audio ──
  function initAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();

    // Master chain
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.8;

    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.8;
    masterGain.connect(analyser);
    analyser.connect(audioCtx.destination);

    // Per-track gain nodes
    trackGains = INSTRUMENTS.map(() => {
      const gain = audioCtx.createGain();
      gain.gain.value = 0.75;
      gain.connect(masterGain);
      return gain;
    });

    // Update UI
    const dot = dom.audioStatus.querySelector('.indicator-dot');
    const text = dom.audioStatus.querySelector('.indicator-text');
    dot.classList.add('active');
    text.textContent = 'Audio Ready';

    startVisualization();
  }

  // ── Synthesized Drum Sounds ──
  function triggerDrum(trackIndex, time) {
    if (!audioCtx) return;
    const inst = INSTRUMENTS[trackIndex];
    const gain = trackGains[trackIndex];

    switch (inst.type) {
      case 'kick': {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, time);
        osc.frequency.exponentialRampToValueAtTime(30, time + 0.15);
        g.gain.setValueAtTime(1, time);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
        osc.connect(g);
        g.connect(gain);
        osc.start(time);
        osc.stop(time + 0.3);
        break;
      }
      case 'snare': {
        // Noise component
        const bufSize = audioCtx.sampleRate * 0.15;
        const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        const nGain = audioCtx.createGain();
        nGain.gain.setValueAtTime(0.6, time);
        nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
        const hp = audioCtx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1000;
        noise.connect(hp);
        hp.connect(nGain);
        nGain.connect(gain);
        noise.start(time);
        noise.stop(time + 0.15);
        // Tone component
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(200, time);
        osc.frequency.exponentialRampToValueAtTime(50, time + 0.05);
        g.gain.setValueAtTime(0.5, time);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
        osc.connect(g);
        g.connect(gain);
        osc.start(time);
        osc.stop(time + 0.08);
        break;
      }
      case 'hihat': {
        const bufSize = audioCtx.sampleRate * 0.08;
        const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.3, time);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 8000;
        bp.Q.value = 1;
        noise.connect(bp);
        bp.connect(g);
        g.connect(gain);
        noise.start(time);
        noise.stop(time + 0.08);
        break;
      }
      case 'clap': {
        for (let c = 0; c < 3; c++) {
          const t = time + c * 0.01;
          const bufSize = audioCtx.sampleRate * 0.02;
          const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
          const noise = audioCtx.createBufferSource();
          noise.buffer = buf;
          const g = audioCtx.createGain();
          g.gain.setValueAtTime(0.5, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
          const bp = audioCtx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 2000;
          noise.connect(bp);
          bp.connect(g);
          g.connect(gain);
          noise.start(t);
          noise.stop(t + 0.08);
        }
        break;
      }
      case 'tom': {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(200, time);
        osc.frequency.exponentialRampToValueAtTime(60, time + 0.2);
        g.gain.setValueAtTime(0.8, time);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.25);
        osc.connect(g);
        g.connect(gain);
        osc.start(time);
        osc.stop(time + 0.25);
        break;
      }
      case 'rim': {
        const osc = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(800, time);
        g.gain.setValueAtTime(0.3, time);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.03);
        osc.connect(g);
        g.connect(gain);
        osc.start(time);
        osc.stop(time + 0.03);
        break;
      }
      case 'cowbell': {
        const osc1 = audioCtx.createOscillator();
        const osc2 = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        osc1.type = 'square';
        osc1.frequency.value = 800;
        osc2.type = 'square';
        osc2.frequency.value = 540;
        g.gain.setValueAtTime(0.4, time);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
        osc1.connect(g);
        osc2.connect(g);
        g.connect(gain);
        osc1.start(time);
        osc2.start(time);
        osc1.stop(time + 0.15);
        osc2.stop(time + 0.15);
        break;
      }
      case 'perc': {
        const bufSize = audioCtx.sampleRate * 0.06;
        const buf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        const g = audioCtx.createGain();
        g.gain.setValueAtTime(0.4, time);
        g.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
        const bp = audioCtx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 4000;
        bp.Q.value = 3;
        noise.connect(bp);
        bp.connect(g);
        g.connect(gain);
        noise.start(time);
        noise.stop(time + 0.06);
        break;
      }
    }
  }

  // ── Scheduling ──
  function getStepDuration() {
    return 60.0 / state.bpm / 2; // eighth notes
  }

  function scheduler() {
    while (nextStepTime < audioCtx.currentTime + lookAhead) {
      const step = (state.currentStep + 1) % STEPS;
      state.currentStep = step;

      // Update effective gains (mute/solo logic)
      updateTrackGains();

      // Trigger active steps
      for (let t = 0; t < INSTRUMENTS.length; t++) {
        if (state.steps[t][step]) {
          triggerDrum(t, nextStepTime);
        }
      }

      // Schedule UI update
      const stepToHighlight = step;
      setTimeout(() => {
        updatePlayhead(stepToHighlight);
      }, (nextStepTime - audioCtx.currentTime) * 1000);

      nextStepTime += getStepDuration();
    }
  }

  function startPlayback() {
    if (!audioCtx) initAudio();
    if (state.playing) return;

    state.playing = true;
    state.currentStep = -1;
    nextStepTime = audioCtx.currentTime;

    schedulerInterval = setInterval(scheduler, 25);

    dom.btnPlay.classList.add('active');
    showToast('Playback started');
  }

  function stopPlayback() {
    if (!state.playing) return;

    state.playing = false;
    state.currentStep = -1;
    clearInterval(schedulerInterval);
    schedulerInterval = null;

    dom.btnPlay.classList.remove('active');
    clearPlayhead();
    showToast('Playback stopped');
  }

  // ── Track Gain Logic (Mute/Solo) ──
  function updateTrackGains() {
    const anySolo = state.solos.some(s => s);

    for (let i = 0; i < INSTRUMENTS.length; i++) {
      let vol = state.volumes[i];

      if (state.mutes[i]) {
        vol = 0;
      } else if (anySolo && !state.solos[i]) {
        vol = 0;
      }

      if (trackGains[i]) {
        trackGains[i].gain.setTargetAtTime(vol, audioCtx.currentTime, 0.005);
      }
    }
  }

  // ── Build Sequencer Grid ──
  function buildGrid() {
    dom.grid.innerHTML = '';

    INSTRUMENTS.forEach((inst, trackIdx) => {
      const row = document.createElement('div');
      row.className = 'grid-row';
      row.dataset.track = trackIdx;

      // Row label
      const label = document.createElement('div');
      label.className = 'row-label' + (trackIdx === state.selectedTrack ? ' selected' : '');
      label.innerHTML = `<span class="row-select-indicator"></span><span class="row-name">${inst.name}</span>`;
      label.addEventListener('click', () => selectTrack(trackIdx));
      row.appendChild(label);

      // Step cells
      for (let step = 0; step < STEPS; step++) {
        const cell = document.createElement('div');
        cell.className = 'step-cell' + (state.steps[trackIdx][step] ? ' active' : '');
        cell.dataset.track = trackIdx;
        cell.dataset.step = step;
        cell.addEventListener('click', () => toggleStep(trackIdx, step));
        row.appendChild(cell);
      }

      // Row controls (M/S)
      const controls = document.createElement('div');
      controls.className = 'row-controls';

      const muteBtn = document.createElement('button');
      muteBtn.className = 'row-ctrl-btn mute-btn' + (state.mutes[trackIdx] ? ' active' : '');
      muteBtn.textContent = 'M';
      muteBtn.title = 'Mute';
      muteBtn.addEventListener('click', () => toggleMute(trackIdx));
      controls.appendChild(muteBtn);

      const soloBtn = document.createElement('button');
      soloBtn.className = 'row-ctrl-btn solo-btn' + (state.solos[trackIdx] ? ' active' : '');
      soloBtn.textContent = 'S';
      soloBtn.title = 'Solo';
      soloBtn.addEventListener('click', () => toggleSolo(trackIdx));
      controls.appendChild(soloBtn);

      row.appendChild(controls);
      dom.grid.appendChild(row);
    });

    updateGridVisuals();
  }

  // ── Build Mixer ──
  function buildMixer() {
    dom.mixerTracks.innerHTML = '';

    INSTRUMENTS.forEach((inst, i) => {
      const track = document.createElement('div');
      track.className = 'mixer-track' + (state.mutes[i] ? ' muted' : '');
      track.dataset.track = i;

      track.innerHTML = `
        <span class="mixer-track-name">${inst.name}</span>
        <div class="mixer-fader-wrap">
          <input type="range" class="mixer-fader" min="0" max="100" value="${state.volumes[i] * 100}" data-track="${i}">
        </div>
        <span class="mixer-vol-label">${Math.round(state.volumes[i] * 100)}%</span>
        <button class="mixer-btn mixer-mute ${state.mutes[i] ? 'mute-active' : ''}" data-track="${i}" title="Mute">M</button>
        <button class="mixer-btn mixer-solo ${state.solos[i] ? 'solo-active' : ''}" data-track="${i}" title="Solo">S</button>
      `;

      dom.mixerTracks.appendChild(track);
    });

    // Fader events
    dom.mixerTracks.querySelectorAll('.mixer-fader').forEach(fader => {
      fader.addEventListener('input', (e) => {
        const idx = parseInt(e.target.dataset.track);
        state.volumes[idx] = e.target.value / 100;
        updateTrackGains();
        updateMixerVisuals();
        updateGridVisuals();
      });
    });

    // Mute/Solo buttons in mixer
    dom.mixerTracks.querySelectorAll('.mixer-mute').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.target.dataset.track);
        toggleMute(idx);
      });
    });

    dom.mixerTracks.querySelectorAll('.mixer-solo').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.target.dataset.track);
        toggleSolo(idx);
      });
    });
  }

  // ── Step Toggle ──
  function toggleStep(track, step) {
    if (!audioCtx) initAudio();
    state.steps[track][step] = !state.steps[track][step];
    const cell = dom.grid.querySelector(`.step-cell[data-track="${track}"][data-step="${step}"]`);
    if (cell) cell.classList.toggle('active', state.steps[track][step]);

    // Audition on toggle-on
    if (state.steps[track][step] && !state.playing) {
      triggerDrum(track, audioCtx.currentTime);
    }
  }

  // ── Track Selection ──
  function selectTrack(idx) {
    state.selectedTrack = idx;

    // Update grid labels
    dom.grid.querySelectorAll('.row-label').forEach((label, i) => {
      label.classList.toggle('selected', i === idx);
    });

    // Update trim panel
    dom.trimInstrumentName.textContent = `${INSTRUMENTS[idx].name} — Sample Editor`;
    const badge = document.querySelector('.detail-badge');
    if (badge) badge.textContent = `Track ${idx + 1}`;

    drawTrimWaveform();
  }

  // ── Mute / Solo ──
  function toggleMute(idx) {
    state.mutes[idx] = !state.mutes[idx];
    updateTrackGains();
    updateGridVisuals();
    updateMixerVisuals();
  }

  function toggleSolo(idx) {
    state.solos[idx] = !state.solos[idx];
    updateTrackGains();
    updateGridVisuals();
    updateMixerVisuals();
  }

  // ── Visual Updates ──
  function updateGridVisuals() {
    const anySolo = state.solos.some(s => s);

    dom.grid.querySelectorAll('.grid-row').forEach((row, i) => {
      const isMuted = state.mutes[i] || (anySolo && !state.solos[i]);
      row.classList.toggle('muted', isMuted);
      row.classList.toggle('selected', i === state.selectedTrack);

      // Mute/Solo buttons in grid
      const muteBtn = row.querySelector('.mute-btn');
      const soloBtn = row.querySelector('.solo-btn');
      if (muteBtn) muteBtn.classList.toggle('active', state.mutes[i]);
      if (soloBtn) soloBtn.classList.toggle('active', state.solos[i]);
    });
  }

  function updateMixerVisuals() {
    const anySolo = state.solos.some(s => s);

    dom.mixerTracks.querySelectorAll('.mixer-track').forEach((track, i) => {
      const isMuted = state.mutes[i] || (anySolo && !state.solos[i]);
      track.classList.toggle('muted', isMuted);

      const fader = track.querySelector('.mixer-fader');
      if (fader) fader.value = state.volumes[i] * 100;

      const label = track.querySelector('.mixer-vol-label');
      if (label) label.textContent = Math.round(state.volumes[i] * 100) + '%';

      const muteBtn = track.querySelector('.mixer-mute');
      const soloBtn = track.querySelector('.mixer-solo');
      if (muteBtn) muteBtn.classList.toggle('mute-active', state.mutes[i]);
      if (soloBtn) soloBtn.classList.toggle('solo-active', state.solos[i]);
    });
  }

  // ── Playhead ──
  function updatePlayhead(step) {
    // Step indicators
    dom.indicators.querySelectorAll('.step-number').forEach((el, i) => {
      el.classList.toggle('active', i === step);
    });

    // Step cells
    dom.grid.querySelectorAll('.step-cell').forEach(cell => {
      cell.classList.remove('current-step', 'playing');
    });

    dom.grid.querySelectorAll(`.step-cell[data-step="${step}"]`).forEach(cell => {
      cell.classList.add('current-step');
      if (cell.classList.contains('active')) {
        cell.classList.add('playing');
      }
    });
  }

  function clearPlayhead() {
    dom.indicators.querySelectorAll('.step-number').forEach(el => {
      el.classList.remove('active');
    });
    dom.grid.querySelectorAll('.step-cell').forEach(cell => {
      cell.classList.remove('current-step', 'playing');
    });
  }

  // ── BPM Control ──
  function setBpm(val) {
    state.bpm = Math.max(40, Math.min(240, val));
    dom.bpmValue.value = state.bpm;
    dom.bpmSlider.value = state.bpm;
  }

  // ── Waveform Visualization ──
  function startVisualization() {
    const canvas = dom.masterCanvas;
    const ctx = canvas.getContext('2d');

    function resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * window.devicePixelRatio;
      canvas.height = rect.height * window.devicePixelRatio;
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    function draw() {
      animationId = requestAnimationFrame(draw);
      analyser.getByteTimeDomainData(dataArray);

      const w = canvas.width / window.devicePixelRatio;
      const h = canvas.height / window.devicePixelRatio;

      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-waveform-bg').trim();
      ctx.fillRect(0, 0, w, h);

      // Center line
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-border').trim();
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      // Waveform
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-waveform').trim();
      ctx.beginPath();

      const sliceWidth = w / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * h) / 2;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }

      ctx.lineTo(w, h / 2);
      ctx.stroke();

      // Glow effect
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-accent-glow').trim();
      ctx.lineWidth = 4;
      ctx.beginPath();
      x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * h) / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.stroke();
    }

    draw();
  }

  // ── Trim Waveform (Synthetic Preview) ──
  function drawTrimWaveform() {
    const canvas = dom.trimCanvas;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    const w = rect.width;
    const h = rect.height;
    const inst = INSTRUMENTS[state.selectedTrack];

    // Background
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-waveform-bg').trim();
    ctx.fillRect(0, 0, w, h);

    // Center line
    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-border').trim();
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Generate a synthetic waveform based on instrument type
    const barCount = 100;
    const barWidth = w / barCount;
    const waveformColor = getComputedStyle(document.documentElement).getPropertyValue('--color-waveform').trim();

    ctx.fillStyle = waveformColor;
    const seed = inst.freq;

    for (let i = 0; i < barCount; i++) {
      const t = i / barCount;
      // Exponential decay envelope with some randomness
      const envelope = Math.exp(-t * 4) * (0.5 + 0.5 * Math.sin(seed * t * 20));
      const amplitude = Math.abs(envelope) * (h * 0.4) * (0.6 + 0.4 * Math.sin(i * 0.7 + seed));
      const y = (h / 2) - amplitude;
      const barH = amplitude * 2;

      ctx.globalAlpha = 0.7;
      ctx.fillRect(i * barWidth + 1, y, barWidth - 2, barH);
    }
    ctx.globalAlpha = 1;
  }

  // ── Trim Handle Interaction ──
  let trimState = { startPct: 0.15, endPct: 0.80 };
  let dragging = null;

  function initTrimDrag() {
    const overlay = document.getElementById('trimOverlay');
    const startHandle = document.getElementById('trimStart');
    const endHandle = document.getElementById('trimEnd');
    const region = document.getElementById('trimRegion');

    function updateTrimUI() {
      const leftPct = trimState.startPct * 100;
      const rightPct = (1 - trimState.endPct) * 100;

      region.style.left = leftPct + '%';
      region.style.right = rightPct + '%';
      startHandle.style.left = `calc(${leftPct}% - 6px)`;
      endHandle.style.right = `calc(${rightPct}% - 6px)`;

      const duration = 0.5; // Simulated duration
      dom.trimStartTime.textContent = `Start: ${(trimState.startPct * duration).toFixed(2)}s`;
      dom.trimEndTime.textContent = `End: ${(trimState.endPct * duration).toFixed(2)}s`;
      dom.trimDuration.textContent = `Duration: ${((trimState.endPct - trimState.startPct) * duration).toFixed(2)}s`;
    }

    function onPointerDown(e, which) {
      e.preventDefault();
      dragging = which;
      document.addEventListener('pointermove', onPointerMove);
      document.addEventListener('pointerup', onPointerUp);
    }

    function onPointerMove(e) {
      if (!dragging) return;
      const rect = overlay.getBoundingClientRect();
      let pct = (e.clientX - rect.left) / rect.width;
      pct = Math.max(0, Math.min(1, pct));

      if (dragging === 'start') {
        trimState.startPct = Math.min(pct, trimState.endPct - 0.05);
      } else {
        trimState.endPct = Math.max(pct, trimState.startPct + 0.05);
      }
      updateTrimUI();
    }

    function onPointerUp() {
      dragging = null;
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
    }

    startHandle.addEventListener('pointerdown', (e) => onPointerDown(e, 'start'));
    endHandle.addEventListener('pointerdown', (e) => onPointerDown(e, 'end'));

    updateTrimUI();
  }

  // ── Tab Switching ──
  function initTabs() {
    $$('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        $$('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');

        $$('.tab-content').forEach(c => c.classList.remove('active'));
        const panel = document.getElementById('tab' + target.charAt(0).toUpperCase() + target.slice(1));
        if (panel) panel.classList.add('active');
      });
    });
  }

  // ── Recording (simulated for prototype) ──
  let recordingTimer = null;
  let recordingSeconds = 0;

  function startRecording() {
    if (!audioCtx) initAudio();
    state.recordingTrack = state.selectedTrack;
    dom.recordingTrackName.textContent = INSTRUMENTS[state.selectedTrack].name;
    dom.recordModal.classList.add('visible');
    dom.btnRecord.classList.add('recording');
    state.recording = true;
    recordingSeconds = 0;

    // Simulate recording time display
    recordingTimer = setInterval(() => {
      recordingSeconds += 0.1;
      dom.recordingTime.textContent = recordingSeconds.toFixed(1) + 's';

      // Draw simulated recording waveform
      drawRecordingWaveform();
    }, 100);
  }

  function stopRecording() {
    clearInterval(recordingTimer);
    state.recording = false;
    dom.recordModal.classList.remove('visible');
    dom.btnRecord.classList.remove('recording');

    // Redraw trim waveform with "new" recording
    drawTrimWaveform();
    showToast(`Recorded ${recordingSeconds.toFixed(1)}s for ${INSTRUMENTS[state.recordingTrack].name}`);
  }

  function drawRecordingWaveform() {
    const canvas = dom.recordingCanvas;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    const w = rect.width;
    const h = rect.height;

    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-background').trim();
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-record').trim();
    ctx.lineWidth = 1.5;
    ctx.beginPath();

    for (let x = 0; x < w; x++) {
      const t = x / w;
      const amplitude = (Math.sin(t * 30 + recordingSeconds * 10) * 0.3 +
                         Math.sin(t * 80 + recordingSeconds * 5) * 0.15 +
                         (Math.random() - 0.5) * 0.2) * h * 0.4;
      const y = h / 2 + amplitude;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // ── Export / Import ──
  function exportPattern() {
    const data = {
      version: '1.0',
      app: 'Classic Drum Machine',
      exportedAt: new Date().toISOString(),
      bpm: state.bpm,
      swing: state.swing,
      instruments: INSTRUMENTS.map(i => i.name),
      steps: state.steps,
      volumes: state.volumes,
      mutes: state.mutes,
      solos: state.solos
    };

    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drum-pattern-${state.bpm}bpm.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Pattern exported successfully');
  }

  function importPattern(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);

        if (!data.steps || !data.bpm) {
          throw new Error('Invalid pattern file');
        }

        state.bpm = data.bpm;
        state.swing = data.swing || 0;
        state.steps = data.steps;
        state.volumes = data.volumes || Array(INSTRUMENTS.length).fill(0.75);
        state.mutes = data.mutes || Array(INSTRUMENTS.length).fill(false);
        state.solos = data.solos || Array(INSTRUMENTS.length).fill(false);

        setBpm(state.bpm);
        dom.swingSlider.value = state.swing;
        dom.swingValue.textContent = state.swing + '%';

        buildGrid();
        buildMixer();
        updateTrackGains();
        showToast('Pattern imported successfully');
      } catch (err) {
        showToast('Error: Invalid pattern file');
      }
    };
    reader.readAsText(file);
  }

  // ── Toast Notification ──
  let toastTimeout;
  function showToast(msg) {
    dom.toast.textContent = msg;
    dom.toast.classList.add('visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      dom.toast.classList.remove('visible');
    }, 2500);
  }

  // ── Set up a default beat pattern ──
  function loadDefaultPattern() {
    // Classic 808-style beat
    state.steps[0] = [true,  false, false, false, true,  false, false, false]; // Kick
    state.steps[1] = [false, false, true,  false, false, false, true,  false]; // Snare
    state.steps[2] = [true,  true,  true,  true,  true,  true,  true,  true];  // Hi-Hat
    state.steps[3] = [false, false, false, true,  false, false, false, true];  // Clap
    state.steps[4] = [false, true,  false, false, false, true,  false, false]; // Tom
    state.steps[5] = [false, false, false, false, false, false, false, false]; // Rim
    state.steps[6] = [false, false, false, false, true,  false, false, false]; // Cowbell
    state.steps[7] = [false, false, true,  false, false, false, true,  false]; // Perc
  }

  // ── Event Bindings ──
  function bindEvents() {
    // Audio init on first interaction
    dom.audioStatus.addEventListener('click', initAudio);
    document.addEventListener('click', () => { if (!audioCtx) initAudio(); }, { once: true });

    // Transport
    dom.btnPlay.addEventListener('click', () => {
      if (state.playing) stopPlayback();
      else startPlayback();
    });
    dom.btnStop.addEventListener('click', stopPlayback);

    // BPM
    dom.bpmUp.addEventListener('click', () => setBpm(state.bpm + 1));
    dom.bpmDown.addEventListener('click', () => setBpm(state.bpm - 1));
    dom.bpmValue.addEventListener('change', (e) => setBpm(parseInt(e.target.value) || 120));
    dom.bpmSlider.addEventListener('input', (e) => setBpm(parseInt(e.target.value)));

    // Swing
    dom.swingSlider.addEventListener('input', (e) => {
      state.swing = parseInt(e.target.value);
      dom.swingValue.textContent = state.swing + '%';
    });

    // Recording
    dom.btnRecord.addEventListener('click', startRecording);
    dom.btnStopRecord.addEventListener('click', stopRecording);
    dom.recordModalClose.addEventListener('click', stopRecording);

    // Preview
    dom.btnPreview.addEventListener('click', () => {
      if (!audioCtx) initAudio();
      triggerDrum(state.selectedTrack, audioCtx.currentTime);
    });

    // Apply trim
    dom.btnApplyTrim.addEventListener('click', () => {
      showToast(`Trim applied to ${INSTRUMENTS[state.selectedTrack].name}`);
    });

    // Mixer reset
    dom.btnResetMix.addEventListener('click', () => {
      state.volumes.fill(0.75);
      state.mutes.fill(false);
      state.solos.fill(false);
      updateTrackGains();
      buildMixer();
      updateGridVisuals();
      showToast('Mix reset to defaults');
    });

    // Export/Import
    dom.btnExport.addEventListener('click', exportPattern);
    dom.fileImport.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        importPattern(e.target.files[0]);
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      switch (e.code) {
        case 'Space':
          e.preventDefault();
          if (state.playing) stopPlayback();
          else startPlayback();
          break;
        case 'Escape':
          if (state.playing) stopPlayback();
          if (state.recording) stopRecording();
          break;
        case 'ArrowUp':
          e.preventDefault();
          selectTrack(Math.max(0, state.selectedTrack - 1));
          break;
        case 'ArrowDown':
          e.preventDefault();
          selectTrack(Math.min(INSTRUMENTS.length - 1, state.selectedTrack + 1));
          break;
      }
    });
  }

  // ── Initialize ──
  function init() {
    loadDefaultPattern();
    buildGrid();
    buildMixer();
    initTabs();
    initTrimDrag();
    bindEvents();
    drawTrimWaveform();
  }

  // Boot
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
