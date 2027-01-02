# Show Bridge

A Linux show-control desk for **QLab and the Behringer X32**. Space starts the selected cue and advances the running order. Existing cues keep running. QLab handles all audio playback.

![Show Bridge workspace](docs/show-bridge.png)

## Linux packages

Build x86_64 AppImage, DEB, RPM, and tar.gz packages with `npm run dist:linux`. For Fedora, install the RPM:

```bash
sudo dnf install ./release/Show-Bridge-2.0.5-x86_64.rpm
```

The packages are unsigned. The formats build on Fedora 45; installation on other distributions and real QLab/X32 hardware still needs field verification.

## Connect

Open the settings cog at the bottom right and configure each device independently. Settings are saved locally; nothing connects or sends commands automatically on launch.

**QLab:** enter the Mac's IPv4 address, normally port 53000, and choose TCP (recommended). Set the workspace unique ID to target one workspace; leaving it blank can address all workspaces listening on that port. Enter an OSC passcode if required. Passcodes remain in memory for the session and are never exported or saved. Enable OSC view/control permissions in QLab's Workspace Settings → Network → OSC Access. Click **Connect & verify**. UDP is also available; large replies may exceed UDP's packet limit.

**X32:** enter the console's IPv4 address, normally port 10023. Click **Connect & verify**. The app checks for a device reply. The computer and console need a working network route; no automatic network scanning is performed.

## Build a cue

Click Add cue to create and select a new cue, then use the Inspector to set its name, notes, and action. The Action tab supports up to eight QLab, X32 fader, or advanced OSC actions in one cue, or a timed test cue with no network command. X32 targets can be set with a fader or typed dB value. Actions start together when you press GO. If any action fails, Show Bridge keeps the playhead in place; commands already sent to devices are not reversed.

Available actions:

- **Memo / manual call:** advance the running order without sending a command. Existing v1 shows keep this behaviour until you add actions.
- **Timed test cue:** show a configurable local countdown and progress row without playing audio or sending OSC.
- **QLab command:** target a cue number or workspace. Presets include start, GO, pause, resume, stop, panic, reset, load and common cue properties. Start triggers a cue without moving QLab's playhead; GO moves QLab's playhead as well.
- **X32 fader / timed fade:** choose a channel, bus, DCA, matrix, aux, FX return or main output. Set target dB, duration and a linear or smooth curve. By default the app reads the current console position before fading; no reply means the cue fails without moving the playhead. An explicit start position is also available and may cause a level jump. Zero seconds sets the target immediately.
- **Advanced OSC:** enter any documented address and typed scalar arguments. Types are `i` (integer), `f` (float), `s` (string), and `T`/`F` (booleans). Examples cover channel mute, pan and bus sends. This exposes commands beyond the guided controls, including supported EQ, dynamics and scene commands; it is not a complete graphical mixer editor. Consult the device's protocol documentation for ranges and side effects.

GO advances only after the local send/start operation succeeds. UDP transmission does not prove device execution. QLab errors appear in the activity log in Settings. The compact right Active cues pane shows **QLab-reported** running cues and timing; it does not fake playback. Timing is polled for up to 32 active cues. X32 fade rows show the app's outgoing ramp, not confirmed motor position. Individual QLab cues can be stopped, X32 fades cancelled, and timed tests dismissed from this pane.

The active-cue panel can be resized by dragging its border. Cue details are collapsed by default; open them with the footer button, then drag their border to resize. Focus either border and use the arrow keys for precise sizing; the sizes are remembered locally.

## During a show

- **Space / GO:** start the selected cue and advance. Other running cues continue. Holding Space does not repeatedly fire.
- **Transport buttons:** select the previous cue, pause QLab cues, play the selected cue, or panic QLab and cancel local fades.
- **↑ / ↓:** select without executing. You can select a completed cue and run it again.
- **Esc / Panic:** send QLab panic and cancel local X32 ramps. QLab decides panic fade duration and hard-stops if panicked again during that fade. Canceling X32 ramps leaves faders at their last sent positions; it does not mute the mixer. GO remains available.
- **N:** add a cue in edit mode.
- **Ctrl+S:** export the show. **Ctrl+Z:** undo a cue-list edit. **Ctrl+Delete:** delete the selected cue in edit mode.
- **Show mode:** lock editing, keep the cue list and compact Active cues pane visible, and prevent display sleep. Select a completed row to replay it.

QLab's configured second-trigger action governs cues triggered again while already running. A new X32 ramp replaces only another ramp on the same fader. Reset run resets Show Bridge's local playhead and called markers; it does not reset QLab or stop remote playback. Use an explicit QLab reset command when that is intended.

Shortcuts do not fire while typing or using a dialog. Standard buttons retain native Space activation; focus the cue list or main show area for global GO.

A fresh installation starts with an empty show. Add timed test cues through the cue action selector. Existing saved shows are preserved. Cue edits autosave locally. Export for backups and other computers from the top Save menu. Network addresses are saved separately on this computer. Reopening starts a fresh local run and leaves connections disconnected. Show files remain schema version 1 with validated optional action fields; older Show Bridge versions ignore actions, so do not edit/export a v2 show in v1 if you need to preserve its network configuration.

## Development and validation

Node 24 and npm:

```bash
npm ci
npm run dev
npm start
npm run check
npm run test:desktop
npm run test:osc-desktop
npm run dist:linux
npm run test:stress
```

Install Playwright Chromium with `npx playwright install chromium`. Desktop tests need a display (use `xvfb-run -a` in headless CI). RPM builds require `rpm-build`. `SHOW_BRIDGE_EXECUTABLE=/absolute/path/show-bridge` runs desktop smoke tests against a packaged executable. Set `SHOW_BRIDGE_STRESS_SECONDS=14400` for a four-hour simulator run.

See [verification](docs/verification.md) and [architecture](docs/architecture.md). CI is configured in `.github/workflows/verify.yml`.

Built with React, TypeScript, Electron, shadcn/ui, Radix, Tailwind and Lucide. Independent of QLab/Figure 53 and Behringer. MIT licensed; dependency licenses remain their own.
