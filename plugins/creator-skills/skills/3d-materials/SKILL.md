---
name: 3d-materials
description: Direct Claude to build premium-looking three.js material scenes (soap film, kintsugi gold, ink in water, crystal dispersion, paper origami, and new ones) that are deterministic, so every frame can be rendered to video. Use when the user wants 3D motion graphics, a material or shader that "looks real", a three.js scene for a video, or asks why their 3D scene looks cheap or plastic.
---

# 3D materials that read as real

A material looks real when three things are right: the **light** around it (something to reflect), the **edges**
(Fresnel: edges reflect more than the centre) and the **physical rule** it obeys. Ask for the rule, not the look.
"Make it shiny" gives a toy; "colour comes from film thickness and the top is thinner" gives soap.

## The five-part prompt

Write every scene request in five parts before any code:

1. **Material** — what it is made of.
2. **Rule** — the physics that makes it that material (see recipes below).
3. **Light** — a small studio: a softbox on top, coloured strips at the sides, a dark room. Put it in the shader as
   a function `envMap(direction)` so reflections and refractions have something to show.
4. **Camera** — one slow move (orbit, push-in), in numbers: distance, height, degrees per second.
5. **Timing** — what happens when, in seconds ("cracks spread 0.6-2.2 s, gold fills 2.6-5.8 s").

## Hard rules for video

- Everything on screen is a function of time: `render(t)`. No `Math.random()` at draw time (use a fixed hash),
  no `Date.now()`, no physics simulation that integrates step by step. Then frame 214 is identical on every render.
- Particles: compute each position as a formula of `t` and a per-particle seed in the vertex shader.
- `preserveDrawingBuffer: true` on the renderer if the canvas will be captured.
- Tone-map in the shader (ACES-style curve, then gamma 2.2) so bright highlights roll off instead of clipping.

## Recipes (all five are implemented in `references/materials.js`)

| Material | The rule | Common first try that looks cheap |
|---|---|---|
| Soap film | Thin-film interference: colour = f(film thickness x viewing angle); gravity makes the top thinner; slow swirl in the thickness; both walls visible (double-sided, additive). | a transparent blue sphere |
| Kintsugi | Cracks follow a cell (Voronoi) pattern and spread from one impact point; gold is a **metal**: it reflects the studio tinted warm, with micro-facets that glitter. | yellow lines painted on |
| Ink in water | A drop rolls into a vortex ring that falls, grows, slows and splits into lobes (azimuthal instability), then fingers. ~90k particles, positions by formula. | a growing smoke puff |
| Crystal | Dispersion: refract R, G and B with three slightly different indices; add sharp glints where a facet catches the softbox. | glass with one index: a grey rock |
| Paper origami | Flat faces with hard creases (face normal from `dFdx/dFdy`), two-sided colour (`gl_FrontFacing`), light passing through thin paper, petals on hinges. | smooth shading: plastic |

To invent a new material, find its rule first: what does light physically do inside or on it? Then name that rule
in the prompt. Good next ones: velvet (sheen at grazing angles), wet asphalt (rough + puddle mirror patches),
opal (thin-film in small cells), brushed steel (anisotropic highlight), frosted glass (blurred refraction).

## The check loop (do not skip)

1. Render still frames at three moments (start, middle, end of the main motion). Open `viewer.html?m=<name>&t=<s>`
   in a browser and take screenshots, or use any headless browser.
2. Look at them and list concrete faults: too dark, too small in frame, plastic edges, banding, clipped highlights,
   object cut off by the frame.
3. Fix **one rule** per round, then re-check the same three moments. Never ask for "better".

## Turning it into video

Any open-source tool that records a web page frame by frame will do, because the scene is a pure function of time:
step `t` by 1/30 s, call `render(t)`, capture the canvas, then join the frames with ffmpeg:
`ffmpeg -framerate 30 -i frame_%05d.png -c:v libx264 -pix_fmt yuv420p out.mp4`.

## Files

- `references/materials.js` — the five materials (three.js r149, UMD). API: `Mats.create(canvas, kind).render(t, { naive })`,
  `kind` = bubble | kintsugi | ink | crystal | lotus; `naive: 1` shows the cheap first try for before/after shots.
- `references/viewer.html` — open in a browser: `viewer.html?m=crystal` plays a material; `&t=3.5` freezes a moment.
