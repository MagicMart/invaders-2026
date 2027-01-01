---
name: "comment-check"
description: "Check that comments and JSDoc in this game's JavaScript still describe the code, or add missing JSDoc. Use when asked to check, review or audit comments in a file (report mode), after editing a .js file in this project (check mode), and when asked to add JSDoc to or document an existing file (add mode)."
---

# Comment check

Find comments that are **wrong** (they no longer describe the code), **missing** (required JSDoc, or a reason the code can't show) and **unhelpful** (they add nothing). A mismatch between a comment and the code is a bug in one of them. Unhelpful comments are a matter of taste and are only reported.

This covers the project's `.js` files. CLAUDE.md takes priority over this skill.

## JSDoc rules

- A function with parameters needs a JSDoc block with a typed `@param` for each one.
- A named function that returns a value needs `@returns`.
- A function with neither needs no block. A one-line `//` comment above it is enough, and is the existing style.
- Callbacks passed inline (`filter`, `forEach`, `addEventListener`) need nothing when their types are inferred.
- Shared object shapes are `@typedef`s in `types.js`. They are visible in every file, so don't import them or add a `/// <reference>`. `types.js` is not loaded by `index.html`, so never put running code in it.
- Don't add `//@ts-check`. `jsconfig.json` turns on strict checking for every `.js` file.

## What tsc already covers

Run the type check command in CLAUDE.md and use its errors instead of checking these by hand:

- a parameter with no type (TS7006), or a `@param` name with no matching parameter (TS8024)
- a returned value that doesn't match `@returns`, including a missing `null`, `undefined` or `Promise`
- a body that uses a parameter as a different type than its `@param`
- callers in `.js` files passing the wrong number or type of arguments
- a type name that doesn't exist

It does **not** report a missing `@returns`, `@param` tags in the wrong order, a wrong default value in `[name=value]`, or anything written in prose. It also doesn't check the `data-difficulty` values and element IDs in `index.html` that `game.js` uses. Check all of those by hand.

## What to look for

**Wrong** (in this order of importance):

1. A reason, constraint or guarantee the code no longer respects ("don't", "must", "only", "because", "No deltaTime"). The code may be the side that is wrong: see "Which side is wrong?".
2. A wrong unit or timing claim. Positions and sizes are native pixels (320x240), speeds are pixels per second and timers are seconds. Flag a "per second" value that isn't multiplied by `deltaTime`, or a comment that gives a per-frame value.
3. A description that says the function does something it doesn't: a different action, a removed side effect, a state it no longer resets.
4. A number or range in a comment that differs from the code, such as a timer range, cap, multiplier or percentage. Work out the result of the formula, don't just compare constants. The same claim can appear in more than one place, so Grep for it.
5. Gamepad button and axis comments that don't match the index beside them. The indices follow the W3C standard gamepad mapping: 0 = A, 8 = Select, 9 = Start, 14 = D-pad left, 15 = D-pad right, axis 0 = left stick X.
6. JSDoc tags that tsc misses (see above).
7. Inline comments next to code that changed underneath them, or that name a variable, function, file or element ID that was renamed or removed. Search for the name with Grep, including `index.html` and `style.css`, before calling it gone.
8. TODO/FIXME comments that describe something already done.

**Missing**:

- JSDoc required by the rules above.
- A unit on a new speed, time or distance constant, where the name doesn't give it.
- A non-obvious workaround, ordering or limit with no explanation. Ask the user for the reason. Never invent one.

**Unhelpful** (report, don't change):

- Restates the next line or the function name ("// Update bullets" above `updateBullets`). Where the JSDoc rules require the block, the fix is a better description, not removing it.
- Commented-out code.

Don't flag spelling, grammar or formatting unless it changes the meaning.

## Which side is wrong?

When a comment and the code disagree, don't assume the code is right.

- If the comment only describes what the code does (a name, a count, a parameter) and the code change was intended, the comment is wrong.
- If the comment states a reason, constraint or guarantee, treat the mismatch as a possible bug in the code. Don't rewrite or delete the comment. Report both sides and let the user decide, unless the user explicitly asked for that change in behaviour.
- CLAUDE.md records some deliberate choices, such as the unscaled alien drop. Code that matches it is not a bug.
- If you can't tell, report it as unclear.

There are no tests, so a possible bug found by reading is unconfirmed until someone plays the game. Say so when you report it.

## Report mode

When the user asks to check comments in a file, for example before starting work on it:

1. Read the whole file. If a claim depends on how a function is used, find its callers with Grep in `*.js` and `index.html`.
2. Run the type check command and include its errors for this file.
3. Report, per file:
   - **Possible bugs**: line link `[file.js:N](file.js#LN)`, the reason or guarantee in the comment, and how the code breaks it.
   - **Wrong**: line link, the comment, what the code does instead.
   - **Missing**: JSDoc gaps, then unexplained non-obvious code as questions for the user.
   - **Unhelpful**: line links grouped by kind, one line each.
4. Don't edit anything. Fixing existing comments is a separate change the user decides on.

## Check mode

After editing a `.js` file:

1. Look at `git diff HEAD` for the file, which includes staged changes. If `git status` shows the file as untracked, treat the whole file as changed. If the diff contains changes that aren't from this task, leave their comments alone.
2. Check only comments **in or directly next to changed lines**, plus the comment or JSDoc block above every function whose body or signature changed.
3. For each mismatch, decide which side is wrong (see above). Fix the comments that are wrong as part of the edit. Report possible bugs without changing the comment.
4. Check the removed lines. If a comment giving a reason was deleted and the reason still applies, restore it.
5. Add JSDoc to new functions where the rules require it. If new code has a non-obvious workaround, ordering or limit, comment the reason if you know it from the task; otherwise ask.
6. If a function's name, return value or side effects changed, Grep for its name in `*.js` and `index.html` and check the comments at its callers. Report wrong ones, don't edit them.
7. If the change affects something the documents describe, check them too and report anything out of date: `README.md` (controls, lives, points, speed), the instructions line in `index.html` (keys) and `CLAUDE.md` (architecture).
8. Run the type check command.
9. Don't touch comments outside the scope in step 2, even wrong ones. Mention them in one line so the user can decide.
10. In the final message, put possible bugs first. Then give one line per file: "Comments: up to date", or what was fixed and what was left outside the change.

## Add mode

Only when the user asks to add JSDoc to, or document, an existing file. Never start this mode as part of other work. Change comments only, never code.

1. Run `git status` and `git diff HEAD` for the file. If it has uncommitted changes, tell the user and ask whether to go on, because the JSDoc would be mixed into that work.
2. Read the whole file. Run the type check command and note the existing errors.
3. List the functions that break the JSDoc rules above. If the user asked for JSDoc on every function, list those without a block too.
4. Work out each type from evidence: the function body and its callers (use Grep, including `index.html`). If the evidence doesn't settle a type, use the widest type you can support, or `*`, and list it as a question. Never guess a type, unit or null case.
5. For an object shape used by more than one function, reuse a `@typedef` from `types.js`, or add one there.
6. Write the blocks:
   - Follow the style of the existing blocks. If a function has a `//` comment above it, move its text into the new block instead of keeping both.
   - Keep descriptions to one line where possible. Say what the name and types don't: units, null cases, side effects (DOM updates, module variables changed), allowed values.
   - If there is nothing extra to say, describe the result in a few plain words. Don't pad it.
   - Never invent a reason for odd code. List it as a question.
7. Leave other existing comments alone, apart from adding missing tags to an existing block. Report wrong ones as in report mode.
8. Run the type check command again. For each new error, decide whether the JSDoc or the code is wrong. Fix the JSDoc if it's wrong. If the code looks wrong, leave it and report a possible bug.
9. Check `git diff`. Every line you changed must be a comment. Undo anything else.
10. In the final message, give possible bugs first, then questions, then wrong comments left alone, then one line with the number of blocks and typedefs added.

For more than one file, finish and report one file at a time.
