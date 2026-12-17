# Styles

One word in `episode.js` changes the figures, the light and the drawing: `style: "neon"`. The shots stay as they are.

| Word | Looks like | Good for | Know this |
|---|---|---|---|
| `classic` | off-white figures, dark ink line, warm lamps against teal, soft lens blur | money, history, "what if" | the default and the richest one |
| `ink` | pen drawing on bright paper, shadows are hatching, faces and shoes are solid black, only the hero's colour survives | serious stories, crime, biographies | no blur, so keep the frame simple; everything that is not the hero turns black and white |
| `neon` | dark bodies and dim windows; people glow orange, things have thin cyan and purple edges | technology, nights, internet stories | use darker sets; bright daylight is less strong |
| `paper` | figures in a few flat tones with a light edge and a deep shadow, 15 drawings a second | children, school, soft topics | few flat colours; small text can get lost |
| `clay` | thick plasticine with real thumbprints, on people and on the set, 12 drawings a second | comedy, food, body and health | no ink line; go close (`size: "close"`) to show the prints |
| `blueprint` | clean white lines on blue squared paper | how things work, engineering, plans | no blur; the hero's colour becomes solid yellow |
| `chalk` | thick chalk lines on a green board, lines that move a little | lessons, maths, science | no blur; text must be large |

`accent` sets the one strong colour of the hero and the big numbers. `#ff5530` is the default; try `#ffc23d`, `#39c6a5`, `#5c8dff`. Use one per film.

## Skins

A style changes the whole film. A skin changes one person, in any style. The skeleton stays the same, so every pose, walk and jump still works.
```js
cast: { you: { skin: "wood", wear: ["scarf", "tuft"], color: "#ff5530", accent: true } }   // a wooden puppet with ball joints
```
Your own skin is one line in `assets/stick3d.js` of your film: search for `const SKINS`, copy the line of `wood`, rename it, change the numbers. This is the only reason to open that file.
```js
gold: { body: "#e8b63a", limb: 1.2, rough: 0.2, joints: "#a87412", shoes: "#7a520c" },   // then: skin: "gold"
```
| Key | Meaning |
|---|---|
| `body` `shoes` `joints` | colours; `joints` adds balls at shoulders, elbows, hips and knees |
| `limb` `head` | thickness, 1 = normal |
| `rough` | 0.2 shiny, 0.9 dull |
| `tex` | a pattern on the skin: `["grain", "#c98f52"]` wood grain, `["cloth", "#b04a5a"]` fabric |
| `bump` | a relief: `["clay", 7]` thumbprints |
| `barrel: 1` | turned wooden arms and legs, thin at the joints |

The colour and the grain show best in `classic` and `clay`; the drawn styles keep mostly the shape.

## Tips

- Test a style on three stills before you plan the film: `node stills.mjs . --shots 1-3`.
- A hero is recognised by one garment, not by a face. Scarf, cap or tie, in the accent colour, with `accent: true`.
- Make people different by outline first (hat, bun, dress, beard, size), colour second.
