# Master Prompt

One row above your message box: your plan usage, your context window, your
prompt cache, and an **✦ Enhance Prompt** button that rewrites a rough draft
into a good prompt — through a free Groq model, so it costs nothing against
your Claude plan.

## Install

```
/plugin install master-prompt --marketplace jordon-sudo/Claude-Mods
```

Answer `y` to add the marketplace, then pick the user scope.

## The free key

The rewrite runs on [Groq](https://console.groq.com), which is free and needs
no card. Make a key there and put it in your environment:

```bash
export GROQ_API_KEY=gsk_your_key_here
```

Without it the button says where to get one and spends nothing.

## The band

Three rings with the figure beside each — `5h`, `7d` and `ctx` — then the
prompt cache, then the button. The rings go green, amber, red as a window
fills. The button's letters run a rainbow when you hover.

## How the button works

It depends on where you run Claude Code, and not by choice — the Claude
desktop app draws its own message box, and the engine refuses any mod that
tries to write it (`no_composer`). So the mod asks the box once, at session
start, and takes whichever path that surface allows.

**In a terminal — the box is rewritten in place.**
Type a rough prompt, press **✦ Enhance Prompt**, and the better version
replaces it in the box. Read it, edit it, send it when you want. A **Revert**
button appears beside it to put your own words back.

**In the Claude desktop app — press Enter and get it back to paste.**
Press the button once to arm it (the letters light up). Then type and hit
Enter: **nothing is sent**. The draft is rewritten, the send is dropped, the
better prompt is shown and placed on your clipboard. Paste it, edit it, send
it — that send goes through untouched. No usage is spent on the dropped turn.

Press the button again to disarm it and send as you type.

## Commands

- `/master-prompt` — enhance the box (terminal), or arm and disarm (desktop)
- `/master-prompt <your rough text>` — rewrite that text and print it, no box needed
- `/plan-usage` — the figures in words

## What it builds

Every rewrite is made of five pieces, where the draft gives it something real
for each: the goal, the context, the format, an example, and one line leaving
room for follow-ups. Whatever matters most goes in the opening third. It never
answers your draft, never invents facts you did not give it, and strips any
API key or password out of the rewrite rather than carrying it along.

## Credit

The in-place rewrite — read the box, rewrite, write it back, offer a revert —
follows [Taha-Aalam/prompt-enhancer](https://github.com/Taha-Aalam/prompt-enhancer)
(MIT). The rewriter's instructions draw on
[nidhinjs/prompt-master](https://github.com/nidhinjs/prompt-master) (MIT).

MIT. Built by DubLow Digital.
