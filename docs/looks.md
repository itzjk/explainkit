# The looks

A look is how a block-world video is drawn, and also what kind of story the crew looks for. The file that describes the video, `episode.json`, is the same for all of them.

| Look | What you see | The story the crew writes for it | Length that fits |
|---|---|---|---|
| `stick` | Flat cartoon people with round white heads and black outlines, inside a deep painted 3D place | Somebody does an odd thing, everybody laughs, and the reason is real | 60 s |
| `toy` | Shiny plastic people with big faces on a street of colored houses | A town that does not exist, with one absurd rule | 50 s |
| `wild` | Loud block world, wide lens near the floor, buildings that really fall | Something you own in a block game against something real or too strong | 20 s |
| `cinema` | Blocks lit like a film: soft shadows, lamps, fog. The one you get when you say nothing | A mistake you make every day in a block game | 55 s |
| `drawn` | The same as a 2D cartoon with ink lines | The same as `cinema` | 55 s |
| `game` | Plain blocks, no film effects | The same as `cinema`. Use it for fast drafts | any |

## Try one

See a look first. This needs no account and no AI, and leaves two pictures in `examples/blocks/out/stills/`:

```bash
npx explainkit frames examples/blocks --at 5,21 --look stick
```

Change `stick` for any other name in the table. Then let the crew write and film a story of its own:

```bash
npx explainkit crew my-short --look stick --seconds 60
npx explainkit crew my-town  --look toy   --seconds 50
npx explainkit crew my-roof  --look wild  --seconds 20
```

With a story and a voice of your own, `--script story.txt --audio voice.mp3` (and `--brief notes.md` for what you already want to see) skips the writing: the crew builds, films and reviews, and a picture that stays too long for that voice goes back to the director.

Add `--topic "..."` to choose the subject and `--avoid "..."` for one you have already told. The crew needs a model: `--with codex`, `claude`, `gemini`, `ollama:MODEL`, or any command that reads a prompt and prints an answer. At the end it tells you how to add the voice and build the video.

## What each one is bad at

- **`stick`**: the people are flat, so from above they look like paper on the floor. All the heads are white: two people with a similar hat are the same person. There are no machines with turning parts and no thin pipes, so pick a reason that can be shown with water, ice, sand, fire or weight.
- **`toy`**: everything depends on the rule; if it needs explaining, no drawing saves it. Plastic has no texture, so a bare field or an empty wall becomes a sheet of one color. The hero is red and orange and gets lost in front of red houses or lava. There is room for four people, so a crowd is only suggested.
- **`wild`**: nothing that needs an explanation of more than one sentence. In a calm story it looks wrong.
- **`cinema`**: night and caves are hard to read on a phone. It takes longer to render than `game`.
- **`drawn`**: the people are flat here too, so keep the camera low. Far away they are small and the ink closes on them.
- **`game`**: it is plain on purpose. Not for a finished video.

## Before you publish

1. Open `facts.md` and check every line. A line that starts with "In the story" is invented; the others say they are true.
2. Open `idea.json` and read `searched`: what the crew looked for to see if somebody had already made this short, and the closest one it found. If it says "no search tool", or the list is short, search for it yourself. Finding nothing does not prove that nobody made it.
3. An invented story is told as a story. If a real fact is in it, the video says which part is real.

No look here brings views by itself, and nobody can promise you that. They are ways to tell something clearly.

## Teach them

What each agent knows about a look is plain text in `agents/looks/NAME.md`, one part per agent, and what they all share is in `agents/`. Write what a good result looks like and what goes wrong. Examples in quotes come back word for word in the scripts, so describe the shape instead. If a rule of the look and a program check say different things (`src/blocks.mjs`), the agent goes round in circles: change both.

The people, the blocks and the textures of every look are drawn by the code of this repository. Nothing comes from a game, and no game company has anything to do with it.
