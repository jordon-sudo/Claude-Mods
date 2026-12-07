# DubLow Claude mods

One mod for Claude Code — the CLI and the desktop app — that changes the row
above your message box.

**[`master-prompt`](./master-prompt)** draws a single row holding:

- three rings — your **5h** and **7d** plan-usage windows and this chat's
  **ctx** context fill, each named inside the ring with its figure beside it;
- the prompt cache, warm or cold, with the time or tokens left;
- an **✦ Enhance Prompt** button that rewrites a rough draft into a properly
  built prompt — goal, context, format, example, room for follow-ups.

In a terminal the button rewrites the box in place, with a **Revert** beside
it. In the Claude desktop app, which draws its own message box no mod may
write, the button arms instead: press Enter and the send is held back, the
rewrite handed to you on the clipboard to paste, edit and send yourself.

The rewrite runs on **Groq's free tier**, so it costs nothing against your
Claude plan. See the [mod's README](./master-prompt) for the one-time key setup
and everything else.

## Installing

In a terminal session, at the prompt:

```
/plugin install master-prompt --marketplace jordon-sudo/Claude-Mods
```

From a shell instead:

```
claude plugin install master-prompt --marketplace jordon-sudo/Claude-Mods
```

In the **desktop app**, where `/plugin` does not run: click **+** next to the
message box, then **Plugins**, then **Add marketplace** with
`jordon-sudo/Claude-Mods`, then **Add plugin**.

If you set this repository to private, installing it needs a GitHub account
that can read it and a machine that already holds a git credential for
github.com — an SSH key, or `gh auth login` followed by `gh auth setup-git`.
The install never prompts for one. While the repository is public, anyone with
the link can read the code and install the mod, no credential needed.

## Licence

MIT. See [LICENSE](./LICENSE).
