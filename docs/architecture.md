# Architecture and show files

The React renderer is a local, offline cue-calling surface. `src/lib/show.ts` owns the schema and pure cue-state reducer; `src/App.tsx` owns UI actions. The elapsed clock rerenders independently from the cue list. Framer Motion's lightweight rendering path handles the last-called transition and respects reduced motion.

State separates the show (title, subtitle, ordered cue records) from the current run (selected ID, called IDs, last-called ID, hold). Each GO calls at most one selected cue and advances to the next record. At the end, selection is null. Selecting a previous cue allows it to be called again without duplicating its completed marker. Arrow keys never change called markers. A reset clears the run and timer, preserving show content.

Confirmed edits synchronously persist to versioned `localStorage` in Electron's user-data profile. A corrupt saved document is preserved and autosaving pauses until a valid show is opened or a new show is explicitly created. Runtime progress is intentionally not restored after relaunch. This is a single-workspace app; export separate files for separate shows. Autosave is not a substitute for backups.

## Portable schema

```json
{
  "version": 1,
  "name": "Opening night",
  "subtitle": "Main stage",
  "cues": [
    {
      "id": "example-1",
      "number": "1",
      "name": "House to half",
      "type": "Lighting",
      "notes": "On house manager clearance."
    }
  ]
}
```

Files are UTF-8 JSON, up to 2,000,000 bytes and 1,000 cues. IDs are unique, at most 80 characters, and use ASCII letters, digits, underscores or hyphens. Numbers are labels (up to 16 characters), not sort keys. Names are up to 120 characters; subtitles 160; notes 4,000. Cue types are Lighting, Sound, Stage, or Note. Unknown metadata is discarded. Imported text is rendered as text, never HTML. Failed import leaves the current show untouched.

## Desktop boundary

`electron/main.cjs` opens the bundled `dist/index.html`. Node integration is off, context isolation and sandboxing are on, permissions and new windows are denied, navigation is blocked, and remote network requests are blocked. A restrictive CSP limits script execution to bundled sources. The preload exposes only `save(text, name)` and `setShowMode(boolean)`. IPC validates the requesting WebContents and exact top-level file URL, checks payload types/size, and never accepts a renderer-supplied filesystem destination. A native save dialog chooses the destination; writing uses a temporary sibling and rename. Show mode holds Electron's display-sleep blocker until disabled or the process exits.

All frontend packages are build dependencies: Vite bundles their needed runtime code. The RPM contains the bundle and Electron, not a duplicate frontend `node_modules` tree. Dependency overrides update vulnerable transitive packaging dependencies; the complete RPM build and full npm audit validate the resulting graph.
