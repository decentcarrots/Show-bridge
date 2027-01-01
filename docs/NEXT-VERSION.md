# User specification — next Show Bridge version

This is the requested target, not a description of shipped features.

- Match QLab's desktop workspace closely: dense cue table, compact GO and standby information, and a compact Active cues sidebar on the right.
- GO starts the selected cue and advances without stopping already-running cues.
- Finished cues remain available to select and run again.
- Show mode hides editing/navigation/configuration chrome, leaving show information, GO, and running cues on the left.
- Follow QLab: GO does not stop other running cues. Escape sends panic; a second panic during the fade hard-stops. Replace the old local hold toggle. Respect QLab second-trigger settings for already-running cues; completed cues can be started again.
- Add settings for separate QLab and Behringer X32 OSC endpoints, including host, ports, and applicable workspace/authentication settings.
- Provide easy cue creation and per-cue configuration for each target.
- X32: graphical channel/bus/DCA/master faders, target levels and timed fades, plus appropriate mute/pan/send and other supported OSC controls.
- QLab: command presets and an advanced typed OSC editor for the wider OSC dictionary. Support workspace/cue targeting, replies/errors and truthful connection state.
- Distinguish transmitted commands from device-confirmed state. Do not claim a remote cue is playing from UDP transmission alone.
- Do not transmit to live equipment automatically on launch, import, settings edits, or preview.
- Confirmed: NO local audio playback. All sound playback is handled by QLab; Show Bridge sends OSC commands and displays remote state.
- Preserve existing show files via explicit migration and keep saved cues intact.
- Test with local OSC fixtures before hardware testing; never claim hardware validation without real devices.

References:

- https://qlab.app/docs/v5/fundamentals/workspace/
- https://qlab.app/docs/v5/scripting/osc-dictionary-v5/
- https://qlab.app/docs/v5/networking/using-osc/
- https://www.z80ne.com/behringer/docs/X32-OSC%20v.4.0.pdf

Implementation status (v2.0): QLab-style dense workspace, right Active cues sidebar, minimal show mode, replay, QLab-style panic, configurable QLab TCP/UDP and X32 UDP endpoints, QLab presets, X32 fader/fade GUI, and an advanced scalar OSC editor implemented. Active QLab cues and timing use remote replies; local X32 ramps are shown separately. Tested with local protocol simulators, not real hardware. No local audio playback. The advanced editor extends command coverage; there is not a dedicated graphical panel for every parameter in either device's OSC dictionary.
