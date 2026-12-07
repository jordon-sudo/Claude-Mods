# Master Prompt

One row above your message box in Claude Code: three rings showing how much of
your plan you have spent, the prompt cache, and a **Master Prompt** button that
rewrites a rough draft into a properly built prompt.

## The rings

Each ring carries its own name inside it and its figure in bold beside it, in
the style the app already uses for context, green under 60%, amber from 60%,
red from 85%:

- **5h** — the five-hour rate-limit window.
- **7d** — the weekly window.
- **ctx** — how full this conversation's context window is.

Beside them, the prompt cache: warm with the time left and its TTL, or cold
with the tokens the next request pays to refill it. Everything refreshes after
each turn and on a 30-second timer so the countdowns stay honest.

Run **/plan-usage** for the long form, which adds a rough estimate of what this
session has cost. That figure is priced locally at list rates — an estimate for
your own orientation, never your bill, and on a subscription your usage inside
the plan is not billed in dollars at all.

## The Master Prompt button

The button carries an orange sparkle and runs a colour a letter through a
repeating rainbow; hovering underlines it. It takes no keyboard shortcut.

Type a rough thought, press it, and the draft in the box is replaced by a
prompt built out of five pieces:

1. **The goal** — what you want and what it is for. "Explain photosynthesis" is
   weak; "Explain photosynthesis for a 10th-grade biology test tomorrow, in five
   bullet points" is the standard it aims at.
2. **The context** — who you are, what you already know, and the limits: word
   count, tone, reading level, deadline, rubric, brand. Anything concrete you
   pasted in is carried across word for word and never trimmed.
3. **The format** — bullets, a table, a 200-word paragraph, a step-by-step list,
   code, a draft email, with a length where length matters.
4. **An example** — a short "write it like this" sample, but only when your
   draft gives it something real to work from. It never invents one.
5. **Room for follow-ups** — one closing line asking Claude to state the
   assumptions it made, so your next message can correct them.

A piece with nothing real behind it is left out rather than filled with guesses,
and the five are never printed as headings — the result reads as one natural
request. **Undo** puts your own words back. Nothing is ever sent for you.

### It does not spend your Claude usage

The rewrite runs on Groq's free tier, not your Claude plan. You need a free key:

1. Sign up at **console.groq.com** — free, no card.
2. Create an API key.
3. Put it in your environment as `GROQ_API_KEY` and restart Claude Code.

Without the key the button tells you exactly this and spends nothing. The key is
read from the environment, so it never lands in this repository or in settings.

The model is `llama-3.3-70b-versatile`. `GROQ_MODEL` at the top of
`hooks/register.tsx` also takes `llama-3.1-8b-instant` (fastest),
`openai/gpt-oss-120b` (strongest) or `openai/gpt-oss-20b`. The instructions the
rewriter follows are the `META` string just below it — edit that to bend it to
your house style.

### Reading your message box

Some surfaces draw their own message box, and `$.prompt.read()` comes back empty
there however much you have typed. The mod also follows `prompt.edit` and
`prompt.change`, so it keeps the draft as you type and uses that when the read
sees nothing — the button works on your typed text either way.

If a surface takes neither route, the button says so instead of failing
quietly, and the rewrite still lands in the transcript so nothing is lost. The
command is the other way in, and never touches the message box at all:

```
/master-prompt blog post about our new roofing service, make it good
```

## Notes

The rate-limit rings are blank until you have sent at least one message — they
come from what the API reported on the last response — and stay blank on
accounts with no subscription windows to report.
