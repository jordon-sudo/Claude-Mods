# Master Prompt

A button that sits above your message box in Claude Code and rewrites whatever
you have typed into a clearer, stronger prompt before you send it.

Type a rough thought — "blog post about our new roofing service, make it good" —
press **✨ Improve prompt**, and the draft in the box is replaced by a properly
structured prompt: the task stated plainly, your concrete details kept word for
word, the audience and tone and output format spelled out. You read it over,
edit anything you like, and hit send yourself. Nothing is sent on your behalf.

## Using it

- **✨ Improve prompt** — rewrites the draft in the box. Hotkey `i` while the
  band is focused.
- **Undo** — appears after a rewrite and puts your original words back. Hotkey `u`.
- **/improve** — the same rewrite as a slash command.

An empty box does nothing but tell you to type something first. If the rewrite
fails or comes back empty, your draft is left exactly as it was.

## Tuning it

Both knobs are at the top of `hooks/register.tsx`:

- `MODEL` — `sonnet` by default. `haiku` is cheaper and faster, `opus` gives the
  strongest rewrite.
- `META` — the instructions the rewriter follows. Edit this to bend the house
  style: add your brand voice, ban words you hate, change how long the rewrites
  run.

Each rewrite is a small model call billed to your own account.
