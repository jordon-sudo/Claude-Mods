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

## How to use it

**Press the button**, or type `/messy-prompt` and then your rough prompt.

Where the box cannot be read, the button falls back to whatever you last
selected with the mouse: highlight your draft, press **✦ Enhance Prompt**.

```
/messy-prompt write a post about my coffee shop
```

The rewrite appears **above your message box** with two buttons: **✦ Use this**
and **Keep mine**. Nothing is sent until you press one — the choice is yours,
and whichever you pick goes as your own words.

That works everywhere, the Claude desktop app included, because you hand the
mod your text rather than it reading your box.

### The button

**In a terminal** the box is readable, so pressing **✦ Enhance Prompt**
rewrites what you typed in place, with a **Revert** beside it.

**In the Claude desktop app** no mod may read or write the message box — it
draws its own, and the engine refuses (`no_composer`). There the button arms
instead: press it once, then type and press Enter, and the send is held back,
rewritten, and handed to you on the clipboard to paste and send yourself.
Press it again with an empty box to disarm.

## Commands

- `/messy-prompt <your rough text>` — rewrite it and pick above the box
- `/master-prompt` — enhance the box (terminal), or arm and disarm (desktop)
- `/master-prompt <your rough text>` — the same as `/messy-prompt`
- `/plan-usage` — the figures in words

## What it builds

Every rewrite is made of five pieces, where the draft gives it something real
for each: the goal, the context, the format, an example, and one line leaving
room for follow-ups. Whatever matters most goes in the opening third. It never
answers your draft, never invents facts you did not give it, and strips any
API key or password out of the rewrite rather than carrying it along.

## Credit

The `/messy-prompt` flow — type the command before your rough prompt, see the
rewrite above the box, pick which one to use — follows
[zachdoesai.com/guides/claude-mods](https://zachdoesai.com/guides/claude-mods).
The in-place rewrite — read the box, rewrite, write it back, offer a revert —
follows [Taha-Aalam/prompt-enhancer](https://github.com/Taha-Aalam/prompt-enhancer)
(MIT). The rewriter's instructions draw on
[nidhinjs/prompt-master](https://github.com/nidhinjs/prompt-master) (MIT).

MIT. Built by DubLow Digital.
