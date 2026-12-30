# v1.0 verification

Validated on Fedora 45 x86_64 with Node 24, Chromium, and Electron 45.

- TypeScript and production build pass.
- 17 unit tests pass: execution boundaries, holds, reset, duplicate calls, empty lists, schema and file limits.
- 14 Playwright browser tests pass: keyboard repeat protection, editing, undo, reordering, import/export, persistence, show mode, corrupt-storage recovery, and a 1,000-cue list.
- Automated axe checks pass for the desktop and mobile main screens, edit/help dialogs, and empty state. This is not full WCAG certification.
- Desktop smoke checks pass: local page, renderer sandbox and isolation, no Node access, Space navigation, display-sleep prevention, native export, canceled export, persisted edits.
- Screenshots reviewed at 1440×960 and 390×844. No horizontal overflow at the mobile viewport.
- Full npm audit reports zero known vulnerabilities.

The RPM is unsigned. Other distributions, ARM, assistive technology sessions, and fresh-machine installation have not been tested. No field Core Web Vitals data exists for this offline desktop app. The frontend bundle is approximately 482 KB JavaScript (155 KB gzip) and 42 KB CSS (10 KB gzip), with no remote assets.

The packaged executable also passed the desktop smoke suite. A CI configuration is provided in `docs/ci-workflow.yml`; GitHub Actions is not enabled because the publishing token lacks the workflow scope. To enable CI, move that template to `.github/workflows/ci.yml` using a GitHub session authorized to edit workflows.
