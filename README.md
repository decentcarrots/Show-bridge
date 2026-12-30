# Show Bridge

A calm, keyboard-first cue desk for Linux. Select a cue, press **Space**, and move through the show.

![Show Bridge cue desk](docs/show-bridge.png)

## Install v1.0.1

Download **Show-Bridge-1.0.1-x86_64.rpm** from the [v1.0 release](https://github.com/decentcarrots/Show-bridge/releases/tag/v1.0.1), then install it on Fedora:

```bash
sudo dnf install ./Show-Bridge-1.0.1-x86_64.rpm
```

Launch **Show Bridge** from your application menu, or run `show-bridge`. An x86_64 Linux desktop is required. The release was built and its desktop executable tested on Fedora 45. Other RPM distributions have not been certified. The RPM is unsigned; a SHA-256 checksum accompanies the download.

## At the desk

- **Space / GO:** mark the selected cue called and advance one row. Holding Space never repeatedly calls cues. The last cue ends the run without wrapping.
- **↑ / ↓:** select a cue without calling it. Click a row to jump to it.
- **Esc:** hold or resume calling. Holds do not pause the elapsed show timer.
- **N:** add a cue. Double-click a row, or use the pencil, to edit it.
- **Ctrl+Z:** undo a cue-list edit (up to 30 edits). Calling a cue is not an edit.
- **Ctrl+S:** export a portable `.showbridge.json` file.
- **?:** open the quick guide.

Space does not call cues in text fields, dialogs, or while a regular button has keyboard focus. This preserves standard keyboard accessibility: Space activates a focused button. Click the cue list to return to show shortcuts. Shortcuts apply only while the app is focused.

**Show mode** locks editing, prevents the desktop display from sleeping, and asks before closing the window. You can still select and call cues, hold, reset the run, or export. It is a workflow safeguard, not a separate hardware controller.

Cue edits save automatically on this device. **Export show** keeps a portable backup; **Open show** validates and confirms a replacement before applying it. Reopening the app starts a fresh run from the first cue. The example show is editable and can be replaced with **New show**.

## Scope

v1.0 is a **cue-calling and running-order app**. Lighting, Sound, Stage, and Note are operator labels. It does not play audio/video, control lighting, send OSC/MIDI, or open QLab project files. No media is bundled. QLab inspires the GO/standby workflow; Show Bridge is an independent project and is not affiliated with Figure 53.

## Develop and build

Use Node.js 24 LTS and npm. The lockfile pins the tested dependency graph.

```bash
npm ci
npm run dev           # browser development at localhost
npm start             # build and run the desktop app
npm run build         # TypeScript + production frontend
npm test              # cue state and import validation
npx playwright install chromium
npm run test:e2e      # real Chromium keyboard, editing, file and accessibility tests
npm run test:desktop  # Electron security, export, persistence and keyboard smoke test
npm run dist:rpm      # produces release/Show-Bridge-1.0.1-x86_64.rpm
```

RPM builds need `rpmbuild` (`sudo dnf install rpm-build` on Fedora). Electron smoke tests need a display; in headless CI use `xvfb-run -a npm run test:desktop`. Run a packaged executable through the same checks with `SHOW_BRIDGE_EXECUTABLE=/absolute/path/show-bridge npm run test:desktop`.

The desktop app loads bundled assets, has no network features or telemetry, and runs its renderer sandboxed with context isolation and Node access disabled. Native file writes go through a narrowly scoped preload bridge and a save dialog. See [architecture and data format](docs/architecture.md), [verification](docs/verification.md), and [security policy](SECURITY.md).

## Design and dependencies

React + TypeScript, Electron, Vite, Tailwind CSS, shadcn/ui (Radix), Lucide, and Framer Motion. The interface uses a consistent neutral/purple palette, a distinct GO control, keyboard focus indicators, department icons plus text, reduced-motion support, and a responsive narrow-window layout. No remote fonts, accounts, analytics, or paid services.

Available React Best Practices and shadcn skill guidance informed the implementation. Other requested skill titles were not installed; their design, performance, accessibility, and QA goals were applied as project requirements. Automated checks supplement manual screenshot review; they do not constitute full WCAG certification.

MIT licensed. Third-party dependencies retain their own licenses; Electron's notices ship inside the RPM.
