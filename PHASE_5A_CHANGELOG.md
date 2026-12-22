# Phase 5A: Empty the Grey (a second mode)

- A new mode next to the main game. Drag (or use the arrow keys) to sweep fog off a field of 432 cells and uncover the ruins beneath. A large counter shows how much of the Grey is emptied.
- Cleared cells pay souls into the main game and give **ash**, spent on a wider scythe (3 levels) and grave lanterns (5 levels) that clear on their own.
- Emptying a field pays a bonus, reveals a buried memory and opens the next field. Fog gets up to four layers deep.
- Progress is saved, kept through rebirth and New Game+, and runs on the server online: the client sends brush positions, the server applies the brush and limits strokes to 40 a second.
- Trophy "Clear Sight" for three fields.
- Not measured: how this changes overall pacing. Sweeping adds souls on top of the main game and the bot simulation does not use it.
- `test_grey.js` (23 checks, CI) and two new online browser checks.
