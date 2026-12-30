# Security

Show Bridge 1.0.0 is a local app with no account, network integration, shell cue, telemetry, or remote content. Only open show files you intend to use; schema checks bound file size and fields. No credentials or private project data are included in the source or release.

Security-sensitive defaults are documented in [architecture](docs/architecture.md). Keep Electron and the lockfile current and run `npm audit`, `npm run check`, `npm run test:desktop`, and an RPM build before shipping dependency updates. Never disable Chromium's sandbox to work around a packaging issue.

The GitHub release RPM is unsigned. Check the provided SHA-256 checksum for transfer integrity; it is not an independent publisher signature.

Report a security issue privately using GitHub's security reporting facilities if available, or contact the repository owner before publishing sensitive details. Include the affected version, reproduction steps, and expected versus observed behavior.
