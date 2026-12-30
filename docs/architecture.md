# Architecture

The React renderer owns the cue list and versioned local autosave. `src/lib/show.ts` validates portable shows; `src/lib/control.ts` validates optional action records and implements the X32 fader/dB conversion. Confirmed edits persist synchronously. Corrupt stored shows are preserved and saving pauses until an explicit replacement.

The Electron main process owns network connections and ramps. Its narrowly scoped IPC methods validate the requesting WebContents and exact bundled file URL. The renderer remains sandboxed, isolated, without Node integration, and unable to navigate or fetch remote web content. Native dialogs select export destinations; exports use temporary sibling files and rename.

`electron/osc.cjs` encodes/decodes aligned OSC messages with int32, float32, string and boolean arguments. `osc-transport.cjs` supports UDP and QLab's double-END SLIP TCP framing. UDP replies are accepted only from the configured IP and port. Messages/frames and argument sizes are bounded. OSC bundles/blobs and meter streams are not implemented.

`control-engine.cjs` verifies connections, authenticates QLab once, scopes workspace commands, polls shallow running-cue lists, reads elapsed/duration values, and publishes native state. Replies rejected by QLab are shown as errors. TCP is recommended for large lists. The app requests a UDP reply port explicitly when UDP is chosen. Running cards reflect remote reports; stale connection status labels their last-known nature.

X32 ramps query a current fader level or use an explicit starting level, then send normalized float values at approximately 20 Hz using elapsed monotonic time. Independent faders run concurrently. Replacing a ramp on one fader cancels only that ramp. A missing initial reply prevents a live-start fade. Ramp completion means target commands were sent, not that the console confirmed its final level. Panic cancels local ramps without muting X32 and sends QLab's panic command if connected.

Network activity begins only after explicit Connect, GO, Panic or another operator control. Endpoint settings persist separately from shows; passcodes do not persist. Reopening does not auto-connect. No local media is opened or played.

The existing show schema remains version 1 with optional validated actions. Limits remain 2,000,000 bytes / 1,000 cues. Action addresses and typed arguments are validated on import, and encoded/checked again before native network use. Existing manual cues retain their original semantics.

Sources: [QLab OSC dictionary](https://qlab.app/docs/v5/scripting/osc-dictionary-v5/), [QLab cues](https://qlab.app/docs/v5/fundamentals/cues/), [X32 protocol reference](https://www.z80ne.com/behringer/docs/X32-OSC%20v.4.0.pdf).
