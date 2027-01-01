---
name: "playtest"
description: "Play this game in Chrome to check that a change works. Use after changing behaviour, drawing, input or layout in game.js, audio.js, index.html or style.css, and when asked to run, test, play or screenshot the game."
---

# Playtest

There are no tests, so a behaviour change is unverified until it has run in a browser. Read `git diff master` (or the working tree changes) first, and decide what should now be different and what the change could have broken. Test those, not everything.

This needs the `mcp__claude-in-chrome__*` tools. If they aren't available or don't respond, say the change is unverified and list what the user should try by hand.

## Start

The scripts are modules, so their variables can't be reached from outside. Test a copy with one extra line that adds `inGame(code)`, which runs code inside `game.js`. Never add that line to the project itself.

1. Copy `index.html`, `style.css`, `audio.js`, `game.js` and `images` to a new folder in the scratchpad. Append this line to the copied `game.js`: `window.inGame = (code) => eval(code);`
2. Serve the copy in the background: `python -m http.server 8123 --bind 127.0.0.1 --directory <copy>`. If the port is taken, use another. Don't stop a server you didn't start.
3. Open `http://127.0.0.1:8123/index.html` in a tab of your own. After every code change, make the copy again and reload.
4. Run the setup below with `javascript_tool`. Reloading removes it.
5. Confirm the browser loaded the code you are testing, because Chrome can run a cached copy of a script even after opening the page again. Check that `inGame('String(functionName)')` contains the change. If it doesn't, serve on a port you haven't used yet, which has no cache. Check again after every code change.
6. Read the console once with `read_console_messages` and the pattern `.`, because errors and failed assertions from loading the page, such as the sprite check in `createSprite`, happen before the setup can record them.

After testing, check that `pageErrors` is empty. It holds both errors and failed assertions.

```js
window.pageErrors = [];
window.addEventListener('error', e => pageErrors.push(e.message));
// A failed console.assert only logs, so record it too
const realAssert = console.assert.bind(console);
console.assert = (ok, ...message) => {
    if (!ok) pageErrors.push('Assertion failed: ' + message.join(' '));
    realAssert(ok, ...message);
};
// Stop the real loop, so that only step() advances the game
const realRequestFrame = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = () => 0;
// One real frame is already queued. Let it run now, or it lands between steps with a negative deltaTime
await Promise.race([new Promise(realRequestFrame), new Promise(resolve => setTimeout(resolve, 1000))]);
window.step = (seconds, each) => {
    const frames = Math.round(seconds * 60);
    for (let i = 0; i < frames; i++) {
        inGame('gameLoop((lastFrameTime || 1000) + 1000 / 60)');
        each?.(i);
    }
};
window.press = (key, down = true) =>
    document.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key, bubbles: true }));
```

`step(2)` runs two seconds of the game at 60 frames per second and draws the result, so a screenshot afterwards shows that exact moment. It gives the same timing every run. Keep the tab visible during the setup, because a hidden tab holds back the queued frame.

Inside `inGame`, every top-level variable in `game.js` can be read and assigned by name (`phase`, `aliens`, `player`), as in ``inGame(`alienShotTimer = Infinity; step(2); JSON.stringify({ phase, player })`)``. It returns the value of the last expression. Imports from `audio.js` can be called but not assigned.

All code in the tables below runs inside `inGame`.

## Reach a state

Start with ``inGame(`startGame('medium'); step(1 / 60);`)``. The first frame after `startGame` has a `deltaTime` of 0.

| To get | Do |
|---|---|
| No alien shots | `alienShotTimer = Infinity`, again after each new wave |
| The last alien | `aliens.forEach((a, i) => { a.alive = i === 0; })` |
| An edge turn | Move an alien to `x = NATIVE_WIDTH - alienWidth - 0.5` with `alienDirection = 1`, then step |
| The next level | Set every alien's `alive` to false, then step |
| A hit | Push `{ x: player.x + 5, y: player.y - 1, dx: 0, dy: 72, aimed: false }` to `alienBullets`, then step |
| Game over | `gameState.lives = 1`, then a hit |
| Camping | Step past `campingDelay` without moving |

Set up the state, but let the game's own code do what you are testing. Calling `nextLevel()` directly, for example, doesn't show that clearing a wave triggers it.

## What to check

Pick the rows the change touches:

| Changed | Check |
|---|---|
| Movement or timers | Distance or time over a known `step`, against the constant. Aliens on a full wave and with one left |
| Alien movement | One drop per edge hit, and the direction reverses |
| New or changed state | Dirty it, then check it after `startGame` and after a new wave. It must also hold still while paused and during the hit pause |
| Score, lives or level | The number on the page, not only `gameState` |
| Input | Hold and release a key; the gamepad; a key held while an idle gamepad is connected |
| Drawing | Screenshot each variant, zoomed in, over both dark and bright parts of the background |
| Layout | A desktop screenshot, and the touch layout in portrait and landscape |
| Sound | Only that nothing throws. Ask the user to listen |

Then finish with a short run of the real files in real time: serve the repository root on another port, open it, start a game by clicking a difficulty button, press space and P with the `computer` tool, and take a screenshot. This covers the real loop and buttons, which the setup bypasses.

**Gamepad.** Replace `navigator.getGamepads` with a function returning `[pad]`, where `pad` is `{ axes: [0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) }`. Change `pad` between steps.

**Touch layout.** Resizing the window doesn't trigger `pointer: coarse`. Load the game in an iframe the size of a phone screen and rewrite that condition:

```js
document.getElementById('phone')?.remove();
const frame = document.createElement('iframe');
frame.id = 'phone';
frame.style.cssText = 'position:fixed;left:0;top:0;width:360px;height:540px;border:0;z-index:9;background:#000';
frame.src = 'index.html';
document.body.append(frame);
await new Promise(resolve => { frame.onload = resolve; });
const phone = frame.contentWindow;
for (const rule of phone.document.styleSheets[0].cssRules) {
    // Replace only the pointer part, so that the orientation rule still applies correctly
    if (rule.media) rule.media.mediaText = rule.media.mediaText.replace('(pointer: coarse)', '(min-width: 0px)');
}
phone.inGame(`resizeCanvas(); startGame('easy');`);
```

Swap the width and height for landscape. Keep both smaller than the browser window, or the edges are cut off.

## Traps

- The game pauses when the window loses focus or the tab is hidden. If nothing moves, check `phase` before suspecting a bug.
- The `computer` tool's key presses are too short to move the ship. Use `press('ArrowRight')`, `step`, then `press('ArrowRight', false)`.
- `window.requestAnimationFrame` stays replaced until a reload, so the game looks frozen between steps.
- A surprise may come from the test setup. Reproduce it from a fresh reload before reporting it.

## Finish

Close your tab and stop the servers you started. Don't leave test code in the project.

Report, in this order:

1. Bugs found, each with how to reproduce it. Say whether the change caused it or `master` has it too.
2. What was checked and passed, with measured values where there are any.
3. What wasn't checked. Always leave these to the user when they are relevant: how it feels to play, how it sounds, and real phones and gamepads.

Fix bugs caused by the change being tested if that change is your own work in this session. Otherwise only report them.
