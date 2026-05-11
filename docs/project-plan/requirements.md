# Requirements

17 requirements (17 functional, 0 non-functional)

## Functional
### 8×8 Sequencer Grid Interface [high]
The application must render a sequencer grid of exactly 8 instrument rows by 8 step columns, where each cell is individually toggleable. Each row must be labeled with its corresponding instrument name, and the layout must remain consistent across desktop viewport widths. The grid is the primary interaction surface of the drum machine and must be immediately visible and usable on load without any onboarding flow.

### Step Toggle with Visual Active State [high]
Each step cell in the sequencer grid must toggle between active and inactive states on a single click or tap, with no hold or drag required. Active cells must be rendered with a visually distinct lit/highlighted appearance that fits the wooden cigar lounge aesthetic — for example, warm amber or glowing wood tones — while inactive cells use a muted, unlit style. The visual state change must be instantaneous with no perceptible delay after user interaction.

### Play/Stop Transport Controls [high]
A Play button must start continuous looping playback of the currently programmed 8-step pattern, advancing a visible playhead indicator across the step columns in sync with the audio. A Stop button must halt playback and reset the playhead to step 1. Transport state (playing vs. stopped) must be clearly reflected in button appearance, and the controls must remain accessible without scrolling on the main UI layout.

### BPM Tempo Control (40–240 Range) [high]
A dedicated BPM control — implemented as a knob, slider, or number input — must be present on the main interface and support a tempo range of at least 40 to 240 BPM. The current BPM value must be displayed numerically and update in real time as the control is manipulated. Changing the BPM while the sequencer is playing must take effect within the current or next beat cycle without stopping or restarting playback, ensuring uninterrupted live performance. The control must be styled to match the wooden cigar lounge theme.

### Sample-Accurate Step Scheduling via Web Audio API Clock [high]
All sequencer step timing must be derived from the Web Audio API's AudioContext clock (currentTime) rather than JavaScript's setTimeout or setInterval, ensuring sample-accurate scheduling that is immune to main-thread jitter. The scheduler must look ahead and pre-queue audio events into the future buffer to maintain timing stability even under moderate CPU load. Step duration must be calculated dynamically from the current BPM so that tempo changes take effect at the correct musical boundary without discontinuities.

### Per-Instrument Microphone Recording [high]
Each of the 8 instrument rows must include a dedicated Record button that, when clicked, requests microphone permission via the browser's getUserMedia API and begins capturing audio through the MediaRecorder interface. Recording must continue until the user clicks a Stop Recording button, at which point the captured audio is stored in memory as a buffer associated with that specific instrument slot. The workflow must operate entirely in the browser with no server calls, and a clear microphone-active indicator must be shown during capture.

### Post-Recording Waveform Trim Interface [high]
Immediately after a recording is captured for an instrument, a waveform visualization of the full recorded audio must be rendered, showing amplitude over time. Two draggable trim handles — one for the start point and one for the end point — must allow the user to define the usable region of the recording by scrubbing along the waveform. The trimmed region must be highlighted visually, and only audio within the selected range must be assigned to the instrument slot for playback during sequencer steps.

### Per-Instrument Volume Control via Gain Node [high]
Each instrument row must include an independent volume control (knob or fader) that adjusts the output level of that track in real time by modifying the gain value of a dedicated Web Audio API GainNode in the signal chain. Volume adjustments must take effect within one audio processing block (≤ ~5.8 ms at 512-sample buffer) with no audible pops, clicks, or glitching. The control must cover a practical range from silence (0) to unity gain (1.0) with a visual indicator of the current level.

### Per-Instrument Mute Toggle [high]
Each instrument row must include a Mute button that silences that track during playback without clearing or altering its step pattern. When muted, the instrument's gain node must be set to zero, and the row must be visually dimmed or marked to reflect the muted state within the cigar lounge UI styling. Mute state must persist across playback start/stop cycles and must be serializable to the session save file. Unmuting must restore the track to its previous volume level instantly.

### Per-Instrument Solo Toggle with Multi-Solo Support [high]
Each instrument row must include a Solo button that, when activated, mutes all other non-soloed instrument tracks so only the soloed track(s) are audible during playback. Activating solo on a second instrument while another is already soloed must result in both tracks being audible simultaneously, enabling multi-solo workflows for comparing layers. Solo state must be visually indicated on the activated row and the dimmed state of all other rows must update instantly to reflect which tracks are silenced.

### Live Waveform Visualization via AnalyserNode [medium]
At least one waveform or oscilloscope-style visualization must be rendered in real time during playback using data from a Web Audio API AnalyserNode connected to the master output or individual instrument buses. The visualization must update continuously at a target of 60 fps during active playback using requestAnimationFrame and accurately reflect the live audio signal's amplitude shape. The rendering style — line weight, color palette, background — must align with the warm wooden cigar lounge aesthetic of the overall UI.

### Beat Pattern Export to Downloadable JSON [medium]
A Save/Export function must serialize the complete current session state — including the step on/off state for all 8 instrument rows, current BPM, per-instrument volume levels, and mute/solo states — into a structured JSON object and trigger a browser file download. The exported file must be human-readable and self-contained so that it can be shared or archived without any proprietary tooling. Custom recorded and trimmed samples must either be embedded (e.g., as base64 audio) or gracefully noted as not exportable with a user-facing message.

### Beat Pattern Import from JSON File [medium]
A Load/Import function must accept a JSON file previously exported by the drum machine and restore the full session state — step patterns, BPM, volume, mute/solo — without requiring any manual reconfiguration. The import must work entirely client-side using the browser's File API (FileReader), with no server upload. If the loaded file is malformed, missing required fields, or contains out-of-range values, the application must display a clear, user-readable error message and leave the current session state intact and unmodified.

### Wooden Cigar Lounge Visual Theme [medium]
The entire UI must adhere to a cohesive wooden cigar lounge aesthetic, characterized by warm brown wood-grain textures or gradients, brass or amber accent colors for interactive highlights, dark background tones, and typography that evokes a vintage or artisanal character. All interactive components — step buttons, knobs, faders, transport controls — must be styled consistently within this theme rather than relying on default browser styles or generic design systems. The aesthetic must enhance rather than impede usability, maintaining sufficient contrast ratios for all actionable elements.

### Fully Client-Side, Zero-Install Operation [high]
The entire drum machine application must run entirely within the browser with no server-side audio processing, no account creation, no plugin installation, and no file uploads to external services. All audio synthesis, recording, mixing, waveform analysis, and file I/O must be handled using standard browser APIs (Web Audio API, MediaRecorder, File API). The application must be deliverable as a static bundle that functions correctly when opened directly in a modern desktop browser, fulfilling the core business goal of zero-install beat creation.

### Visualization Performance — No Audio Dropout [medium]
All waveform visualizations — both live AnalyserNode-driven animations and static sample previews — must render without causing audible dropouts, stuttering, or timing drift in the audio output on a modern desktop browser (Chrome, Firefox, or Safari released within the past two years). Canvas or SVG rendering must be decoupled from the audio scheduling thread, using requestAnimationFrame exclusively for visual updates so that rendering jank cannot block or delay audio callbacks. If the frame rate drops below 30 fps, the visualization may reduce update frequency rather than risk impacting audio stability.

### Static Sample Waveform Preview in Trim View [medium]
When a user opens an instrument's trim or detail view — whether for a newly recorded sample or a pre-loaded default sound — a static waveform rendering of the full audio buffer must be displayed, drawn to a canvas element using the decoded PCM sample data. This preview must accurately represent the amplitude envelope of the sound so users can make informed decisions about trim point placement. The waveform must re-render automatically when a new recording replaces the previous sample for that instrument slot.
