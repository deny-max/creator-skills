---
description: Render a material page to an MP4, frame by frame, identical on every run
argument-hint: <file.html> [seconds, default 6] [fps, default 30]
---

Use the `3d-materials` skill. Arguments: $ARGUMENTS

The page must expose `render(t)` (pages made by `/creator-skills:new-material` do). Plan, then ask before
installing anything:
1. Open the page in a headless browser at 1280x720.
2. For frame i from 0 to seconds*fps-1: call `render(i / fps)` in the page, then save the canvas
   (`canvas.toDataURL("image/png")`) to `materials/out/<name>/frame_<i padded to 5>.png`.
3. Join them: `ffmpeg -framerate <fps> -i frame_%05d.png -c:v libx264 -pix_fmt yuv420p -crf 18 <name>.mp4`.
4. Report the path, the length and the frame count. Rendering twice must give the same file contents frame by frame.
