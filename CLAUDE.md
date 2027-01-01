# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

A browser game in plain JavaScript with no dependencies, `package.json`, build step, linter or tests.

- Run: serve the folder with `python -m http.server` and open <http://localhost:8000>. Opening `index.html` from disk doesn't work, because browsers block modules there.
- Type check (`jsconfig.json` turns on strict checking of JSDoc types for every `.js` file, so files don't need `//@ts-check`):

  ```
  npx --yes -p typescript tsc -p jsconfig.json
  ```

GitHub Actions runs the same check on pull requests and on pushes to `master` (`.github/workflows/type-check.yml`).

Behaviour changes can only be verified by playing the game in a browser.

## Architecture

Game logic is in `game.js` and sound is in `audio.js`. Both are ES modules, so their variables aren't global. `index.html` loads only `game.js`, which imports what it needs from `audio.js`. `types.js` holds only JSDoc typedefs and must not import or export anything, or the types stop being visible everywhere; `game.js` pulls them in with a `/// <reference>` comment and `index.html` does not load it.

**Canvas and DOM split.** The playfield is drawn on a canvas with a fixed 320x240 native resolution, scaled in CSS (`resizeCanvas`) with smoothing disabled. The scale is a whole number from 2 up, and fractional below that so small screens aren't wasted. All positions and sizes in game code are in native pixels. Score, lives, level, the difficulty menu and the game-over panel are HTML elements, so state changes must be pushed to the DOM (`updateScore`, `updateLives`, `updateLevel`). Buttons are connected with `addEventListener` in `game.js`, because inline `onclick` attributes can't reach functions in a module. The difficulty buttons pass their `data-difficulty` to `startGame`, so it must be a key of `difficultySettings`.

**Game flow.** One `requestAnimationFrame` loop runs from page load and never stops. `phase` (`'menu'`, `'playing'`, `'paused'` or `'gameOver'`) decides what each frame does. After the player is hit, `hitPauseTimer` also freezes play briefly while the screen flashes. It isn't a phase, because it can also be running while paused or after game over. `endGame` blows up the ship, and `updateShipExplosion` shows the game-over panel only when `shipExplosionTimer` runs out. `restartGame` only returns to the difficulty menu; the actual reset happens in `startGame`, so new per-game state must be reset there. State that restarts with every wave belongs in `createAliens`, which both `startGame` and `nextLevel` call.

**Timing.** Movement and timers are in pixels per second and seconds, multiplied by the global `deltaTime` (capped at `MAX_DELTA_TIME`). The alien drop on hitting an edge is a fixed step and is deliberately not scaled.

**Difficulty and speed.** `difficultySettings` gives the base `alienSpeed` and the amount added per level. `updateAliens` also multiplies it up as aliens in the current wave die.

**Camping.** Staying within `campingDistance` of one spot for `campingDelay` seconds makes some alien shots aim at the player's position when fired (`updateCamping`, `alienShoot`). They don't home in flight, because alien bullets are as fast as the player and would be nearly impossible to dodge.

**Input.** Keyboard uses event handlers; the gamepad is polled every frame by `pollGamepad`. Both write `player.dx`, and the gamepad only zeroes it when no arrow key is held, so changes to movement need to account for both. Gamepad actions are edge-triggered through the `*Pressed` flags in `gamepadState`. Touch steering (`setTouchDirection`) sets the arrow key state for the same reason. Change pause through `setPaused`, which also updates the touch button.

**Touch layout.** The touch buttons show only under `@media (pointer: coarse)` in `style.css`. They have fixed positions, and `body` padding reserves their space, which `resizeCanvas` subtracts. If a button changes size, change the padding too.

**Sound.** Effects are generated with Web Audio in `audio.js` (`playTone`, `playNoise`, the `sounds` table); there are no audio files. `startGame` calls `initAudio` because browsers need a user gesture first, and before that sounds do nothing. Everything is routed through `masterGain`, which is how mute works, so new sounds must connect to it too. Music also goes through `musicGain`, which is how the music toggle works. The alien march and the melody over it stay in `game.js` (`updateMarch`, `melodies`) because they depend on `deltaTime` and the wave's speed. The march is the music's bass line, but it is an effect, so it keeps playing when music is off.

**Assertions.** Use `console.assert` for assumptions that types can't express, not a throwing helper, because an exception in `gameLoop` stops the game for good. Don't use it for anything types already guarantee or for conditions that can happen in normal play.

## Deployment

Cloudflare serves the repository root as static files (`wrangler.jsonc`) and builds branches as previews. Every file is uploaded unless `.assetsignore` lists it, so add new files the game doesn't load there.

## Comments

After editing a `.js` file, run the `comment-check` skill in check mode, once the edits for the task are finished.

## SonarQube

The SonarQube extension reports in the VS Code Problems panel. After editing a `.js` file, check its diagnostics and fix any warnings the change introduced. An empty result can mean the file isn't open, not that it is clean. Fix the underlying problem rather than silencing the rule; if a rule doesn't suit this project, say so instead of working around it.

## Git workflow

Each change gets its own short-lived branch from an up-to-date `master`, merged through a pull request and then deleted. Work often starts on a local branch called `scratch` because the name isn't known yet. Never push `scratch`: when asked to push or open a pull request from it, first rename it with `git branch -m` to a few lowercase, hyphenated words describing its commits (such as `add-boss-alien`), and say what name was used.

## License

`LICENSE` permits non-commercial use only.
