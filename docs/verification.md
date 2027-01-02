# v2.0.5 verification

Run `npm run check`, `npm run test:desktop`, and `npm run test:osc-desktop` before release. A reference CI workflow is stored in `docs/ci/verify-workflow.yml`; enabling it requires GitHub workflow authorization. `npm run dist:linux` builds the same four x86_64 formats locally. All four formats built on Fedora 45.

`npm run test:stress` runs a 60-second desktop test with local QLab and X32 protocol simulators, a 1,000-cue workspace, simultaneous X32 fades, OSC sends, and frequent cue-list and workspace interactions. Set `SHOW_BRIDGE_STRESS_SECONDS=14400` for a four-hour rehearsal-length simulator pass. The 60-second run completed 24 iterations and sent 4,287 OSC messages with no renderer errors; peak Electron main-process RSS was 193 MiB. The test checks native state limits of 50 log entries, 500 QLab running cues, and eight concurrent fixture fades. Timed test entries are limited to 100.

Show Bridge has no local audio playback. QLab owns audio decoding, scheduling, preload, and device recovery. Web Audio scheduling, local audio preload, and PipeWire device handling therefore do not apply to this app. Show Bridge sends OSC commands and reports QLab's replies without treating UDP transmission as proof of playback. Test those audio behaviors in QLab on the performance machine.

The QLab TCP connection reconnects after a dropped socket. X32 heartbeat loss marks the connection stale and cancels active fades; new cue sends require a healthy connection. Automated tests cover reconnection, independent fades, cancellation, keyboard GO, import validation, show mode, panel resizing, and the compact Active cues interface. Tests use local protocol simulators. A multi-hour Fedora/PipeWire run with a real QLab workspace and X32 is still required before issue #9 can be considered field verified. During that rehearsal, disconnect and reconnect the X32 network link, interrupt QLab, and check resulting device state before resuming cues.
Electron background throttling is disabled for the show window, and show mode prevents display sleep.

Issues #12–15: multi-selection deletion and undo, editable top-bar title locked in Show mode, unified cue/action selection, and up to 64 unique X32 fader actions per cue. Fader actions preserve order in saved shows and start concurrently. Failures identify their address and cancel remaining ramps; already-sent mixer levels are not rolled back. Issue #9 remains open for hardware qualification; v2.0.5 is published at the user’s request without claiming that qualification.

Ctrl+Delete is handled by both the Electron native input bridge and a capture listener, with duplicate-event suppression. Packaged desktop checks cover deletion, undo, and the native fallback. Super+Delete does not delete cues.
