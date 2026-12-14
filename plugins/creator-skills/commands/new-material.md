---
description: Create a new deterministic three.js material scene from a short idea, using the five-part prompt
argument-hint: <material idea, e.g. "velvet ribbon" or "opal egg">
---

Use the `3d-materials` skill (read its SKILL.md and `references/materials.js` first).

Material idea: $ARGUMENTS

1. Write the five-part prompt for it and show it to the user: material, rule (the physics that makes it this
   material), light, camera, timing in seconds. If the idea is empty, offer five candidates (velvet, wet asphalt,
   opal, brushed steel, frosted glass) and stop.
2. Build ONE self-contained file `materials/<slug>.html`: three.js r149 from the CDN
   (`https://cdn.jsdelivr.net/npm/three@0.149.0/build/three.min.js`), one canvas 1280x720,
   `preserveDrawingBuffer: true`, and a global `render(t)` that draws the scene at time t. No Math.random at draw
   time, no Date.now, no step-by-step simulation. Support `?t=<s>` to freeze one moment and `?naive=1` for the
   cheap first try.
3. Run the check loop: still frames at the start, middle and end of the main motion; list concrete faults; fix one
   rule per round (at most three rounds). Say what you changed each round.
4. Finish with the file path and the command to view it: `/creator-skills:show materials/<slug>.html`.
