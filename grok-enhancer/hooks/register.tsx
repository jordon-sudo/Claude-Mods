import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import {
  REWRITER,
  XAI_URL,
  buildInput,
  replyText,
  whyFailed,
} from './grok'

// ---------------------------------------------------------------- state

const isOn = atom({ plugin: 'grok-enhancer', key: 'isOn' } as const, false)
const isBusy = atom({ plugin: 'grok-enhancer', key: 'isBusy' } as const, false)
const pass = atom({ plugin: 'grok-enhancer', key: 'pass' } as const, false)
const pending = atom(
  { plugin: 'grok-enhancer', key: 'pending' } as const,
  null as { mine: string; grok: string } | null,
)

/** Kept across sessions, so Grok mode and the profile survive a restart. */
const KEPT_ON = 'isOn'
const KEPT_PROFILE = 'profile'

/** Start a message with this to rewrite just that one, with the mode off. */
const PREFIX = '++'

const SPARK = '✨'
const NO_KEY =
  'No xAI key set. Get one at console.x.ai, then run /plugin configure grok-enhancer.'

// ------------------------------------------------------------- the call

type Rewritten = { text: string } | { error: string }

/**
 * The one network call this mod makes.
 *
 * The key comes from the plugin's own settings first, where Claude Code keeps
 * it in secure storage, and from the environment second, for anyone who would
 * rather set XAI_API_KEY themselves.
 */
const askGrok = async (
  $: EngineInterface,
  options: { key: string; model: string },
  draft: string,
): Promise<Rewritten> => {
  if (options.key === '') {
    return { error: NO_KEY }
  }

  const profile = await $.store.get(KEPT_PROFILE)
  const answer = await $.http.fetch(XAI_URL, {
    method: 'POST',
    // Your send must not hang on a slow xAI.
    timeoutMs: 30_000,
    headers: {
      authorization: `Bearer ${options.key}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: options.model,
      temperature: 0.3,
      messages: [
        { role: 'system', content: REWRITER },
        {
          role: 'user',
          content: buildInput(draft, typeof profile === 'string' ? profile : ''),
        },
      ],
    }),
  })

  if (!answer.ok) {
    return { error: whyFailed(answer.status) }
  }

  const text = replyText(answer.text)

  return text === null ? { error: 'xAI answered with no usable text.' } : { text }
}

/**
 * The key to use: the plugin's own setting first, where Claude Code keeps it
 * in secure storage, and the environment second for anyone who would rather
 * set `XAI_API_KEY` themselves.
 */
const keyFor = async (
  $: EngineInterface,
  fromSettings: string,
): Promise<string> =>
  fromSettings !== ''
    ? fromSettings
    : ((await $.env.get('XAI_API_KEY')) ?? '').trim()

/** One call at a time, so a second press cannot stack another. */
const rewrite = async (
  $: EngineInterface,
  options: { key: string; model: string },
  draft: string,
): Promise<Rewritten> => {
  if (await read($, isBusy)) {
    return { error: 'A rewrite is already running.' }
  }

  await update($, isBusy, () => true)

  try {
    return await askGrok($, options, draft)
  } finally {
    await update($, isBusy, () => false)
  }
}

// ------------------------------------------------------------ the moves

const toggle = async ($: EngineInterface) => {
  const next = !(await read($, isOn))

  await update($, isOn, () => next)
  await $.store.set(KEPT_ON, next)
  $.ui.toast(
    next
      ? 'Grok mode on: press Enter and your draft comes back rewritten.'
      : 'Grok mode off: what you send goes as typed.',
  )
}

/** Sends one of the two and clears what was waiting. */
const take = async ($: EngineInterface, text: string) => {
  await update($, pending, () => null)
  // `asUser` so the model reads it as the person's words, not the mod's.
  await $.prompt.submit({ text, asUser: true, wait: false })
}

// ------------------------------------------------------------- the mod

export const register: Register = (on, options) => {
  const key = String(options.xai_api_key ?? '').trim()
  const model = String(options.grok_model ?? 'grok-4.7').trim() || 'grok-4.7'
  const isSwap = String(options.mode ?? 'review') === 'swap'

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'grok',
      description: 'Rewrite the rough prompt you type after it, through Grok',
    })
    await $.command.register({
      name: 'grok-mode',
      description: 'Turn the Enter rewrite on or off',
    })
    await $.command.register({
      name: 'grok-profile',
      description: 'Save who you are, so Context fills itself',
    })
    await $.command.register({
      name: 'grok-check',
      description: 'Report what the mod can see: key, model, one live call',
    })

    const kept = await $.store.get(KEPT_ON)
    await update($, isOn, () => kept === true)

    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'grok-mode' }, async $ => {
    await toggle($)

    return { text: (await read($, isOn)) ? 'Grok mode is on.' : 'Grok mode is off.' }
  }).catch(() => ({ text: 'Grok mode could not be changed just now.' }))

  on('command.run', { command: 'grok-profile' }, async ($, e) => {
    const said = e.args.trim()

    if (said === '') {
      const held = await $.store.get(KEPT_PROFILE)

      return {
        text:
          typeof held === 'string' && held !== ''
            ? `Your profile: ${held}\n\nReplace it with /grok-profile <who you are>.`
            : 'No profile saved. Try: /grok-profile 10th grader, studying for a bio test',
      }
    }

    await $.store.set(KEPT_PROFILE, said)

    return { text: `Profile saved: ${said}` }
  }).catch(() => ({ text: 'The profile could not be saved just now.' }))

  on('command.run', { command: 'grok' }, async ($, e) => {
    const typed = e.args.trim()

    if (typed === '') {
      return {
        text: 'Type your rough prompt after the command, like: /grok write a post about my coffee shop',
      }
    }

    const out = await rewrite($, { key: await keyFor($, key), model }, typed)

    if ('error' in out) {
      return { text: out.error }
    }

    await update($, pending, () => ({ mine: typed, grok: out.text }))

    return { text: 'Rewritten. Edit it above the message box, or pick one.' }
  }).catch(() => ({ text: 'The rewrite could not be run just now.' }))

  on('command.run', { command: 'grok-check' }, async $ => {
    const found = await keyFor($, key)
    const lines = [
      `key: ${
        found === ''
          ? 'NOT FOUND - set it with /plugin configure grok-enhancer'
          : `found, ${found.length} chars, starts ${found.slice(0, 4)}`
      }`,
      `source: ${key !== '' ? 'plugin settings' : found === '' ? 'nowhere' : 'XAI_API_KEY'}`,
      `model: ${model}`,
      `mode: ${isSwap ? 'swap' : 'review'}`,
      `Grok mode: ${(await read($, isOn)) ? 'on' : 'off'}`,
    ]

    if (found !== '') {
      const out = await askGrok($, { key: found, model }, 'test prompt about a coffee shop')
      lines.push(
        `live call: ${'error' in out ? `FAILED - ${out.error}` : `worked, ${out.text.length} chars back`}`,
      )
    }

    return { text: lines.join('\n') }
  }).catch(() => ({ text: 'The check itself failed to run.' }))

  /**
   * Enter is the one moment the person's own message box reaches the engine,
   * whatever surface it is drawn by, so the rewrite happens here.
   *
   * Nothing is ever trapped: a failure sends the words as typed.
   */
  on('prompt.submit', async ($, e, next) => {
    if (await read($, pass)) {
      await update($, pass, () => false)

      return next(e)
    }

    const raw = e.text.trim()
    const asked = raw.startsWith(PREFIX)
    const draft = asked ? raw.slice(PREFIX.length).trim() : raw
    const isMine = e.origin?.kind !== 'plugin'
    const isPlain = e.command === undefined && e.isMeta !== true

    if (draft === '' || !isMine || !isPlain) {
      return next(e)
    }

    if (!asked && !(await read($, isOn))) {
      return next(e)
    }

    $.ui.status(`${SPARK} Grok is rewriting…`)
    const out = await rewrite($, { key: await keyFor($, key), model }, draft)

    if ('error' in out) {
      $.ui.status(out.error)

      // Fail open: the person's own words go through, never swallowed.
      return next({ ...e, text: draft })
    }

    if (isSwap) {
      return next({ ...e, text: out.text })
    }

    await update($, pending, () => ({ mine: draft, grok: out.text }))

    return {
      drop: `${SPARK} Grok rewrote it. Edit it above the message box, then send.`,
    }
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    const [armed, waiting, busy] = await Promise.all([
      read($, isOn),
      read($, pending),
      read($, isBusy),
    ])
    const { Box, Button, Input, Text } = $.ui.resolve(e)

    // The mods beneath keep their band: this one stacks its row above theirs.
    const below = await next(e).catch(() => null)
    const under =
      below !== null &&
      typeof below === 'object' &&
      (below as { type?: string }).type !== 'engine'
        ? below
        : null

    const row =
      waiting === null ? (
        <Box alignItems="center">
          <Button
            key="grok-mode"
            label={`${SPARK} Grok mode`}
            onPress={() => void toggle($)}
          >
            <Text bold={armed} dimColor={!armed} color={armed ? '#ff9f45' : undefined}>
              {SPARK} Grok mode {armed ? 'on' : 'off'}
            </Text>
          </Button>
          {busy && <Text dimColor>{'  rewriting…'}</Text>}
        </Box>
      ) : (
        <Box flexDirection="column" marginBottom={1}>
          <Text dimColor>{`${SPARK} Grok's version — edit it, then Enter to send:`}</Text>
          <Input
            key="grok-draft"
            value={waiting.grok}
            rows={6}
            submitLabel="send"
            autoFocus
            onSubmit={(value: string) => void take($, value)}
          />
          <Box>
            <Button
              key="grok-keep"
              label="Keep mine"
              onPress={() => void take($, waiting.mine)}
            >
              <Text dimColor>{'Keep mine instead'}</Text>
            </Button>
            <Button
              key="grok-drop"
              label="Discard"
              onPress={() => void update($, pending, () => null)}
            >
              <Text dimColor>{'   Discard'}</Text>
            </Button>
          </Box>
        </Box>
      )

    return under === null ? row : (
      <Box flexDirection="column">
        {row}
        {under}
      </Box>
    )
  })
}
