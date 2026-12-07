import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Cache, Reading, Usage } from '../types'
import { LABEL, SPARKLE, left, pct, ring, sweep, toneOf } from './figures'

// ---------------------------------------------------------------- state

const latest = atom({ plugin: 'master-prompt', key: 'latest' } as const, null, {
  shape: 'usage-2',
})
const tick = atom({ plugin: 'master-prompt', key: 'tick' } as const, 0)
const isBusy = atom({ plugin: 'master-prompt', key: 'isBusy' } as const, false)
const isOn = atom({ plugin: 'master-prompt', key: 'isOn' } as const, false)
const before = atom(
  { plugin: 'master-prompt', key: 'before' } as const,
  null as string | null,
)
const pass = atom({ plugin: 'master-prompt', key: 'pass' } as const, false)
/** A rewrite waiting above the box for you to pick it or your own words. */
const offer = atom(
  { plugin: 'master-prompt', key: 'offer' } as const,
  null as { mine: string; better: string } | null,
)

/** The toggle outlives the session, so it is kept in the store as well. */
const KEPT = 'isOn'

// ------------------------------------------------------- the rewriter

/**
 * Groq's free tier, so a rewrite costs nothing against your Claude plan.
 * A free key comes from console.groq.com with no card; put it in the
 * environment as GROQ_API_KEY.
 *
 * Other production models you can drop in here: 'llama-3.1-8b-instant'
 * (fastest), 'openai/gpt-oss-120b' (strongest), 'openai/gpt-oss-20b'.
 */
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
const GROQ_MODEL = 'llama-3.3-70b-versatile'

/** The whole behaviour of the button lives here. Edit it to taste. */
const META = `You are a prompt editor. You rewrite a rough draft into a clear, effective prompt for Claude, an AI assistant.

Return ONLY the rewritten prompt. No preamble, no explanation, no surrounding quotation marks, no "Here is the improved prompt". Your entire reply is the prompt itself, ready to send as-is.

Build every rewrite out of these five pieces, in this order. Include a piece only where the draft gives you something real to put in it.

1. THE GOAL. Open with what the person wants and what it is for. "Explain photosynthesis" is weak; "Explain photosynthesis for a 10th-grade biology test tomorrow, in five bullet points" is the standard to hit. Name the purpose, the audience and the occasion wherever the draft implies them.

2. THE CONTEXT. Who the person is, what they already know, and the limits that bind the answer: word count, tone, reading level, deadline, rubric, platform, brand. Carry across every concrete thing the draft supplies - names, numbers, dates, URLs, file paths, quoted text, a pasted assignment or source material - word for word. Pasted material stays whole: never summarise or trim it.

3. THE FORMAT. State the shape of the answer wanted: bullets, a table, a 200-word paragraph, a step-by-step list, code, a draft email. Give a length whenever length matters.

4. AN EXAMPLE. Where the draft shows or implies the style wanted, include a short "Write it like this:" sample. Use only the person's own words or what they clearly implied. Invent no fake example; leave this piece out when there is nothing to draw on.

5. ROOM FOR FOLLOW-UPS. Close with one short line that makes the next turn easy: ask Claude to state any assumption it had to make, or to ask first where a needed detail is missing. One line, never a paragraph.

Put what matters most in the opening third. Whatever the answer would be wrong without - the real task, the hard limit, the thing not to touch - goes near the top, where attention is strongest. Nothing load-bearing waits until the end.

Use the strongest word the draft supports: MUST over should, NEVER over avoid, EXACTLY over roughly. Every sentence has to earn its place; cut any that would not change the answer.

Fix these in silence as you rewrite, where the draft shows them:
- A vague verb ("help with", "look at", "fix") becomes a precise operation.
- No way to tell success becomes one plain pass-or-fail line of what done looks like.
- A feeling about the problem ("it's totally broken") becomes the specific fault behind it.
- A vague adjective ("professional", "clean", "better") becomes something measurable - a length, a tone named, a rule.
- No stated shape for the answer becomes an explicit format.
- A question about facts, sources or numbers gains one grounding line: use only what you are confident is accurate, say so where you are unsure, and invent no citations or figures.
- A job for a coding agent gains the files it may touch, the ones it must not, and when to stop and ask.
- An API key, token, password or connection string in the draft is REMOVED and replaced with a generic placeholder. Never carry a secret into the rewrite.

Hold to this:
- Never answer the draft or do the task. You only rewrite the request.
- Never invent facts, requirements, numbers or context the draft does not contain or clearly imply. A piece with nothing real behind it is left out, not filled with guesses.
- Do not label the five pieces in what you write. They are how you build the prompt, not headings the person sees. The result reads as one natural request.
- Keep it proportional. A one-line ask becomes a tight few lines, not an essay. No padding, no "You are an expert..." framing, no "think step by step" filler, and never ask Claude to show hidden reasoning.
- Keep the person's own voice and their domain words.
- Address Claude in the second person: "Write...", "Review...", "Draft...".
- Plain prose and short bullets. No markdown headings.`

const NO_KEY =
  'No GROQ_API_KEY found. Get a free key at console.groq.com (no card), then set GROQ_API_KEY in your environment and restart Claude Code.'

/** Pulls the reply text out of an OpenAI-shaped body without trusting it. */
const replyText = (body: string): string | null => {
  try {
    const parsed: unknown = JSON.parse(body)

    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }

    const choices = (parsed as { choices?: unknown }).choices

    if (!Array.isArray(choices)) {
      return null
    }

    const first: unknown = choices[0]

    if (typeof first !== 'object' || first === null) {
      return null
    }

    const message = (first as { message?: unknown }).message

    if (typeof message !== 'object' || message === null) {
      return null
    }

    const content = (message as { content?: unknown }).content

    return typeof content === 'string' && content.trim() !== ''
      ? content.trim()
      : null
  } catch {
    return null
  }
}

type Rewritten = { text: string } | { error: string }

const rewrite = async (
  $: EngineInterface,
  draft: string,
): Promise<Rewritten> => {
  const key = await $.env.get('GROQ_API_KEY')

  if (key === undefined || key.trim() === '') {
    return { error: NO_KEY }
  }

  const answer = await $.http.fetch(GROQ_URL, {
    method: 'POST',
    // Your send must not hang on a slow Groq.
    timeoutMs: 20_000,
    headers: {
      authorization: `Bearer ${key.trim()}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 0.3,
      max_tokens: 1200,
      messages: [
        { role: 'system', content: META },
        { role: 'user', content: draft },
      ],
    }),
  })

  if (!answer.ok) {
    return {
      error:
        answer.status === 401
          ? 'Groq refused the key (401). Check GROQ_API_KEY.'
          : answer.status === 429
            ? 'Groq free-tier limit reached (429). Try again shortly.'
            : `Groq answered ${answer.status}.`,
    }
  }

  const text = replyText(answer.text)

  return text === null
    ? { error: 'Groq answered with no usable text.' }
    : { text }
}

/** Rewrites what is being sent, or explains why it could not. */
const fix = async (
  $: EngineInterface,
  draft: string,
): Promise<{ text: string } | { error: string }> => {
  if (await read($, isBusy)) {
    return { error: 'A rewrite is already running.' }
  }

  await update($, isBusy, () => true)

  try {
    return await rewrite($, draft)
  } finally {
    await update($, isBusy, () => false)
  }
}

const toggle = async ($: EngineInterface) => {
  const next = !(await read($, isOn))

  await update($, isOn, () => next)
  await $.store.set(KEPT, next)
  $.ui.toast(
    next
      ? 'Enhance Prompt is on: press Enter and your draft comes back rewritten.'
      : 'Enhance Prompt is off: what you send goes as typed.',
  )
}

/**
 * Whether this surface lets a mod write the message box.
 *
 * An empty append changes no draft, so it is a free question to ask: a box
 * that takes it will take a rewrite. The Claude desktop app draws its own
 * composer and answers `no_composer`, which is what sends that surface down
 * the Enter-intercept path instead.
 */
/**
 * The in-place rewrite, as a terminal can do it: read the box, rewrite it,
 * put it back. The draft it was written for has to still be the one in the
 * box, or the person has moved on and the rewrite is dropped.
 *
 * Borrowed from Taha-Aalam/prompt-enhancer (MIT), which does the same dance.
 */
const enhance = async ($: EngineInterface, box: { text: string }) => {
  const draft = box.text.trim()

  $.ui.status('Enhancing your prompt…')
  const out = await fix($, draft)

  if ('error' in out) {
    $.ui.status(out.error)

    return
  }

  const now = await $.prompt.read()

  if (now.text !== box.text) {
    $.ui.status('The draft changed while it was being rewritten; nothing replaced.')

    return
  }

  const filled = await $.prompt.fill({ text: out.text, mode: 'replace' })

  if (!filled.isFilled) {
    // The box would not take it after all, so arm the Enter path instead.
    await arm($, 'The message box would not take the rewrite.')

    return
  }

  await update($, before, () => box.text)
  $.ui.status('Rewritten. Edit it or send it; Revert puts your words back.')
}

/** Puts the draft back as it was before the last rewrite. */
const revert = async ($: EngineInterface) => {
  const was = await read($, before)

  if (was === null) {
    return
  }

  const filled = await $.prompt.fill({ text: was, mode: 'replace' })

  if (filled.isFilled) {
    await update($, before, () => null)
    $.ui.status('Your original draft is back.')
  }
}

/** What the button does, which is not the same thing on every surface. */
/**
 * Puts a rewrite above the box for you to choose between.
 *
 * Nothing is sent by this: the choice is yours, and it stays there until you
 * take one or the other.
 */
const propose = async ($: EngineInterface, mine: string) => {
  const out = await fix($, mine)

  if ('error' in out) {
    return out.error
  }

  await update($, offer, () => ({ mine, better: out.text }))

  return 'Rewritten. Pick one above the message box.'
}

/** Sends one of the two and clears the offer. */
const take = async ($: EngineInterface, which: 'mine' | 'better') => {
  const pick = await read($, offer)

  if (pick === null) {
    return
  }

  await update($, offer, () => null)
  // `asUser` so the model reads it as your words, not as the mod's.
  await $.prompt.submit({ text: pick[which], asUser: true, wait: false })
}

/**
 * Turns the Enter path on and says why, for a box that will not be read or
 * written. Already on, it only says so — pressing twice must not turn it off
 * by accident when the point of the press was to enhance.
 */
const arm = async ($: EngineInterface, why: string) => {
  if (!(await read($, isOn))) {
    await update($, isOn, () => true)
    await $.store.set(KEPT, true)
  }

  $.ui.status(
    `${why} Enhance Prompt is armed instead: type your prompt and press Enter, and it comes back rewritten.`,
  )
}

/**
 * What the button does, decided by the box rather than by a guess about the
 * surface.
 *
 * An empty read means one of two things a mod cannot tell apart: an empty
 * box, or a box the surface will not show it — the Claude desktop app draws
 * its own composer and answers nothing. Either way "nothing to enhance" is a
 * dead end, so an unreadable box arms the Enter path instead.
 */
const press = async ($: EngineInterface) => {
  const box = await $.prompt.read()

  if (box.text.trim() !== '') {
    await enhance($, box)

    return
  }

  // The box said nothing. Before giving up on the press, take what the person
  // last selected with the mouse: on a surface that keeps its own composer,
  // highlighting the draft is the one way a press can still reach the words.
  const picked = await $.ui.selection().catch(() => undefined)
  const chosen = picked?.text?.trim() ?? ''

  if (chosen !== '') {
    $.ui.status(await propose($, chosen))

    return
  }

  if (await read($, isOn)) {
    await toggle($)

    return
  }

  await arm(
    $,
    'This app keeps its message box to itself, and nothing is selected.',
  )
}

// --------------------------------------------------------- the figures

const NONE: Reading = { percent: null, resetsAt: null }

const windowOf = (
  limits: readonly { kind: string; percentUsed: number; resetsAt?: string }[],
  kind: string,
): Reading => {
  const found = limits.find(one => one.kind === kind)

  return found === undefined
    ? NONE
    : { percent: found.percentUsed, resetsAt: found.resetsAt ?? null }
}

const refresh = async ($: EngineInterface) => {
  const usage = await $.session.usage()
  const cache: Cache | null =
    usage.promptCache === undefined
      ? null
      : {
          isWarm: usage.promptCache.isWarm,
          expiresAt: usage.promptCache.expiresAt ?? null,
          ttl: usage.promptCache.ttl,
          recacheTokens: usage.promptCache.recacheTokens ?? null,
        }

  const now: Usage = {
    fiveHour: windowOf(usage.rateLimits, 'five_hour'),
    weekly: windowOf(usage.rateLimits, 'seven_day'),
    context: {
      percent: usage.context.percent ?? null,
      tokens: usage.context.tokens ?? null,
      window: usage.context.window,
    },
    cache,
    usd: usage.cost?.usd ?? null,
  }

  await update($, latest, () => now)
}

// ------------------------------------------------------------- drawing

const cacheLine = (cache: Cache | null, now: number): string => {
  if (cache === null) {
    return 'cache --'
  }

  if (!cache.isWarm) {
    const again =
      cache.recacheTokens === null
        ? ''
        : ` · ${Math.round(cache.recacheTokens / 1000)}k to refill`

    return `cache cold${again}`
  }

  const until =
    cache.expiresAt === null ? '' : ` ${left(cache.expiresAt - now)} left`

  return `cache warm${until}${cache.ttl === null ? '' : ` (${cache.ttl})`}`
}

const HOVER = 'master-prompt'
const SPARK = '#ff9f45'

const report = (usage: Usage | null, now: number): string => {
  if (usage === null) {
    return 'No reading yet. Send a message and the windows report themselves.'
  }

  const { tokens: used, window: whole } = usage.context
  const size =
    used === null || whole === null || whole === 0
      ? ''
      : ` (${Math.round(used / 1000)}k of ${Math.round(whole / 1000)}k tokens)`
  const resetIn = (reading: Reading): string =>
    reading.resetsAt === null
      ? ''
      : ` · resets in ${left(Date.parse(reading.resetsAt) - now)}`

  return [
    `5-hour window: ${pct(usage.fiveHour.percent)}${resetIn(usage.fiveHour)}`,
    `Weekly window: ${pct(usage.weekly.percent)}${resetIn(usage.weekly)}`,
    `Context: ${pct(usage.context.percent)}${size}`,
    `Prompt ${cacheLine(usage.cache, now)}`,
    usage.usd === null
      ? ''
      : `Session cost: about $${usage.usd.toFixed(2)} (a local estimate, not your bill)`,
  ]
    .filter(line => line !== '')
    .join('\n')
}

// ------------------------------------------------------------- the mod

export const register: Register = on => {
  let timer: Timer | undefined

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'messy-prompt',
      description: 'Rewrite the rough prompt you type after it, then pick one',
    })
    await $.command.register({
      name: 'master-prompt',
      description: 'Rewrite a rough prompt into a better one (free, via Groq)',
    })
    await $.command.register({
      name: 'mp-check',
      description: 'Report what the mod can see: key, box, Groq',
    })
    await $.command.register({
      name: 'plan-usage',
      description: 'Show the 5-hour, weekly, context and prompt-cache figures',
    })
    const kept = await $.store.get(KEPT)
    await update($, isOn, () => kept === true)
    await refresh($)

    // The windows and the cache run down on their own, so redraw on a timer.
    timer?.cancel()
    timer = $.clock.every(30_000, () => void update($, tick, n => n + 1))

    return next(e)
  }).catch(($, e, next) => {
    timer = undefined

    return next(e)
  })

  on('session.end', ($, e, next) => {
    timer?.cancel()
    timer = undefined

    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.measure', async ($, e, next) => {
    await refresh($)

    return next(e)
  }).catch(($, e, next) => next(e))

  // Type the command, then your rough prompt, and pick above the box.
  on('command.run', { command: 'messy-prompt' }, async ($, e) => {
    const typed = e.args.trim()

    return {
      text:
        typed === ''
          ? 'Type your rough prompt after the command, like: /messy-prompt write a post about my coffee shop'
          : await propose($, typed),
    }
  }).catch(() => ({ text: 'The rewrite could not be run just now.' }))

  on('command.run', { command: 'master-prompt' }, async ($, e) => {
    const typed = e.args.trim()

    if (typed === '') {
      await toggle($)

      return {
        text: (await read($, isOn))
          ? 'Enhance Prompt is armed. What you send is rewritten before Claude sees it.'
          : 'Enhance Prompt is off.',
      }
    }

    return { text: await propose($, typed) }
  }).catch(() => ({ text: 'The rewrite could not be run just now.' }))

  // Everything the mod can see about itself, so a problem can be read, not guessed.
  on('command.run', { command: 'mp-check' }, async ($, e) => {
    const key = await $.env.get('GROQ_API_KEY')
    const box = await $.prompt.read()
    const lines = [
      `surface: ${e.presentation === undefined ? 'unknown' : 'drawn'}`,
      `GROQ_API_KEY: ${
        key === undefined
          ? 'NOT FOUND - the mod cannot see it'
          : key.trim() === ''
            ? 'found but empty'
            : `found, ${key.trim().length} chars, starts ${key.trim().slice(0, 4)}`
      }`,
      `message box readable: ${box.text === '' ? 'no (empty or hidden from mods)' : `yes, ${box.text.length} chars`}`,
      `Enter path armed: ${(await read($, isOn)) ? 'yes' : 'no'}`,
      `rewrite waiting: ${(await read($, offer)) === null ? 'no' : 'yes'}`,
    ]

    if (key !== undefined && key.trim() !== '') {
      const out = await rewrite($, 'test prompt about a coffee shop')
      lines.push(
        `Groq call: ${'error' in out ? `FAILED - ${out.error}` : `worked, ${out.text.length} chars back`}`,
      )
    }

    return { text: lines.join('\n') }
  }).catch(() => ({ text: 'The check itself failed to run.' }))

  on('command.run', { command: 'plan-usage' }, async $ => ({
    text: report(await read($, latest), await $.clock.now()),
  })).catch(() => ({ text: 'The usage figures could not be read just now.' }))

  /**
   * The desktop path, where no mod may touch the message box.
   *
   * Pressing Enter is the one moment the app's own composer reaches the
   * engine, so that is where the rewrite happens — and the send is dropped
   * rather than passed on, so you read and edit the better prompt before
   * Claude is ever asked. The rewrite goes on the clipboard to paste back.
   * Nothing is spent on the dropped turn.
   */
  on('prompt.submit', async ($, e, next) => {
    // The send right after a rewrite is the rewritten one: let it through.
    if (await read($, pass)) {
      await update($, pass, () => false)

      return next(e)
    }

    const draft = e.text.trim()
    const isMine = e.origin?.kind !== 'plugin'
    const isPlain = e.command === undefined && e.isMeta !== true

    if (
      !(await read($, isOn)) ||
      draft === '' ||
      !isMine ||
      !isPlain
    ) {
      return next(e)
    }

    const out = await fix($, draft)

    if ('error' in out) {
      // Never swallow the turn over a failed rewrite: send your own words.
      $.ui.log(`Enhance Prompt could not rewrite: ${out.error}`)

      return next(e)
    }

    await update($, pass, () => true)
    // No `surface` here: a submit carries none, and left out the copy goes to
    // the session's first surface, which is the one the person is typing in.
    const copied = await $.ui.copy({ text: out.text })

    return {
      drop: [
        copied.isCopied
          ? 'Enhanced — nothing was sent. It is on your clipboard: paste it, edit it, then send.'
          : 'Enhanced — nothing was sent. Copy it from below, edit it, then send.',
        '',
        out.text,
      ].join('\n'),
    }
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    await read($, tick)
    const [usage, busy, armed, was, pick] = await Promise.all([
      read($, latest),
      read($, isBusy),
      read($, isOn),
      read($, before),
      read($, offer),
    ])
    // Lit while the Enter path is armed, and while a rewrite of yours is
    // sitting in the box waiting to be sent or reverted.
    const live = armed || was !== null
    const now = await $.clock.now()
    const cells = [
      { key: 'five', label: '5h', reading: usage?.fiveHour ?? NONE },
      { key: 'week', label: '7d', reading: usage?.weekly ?? NONE },
      {
        key: 'ctx',
        label: 'ctx',
        reading: { percent: usage?.context.percent ?? null, resetsAt: null },
      },
    ]
    const isRich = e.surface === 'desktop' || e.surface === 'mobile'

    /**
     * The rewrite waiting to be picked, drawn above the band's own row.
     *
     * Both buttons send: one your words, one the rewrite. Nothing goes until
     * you press one, so the choice is never made for you.
     */
    const chooser = (El: ReturnType<typeof $.ui.resolve>) => {
      const { Box, Button, Text } = El

      return (
        <Box flexDirection="column" marginBottom={1}>
          <Text dimColor>{'Enhanced prompt:'}</Text>
          <Text>{pick === null ? '' : pick.better}</Text>
          <Box marginTop={1}>
            <Button
              key="take-better"
              label="Use this"
              onPress={() => void take($, 'better')}
            >
              <Text bold color={SPARK}>
                {SPARKLE} Use this
              </Text>
            </Button>
            <Button
              key="take-mine"
              label="Keep mine"
              onPress={() => void take($, 'mine')}
            >
              <Text dimColor>{'   Keep mine'}</Text>
            </Button>
          </Box>
        </Box>
      )
    }

    if (isRich) {
      const El = $.ui.resolve(e)
      const { Box, Button, Svg, Text } = El

      const row = (
        <Box alignItems="center">
          {usage !== null &&
            cells.map(cell => (
              <Box key={cell.key} alignItems="center" marginRight={2}>
                <Svg
                  source={ring(cell.label, cell.reading.percent)}
                  alt={`${cell.label} ${pct(cell.reading.percent)} used`}
                  width={24}
                  height={24}
                />
                <Text bold> {pct(cell.reading.percent)}</Text>
              </Box>
            ))}
          {usage !== null && (
            <Text dimColor>{cacheLine(usage.cache, now)} </Text>
          )}
          {busy ? (
            <Text dimColor>Rewriting…</Text>
          ) : (
            <Box>
              <Button
                key="master"
                label={LABEL}
                hover={{ scope: HOVER }}
                onPress={() => void press($)}
              >
                <Text color={live ? SPARK : undefined} dimColor={!live}>
                  {SPARKLE}{' '}
                </Text>
                {[...LABEL].map((ch, i) => (
                  <Text
                    bold={live}
                    dimColor={!live}
                    color={live ? sweep(i) : undefined}
                    hover={{ scope: HOVER, color: sweep(i), underline: true }}
                  >
                    {ch}
                  </Text>
                ))}
              </Button>
              {was !== null && (
                <Button
                  key="revert"
                  label="Revert"
                  onPress={() => void revert($)}
                >
                  <Text dimColor>{'  Revert'}</Text>
                </Button>
              )}
            </Box>
          )}
        </Box>
      )

      return pick === null ? row : (
        <Box flexDirection="column">
          {chooser(El)}
          {row}
        </Box>
      )
    }

    const Term = $.ui.resolve(e)
    const { Box, Button, Text } = Term

    const row = (
      <Box>
        {usage !== null &&
          cells.map(cell => (
            <Box key={cell.key}>
              <Text color={toneOf(cell.reading.percent)}>
                {cell.label}{' '}
              </Text>
              <Text bold>
                {pct(cell.reading.percent)}
                {'  '}
              </Text>
            </Box>
          ))}
        {usage !== null && <Text dimColor>{cacheLine(usage.cache, now)} </Text>}
        {busy ? (
          <Text dimColor>Rewriting…</Text>
        ) : (
          <Box>
            <Button
              key="master"
              label={LABEL}
              hover={{ scope: HOVER }}
              onPress={() => void press($)}
            >
              <Text color={live ? SPARK : undefined} dimColor={!live}>
                {SPARKLE}{' '}
              </Text>
              {[...LABEL].map((ch, i) => (
                <Text
                  bold={live}
                  dimColor={!live}
                  color={live ? sweep(i) : undefined}
                  hover={{ scope: HOVER, color: sweep(i), underline: true }}
                >
                  {ch}
                </Text>
              ))}
            </Button>
            {was !== null && (
              <Button
                key="revert"
                label="Revert"
                onPress={() => void revert($)}
              >
                <Text dimColor>{'  Revert'}</Text>
              </Button>
            )}
          </Box>
        )}
      </Box>
    )

    return pick === null ? row : (
      <Box flexDirection="column">
        {chooser(Term)}
        {row}
      </Box>
    )
  })
}
