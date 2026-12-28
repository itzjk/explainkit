# The block world

A block-world video is one file, `episode.json`: which places exist, who is in them, and what happens while each phrase is said. It is data, not code, so a person or any language model can write it, and a checker can say exactly what is wrong with it.

## Coordinates

`[x, y, z]`: x grows to the right, y grows up, z grows **towards the camera**. The ground's top surface is y = 0: something standing on the ground is at y 0, the grass block under it is y -1, and holes go to y -2, -3 and so on. The middle of the picture is `[0, 0, 0]`. The default camera is in front (positive z), a little above. Build the subject between x -6 and 6, and z -8 and 4. In vertical video a subject wider than 9 blocks looks tiny.

## Shape of the file

```json
{
  "cast": { "pip": "raccoon", "mara": { "base": "farmer", "shirt": "#c8413b", "hat": "cap" } },
  "sets": {
    "farm": { "land": "plains", "time": "day", "build": [
      { "op": "crops", "from": [-4, 0, -4], "to": [4, 0, 2], "block": "wheat" },
      { "op": "house", "at": [-3, 0, -7], "width": 7, "depth": 5, "block": "planks", "roof": "brick" }
    ] }
  },
  "shots": [
    { "say": "Your farm is", "set": "farm",
      "camera": { "on": [[-4, 0, -4], [4, 1, 2]], "move": "push", "yaw": 25 },
      "actors": [ { "who": "pip", "at": [3, 0, 3], "do": "shrug", "mood": "sad" } ],
      "events": [ { "do": "label", "text": "HALF SPEED", "at": [0, 2, -1], "color": "red", "when": "half speed" } ] }
  ]
}
```

- `say`: consecutive words copied from the script. The shot starts when they are spoken and lasts until the next shot's `say`. The first shot starts with the first words of the script.
- `when`: words spoken **during that shot**; the event happens as they are said. Without `when`, use `t` from 0 to 1 (part of the shot). Put the event on the word it illustrates.
- Changes stay: blocks placed, broken, poured or blown up in one shot are still that way in the next shot of the same set. `"reset": true` on a shot starts its set again.

## Looks

`"look"` at the top of the file changes how the same episode is drawn. Nothing else in the file changes.

- `cinema` (the default): blocks lit like a film, with soft shadows, lamps, fog and a blurred background
- `wild`: loud color, a wide lens near the floor, motion blur, captions one word at a time. Made for `collapse`, `float` and `fling`
- `stick`: flat cartoon people with round white heads, black outlines and thin arms, who always face the camera, inside a deep painted place
- `toy`: smooth shiny plastic. People with big painted faces, rounded blocks and round clouds
- `drawn`: a cartoon. Ink lines, brushed color, and flat 2D characters who live inside the 3D world and always face the camera
- `game`: plain blocks with no film effects, the fastest one to render

`--look drawn` on the command line does the same for one run.

## Sets

`land`: {{lands}}. `time`: {{times}}. `"cut": 1` slices the ground open at z = 1 so the camera sees underground: use it for anything about depth, with the holes and tunnels at z -4 to 0. Under the ground the camera sees only the face at z 0: a layer, a pipe or a room has to reach it, and so does every event that changes them. The same thing at z -2 with earth in front is invisible.

`"faded": 0.8` takes the color out of the place (0 to 1), except for gold, red and skin: a poor or a sad town. `fade` does it in front of the viewer.

`build` runs in order. Every operation takes a box (`from` and `to`, both included) or a point (`at`):

- `fill`, `walls` (four sides), `hollow` (shell with floor and ceiling), `frame` (edges only), `clear` (makes holes and rooms: also in the ground)
- `sphere` (`at`, `radius`), `cylinder` (`at`, `radius`, `height`), `pyramid` (`at`, `radius`); `"hollow": true` leaves only the shell. `stairs` (`at`, `height`, `width`, `towards`: right, left, back, front)
- `tree` (`at`, `height`, `kind`: oak, pine)
- `house`: `at` is its front left corner on the ground and it grows to the right and **away** from the camera (z goes down); `width` 7, `depth` 6, `height` 4, `block`, `roof`. The door is in the middle of the front, with a window on each side; inside it is empty, and lit at night. `"worn": true` makes it poor: patches on the wall and holes in the roof
- `patch` (`at` on the ground, `radius`, `block`): another material in the ground, with an uneven natural edge: a clearing, a path, mud. Use it instead of a square of mixed blocks
- `drop` (`item`, `at`): a thing that is lying there from the start
- `crops` (`from`, `to`, `block`), `pool` (`from`, `to`, `block`: water or lava; at y -1 it is level with the ground), `scatter` (`from`, `to`, `block`, `amount` 0 to 1)
- mix blocks with `"blocks": ["stone", "cobble"]` and `"pattern"`: checker, rows, columns, layers, random

Blocks: {{blocks}}

A set that is a room (a floor, a back wall and one side wall, open towards the camera) says `"inside": true`.

## Actors

`{ "who": name, "at": [x, y, z], "do": pose, "mood": mood, "hold": item, "face": "camera" | another actor | [x, y, z] | degrees, "size": 1 }`

- people: {{people}}. animals and monsters: {{animals}}. Give them names and colors in `cast`: `shirt`, `pants`, `hair`, `skin` and `hatColor`, each written `"#rrggbb"`, `hat`: {{hats}} or null, `wear`: {{wear}} (another color: `"pajamas#ff8bb8"`), and `size` for somebody who is always smaller (a child: .78) or bigger. `hat`, `wear` and the colors on an actor of a shot change them for that shot (`"skin": "#9fd0ff"` for somebody who is freezing), and `hat` inside `acts` puts it on in front of the viewer.
- `do`: {{poses}}. `mood`: {{moods}} (`blow`: cheeks full of air, a horn made with the mouth, and it is heard; with `"quiet": true`, softly; `peek`: one eye open; `ashamed`: looks down, without tears). `"talk": true` moves the mouth while they say their line.
- to move: `"do": "walk", "to": [x, y, z]` (also run, sneak, swim, climb, jump, fall). `panic` runs with both arms in the air. `fuse` makes the hothead swell before an `explode`. `"holdSize": 2` makes what they hold twice as big; in `stick` and `toy`, from 1.3 up they carry it with both hands.
- `fling` throws them: `{ "do": "fling", "to": [4, 0, 2], "high": 5, "spin": 2 }`. They turn in the air and land flat on their back; `"do": "flat"` keeps them there in the next shot
- a crowd is one actor: `"copies": 9, "step": [1.1, 0, -0.5]` puts nine of them in a line, each one a step further, all doing the same. With `"base": "townsfolk"` in the cast each copy is a different neighbor, and `"poor": true` there dresses them in worn, patched colors. The camera's `on` box says how much of the line is seen
- things are actors too: `shopping_cart` and `car` (somebody rides them; `color` in the cast paints the car), `toilet` (gold: `"color": "#ffcf33"`; to sit on it, `ride`), `glass_case` (shows what it `hold`s, on a cushion under glass), `paddling_pool` (a small air pool with water; whoever `ride`s it sits in the water, and a thing that `ride`s it floats: a duck, a smaller pool), `big_bed` (`ride` it with `"do": "sleep"`; it is seen from the foot, so the face is seen), `small_house` (a whole house in one piece, 4 blocks wide and 4 high, for a house that itself does something: it shrinks, grows, slides or is worn as a hat; `color` paints its walls, and nothing is built in its place). `"size"` makes them bigger or smaller
- to grow or shrink in front of the viewer: `"size"` inside `acts`, for anybody and anything of the cast: `"acts": [{ "do": "idle" }, { "do": "idle", "size": 0.6, "when": "smaller" }]`. It keeps that size in the next shots, until another `size`. A step is seen from a fifth on: 1, 0.75, 0.55, 0.4, 0.3
- a thing whose `ride` is a person sits on top of their head and goes where they go (a loaf, a tray, a tiny house as a hat): never put it in the air by hand
- `boat` and `cart` are actors too: `"do": "walk", "to": [...]` slides them, `fling` throws them. Whoever has `"ride": "boat"` (the name of that actor) sits in it and goes with it
- `"do": "smash"` bursts any of those things or a block of the cast into pieces that fly, fall and stay on the floor
- an item can be a character too: `"coin": "item:coin"`. `walk` rolls a coin along the ground, `fling` with `"copies": 12` fills the air with them, each one its own way, and `"size"` makes it big enough to read
- any block can be a character: `"cast": { "gold": "block:gold_block", "box": "block:chest" }`. Use it for a thing that moves, falls or is thrown by itself (`walk` slides it, `fall` and `fling` take it to `to`); `"size": 3` in the shot makes it a giant one
- several actions in one shot: `"acts": [ { "do": "walk", "to": [2, 0, 1] }, { "do": "scared", "when": "it was too late" } ]`
- two actors never share a cell, and nobody stands inside a block.

## Events

Things that change the world:

- `place` (`at` or `from`/`to`, `block`): blocks pop in one after another · `break`: they crack and burst · `swap`: turn into another `block`
- `pour` (`from`, `to`, `block`: water or lava): fills a hole · `drain`: empties it. Water fills whole cells, so poured on top of the ground it stands one block high. To flood a field, `swap` its top layer (y -1) to `water`; to freeze it, `swap` the water to `ice`: people walk on both
- water that **runs**: `{ "do": "pour", "path": [[0, 2, 0], [0, 2, 2], [0, 0, 3]] }`. It goes from cell to cell, over the edge and down, as one sheet with drops at its front. Give the corners of the way only. `drain` any cell of it and the whole stream dries up
- `collapse` (`from`, `to`): everything in the box comes loose and falls for real: it bounces, turns, piles up and **stays there as rubble**. `force` 1 to 8 (default 3) is how hard it bursts outwards, `dir` `[x, z]` pushes it all to one side, `only` takes one kind of block
- `float` (`from`, `to`): the box lets go of the ground and drifts up (`force` 1 to 4)
- `fall` (`from`, `to`): those blocks drop in one piece until they land · `explode` (`at`, `radius` 2 to 4)

Things on the ground:

- `drop` (`item`, `at`, `from` an actor who lets go of it): it falls there and **stays there in every later shot of the same set** until somebody takes it. Do not add it again: a sword dropped in shot 1 is still in shot 20
- `take` (`at`, `by` an actor): it flies to their hand. After that they hold it for the rest of the shot; in later shots say so with `hold`

Things that explain:

- `label` (`text`, `at` or `on`; numbers can count: `"text": "{n} BLOCKS", "count": [0, 24]`) · `title` (`text`, big, on top)
- `box` (`from`, `to`, `color`): wire box around a zone · `ring` (`at`, `radius`): a reach or a range · `line` (`from`, `to`): an arrow or a path
- `mark` (`kind`: check or cross, `at` or `on`) · `bubble` (`on` an actor, `text`: "!", "?", "..." or a word) · `icon` / `item` (`item`, `at` or `on`): a thing shown for a moment, floating. To have somebody carry it use their `hold`; to leave it on the ground use `drop`
- `timer` (`from` 300 `to` 280, in seconds; `text`: a short name; same `from` and `to`, or no `to`, is a stopped timer in blue): a countdown that really runs while the phrase is said. One per shot; carry its number into the next shot
- `clock` (`turns`, `text`: hours going by, not a countdown), `bar` (`kind`: hearts or food, `from` 10 `to` 3), `slots` (`items`: a row of inventory slots, `select`; an item is a name, or `{ "item": "diamond", "count": 64 }` to show how many)
- `particles` (`kind`: {{particles}}, `at` or `on`), `shake` (`amount` .1 to .4), `flash`, `fade` (`from` 0 `to` 1: the color of the whole picture goes out, or comes back with `to` 0; only in that shot, the set keeps its own `faded`)

Every `text` is drawn with simple letters: A to Z, accents, digits, common punctuation, arrows and ✓. No emoji and no hearts: for those there are `particles` and `icon`.

`at` for labels, marks, icons and clocks can also be a place on the screen: "top", "middle", "bottom", "left", "right". `color`: {{colors}}. `"dur"`: seconds it stays (default: the rest of the shot). Sounds are added from the events; `"sound": false` keeps one quiet. The music is in `mix.json`: `{ "music": [{ "file": "synth:bounce#my-video", "from": 0 }] }` (also `curious`, `tense` and `calm`; another name after `#` is another tune).

Items: {{items}}. Any block name works as an item too.

## Camera

`{ "on": actor | [x, y, z] | [[x, y, z], [x, y, z]], "move": move, "yaw": degrees, "pitch": degrees, "close": true }`

The distance is worked out so that `on` fills the frame. `move`: push (closer), pull (away), orbit (around), rise, truck (sideways), top (from above), zoom (fast in), whip (arrives in a hurry from one `side`, right or left), follow (a moving actor), static. `yaw` 0 looks from the front, 30 from the right, -30 from the left. `pitch` 4 to 14 is the everyday range: the camera is low, the hero looks big and the sky is in the picture. Above 16 the ground fills the frame, 35 looks down and 80 is a map view, so save those for the shots that need them. Keep 0 to 8 with `cut`. `close` on an actor is a face shot.
