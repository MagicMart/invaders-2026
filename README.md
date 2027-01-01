# Space Invaders

A Space Invaders-style arcade game for the browser, written in plain JavaScript with no dependencies.

## Play

Play online at <https://invaders-2026.martintudor.workers.dev/>.

To run it on your own computer, download or clone the repository, run this in the project folder and open <http://localhost:8000>:

```
python -m http.server
```

Any other local web server works too. Opening `index.html` directly doesn't, because browsers block JavaScript modules in pages opened from disk.

## Controls

Choose Easy, Medium or Hard with the mouse or a tap to start.

| Action | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Move | Left / Right arrows | Left stick or D-pad | Arrow pad, sliding to change direction |
| Shoot | Space | A | Fire, held to keep shooting |
| Pause | P | Start | Pause |
| Mute / unmute | M | | Mute |
| Music off / on, keeping the sound effects | N | | Music off |
| Return to the menu after game over | Click Play Again | Select | Tap Play Again |

The game also pauses when you switch to another tab or app.

Gamepad buttons are named for an Xbox-style layout. If your gamepad isn't detected, press any button on it.

## Rules

- You have 3 lives and lose one each time you are hit.
- If you stay in one place too long, a warning sounds and some alien shots are aimed at you. These are magenta. Move away to stop them.
- The game also ends if the aliens get down to your ship.
- Aliens speed up as you destroy them, and each new level starts faster.
- Red aliens are worth 30 points, yellow 20 and cyan 10.

## License

Free for personal, educational and non-commercial use only. See [LICENSE](LICENSE) for the full terms.
