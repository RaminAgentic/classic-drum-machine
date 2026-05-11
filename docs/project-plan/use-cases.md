# Use Cases

6 use cases defined

## Program an 8-Step Beat Pattern [high]
A user opens the drum machine in their browser and programs a rhythmic beat by toggling step buttons across up to 8 instrument rows on the 8-step sequencer grid. Each activated step lights up in the warm wooden cigar lounge aesthetic, giving immediate visual feedback. The user hits play and hears the pattern loop continuously in real time using the Web Audio API — no downloads, plugins, or DAW required. This is the foundational workflow the entire application is built around.

**Acceptance Criteria:**
- The sequencer grid displays 8 rows (instruments) × 8 step columns that can each be toggled on/off with a single click
- Active steps are visually distinguished (lit/highlighted) within the wooden cigar lounge theme
- Pressing Play starts continuous looping playback of the programmed pattern with correct timing
- Pressing Stop halts playback and optionally resets the playhead to step 1
- The pattern plays back accurately in the browser using the Web Audio API without any external software

## Record and Trim a Custom Instrument Sample [high]
A beat maker wants to replace a default drum sound with their own recorded audio — a custom snare hit, a finger snap, or a found sound. They click the record button for a specific instrument track, speak or perform into their microphone, and the browser captures the audio. After recording, a trim interface backed by waveform visualization lets them crop the start and end points to isolate the exact sound they want before assigning it to that instrument slot. This workflow showcases the Web Audio API's recording capabilities and gives the tool a unique creative edge.

**Acceptance Criteria:**
- Each instrument row has a dedicated record button that requests microphone permission and captures audio via the Web Audio API / MediaRecorder
- A waveform visualization of the recorded audio is rendered immediately after capture
- Trim handles allow the user to drag the start and end points on the waveform to define the usable region
- The trimmed sample is assigned to that instrument and plays back correctly when its steps are triggered in the sequencer
- Recording and trimming work entirely in-browser with no file uploads or server calls required

## Mix Instruments with Volume, Mute, and Solo Controls [high]
A producer is refining a beat and needs to balance the relative levels of kick, snare, hi-hat, and other instruments to create a polished mix. Each instrument row provides a volume knob or fader, a mute button to silence it without removing its pattern, and a solo button to isolate it for focused listening. These controls update in real time during playback through the Web Audio API's gain nodes, enabling a live mixing workflow. This is essential for any serious beat-making session and allows users to audition individual layers within the full arrangement.

**Acceptance Criteria:**
- Each instrument row displays a volume control (knob or fader) that adjusts that track's gain in real time while the sequencer is playing
- A Mute button per row silences the instrument without clearing its step pattern; the button has a clear toggled-on visual state
- A Solo button per row mutes all other instruments so only the soloed track is audible; multiple simultaneous solos are supported
- Volume, mute, and solo state changes take effect immediately (within one audio processing block) with no audible glitching
- Mute/solo state is visually reflected in the cigar lounge UI (e.g., dimmed rows for muted tracks)

## Visualize Instrument Waveforms During Playback [medium]
A web audio enthusiast or creative coder wants to see as well as hear the drum machine in action — waveform displays bring the audio to life visually and reinforce the cigar lounge aesthetic with organic, oscilloscope-style animations. Each instrument slot or a master output section renders a live waveform or the sample's static waveform, helping users understand the shape and energy of each sound. This feature also serves as educational feedback for music educators showing students the physical form of different drum sounds. The visualization is powered by the Web Audio API's AnalyserNode.

**Acceptance Criteria:**
- At least one waveform visualization (per-instrument or master) is rendered using Web Audio API AnalyserNode data
- The waveform updates in real time during playback and accurately reflects the audio signal
- Static waveform previews of loaded or recorded samples are displayed in each instrument's trim/detail view
- Visualizations are styled consistently with the wooden cigar lounge theme (warm colors, appropriate line weights)
- Waveform rendering does not cause perceptible performance degradation or audio dropouts on a modern desktop browser

## Adjust Tempo (BPM) for a Beat [high]
A hobbyist musician wants to slow down a pattern to a laid-back groove or speed it up to an energetic tempo — tempo control is fundamental to any drum machine. The user adjusts a BPM control (knob, slider, or number input) and the sequencer immediately begins playing back at the new rate without stopping or losing the current pattern. The tempo range should cover typical music production needs (e.g., 40–240 BPM), with a clearly labeled display showing the current value. This keeps the experience intuitive for beginners while satisfying the precision needs of producers.

**Acceptance Criteria:**
- A BPM control is visible on the main interface and supports a range of at least 40–240 BPM
- Adjusting the BPM while the sequencer is playing takes effect within the current or next beat cycle without stopping playback
- The current BPM value is numerically displayed and updates live as the control is moved
- The sequencer's step timing is derived from the BPM value using the Web Audio API clock for sample-accurate scheduling
- BPM control is styled to match the wooden cigar lounge theme

## Save and Load a Beat Pattern [medium]
A beat maker has crafted a pattern they want to keep and return to later, or share with a collaborator. The application allows the user to export the current pattern (step grid state, instrument assignments, volume levels, BPM) as a JSON or encoded file that can be saved locally. They can later import that file to restore the full session instantly in any browser, requiring no account or server. This enables iterative beat-making across sessions and fulfills the business goal of a zero-install, fully browser-based experience with real persistence.

**Acceptance Criteria:**
- A Save/Export button serializes the current sequencer state (step patterns for all 8 instruments, BPM, volume levels, mute/solo state) to a downloadable JSON file
- A Load/Import button accepts a previously exported JSON file and restores the full session state including all step patterns and settings
- Imported patterns begin playing correctly immediately after load without requiring manual reconfiguration
- Save and load operations work entirely client-side using browser file APIs with no server or account required
- If a loaded file is invalid or malformed, the user receives a clear error message and the current session is preserved
