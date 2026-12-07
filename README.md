# DubLow Claude mods

Two mods for Claude Code — the terminal, and the **Code tab** of the Claude
desktop app.

## [`usage-meters`](./usage-meters)

Your **5h** and **7d** plan-usage windows, this chat's **ctx** context fill and
the **prompt cache**, in one row above the message box. Rings on the desktop,
text in a terminal. `/plan-usage` says the same in words.

```
/plugin install usage-meters --marketplace jordon-sudo/Claude-Mods
```

## [`grok-enhancer`](./grok-enhancer)

Rewrites a rough prompt into a good one through **Grok** (xAI) and hands it
back above the message box **in a field you can edit** before it is sent.
Billed to your xAI account, not your Claude plan.

```
/plugin install grok-enhancer --marketplace jordon-sudo/Claude-Mods
```

Needs an xAI key, asked for in a masked box by `/plugin configure
grok-enhancer` and kept in secure storage. See the
[mod's README](./grok-enhancer) for the rest.

---

Both are MIT. Built by DubLow Digital.
