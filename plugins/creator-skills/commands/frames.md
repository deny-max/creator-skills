---
description: Take still frames of a material at chosen moments for the check loop, then list what looks wrong
argument-hint: <material name or file.html> [times, default "1,3,5"]
---

Use the `3d-materials` skill. Arguments: $ARGUMENTS

1. Resolve the page as in `/creator-skills:show` and the times (default 1, 3 and 5 seconds).
2. For each time, capture the page at `?t=<s>` to `materials/frames/<name>_t<s>.png` with any headless browser
   available (for example `npx playwright screenshot --viewport-size=1280,764 "<url>" <out.png>`; ask before
   installing anything).
3. Look at every frame yourself and list concrete faults: too dark, too small in frame, plastic edges, banding,
   clipped highlights, object cut off. Propose the ONE rule to fix first. Do not change code unless asked.
