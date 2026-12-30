# Security

Show Bridge is a local desktop app with explicitly configured OSC network control. It has no account, telemetry, local media playback, shell cue or remote web content. QLab passcodes remain in memory; they are not saved or exported. X32 OSC typically has no authentication: use a trusted show-control network.

The renderer is sandboxed with Node integration disabled and context isolation enabled. Native IPC validates sender identity and payloads. Connections use operator-entered IPv4 endpoints and never scan or auto-connect on launch. The advanced OSC editor can issue powerful device commands; review each cue before running a show.

See [architecture](docs/architecture.md) for limits and boundaries. Keep Electron and dependencies current; run the complete test suites, audit and RPM build before release. Do not disable the Chromium sandbox to fix packaging problems.

Release RPMs are unsigned. SHA-256 checksums verify transfer integrity, not independent publisher identity. Report security issues privately to the repository owner or through GitHub private vulnerability reporting where available.
