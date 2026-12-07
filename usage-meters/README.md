# Usage Meters

One row above your message box: your **5-hour** and **weekly** plan usage,
this chat's **context window**, and the **prompt cache**.

## Install

```
/plugin install usage-meters --marketplace jordon-sudo/Claude-Mods
```

Answer `y` to add the marketplace, then pick the user scope.

## What you see

Three rings, each named inside with its figure beside it — `5h`, `7d`, `ctx` —
then the prompt cache. The rings run green, amber, then red as a window fills.
On a terminal the same figures are drawn as text.

The cache reads `cache warm 45m left (1h)` while it holds, or `cache cold`
with how many tokens would refill it.

Everything refreshes after each message and every 30 seconds in between.

## In words

```
/plan-usage
```

Prints the same figures as lines, plus a rough session cost — a local
estimate, not your bill.

## Notes

- Needs a Claude subscription for the plan windows. They may read empty until
  Claude has answered once in the session.
- Runs in Claude Code: the terminal and the **Code tab** of the desktop app.

MIT. Built by DubLow Digital.
