# v2.0 verification

Fedora 45 x86_64, Node 24, Chromium and Electron 45.

- TypeScript and production build pass.
- 31 unit/protocol tests pass, including schema preservation, OSC byte encoding, UDP datagrams, TCP QLab handshake/replies, workspace-scoped commands, concurrent X32 ramps, same-fader replacement and panic cancellation.
- 18 Playwright browser tests pass, including keyboard protection, show mode, replay, cue editing, fader settings, endpoint storage without passcodes, import/export, a 1,000-cue list and corrupted storage.
- Automated axe checks pass for tested main views and dialogs. This does not constitute full WCAG certification.
- Desktop smoke suite passes: sandbox/isolation, no renderer Node access, keyboard GO, display-sleep prevention, export/cancel and persisted edits.
- Packaged OSC desktop simulator flow passes: settings → verified QLab/X32 connection → configured cue → received running-cue report → overlapping fade → show mode → panic → replay.
- Full npm audit reports zero known vulnerabilities.

Screenshots were inspected for the editor, active-cue cards and show view. Active-cue screenshots from the simulator are explicitly test-fixture data.

No physical X32 or actual QLab Mac was available for hardware validation. Network loss, firewalls, device firmware, QLab permissions and actual show operation require rehearsal on the target setup. Other distributions, fresh-machine installation and full assistive-technology sessions are not certified. There is no field Core Web Vitals measurement for this desktop application.

CI is supplied as `docs/ci-workflow.yml`, not enabled remotely due to the publishing token's missing workflow scope.

## Local installation

The v2 build is installed for this user at `~/.local/opt/show-bridge-2.0.1`, with an application-menu override at `~/.local/share/applications/show-bridge.desktop` and command launcher `~/.local/bin/show-bridge`. The system RPM remains unchanged. Close the old app when ready and reopen Show Bridge from the application menu. Existing `~/.config/show-bridge` data is retained. No new GitHub release was published for this local-only update.

## v2.0.1 visual refresh

Modern slate palette, mint GO, blue cue selection, rounded panels, updated typography and consistent configuration dialogs. Production build and all 18 browser checks pass, including existing axe checks. Desktop workspace and X32 editor screenshots were visually reviewed. OSC and cue execution logic is unchanged.

## v2.0.2 show layout

Show mode keeps the full cue list and the standby area at the top, locks all edit controls, and places the active panel on the right. Every successful GO is listed as a local call; QLab reported running cues and outgoing X32 fades remain separately identified. Local calls do not assert that a remote device executed a command.

## v2.0.3 first-run and practice cues

Fresh profiles start empty. Existing saved workspaces remain intact. Operators can generate 1–1,000 manual practice cues within the remaining cue limit. Manual calls in the Active cues pane are labelled as calls; network sends are labelled as sent without claiming remote playback. The empty profile, generation of three cues and a show-mode call were inspected in a browser.

## v2.0.4 panel resizing

GitHub issue #1: active-cue width and cue-details height can be changed by dragging their separators or using arrow keys. Values persist in local storage and are clamped to usable bounds. The interface was checked in a browser with both dimensions changed and restored after reload.
