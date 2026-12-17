// This file IS the film. Change the data, never the engine.
// Times: a number = seconds from the start of the shot; "some words" = the moment they are spoken; "word+0.3", "word>" (when it ends), "end-0.5", "@12.5" (film time).
// Space: metres, [x, z] or [x, y, z]. x = right, y = up, z = toward the camera. A person is about 1.6 m tall. Everything you can use is listed in the skill: references/scene-cookbook.md
window.EPISODE = {
  title: "What if you saved one coin a day?",
  size: [1920, 1080], // [1080, 1920] for a vertical film
  fps: 30,
  style: "classic", // classic ink neon paper clay blueprint chalk
  accent: "#ff5530", // one strong colour for the hero and the big numbers
  voice: null, // "assets/voice.wav"; then run scripts/words.py so the shots know when each word is spoken
  cast: {
    you: { wear: ["scarf", "tuft"], color: "#ff5530", accent: true },
    mia: { wear: ["dress", "bun"], color: "#2f7f86" },
    ted: { wear: ["hoodie", "curly"], color: "#6f9a68" },
  },
  shots: [
    { at: 0, set: "street", cam: { on: "you", size: "medium", angle: -16, push: 0.12 },
      actors: [{ who: "you", at: [0, -0.4], look: "cam", mood: [[0, "calm"], ["one coin", "sly"]], pose: [[0, "think"], ["one coin", "coinflip"]], talk: true }],
      props: [{ prop: "coin", on: "you.R", from: "one coin", at: [["one coin", [0, 0.08, 0.03]], ["one coin+0.35", [0, 0.6, 0.03], "out"], ["one coin+0.7", [0, 0.08, 0.03], "in"]], rot: [["one coin", [0, 0, 0]], ["one coin+0.7", [1080, 0, 0], "linear"]] }] },
    { at: "The first week", set: "bedroom", cam: { from: [2.0, 1.45, 2.5], look: [0.55, 0.95, 0], to: [1.75, 1.4, 2.1], fov: 46 },
      actors: [{ who: "you", at: [0.35, 0.45], face: 50, mood: [[0, "happy"], ["nothing", "suspicious"]], pose: [[0, "peek"], ["nothing", "shrug"]], look: [[0, [1.25, 0.2, 0.75]], ["nothing", "cam"]] }],
      props: [{ prop: "piggy", at: [1.25, 0, 0.75], scale: 0.7, rot: [0, -30, 0] }] },
    { at: "After a year", set: "stage", cam: { from: [1.0, 0.8, 5.4], look: [0, 1.2, 0], to: [0.4, 0.9, 4.6], fov: 42 }, focus: [0, 1, 0],
      props: [{ prop: "number", fmt: "#", text: "365", size: 1.3, at: [0, 1.15, -0.6], enter: "pop", from: 0, keys: { count: [[0, 1], ["pile", 365, "out"]] } }, { prop: "coins", n: 60, w: 2.4, at: [0, 0, 0] }, { prop: "pile", w: 6, at: [0.2, 0, 0.3], scale: 1.1, keys: { level: [[0, 0], ["pile", 1]] } }],
      actors: [{ who: "you", at: [-1.7, 0.7], look: [0, 1.4, 0], mood: "joy", pose: [[0, "present"], ["pile", "cheer"]] }] },
    { at: "And one night", set: "stage", cam: { from: [-1.2, 1.0, 5.2], look: [0, 1.2, 0], to: [-0.6, 1.1, 4.6], fov: 42 }, dim: 0.8,
      actors: [{ who: "mia", at: [-1.3, -0.2], mood: [[0, "worried"], ["Everybody", "shock"]], pose: [[0, "cower"], ["Everybody", "panic"]], look: "up" }, { who: "ted", at: [1.4, -0.3], mood: [[0, "worried"], ["Everybody", "shock"]], pose: [[0, "cower"], ["panics", "flail"]], look: "up" }, { who: "you", at: [0, 0.5], mood: "calm", look: "cam", pose: "idle" }],
      props: [-1.9, -0.6, 0.8, 2.0].map((x, i) => ({ prop: "arrow", at: [x, 0.62, i % 2 ? 0.9 : -1.2], rot: [0, 0, -90], scale: 0.7, from: 0.3 + i * 0.35, enter: "slam", fall: 5, hit: 0.5 })) },
    { at: "You open", set: "stage", cam: { on: "you", size: "full", angle: 14, push: 0.1, height: -0.1 },
      actors: [{ who: "you", at: [0, 0.2], look: "cam", mood: [[0, "sly"], ["umbrella", "joy"]], pose: "umbrella", hold: { R: "umbrella" } }] },
  ],
};
