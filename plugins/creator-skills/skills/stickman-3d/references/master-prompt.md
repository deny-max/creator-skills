# Master prompt

Copy a part, fill in the [brackets], give it to Claude. The skill does this by itself in steps 1 and 2.

## Part 1: ten ideas

```
You write short animated explainers with stick figures.
Niche: [money / history / the body / space / ...]. Audience: [who]. Length: [60] seconds.

Give me 10 ideas. Each one is a question. Three rules:
RULE 1: about the viewer. "You" or "your" is in the question. Not "The history of banking", but "What if you took your money out today?"
RULE 2: you can see it. If you can't picture the first shot, skip the idea.
RULE 3: there is a turn. In the middle, the thing the viewer believed stops being true.
For each idea write one line each:
1. Title (max 8 words).
2. The first picture: what we see in second one, before any explanation.
3. The turn: the moment the viewer's picture of the world flips.
4. The last line: the answer in under 10 words.
5. The facts it stands on. After each one write NEEDS A SOURCE, and where I can check it (law, report, statistics office, museum, study).
Drop ideas that need a real living person as a character, a logo, or medical or financial advice.
Rank them by: can it be acted out by stick figures without a single chart? Tell me which one you would make, and why.
```

## Part 2: script with scene beats

```
Write the script for: [title]. [60] seconds, about [140] words, spoken English.

Rules for the words
- First sentence: the question. No greeting, no "in this video".
- "You" is the hero. Put the viewer inside the story by the second sentence.
- Max 12 words per sentence. One picture per sentence. If nothing can be seen, rewrite it.
- Cause and effect: each sentence exists because of the one before it. Use "but" and "so", not "and also".
- One real event with a date in the middle. One turn. The last line answers the first question in a new way.
- No filler, no "believe it or not", no rhetorical questions after the first one.

Then make a table, one row per sentence or half sentence:
| spoken words | the word the cut lands on | set | who, doing what | mood change and on which word | the joke or surprise in the picture | shot size |
- A new picture every 2 to 3 seconds.
- Act the sentence out literally. The joke is in the picture, never in the text on screen.
- Text on screen only for numbers, dates and names.
- The last row is the strongest picture. Describe it in two sentences.

Then a list "NEEDS A SOURCE": every number, date, name, law and "always / never" claim, what exactly must be proved, and the kind of primary source to look for.
Mark sentences that are invented story and need no source.
```

## Part 3: check the facts

```
Go through the NEEDS A SOURCE list. For each item open a primary source (law, regulator, statistics office, original paper) and quote the sentence that proves it, with the link.
Verdict per item: RIGHT, RIGHT BUT SIMPLIFIED (give the caption that makes it exact), CHANGE (give the new sentence), NOT FOUND (cut it).
Do not prove a number with a blog that has no source of its own.
```

## Part 4: from table to episode.js

```
Read references/scene-cookbook.md of the stickman-3d skill. Turn the table into shots in episode.js.
Start every shot on its word. Use only sets, props, poses and moods from the cookbook; if something is missing, find a picture that works with what is there.
Then make stills, look at every one, and list what is wrong before you fix anything.
```
