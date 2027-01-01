# Add mode

Only when the user asks to add JSDoc to, or document, an existing file. Never start this mode as part of other work. Change comments only, never code. The JSDoc rules and "Which side is wrong?" in [SKILL.md](SKILL.md) apply here too.

1. Run `git diff HEAD` and `git status` for the file. If it has uncommitted changes, tell the user and ask whether to go on, because the JSDoc would be mixed into that work.
2. Read the whole file. Run the type check and note the existing errors.
3. List the functions that break the JSDoc rules. If the user asked for JSDoc on every function, list those without a block too.
4. Work out each type from the function body and its callers (use Grep, including `index.html`). If the evidence doesn't settle a type, use the widest type you can support, or `*`, and list it as a question. Never guess a type, unit or null case.
5. For an object shape used by more than one function, reuse a `@typedef` from `types.js`, or add one there.
6. Write the blocks:
   - Follow the style of the existing blocks. If a function has a `//` comment above it, move its text into the new block instead of keeping both.
   - Keep descriptions to one line where possible. Say what the name and types don't: units, null cases, side effects (DOM updates, module variables changed), allowed values.
   - If there is nothing extra to say, describe the result in a few plain words. Don't pad it.
   - Never invent a reason for odd code. List it as a question.
7. Leave other existing comments alone, apart from adding missing tags to an existing block. Report wrong ones as in report mode.
8. Run the type check again. For each new error, decide whether the JSDoc or the code is wrong. Fix the JSDoc if it's wrong. If the code looks wrong, leave it and report a possible bug.
9. Check `git diff`. Every line you changed must be a comment. Undo anything else you changed.
10. In the final message, give possible bugs first, then questions, then wrong comments left alone, then one line with the number of blocks and typedefs added.

For more than one file, finish and report one file at a time.
