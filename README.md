# Space Invaders

A Space Invaders-style arcade game for the browser, written in plain JavaScript with no dependencies.

## Play

Download or clone the repository and open `index.html` in a browser. There is nothing to install or build.

To serve it locally instead, run this in the project folder and open <http://localhost:8000>:

```
python -m http.server
```

## Controls

Choose Easy, Medium or Hard with the mouse to start.

| Action | Keyboard | Gamepad |
|---|---|---|
| Move | Left / Right arrows | Left stick or D-pad |
| Shoot | Space | A |
| Pause | P | Start |
| Mute / unmute | M | |
| Return to the menu after game over | Click Play Again | Select |

Gamepad buttons are named for an Xbox-style layout. If your gamepad isn't detected, press any button on it.

## Rules

- You have 3 lives and lose one each time you are hit.
- If you stay in one place too long, a warning sounds and some alien shots are aimed at you. These are magenta. Move away to stop them.
- The game also ends if the aliens get down to your ship.
- Aliens speed up as you destroy them, and each new level starts faster.
- Red aliens are worth 30 points, yellow 20 and cyan 10.

## License

Free for personal, educational and non-commercial use only. See [LICENSE](LICENSE) for the full terms.
