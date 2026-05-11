---
name: guru-1777569345794-j2x5lc
description: Patterns for Web Audio API setup, AnalyserNode-driven visualization, and MediaRecorder canvas recording with latency/buffering guidance for real-time music visualizers.
version: "1.0.0-guru"
---

## Core Principles

### 1. Single AudioContext — Reuse It
Never create more than one `AudioContext` per document. Each instantiation spins up a high-priority OS audio thread. Store as a module-level singleton.

```js
const audioCtx = new AudioContext({ latencyHint: 'interactive' });
```

**latencyHint values:**
- `'interactive'` — ~20–50ms, highest CPU, best for visualizers
- `'balanced'` — ~50–100ms (browser default)
- `'playback'` — lowest CPU, highest latency — avoid for visualizers
- numeric (e.g. `0.02`) — hint in seconds; browser may round up

### 2. Always Resume on User Gesture
All modern browsers start AudioContext in `'suspended'` state due to autoplay policies.

```js
async function ensureRunning(ctx) {
  if (ctx.state === 'suspended') await ctx.resume();
}
// Call inside a click/keydown handler — not on load
btn.addEventListener('click', () => ensureRunning(audioCtx));
```

### 3. AnalyserNode for Per-Frame Data

```js
const analyser = audioCtx.createAnalyser();
analyser.fftSize = 2048;               // power of 2, range 32–32768
analyser.smoothingTimeConstant = 0.8; // 0=no smoothing, 1=max
analyser.minDecibels = -90;
analyser.maxDecibels = -10;

const source = audioCtx.createMediaStreamSource(micStream);
source.connect(analyser);
analyser.connect(audioCtx.destination); // omit if not playing back

// Allocate once, reuse every frame
const freqData = new Uint8Array(analyser.frequencyBinCount); // fftSize / 2
const timeData = new Uint8Array(analyser.frequencyBinCount);

function tick() {
  analyser.getByteFrequencyData(freqData);  // magnitude spectrum
  analyser.getByteTimeDomainData(timeData); // waveform
  // use freqData/timeData to drive 3D mesh deformation
  requestAnimationFrame(tick);
}
```

**fftSize tradeoffs:** Larger = more frequency bins + more CPU. `1024–2048` is the sweet spot for 60fps. Frequency resolution = `sampleRate / fftSize` (e.g. 48000/2048 ≈ 23 Hz/bin).

## MediaRecorder Integration

### Canvas + Audio → Recorded File

```js
// 1. Capture canvas at target fps
const canvasStream = canvas.captureStream(60);

// 2. Merge audio track into canvas stream
const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
canvasStream.addTrack(micStream.getAudioTracks()[0]);

// 3. Select best supported codec
function getBestMimeType() {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find(t => MediaRecorder.isTypeSupported(t)) ?? '';
}

const mimeType = getBestMimeType();
const recorder = new MediaRecorder(canvasStream, {
  mimeType,
  videoBitsPerSecond: 5_000_000,
  audioBitsPerSecond: 128_000,
});

// 4. Collect chunks
const chunks = [];
recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
recorder.onstop = () => {
  const blob = new Blob(chunks, { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'recording.webm'; a.click();
};

// 5. Start with timeslice
recorder.start(500); // ms — see tradeoffs below
```

### timeslice Tradeoffs

| timeslice | Latency | Memory | Recommended for |
|-----------|---------|--------|-----------------|
| omitted | High (all at stop) | High | Avoid for long recordings |
| 100–250ms | Low | Low | Live streaming / preview |
| **500–1000ms** | **Medium** | **Low** | **Visualizer recording ✓** |
| 2000ms+ | High | Medium | Long recordings, minimal overhead |

Use `500ms` as default. Values under 250ms increase CPU pressure and can cause render-loop frame drops.

## Latency & Buffering Tradeoffs

### Pipeline Latency
- Web Audio minimum: **128 frames ≈ 2.66ms at 48kHz** (spec hard floor)
- Actual output latency: check `audioCtx.outputLatency` + `audioCtx.baseLatency` at runtime
- Use `audioCtx.currentTime` (not `Date.now()`) for all A/V timing — it's a monotonic high-res clock tied to the audio clock

### AudioWorklet vs ScriptProcessorNode
- `ScriptProcessorNode` is **deprecated** — never use it
- For custom DSP: use `AudioWorkletNode` (runs on dedicated audio thread, no main-thread jank)

```js
await audioCtx.audioWorklet.addModule('/worklet/processor.js');
const node = new AudioWorkletNode(audioCtx, 'visualizer-processor');
source.connect(node).connect(audioCtx.destination);
```

### A/V Sync
- `canvas.captureStream()` timestamps frames with wall-clock time
- AnalyserNode snapshots are typically 1–2 animation frames behind due to audio thread scheduling
- Drive your render loop primarily from `audioCtx.currentTime`, cross-referencing `performance.now()` for `requestAnimationFrame` alignment

## Common Pitfalls

1. **Multiple AudioContexts** — each costs an OS audio thread. Always reuse one.
2. **Forgetting `resume()`** — AudioContext starts suspended in all modern browsers.
3. **Stale AnalyserNode data** — call `getByteFrequencyData()` every RAF frame; data does not auto-update.
4. **`recorder.start()` without timeslice** — `ondataavailable` won't fire until `stop()`, causing unbounded memory growth.
5. **`canvas.captureStream(0)`** — means frames only captured on explicit `canvas.captureStream().requestFrame()` calls; pass actual fps.
6. **Not closing AudioContext** — call `audioCtx.close()` on unmount to release the audio thread.
7. **Codec mismatch** — `video/webm` works in Chrome/Edge/Firefox; Safari needs `video/mp4`. Always feature-detect.

## Output Standards

- Singleton AudioContext exposed as a module export
- `fftSize: 2048`, `smoothingTimeConstant: 0.8` as configurable defaults
- `canvas.captureStream(fps)` where fps matches render loop target
- Default `timeslice: 500`; make configurable via options object
- Codec selection always via `isTypeSupported()` with priority fallback list
- Cleanup sequence: `recorder.stop()` → `stream.getTracks().forEach(t => t.stop())` → `audioCtx.close()`

## Examples

### Wiring microphone audio to AnalyserNode for per-frame 3D mesh deformation
**User:** How do I feed live mic frequency data into my Three.js mesh every animation frame?
**Assistant:** Create one AudioContext with `latencyHint: 'interactive'`, resume it on first user gesture, create an AnalyserNode (fftSize 2048, smoothingTimeConstant 0.8), connect `createMediaStreamSource(micStream) → analyser`. Allocate a `Uint8Array(analyser.frequencyBinCount)` once. In your rAF loop call `analyser.getByteFrequencyData(dataArray)` then map array values (0–255) to vertex displacements — e.g. `mesh.geometry.attributes.position.array[i] = dataArray[i] / 255 * maxDisplacement`. Call `attributes.position.needsUpdate = true` each frame. Do NOT reallocate the array inside the loop.

### Recording the canvas + audio to a downloadable WebM file
**User:** How do I let users download a recording of the visualizer with the music?
**Assistant:** Use `canvas.captureStream(60)` to get a MediaStream from your canvas, then `addTrack(micStream.getAudioTracks()[0])` to merge audio. Instantiate MediaRecorder with the best supported mimeType (check via `MediaRecorder.isTypeSupported()` priority list: vp9+opus → vp8+opus → webm → mp4). Call `recorder.start(500)` — the 500ms timeslice keeps memory bounded. Collect chunks in `ondataavailable`. On `onstop`, create a Blob and trigger a download link. videoBitsPerSecond of 5Mbps is a safe default for 1080p visualizer content.

### Diagnosing audio/video drift in recorded output
**User:** My recorded .webm has the waveform slightly out of sync with the visuals. How do I fix it?
**Assistant:** This is typically caused by driving your render loop with `performance.now()` (wall clock) while audio runs on its own clock. Fix: read `audioCtx.currentTime` each frame and use it as your primary time reference for mesh animation. `audioCtx.currentTime` advances at the audio sample rate and is immune to frame drops. Also confirm `audioCtx.outputLatency` — if it's large (>50ms), apply that as an offset when timestamping render state. For recorded output, the MediaRecorder timestamps canvas frames with wall-clock time, so keeping your visual state driven by `audioCtx.currentTime` ensures audio and video stay aligned in the encoded stream.
