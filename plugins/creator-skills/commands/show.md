---
description: Show a material in the browser - one of the five built-in ones or a file made with new-material
argument-hint: <bubble|kintsugi|ink|crystal|lotus|path/to/file.html> [t seconds]
---

Use the `3d-materials` skill. Arguments: $ARGUMENTS

- A built-in name (bubble, kintsugi, ink, crystal, lotus): copy `${CLAUDE_PLUGIN_ROOT}/skills/3d-materials/references/viewer.html`
  and `materials.js` into `materials/viewer/` of the current project (once), then open
  `materials/viewer/viewer.html?m=<name>` (add `&t=<seconds>` when a time was given).
- A path to an .html file: open it (add `?t=<seconds>` when a time was given).

Open it with the system browser: Windows `start "" "<url>"`, macOS `open "<url>"`, Linux `xdg-open "<url>"`.
If the browser drops the `?query` on a file URL, serve the folder instead (`npx http-server <folder> -p 8765` or
`python -m http.server 8765`) and open `http://localhost:8765/...`.
Tell the user what they are looking at and that the "first try (naive)" checkbox shows the cheap version.
