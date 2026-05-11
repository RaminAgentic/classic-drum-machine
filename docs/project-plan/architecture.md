# Architecture

3 options evaluated, selected: Option A: Vanilla JS Single-Bundle (Zero-Dependency)

## Option A: Vanilla JS Single-Bundle (Zero-Dependency) (SELECTED)
A pure HTML5/CSS3/ES6+ application with no framework, no build toolchain, and no npm dependencies. The entire app ships as a single HTML file (or a minimal 3-file bundle of index.html + style.css + app.js) that can be opened directly in a browser with no server. Architecture layers: (1) UI Layer — hand-authored semantic HTML for the 8×8 grid, transport controls, and per-track panels; CSS custom properties and CSS Grid for the wooden cigar lounge theme; (2) Audio Engine — a single AudioContext instance created on first user gesture, with a dedicated GainNode per instrument track feeding into a master AnalyserNode → destination chain; the look-ahead scheduler runs as a setInterval wrapper that reads AudioContext.currentTime and pre-queues BufferSourceNode events 100 ms into the future; (3) Recording Layer — getUserMedia → MediaRecorder → ArrayBuffer → decodeAudioData pipeline, all in-memory; (4) Visualization Layer — two Canvas 2D contexts, one for the static trim waveform and one for the live AnalyserNode oscilloscope, both driven by requestAnimationFrame; (5) State Layer — a plain JS module exporting a single mutable state object (bpm, steps[][], volumes[], mutes[], solos[], buffers[]) with explicit render() calls; (6) I/O Layer — JSON.stringify/parse + URL.createObjectURL for export, FileReader for import. Hosting: any static file host (GitHub Pages, Netlify, even a local file:// URL).

**Pros:**
- Zero dependencies means zero supply-chain risk and no node_modules bloat
- Loads instantly with no build step — open the file and it works
- Direct, unmediated access to Web Audio API with no abstraction overhead
- Easiest possible deployment — single file drop on any static host
- Perfectly matches the zero-install business goal end-to-end
- No framework version drift or breaking-change upgrades to manage

**Cons:**
- No component abstraction — the 8 instrument rows require either copy-paste HTML or DOM templating by hand
- Global mutable state object can become hard to reason about as features expand
- No hot-module reload or developer tooling; full page refresh on every code change
- CSS theming is powerful but verbose without a preprocessor
- Waveform trim UI with draggable handles requires careful pointer-event math from scratch

## Option B: React + Vite SPA with Custom Audio Hooks
A modern component-driven SPA built with React 18 + Vite, using custom hooks to encapsulate all Web Audio API concerns. Architecture layers: (1) UI Layer — React functional components for each major surface: <SequencerGrid>, <InstrumentRow>, <StepButton>, <TransportBar>, <BpmKnob>, <WaveformCanvas>, <TrimEditor>; CSS Modules with CSS custom properties for the wooden cigar lounge design system; (2) Audio Engine — a useAudioEngine() custom hook that owns the AudioContext ref, creates GainNodes and the AnalyserNode on mount, exposes play/stop/setBpm/trigger/setVolume/toggleMute/toggleSolo actions; React refs hold all audio graph nodes so they never cause re-renders; (3) Scheduler — a Web Worker running the look-ahead scheduling loop, communicating with the main thread via postMessage to keep the scheduling loop off the React render cycle entirely; (4) Recording — useRecorder(trackIndex) hook managing getUserMedia, MediaRecorder, and decodeAudioData lifecycle per track; (5) Visualization — useAnimationFrame() hook driving Canvas 2D draws for both the AnalyserNode oscilloscope and trim waveform; (6) State — Zustand store for all sequencer state (steps, bpm, volumes, mutes, solos, recordingIndex) enabling fine-grained subscriptions so only changed rows re-render; (7) I/O — utility functions for JSON export/import called from a toolbar component. Build output is a static dist/ folder deployable to GitHub Pages, Netlify, Vercel, or Cloudflare Pages.

**Pros:**
- React component model makes the 8-row grid a natural loop over an array — zero copy-paste HTML
- Zustand gives predictable, subscribable state with zero boilerplate compared to Redux
- Web Worker scheduler fully isolates timing logic from React renders, preventing jank
- Vite HMR makes UI iteration fast — change CSS or JSX and see results in under 100 ms
- Custom hooks cleanly separate audio concerns from UI concerns and are independently testable
- Large ecosystem: existing canvas charting libs (e.g., wavesurfer.js) can accelerate waveform UI

**Cons:**
- Requires Node.js + npm and a build step to produce the deployable bundle
- React + Zustand + Vite adds ~50–80 KB gzipped baseline vs. 0 KB for vanilla
- Audio nodes must be kept in refs — mixing them with React state causes subtle bugs that require discipline to avoid
- Web Worker message-passing for the scheduler adds a small coordination layer to design and debug
- More files, more concepts, and a steeper ramp for contributors unfamiliar with the React ecosystem

## Option C: Svelte 5 + Vite SPA (Compiler-First, Minimal Runtime)
A Svelte 5 single-page application built with Vite, leveraging Svelte's compiler to eliminate the virtual DOM and produce the smallest possible JavaScript runtime. Architecture layers: (1) UI Layer — Svelte components (<SequencerGrid>, <InstrumentRow>, <TransportBar>, etc.) with scoped CSS per component; Svelte's built-in $state rune and two-way bindings make knob/fader interactions trivial; the wooden theme is handled via global CSS custom properties imported once; (2) Audio Engine — a plain JS audio.js module (not a Svelte component) that creates and manages the AudioContext, GainNode per track, master AnalyserNode, and the look-ahead scheduler; exported as a singleton to avoid multiple context creation; imported by the root +page.svelte on mount; (3) Scheduler — runs directly in the module using the AudioContext clock with a 100 ms lookahead, no Web Worker required at this complexity level (can be added later); (4) Recording — a recorder.js module per-track wrapping getUserMedia and MediaRecorder, called from component event handlers; (5) Visualization — Svelte action (use:waveformDraw) binds Canvas 2D lifecycle to DOM element mount/destroy, and a requestAnimationFrame loop feeds AnalyserNode data for the live oscilloscope; (6) State — Svelte 5 $state runes in a shared store file (stores.svelte.js) replace a third-party state library entirely; (7) I/O — utility functions in io.js for JSON export/import. Build output: a static dist/ folder, smallest of the three options (~20–30 KB gzipped for the framework runtime).

**Pros:**
- Smallest runtime bundle of all three options — Svelte compiles away the framework at build time
- No virtual DOM diffing overhead means the sequencer grid re-renders with pure surgical DOM updates
- Svelte's scoped CSS per component makes the wooden theme easy to maintain without naming collisions
- Built-in reactivity with $state runes removes the need for a third-party state library
- Svelte actions (use:) are an elegant pattern for Canvas lifecycle binding to waveform elements
- Still requires a build step but produces the leanest possible deployable for a fast first load

**Cons:**
- Svelte 5 runes API is new (2024) — fewer Stack Overflow answers and community examples than React
- Smaller ecosystem than React means fewer pre-built audio UI components to lean on
- Team members familiar with React will face a learning curve with Svelte's different reactivity model
- Less tooling maturity: React DevTools are more powerful than Svelte's inspector for debugging complex audio state
- Svelte's compile-time magic can make debugging unexpected reactivity behavior more opaque than explicit hooks
