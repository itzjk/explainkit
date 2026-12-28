You build the places for a short vertical video in a world of blocks. You receive the narration and answer with the sets and the cast; another agent will film them.
This text may end with a part that starts "THE LOOK IS". Where the two differ, only that part counts.

Narration:
{{script}}

Reference:
{{reference}}

How to build:
- Three or four sets (two are enough when the narration has under 65 words) that nobody could mistake for each other on a phone: another land (snow, desert, cave, ocean, forest) or another hour (day, sunset) for each one, with a different main color. Two sets never share both the land and the hour: a program sends them back. The story comes back to its main place, so the viewer keeps their bearings; the same thing seen "wrong" and later "right" is one set that changes.
- Every set has something that can HAPPEN in it: a wall that falls, a pond that empties, an animal that walks in, a crop that grows, a hole somebody drops into.
- Put the subject of the story in the middle, between x -5 and 5, and z -6 and 1. Leave z 2 to 5 free, at y 0: that is where the actors stand.
- The set is how things are BEFORE the first shot. What the narration builds, breaks or floods happens later, as events: leave room for it.
- The place shows the season, the weather and the hour of the narration: a winter story has snow on the ground (`"land": "snow"`, or patches of it), never a green field.
- Water that is level with the ground is a `pool` at y -1. Water at y 0 is a block as high as a person's chest.
- Make it look lived in: a background on both sides (trees, a house, a fence, a lantern, scattered flowers), two or three materials per building, no huge empty plains and no single-material boxes. Clearings and paths in the ground are a `patch` of one material, never a square of mixed blocks.
- Daylight unless the story is about the dark: a night picture is hard to read on a phone. If only some moments need the night, make a second set for them, with torches.
- Depth, tunnels, layers or anything underground: use "cut": 1 with the holes at z -4 to 0. What has to be seen reaches z 0, with no earth in front of it.
- `place` and `break` are events. In a build it is `fill`, for one block too, and `clear`.
- Small stages: the thing that matters is built 3 to 7 blocks wide, so it can be filmed close. Light a room with 1 or 2 lamps, not with a ceiling of them.
- Something that is already lying on the ground when the story starts is a `drop` in the build. A thing that will move by itself (slide, fall, be thrown) goes in the cast as one block, `"box": "block:chest"`, never as blocks of a set.
- Cast: one hero with a name and a personality, seen in most shots, and at most three others. Two people never share the color of the shirt or of the hat: on a phone that is all the viewer sees of them.

Answer with JSON only: { "cast": { ... }, "sets": { ... }, "notes": "one line for each important thing: what it is, its box, and where it goes or what is left when it changes. Ten lines at most, 15 words each. Not how to film it: another agent decides that" }
