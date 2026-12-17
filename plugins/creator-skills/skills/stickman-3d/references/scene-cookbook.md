# Scene cookbook

Everything `episode.js` can say. Copy a line, change the numbers, look at a still. You never edit `stick3d.js` (one exception: your own skin, see styles.md).

- [Rules of the file](#rules-of-the-file) · [Shot](#shot) · [Times](#times) · [Camera](#camera) · [Actors](#actors) · [Poses](#poses) · [Moods](#moods) · [Clothes](#clothes) · [Crowd](#crowd) · [Props](#props) · [Numbers and charts](#numbers-charts-and-labels) · [Sets](#sets) · [Light](#light) · [Debug views](#debug-views) · [Recipes](#recipes) · [Mistakes](#mistakes-we-made-so-you-do-not)

## Rules of the file

- Metres. `[x, z]` on the floor or `[x, y, z]`. x = right, y = up, z = toward the camera. Figures are about 1.6 m tall, heads are at 1.35 to 1.6.
- Degrees. `face: 0` looks at +z (toward a normal camera), `90` looks right (+x), `180` looks away.
- A value that changes is a list: `[[time, value], [time, value, ease]]`. Numbers and positions glide, words (poses, moods) switch.
- Eases: `smooth` (default) `linear` `hold` `in` `out` `inout` `back` (overshoots) `act` `bounce`.
- Same file, same film: nothing is random. Change `seed` to reshuffle a crowd.

```js
window.EPISODE = {
  title: "...", size: [1920, 1080], fps: 30,       // [1080, 1920] = vertical
  style: "classic", accent: "#ff5530",             // see styles.md
  voice: "assets/voice.wav",                       // or audio: ["assets/mix.wav"] when the mix is a separate file
  duration: 12,                                    // only needed when there are no word times
  exposure: 1, blur: 1,                            // whole film: brightness, lens blur
  labels: { shop: "BREAD & CO", stage: "#1d5f6a" },// text on the shop sign, colour of the empty stage
  cast: { you: { wear: ["scarf", "tuft"], color: "#ff5530", accent: true } },
  shots: [ /* ... */ ],
};
```

## Shot

```js
{ at: "To houses", set: "houses", values: { grow: [[0, 0], [0.7, 1]] },
  cam: { from: [-1, 1.7, 6.8], look: [0, 1.2, 0], to: [0.2, 1.5, 5.4] },
  focus: "mia", blur: 0.6, dim: 1, vignette: 0.42, bloom: 1, expo: 1, fade: 1,
  actors: [], crowd: [], props: [] }
```
- `at`: when the shot starts. It ends when the next one starts. The first shot is `at: 0`.
- `focus`: who is sharp: an actor name, a prop `id`, or a point. `[[0, "you"], ["behind", "guy"]]` pulls focus in 0.4 s. Left out = the first actor.
- `blur: 0` keeps everything sharp, `1.2` is a very soft background. `dim` 0..1 turns the lights down (a track works). `fade: [["end-0.5", 1], ["end", 0]]` fades to black.

## Times

| Write | Means |
|---|---|
| `0.4` | 0.4 s after the shot starts |
| `"vault"` | when the word is spoken (searched from the start of the shot) |
| `"looks into"` | the first of these words in a row; use it when one word is spoken often |
| `"vault+0.3"` `"vault-0.1"` `"vault>"` | later, earlier, when the word ends |
| `"end-0.5"` `"@12.5"` | before the shot ends; film time |

A phrase that is not spoken stops the film with a message that names the shot and the words.

## Camera

```js
cam: { on: "you", size: "close", angle: -15, push: 0.1 }          // close chest medium full wide; angle in degrees around the person
cam: { on: ["you", "guy"], size: "full", side: 0.3, height: 0.1 } // two people; side moves them off centre
cam: { on: "you", size: "medium", follow: true }                  // walks along with the person
cam: { from: [3, 1.6, 5], look: [0, 1.2, 0], to: [1, 1.5, 4], lookTo: [0, 1.3, 0], fov: 40 }  // slow move over the whole shot
cam: { keys: [[0, [4, 1.2, 1], [4, 1, -6], 46], ["promise", [4, 1.3, 2], [4, 1.1, -6], 40, "inout"]] } // [time, position, look at, fov, ease]
cam: { orbit: { c: [0, 1.2, 0], r: [5, 4], h: [2.2, 1.5], a: [-40, 30] }, fov: 42 }          // walk around a point
cam: { ..., shake: 1.6, roll: 4 }                                 // shake 0.35 is normal, 0 = tripod, 1.6 = panic; roll tilts
```
Always give the camera a small move. Low camera (y 0.5 to 0.9) makes things big, high (2.2 and up) makes people small. Hero height is y 1.3 to 1.6.

## Actors

```js
{ who: "you", at: [-1.6, -1.9], face: 180, pose: [[0, "idle"], ["cash", "take"]], mood: [[0, "calm"], ["cash", "joy"]], look: "teller" }
```
| Field | Example | What it does |
|---|---|---|
| `at` | `[0, 1]`, `[0, 0.26, -3]` | place; the middle number lifts them (a step, a bed) |
| `face` | `180`, `"guy"`, `[[0, 0], ["behind", "guy"]]` | body direction: degrees, a person, a point |
| `look` | `"cam"` `"ahead"` `"around"` `"up"` `"guy"` `[4, 1.6, -6]` | head and eyes |
| `move` | `["You", null, [1, -2], "run"]` | from, to (`null` = natural speed), where, `walk` `run` `sneak`. Feet stay planted |
| | `[[0, "trust", [0, 0], "run"], ["trust", null, [0, 2], "walk"]]` | several legs, one after another |
| `cutIn`, `cutOut` | `true` | already moving at the cut / still moving at the cut |
| `hold` | `{ R: "cash", L: [["bag", "bags"]] }` | things in hands; `null` puts them away; `"ticket:17"` `"paper:LOAN"` write text |
| `talk` | `true` | lips follow the loudness of the voice |
| `hop` | `[[0.1, 0], [0.28, 0.3, "out"], [0.5, 0, "in"]]` | a jump, in metres |
| `pop` | `"everyone"` | appears with a bounce |
| `scale`, `show`, `squash`, `wind` | `0.6` / track | size, 0 or 1, flatten, scarf in the wind |
| `reach` | `{ R: { at: [1, 1.2, 0], k: [[0, 0], [0.4, 1]] } }` | puts a hand on a point |

Breathing, blinking, a shift of weight, the wind-up before a pose and the squash on a change of mood happen by themselves.

## Poses

| Group | Words |
|---|---|
| standing | `idle` `attention` `hips` `crossed` `proud` `slump` `lean` `salute` |
| talking | `point` `present` `shrug` `think` `wave` `facepalm` `coinflip` |
| money and objects | `give` `take` `hold` `hug` `count` `carry` `handshake` `stamp` `stamped` `umbrella` `overhead` |
| fear and joy | `panic` `flail` `cower` `facegrab` `cheer` `jump` |
| phones | `phone` (both hands, tapping) `phone1` (one hand) |
| effort | `push` `pull` `lever` `peek` `sneak` |
| low | `sit` (on a chair) `floor` (on the ground) `lie` (on the bed) |

Arms of a pose are kept while the legs walk or run: `move` with `pose: "flail"` is a panic run, with `pose: "phone"` a walk with a phone.

## Moods

`calm` `happy` `joy` `worried` `shock` `sly` `sad` `angry` `asleep` `suspicious`. Change the mood ON the word that causes it: `mood: [[0, "calm"], ["empty", "shock"]]`.

## Clothes

`wear: [...]` takes any mix; `color` paints the first garment, `accent: true` keeps it bright in every style (one character per film).
Also: `hair`, `pants`, `shoes`, `tie`, `body` (colours), `scale`, `seed`, `skin: "wood"` (a wooden puppet; your own skins: styles.md). A garment that does not exist stops the film with the list of names.

| | |
|---|---|
| body | `shirt` `vest` `jacket` `suit` `hoodie` `coat` `raincoat` (huge, with a hood and boots) `uniform` `dress` `apron` |
| neck | `scarf` `tie` `bowtie` |
| head | `cap` `beanie` `hat` `bowler` `guardcap`; hair: `tuft` `bun` `bob` `bald` `spikes` `curly` |
| face and extras | `glasses` `shades` `monocle` `moustache` `beard` `headphones` `watch` |

```js
cast: { boss: { wear: ["suit", "tie", "bowler", "glasses"], color: "#566aa0" }, baker: { wear: ["shirt", "apron", "beanie"], color: "#d9a441" },
        guard: { wear: ["uniform", "guardcap", "moustache"], color: "#3c5a80" }, guy: { wear: ["jacket", "shades", "spikes", "watch"], color: "#8f4f63" },
        mia: { wear: ["raincoat", "bob"], color: "#ffd21e", shoes: "#e0262b" }, pino: { skin: "wood", wear: ["scarf", "tuft"], color: "#ff5530" } }
```

## Crowd

People with their own clothes, height and timing. `pick` deals values out. A shot may have a list of crowds (give the second one `first: 12` so it uses other people).
```js
crowd: { n: 18, area: [-4, -4, 4, -1], gap: 0.8, look: "cam", mood: { pick: ["happy", "calm"] }, seed: 3 }            // area = x0, z0, x1, z1
crowd: { n: 9, line: [[-1.6, -0.9], [-1.6, 5]], face: 180, pose: { pick: ["idle", "phone1", "hips"] } }                 // a queue
crowd: { n: 24, area: [-3, -7, 3, -3], move: [0, null, { to: [0, 6], spread: 6 }, "run"], cutIn: true, cutOut: true, stagger: 0.25, pose: { pick: ["flail", "panic"] }, mood: "shock" } // a stampede
crowd: { spots: [[-2, 0], [2, 0]], pose: "phone", holdL: "phone", pop: "customers", stagger: 0.3 }                      // exact places
```
`move` in a crowd: `[from, to, [dx, dz], mode]` moves everybody by the same step, `{ to: [x, z], spread }` sends them to one place. More than about 25 people slows the render.

## Props

```js
props: [{ prop: "piggy", at: [0.2, 0, 0.8], rot: [0, -35, 0], scale: 0.85 }]
{ prop: "calendar", text: "MARCH\n9\n2023", at: [0.3, 1.22, 0], scale: 2, from: "March", enter: "slam" }   // arrives on a word and shakes the camera
{ prop: "pile", w: 7, at: [0, 0, -3], keys: { level: [["pull", 1], ["end", 0.2]] } }                        // keys = the moving part of a prop
```
Every prop: `at` (track), `rot` degrees `[x, y, z]` (track), `scale` (track), `from` / `to` (when it exists), `enter: "pop" | "drop" | "slam" | "rise" | "grow"` with `fall` (height) and `hit` (shake), `out` (shrinks away), `bob`, `spin` (turns a second), `on: "you.R"` (sits in a hand: `.R` `.L` `.head`, then `at` is an offset), `id` (a name for `focus` and `look`).

| Prop | Options | `keys` |
|---|---|---|
| `cash` `cashfan` `note` `coin` `ticket` `paper` `cup` `bags` `key` `lantern` `phone` `moneybag` | `text` on ticket and paper | also usable in `hold` |
| `stack` | `n` bundles | |
| `pile` | `w` size, `seed` | `level` 0..1 |
| `cashrain` | `n`, `area: [w, h, d]`, `life`, `up: 1` (rises) | `amount` 0..1 |
| `stream` | `a`, `b` (from, to points), `arc`, `n`, `life` | `amount` 0..1 |
| `coins` | `n`, `w` | `amount` 0..1 |
| `umbrella` | `r` radius, `color` | `open` 0..1 |
| `shield` | `size`, `text` | |
| `piggy` `house` `tree` `chair` `desk` `plant` `server` `barrow` | `color`, `size` (tree, plant); house stands on the floor | barrow `load` |
| `door` | `color` | `open` 0..1 |
| `case` | `text`: a glass case with an umbrella inside | |
| `sign` | `text`, `w`, `h`: a board on a post | |
| `board` | `text`, `w`, `h`, `bg`, `fg`, `glow`: a hanging board, placed by its middle | |
| `promise` | `text`, `lines: [..]`, `w`, `h`, `glow`: a signed paper with a seal | |
| `clock` | `r`; placed by its middle | `hour` 9.5 = half past nine |
| `calendar` | `text: "MARCH\n9\n2023"`, `next`; placed by its middle (1 x 1.1 m) | `page` 0..1 tears the sheet off |
| `plate` | `text`, `w`, `h` | `count` |
| `arrow` | `color`; points right, `rot: [0, 0, -90]` = down | |
| `cat` | `color`, `collar`; move it with `at`, its legs follow the distance. Faces +z, `rot: [0, 90, 0]` = walks right | `walk` 0..1 (0 = stands), `turn` `tilt` head, degrees |
| `rain` | `n` drops, `area: [w, h, d]`; best in `street`, where the road is wet | |
| `zzz` `moth` `tumbleweed` `spot` | spot: `r`, `h`, `color` (a light cone) | |

A cat crosses the street in the rain:
```js
props: [{ prop: "cat", at: [[0, [-2.4, 0, 1.1]], [3, [0.8, 0, 1.1], "linear"]], rot: [0, 90, 0] }, { prop: "rain", at: [0, 0, 0], n: 320, area: [8, 5, 6] }]
```

## Numbers, charts and labels

They stand in the 3D world, so they get light, shadow, blur and people in front of them.
```js
{ prop: "number", text: "$42", fmt: "$#", size: 1.9, at: [0, 1.35, 0], enter: "slam", keys: { count: [[0, 0], [0.5, 42, "out"]] } }
{ prop: "number", text: "BILLION", size: 0.95, at: [0, 0.2, 0.25], from: "billion", enter: "slam", color: "#ffc27a" }
{ prop: "label", text: "FDIC: per depositor, per insured bank", size: 0.14, at: [0, 0.1, 0.8], color: "#eafcff" }
{ prop: "bars", data: [3, 5, 9], labels: ["$3B", "$5B", "$9B"], names: ["2021", "2022", "2023"], hot: 2, at: [0, 0, 0], keys: { grow: [[0, 0], [1, 1]] } }
{ prop: "line", data: [1, 2, 1.5, 4], w: 3.4, h: 1.8, at: [0, 0.3, 0], keys: { grow: [[0, 0], [1.2, 1]] } }
```
`number` stands ON its `at` point; `label` (flat, always bright) is placed by its MIDDLE, so keep it at y 0.1 or more. Both are centred left to right. `fmt`: `#` 1,234 · `$#` · `#%` · `#.0` one decimal · `$#B`. In `bars`, `labels` sit on top, `names` at the foot, `hot` is the bright one. `text` is the first text shown; give the widest one so nothing jumps.

## Sets

Places that are free to stand on, and where things are.

| Set | What is there | Good camera | `values` |
|---|---|---|---|
| `street` | bank front at z -7 (doors at x 0), pavement z -5.5 to -0.7, wet road z > -0.5, lamps x -4.6 and 4.0, bakery left, books right. Night | `from: [1, 1.3, 4.5], look: [0, 1.6, -3], fov: 44` | `shutter` 0..1, `swing` |
| `morning` | the same street in warm daylight | same | `shutter` 0..1 closes the bank, then a CLOSED sign hangs, `swing` -1..1 |
| `bank` | counter at z -2.7 with windows at x -4, -1.6, 0.8; teller stands at `[-1.6, 0.26, -3.45]`, customer at `[-1.6, -1.9]`; queue along x -1.6 to z 5; vault door at x 4.1, z -6 (middle y 1.72, radius 1.4) | queue `from: [2.4, 2.3, 4.4], look: [-1.3, 1.4, -1.6]`; vault `from: [2.6, 1.5, 1.2], look: [4.2, 1.5, -6]` | `vault` 0..1 opens the door, `cash` 0..1 money on the shelves, `plate` number over the middle window, `hour`, `wheel`, `shafts` 0 or 1 |
| `vault` | the same room seen from inside: shelves at x 2.4 and 5.8, back wall z -11, round opening at z -6 | `from: [4.1, 1.4, -10.3], look: [4.1, 1.5, -6], fov: 54` | the same; give `vault: 1` |
| `bedroom` | bed x -0.85 to 0.85, head at z -2.1; sleeper `{ at: [0, 0.65, -0.75], pose: "lie", mood: "asleep" }`; lamp x 1.25; free floor z 0.3 to 2.3 | sleeper `from: [1.5, 2.35, 0.7], look: [0.2, 0.8, -1.5]` | `blanket` 0 or 1, `lamp`, `phone` 0..1 |
| `office` | desk at x 0.6, z -0.9, window, bookcase, clock; person at `[0, 0.55]` | `from: [1.9, 1.5, 3.3], look: [0.35, 1.45, -0.4], fov: 40` | `hour` |
| `shop` | shop front at z -1.9, door x 1.3, fruit boxes left; keeper at `[1.15, -0.5]` | `from: [-0.6, 1.35, 3], look: [0.55, 1.7, -1.4], fov: 46` | `awning` 0..1 unrolls, `closed` 0..1 turns the sign |
| `houses` | a row of houses at z -1, road in front z 2 to 3 | `from: [-1.3, 1.7, 6.8], look: [0, 1.2, 0], fov: 42` | `grow` 0..1 makes them pop up one by one |
| `net` | dark data space: servers left and right (x over 4), glowing floor, light packets | `from: [0, 1.7, 4.6], look: [0, 1.3, -2], fov: 44` | `flow` 0..1, `lift` |
| `stage` | an empty round stage for numbers, charts and jokes | `from: [1, 1, 5.2], look: [0, 1.3, 0], fov: 42` | `disc` 0 or 1 (ring), `beam` 0 or 1 |

## Light

Each set has its own light. Change a piece of it in one shot:
```js
light: { key: { power: 60, color: "#ffd2a0" }, rim: { power: 3 }, hemi: ["#3f6f80", "#1a1830", 0.2], env: 0.2, fill: 0.3, fog: ["#0a1c34", 0.03],
         pts: [[4.1, 1.2, -8.2, "#ffb45a", 9, 7]] }   // up to five lamps: x, y, z, colour, power, reach
```
`fill` is a soft lamp that travels with the camera (1.7). Fewer lamps and a lower `hemi` = more drama. `dim: [[0, 0.2], [0.4, 1]]` switches a room on.

## Debug views

`view: "bones"` joints · `"wire"` wireframe · then step by step: `"shapes"` grey shapes · `"light"` · `"ink"` adds the lines · `"blur"` adds the lens · `"full"`.
A track works: `view: [[0, "bones"], [1, "wire"], [2, "full"]]`.

## Recipes

Somebody says a number and it lands:
```js
{ at: "forty-two", set: "stage", values: { disc: 0 }, cam: { from: [0.5, 0.75, 6.2], look: [0, 1.9, 0], to: [0.2, 0.8, 5.5], fov: 44 }, focus: [0, 1.6, 0.3],
  props: [{ prop: "number", fmt: "$#", text: "$42", size: 1.9, at: [0, 1.35, -0.3], enter: "slam", keys: { count: [[0, 0], [0.5, 42, "out"]] } }, { prop: "cashrain", at: [0, 0, -0.6], area: [8, 6, 2], n: 70 }],
  actors: [{ who: "you", at: [-2.55, 1], scale: 0.62, face: 40, look: [0, 2.4, 0], mood: "shock", pose: "panic" }] }
```
Focus jumps to the person behind you:
```js
{ at: "the guy", set: "bank", cam: { from: [-2.9, 1.5, -2.5], look: [-1.5, 1.35, 0.2], fov: 34 }, focus: [[0, "you"], ["behind", "guy"]], blur: 1.1,
  actors: [{ who: "you", at: [-1.6, -0.9], face: 180, mood: "happy" }, { who: "guy", at: [-1.5, 0.55], face: 195, look: "cam", mood: "sly", pose: "wave", hold: { L: "bags" } }] }
```
Money leaves the vault:
```js
{ at: "It lends", set: "bank", values: { vault: 1, cash: [[0, 0.75], [1.2, 0.1]] }, cam: { from: [4, 0.95, -1.9], look: [4.2, 1.6, -6], fov: 50 }, focus: [3.2, 1.4, -4],
  props: [{ prop: "stream", a: [4.1, 1.5, -8], b: [1.4, 2, 1.6], arc: 0.9, n: 70, life: 1 }] }
```
Everybody runs at the camera: see the stampede line in [Crowd](#crowd), with `cam: { from: [0.5, 0.5, 4.6], look: [0, 1.35, -1], shake: 1.6 }`.

## Mistakes we made so you do not

- Calendars, clocks and boards are placed by their MIDDLE. At y 0 half of them is under the floor.
- A teller on the floor hides behind the counter. Lift her: `at: [-1.6, 0.26, -3.45]`.
- In the bank, keep the camera in front of the counter (z over -2) or it looks through a window post.
- In `vault` the camera looks toward +z, so a person must `face: 180` to show a face, and left and right swap.
- A lying face looks at the ceiling: film a bed from y 2 or higher.
- People half out of the frame look like an accident. Either the whole head is in, or nobody is.
- A counting number gets wider while it counts, and the camera comes closer. Look at the last frame of the shot: the person beside it must still be clear of it.
- Falling notes pass in front of faces. Put `cashrain` behind the person (z -2 or less).
- Camera `keys` glide from the first key on. To hold still first, write the same key twice with two times.
- Two people who face each other show the camera the backs of their heads. Turn each `face` to within about 35 degrees of the camera, and use `look: "cam"` on the reaction.
- `present` points where the body faces. Turn the body toward the number, not away from it.
- A sleeper in glasses or shades looks awake.
- In a shot of about a second, change the pose on its first word, or nobody sees it.
- Put one idea in one shot. If a still needs an explanation, the shot is wrong.
