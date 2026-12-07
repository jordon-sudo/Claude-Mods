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
const original = atom(
  { plugin: 'master-prompt', key: 'original' } as const,
  null,
)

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

Hold to this:
- Never answer the draft or do the task. You only rewrite the request.
- Never invent facts, requirements, numbers or context the draft does not contain or clearly imply. A piece with nothing real behind it is left out, not filled with guesses.
- Do not label the five pieces in what you write. They are how you build the prompt, not headings the person sees. The result reads as one natural request.
- Keep it proportional. A one-line ask becomes a tight few lines, not an essay. No padding, no "You are an expert..." framing, no "think step by step" filler.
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

const improve = async (
  $: EngineInterface,
  fallback: string,
): Promise<string> => {
  if (await read($, isBusy)) {
    return 'A rewrite is already running.'
  }

  const box = await $.prompt.read()
  const draft = (box.text.trim() === '' ? fallback : box.text).trim()

  if (draft === '') {
    $.ui.toast('Nothing to improve: type a rough prompt first.')

    return 'The message box read as empty.'
  }

  await update($, isBusy, () => true)

  try {
    const out = await rewrite($, draft)

    if ('error' in out) {
      $.ui.toast(out.error)

      return out.error
    }

    const filled = await $.prompt.fill({ text: out.text, mode: 'replace' })

    if (!filled.isFilled) {
      // Recoverable either way: the rewrite goes to the transcript.
      $.ui.log(`Master Prompt rewrote your draft as:\n\n${out.text}`)
      $.ui.toast(
        `The message box would not take it (${filled.refusal ?? 'unknown'}); the rewrite is in the transcript.`,
      )

      return out.text
    }

    await update($, original, () => draft)

    return 'Prompt improved. Read it over, then send.'
  } finally {
    await update($, isBusy, () => false)
  }
}

const undo = async ($: EngineInterface) => {
  const was = await read($, original)

  if (was === null) {
    return
  }

  await $.prompt.fill({ text: was, mode: 'replace' })
  await update($, original, () => null)
  $.ui.toast('Your original draft is back.')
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
  // Some surfaces draw their own message box, and $.prompt.read() comes back
  // empty there. Edits still pass through these hooks, so keep the last draft.
  let seen = ''

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'master-prompt',
      description: 'Rewrite a rough prompt into a better one (free, via Groq)',
    })
    await $.command.register({
      name: 'plan-usage',
      description: 'Show the 5-hour, weekly, context and prompt-cache figures',
    })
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

  on('command.run', { command: 'master-prompt' }, async ($, e) => {
    const typed = e.args.trim()

    if (typed === '') {
      return { text: await improve($, seen) }
    }

    const out = await rewrite($, typed)

    return { text: 'error' in out ? out.error : out.text }
  }).catch(() => ({ text: 'The rewrite could not be run just now.' }))

  on('command.run', { command: 'plan-usage' }, async $ => ({
    text: report(await read($, latest), await $.clock.now()),
  })).catch(() => ({ text: 'The usage figures could not be read just now.' }))

  // A fresh draft means the old original is no longer the thing to restore.
  on('prompt.submit', async ($, e, next) => {
    seen = ''
    await update($, original, () => null)

    return next(e)
  }).catch(($, e, next) => next(e))

  // Every keystroke and paste the editor took.
  on('prompt.edit', async ($, e, next) => {
    const box = await next(e)
    seen = box.text

    return box
  }).catch(($, e, next) => next(e))

  // A recall, a clear, or another plugin's fill.
  on('prompt.change', ($, e, next) => {
    seen = e.text

    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    await read($, tick)
    const [usage, busy, was] = await Promise.all([
      read($, latest),
      read($, isBusy),
      read($, original),
    ])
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

    if (isRich) {
      const { Box, Button, Svg, Text } = $.ui.resolve(e)

      return (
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
            <Button
              key="master"
              label={LABEL}
              hover={{ scope: HOVER }}
              onPress={() => void improve($, seen)}
            >
              <Text color={SPARK}>{SPARKLE} </Text>
              {[...LABEL].map((ch, i) => (
                <Text
                  bold
                  color={sweep(i)}
                  hover={{ scope: HOVER, color: sweep(i), underline: true }}
                >
                  {ch}
                </Text>
              ))}
            </Button>
          )}
          {!busy && was !== null && (
            <Button key="undo" label="Undo" onPress={() => undo($)} />
          )}
        </Box>
      )
    }

    const { Box, Button, Text } = $.ui.resolve(e)

    return (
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
          <Button
            key="master"
            label={LABEL}
            hover={{ scope: HOVER }}
            onPress={() => void improve($, seen)}
          >
            <Text color={SPARK}>{SPARKLE} </Text>
            {[...LABEL].map((ch, i) => (
              <Text
                bold
                color={sweep(i)}
                hover={{ scope: HOVER, color: sweep(i), underline: true }}
              >
                {ch}
              </Text>
            ))}
          </Button>
        )}
        {!busy && was !== null && (
          <Button key="undo" label="Undo" onPress={() => undo($)} />
        )}
      </Box>
    )
  })
}
