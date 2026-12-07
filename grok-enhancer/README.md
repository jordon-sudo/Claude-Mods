# Grok Enhancer

Rewrites your rough prompt into a good one through **Grok** (xAI), and hands it
back **above the message box in an editable field** so you can change it before
Claude ever sees it.

Billed to your xAI account, not your Claude plan.

## Install

```
/plugin install grok-enhancer --marketplace jordon-sudo/Claude-Mods
```

Answer `y` to add the marketplace, then pick the user scope.

## Your xAI key

Get one at [console.x.ai](https://console.x.ai) → **API Keys**. Then:

```
/plugin configure grok-enhancer
```

A masked box asks for it, and Claude Code keeps it in **secure storage** — not
in `settings.json`, not in this repository. If you would rather set it
yourself, the mod also reads an `XAI_API_KEY` environment variable; the setting
wins when both are present.

Check it took:

```
/grok-check
```

That reports the key's length and first four characters (never the key), the
model, the mode, and the result of one real call.

## Using it

**Three ways in, all on by default.**

| | what it does |
|---|---|
| `/grok <your rough text>` | rewrite that text, one off |
| `++<your rough text>` then Enter | rewrite that one message |
| the **✨ Grok mode** button, or `/grok-mode` | rewrite every message until you turn it off |

Whichever you use, Grok's version appears above the message box in a field you
can **edit**. Press Enter there to send it, **Keep mine instead** to send your
own words, or **Discard** to drop it. Nothing is sent until you choose.

## Your profile

```
/grok-profile 10th grader, studying for a bio test tomorrow
```

Saved on your machine and sent with every rewrite, so the **Context** part
fills itself. Run it bare to see what is saved.

## The five parts

Grok is told to build every rewrite out of these, skipping any the draft gives
it nothing for:

1. **Goal** — what you want and what it is for
2. **Context** — who you are, what you know, the limits
3. **Format** — bullets, a table, a 200-word paragraph, numbered steps
4. **Example** — a short sample of the style you want
5. **Follow-ups** — short reactions like "shorter" or "you skipped part 2"
   become one revision request about the last answer, not a fresh ask

It never invents facts about you: a missing detail becomes a
`[bracketed placeholder]` for you to fill, and any key or password in your
draft is replaced rather than carried along.

## Settings

`/plugin configure grok-enhancer`

- **xAI API key** — masked, in secure storage
- **Grok model** — `grok-4.7` by default; change it when xAI's lineup moves
- **What happens on Enter** — `review` (default: edit it first) or `swap`
  (send the rewrite straight away, no review)

## If something goes wrong

Your message is never trapped. No key, a refused key, a rate limit, a timeout —
each says why and sends **your own words** instead. Slash commands are never
sent to xAI.

## Where it runs

Claude Code only: the terminal, and the **Code tab** of the Claude desktop app.
Not the regular Chat tab, and not claude.ai — mods cannot reach those.

## What is not built

- **Chat history as context.** The plan called for sending the last few turns.
  There is no `$.session.messages()` in this build of the API, so follow-ups
  are detected from your wording alone.
- **A button inside the composer row.** `BesidePrompt` draws beside the message
  box on the desktop, but its cells take only `Box` and `Text` — no buttons,
  and it never has the keyboard. The ✨ button sits in the row above instead.

MIT. Built by DubLow Digital.
