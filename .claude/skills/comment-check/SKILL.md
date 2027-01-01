---
name: "comment-check"
description: "Check that comments, JSDoc and assertions in this game's JavaScript still describe the code, or add missing JSDoc. Use when asked to check, review or audit comments in a file (report mode), after editing a .js file in this project (check mode), and when asked to add JSDoc to or document an existing file (add mode)."
---

# Comment check

Find comments that are **wrong**, **missing** or **unhelpful** in the project's `.js` files. CLAUDE.md has the units, type check command and design decisions to check against, and takes priority over this skill.

Pick one mode: report or check (below), or add, which is in [add-mode.md](add-mode.md). Read that file only when the user asks to add JSDoc to, or document, an existing file.

## JSDoc rules

- A function with parameters needs a typed `@param` for each one. A named function that returns a value needs `@returns`.
- A function with neither needs no block; a one-line `//` comment above it is the existing style.
- Inline callbacks need nothing when their types are inferred.
- Shared object shapes are `@typedef`s in `types.js`.

## What to look for

**Wrong**, most important first:

1. A reason, constraint or guarantee the code no longer respects ("must", "only", "because").
2. An assertion that disagrees with the code: a `console.assert` message that doesn't match its condition, a condition normal play can now break, or one that no longer tests the assumption it was written for.
3. A wrong unit, or a "per second" value that isn't multiplied by `deltaTime`.
4. A description of something the function doesn't do, such as a removed side effect or a state it no longer resets.
5. A number or range that differs from the code. Work out the result of the formula, don't just compare constants, and Grep for other places that make the same claim.
6. A name that was renamed or removed. Grep for it, including in `index.html` and `style.css`, before calling it gone.

The type check misses these, so check them by hand: a missing `@returns`, `@param` tags in the wrong order, a wrong default in `[name=value]`, and the `data-difficulty` values and element IDs in `index.html` that `game.js` uses.

**Missing**: JSDoc required above, a unit on a new constant whose name doesn't give it, or a reason for a non-obvious workaround, ordering or limit. Ask the user for a reason you don't know. Never invent one.

**Unhelpful** (report, don't change): comments that restate the code, and commented-out code.

Ignore spelling, grammar and formatting unless they change the meaning.

## Which side is wrong?

When a comment or assertion disagrees with the code, don't assume the code is right.

- If it only describes what the code does, and the code change was intended, the comment is wrong.
- If it states a reason, constraint or guarantee, treat the mismatch as a possible bug in the code. Don't rewrite or delete it. Report both sides and let the user decide, unless the user explicitly asked for that change in behaviour. Assertions always belong here, except for a message that merely words its condition badly.
- Code that matches a deliberate choice in CLAUDE.md is not a bug.
- If you can't tell, report it as unclear.

A possible bug found by reading is unconfirmed until someone plays the game. Say so when you report it.

## Report mode

Read the whole file and run the type check. Don't edit anything. Report, with line links:

- **Possible bugs**: the reason or guarantee, and how the code breaks it.
- **Wrong**: the comment, and what the code does instead.
- **Missing**: JSDoc gaps, then unexplained code as questions for the user.
- **Unhelpful**: one line for each kind.

## Check mode

After editing a `.js` file:

1. Look at `git diff HEAD` (or the whole file if it's untracked). Check only comments and assertions in or next to lines changed by this task, and the comment above and assertions inside each function that changed.
2. Fix wrong comments in that scope and add required JSDoc. Report possible bugs without changing either side.
3. Check the removed lines. If a deleted comment gave a reason that still applies, restore it.
4. If a function's name, return value or side effects changed, check the comments at its callers. Report wrong ones, don't edit them.
5. If the change affects something described in `README.md`, the instructions line in `index.html` or `CLAUDE.md`, report anything out of date.
6. Run the type check.
7. In the final message, put possible bugs first, then one line per file: "Comments: up to date", or what was fixed and what was left outside the scope.
