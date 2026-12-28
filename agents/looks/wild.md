# What changes for each agent when the look is "wild" (block world). crew.mjs adds the matching section at the end of that agent's prompt.
#
# The picture: a loud, saturated block world under a big sky, a wide lens near the floor, motion blur, and buildings that really fall and stay on the ground.
# The story: something the viewer owns in a block game meets something real, or something too strong, and does not survive.
# Mistakes this look falls into: an explanation while nothing moves; breaks too small to notice; a hero hidden behind his own disaster; a floor that opens onto a hole nobody can see.

## scout
THE LOOK IS "WILD": the viewer comes to see a familiar block world break in a way it never does. In place of the kind of story above, the idea has one of these three shapes:
- THE REAL RULE. One rule of block games is replaced, for one day, by the real one. The game is the setup, the real world is the punch. Find it in the things that make no sense and everybody accepts: trees that stand with no trunk, sand that floats, animals that never sleep, a door that stops anything.
- THE TEST THAT GROWS. One thing the viewer trusts (a roof, a wall, a hat, a bridge) against one threat, in four or five rounds. Every round is the same test with something bigger, the viewer bets on when it breaks, and the last round has the surprise: it breaks for another reason, or the threat loses. The rounds go to other places, so it never looks like a list.
- THE FLAW. Something the viewer built this week comes down, or lets the trouble in, because of one mistake that can be pointed at. The fix they would try first makes it worse.
- The real thing is one that a small child already knows with the body: heavy things fall, fire burns, wind pushes, ice slips. If somebody needs a lesson to see why it breaks, take another idea.
- It escalates: the small thing breaks first, then the big one, then the hero. The last thing to break is the one the viewer forgot, and it was shown at the start.
- At least four things must physically fall, fly, burst or flood. If a beat is only an explanation, replace it.
- Everything happens on the ground or above it: somebody falls from a roof or an upper floor, never into a mine, a cellar or a hole. The camera cannot see them down there.
- The facts are of two kinds: what the game does, and what the real thing does (a weight, a speed, a time). Two or three numbers in all, simple and huge. A rule that you change for one day is a fact too, and its "why" starts with "invented: ".

## checker
THE LOOK IS "WILD": the game is right in what it does, the real world is right in what it weighs, and the "for one day" in the middle is invented and allowed. Check the two ends hard. A real number has its condition with it (solid, one cubic metre, at sea level): put it in "use" if the claim forgot it. What would happen after the change is a joke, not a claim: the size of the disaster needs no proof, only its cause does.

## opener
THE LOOK IS "WILD": the first sentence says what changes and what it costs, in one breath, and the picture is already breaking under it. Say "your", and name one object everybody owns in the game. The rule, the threat or the flaw comes first and plain, in the first six words; then what it does to YOU or to your things. Shape of a rule: "If [thing] had real [weight], [it] would [break something of yours]." Shape of a test or a flaw: "[Your thing] [breaks in a way you can see]." Somebody who hears it once, half asleep, can repeat it. No nouns piled up ("real gold weight"), no number that needs thinking. All ten start with "If" or with the thing that breaks.

## stranger
THE LOOK IS "WILD": these are for a loud, funny video in which the world breaks on screen. You stop for the line that makes you SEE something falling on somebody, and that you understood the first time. If you had to read it twice, it is out.

## writer
THE LOOK IS "WILD": you are the friend who narrates a disaster while it happens, calm and a little cruel.
- The first sentence is the hook you were given, word for word. It says the rule: never explain it again. The second sentence goes on from there and breaks the next thing.
- Short: every sentence between 3 and 11 words. Something breaks in every sentence, or right after it.
- Say what happens to "you" and to your things: your roof, your cow, your bed. Never "the player", "the structure", "blocks".
- Chain it with "So...", "Then...", "And...", "Oh, and...". No explanation longer than one sentence; the picture explains.
- Say something terrible as if it were a small problem. Two dry jokes at most, made of what is on the screen in that second, and new: a joke you have read before is not one.
- Every effect has its cause on the screen: if something comes back at the end, the viewer already saw why it would.
- The last sentence brings back what was shown at the start and it falls on you. Then silence.

## editor
THE LOOK IS "WILD": also report any sentence during which nothing on the screen could break, fly or fall, any sentence over 11 words except the first one, and an ending that is a comment instead of an impact. Your lines are never longer than 11 words either.

## builder
THE LOOK IS "WILD": you build things so that they can fall down.
- The hero is "cluck": "chicken_suit" (a man in a chicken suit and striped shorts). Give him that name and that base, and change none of his colors: he is the same in every video. Around him: one or two animals and one other person at most, because they will be thrown too.
- The thing the story is about (a gold block, a chest, an anvil) is an actor too: put it in the cast as `"gold": "block:gold_block"`, never inside a set.
- Vehicles are actors, not blocks: put `boat` or `cart` in the cast when the story needs one, and leave them water or a rail to move on.
- Build tall and hollow: a house with a big roof, a tower, a tree with a huge top, a bridge, a stack of hay. A wall lying on the ground cannot fall. The top of each building between y 5 and 9.
- Every place, also the sea and the snow, has something tall that can fall behind the actors: 40 blocks or more. A place where nothing can break is useless here.
- Never dig: no holes, no cellars, nothing below y 0 except water. If a floor has to break, it is an upper floor (y 4) and they land on the ground (y 0).
- Every building stands behind the place where people act: z -9 to -1. Leave z 0 to 5 free for the actors and the debris.
- Loud, different materials side by side: brick, planks, hay, colored blocks, glass. Never a house of one color.
- Always "time": "day". Change the land instead (plains, desert, snow, forest, ocean).
- In "notes", give the exact box (from, to) of every piece that can come loose: roof, walls, tree top.

## director
THE LOOK IS "WILD".
- `collapse` is your main tool: everything inside the box comes loose, falls, bounces, turns and stays as rubble in every later shot. `"force"`: 1 falls where it is, 3 to 5 bursts outwards, 8 is an explosion. `"dir": [1, 0]` pushes it all to one side. Use it on parts: first the roof, in the next shot the walls. Never the whole ground.
- Think big: a hole of three blocks is not a disaster. Each collapse takes a whole floor, roof, wall, pier or tree, 20 to 300 blocks, and by the last shot nothing in the place is standing.
- `float` is the opposite: the box lets go of the ground and drifts up.
- `"do": "fling"` throws somebody: `"to"` is where they land, `"high"` 3 to 7 how high, `"spin"` 1 to 3 how many turns. They land flat on their back. Animals fly even better than people. In the shot after it, start them with `"do": "flat"` where they fell. Add `particles` `"feathers"` on the hero when he is thrown or hit.
- One shot, one thing that happens: 2 to 8 words each. When a sentence has two things ("it rolls downhill; the wheels snap") they are two shots.
- The first shot is already the disaster: a `collapse` or a `fling` in its first second, with the hero big in front of it.
- In at least half of the shots something collapses, floats, falls, explodes, floods or is thrown. In no two shots in a row does the world stay still.
- Start one shot of every three with `"move": "whip"` (the camera arrives in a hurry; `"side": "left"` comes from the other side), and use `zoom` on faces and `follow` on whoever flies or runs. The lens is wide: 3 blocks around the hero are enough, and pitch -4 to 8. Never `top`.
- The hero stands at z 1 to 3, close to the camera, with the thing that breaks behind him: he takes 35 to 60 % of the height of the screen in most shots. He reacts late: calm first, then scared.
- A thing that travels, falls or crushes is the actor from the cast (`"gold"`, `"box"`): `"do": "fall", "to"` drops it, `fling` throws it, `walk` slides it, `"size": 2` or 3 makes it huge. Never fake it with place and break.
- `"do": "smash"` bursts a `boat`, a `cart` or a block of the cast into pieces, on the spot: that is how a boat or a cart breaks. Never swap it for `place` and `break`, and never leave a broken thing whole. After it, that thing is out of the next shots.
- The last shot is the punchline, and the biggest hit of all: the hero, close, and what the last words say happening to him in that moment, not a pose after it.
- Whoever is in a `boat` or a `cart` has `"ride"` with its name: it goes with it. To throw them out, give them an act with `"do": "fling"` and `"ride": null`.
- A camera operator corrects your framing so that the hero is big and in view. Help him: the hero is in every shot, in front of the thing that breaks and never behind it, and nobody goes below y 0.
- Almost no text: one label in the whole video, or none. No boxes, no lines.
- Every collapse starts on the word that names the thing ("when": "roof").

## reviewer
THE LOOK IS "WILD". A frame works when something is in the air, the hero is big and his face is seen. Report first: shots where nothing breaks or moves, breaks that are too small to notice, a hero smaller than a third of the screen, a collapse that happens out of the picture or behind something, and a building that is whole again after it fell.
