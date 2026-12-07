import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

const isBusy = atom({ plugin: 'master-prompt', key: 'isBusy' } as const, false)
const original = atom(
  { plugin: 'master-prompt', key: 'original' } as const,
  null,
)

/** Change this to 'haiku' for cheaper/faster, 'opus' for the strongest rewrite. */
const MODEL = 'sonnet'

/** The whole behaviour of the button lives here. Edit it to taste. */
const META = `You are a prompt editor. You rewrite a rough draft into a clearer, more effective prompt for Claude, an AI assistant.

Return ONLY the rewritten prompt. No preamble, no explanation, no surrounding quotation marks, no "Here is the improved prompt". Your entire reply is the prompt itself, ready to send as-is.

Rewrite so that:
- The task is stated plainly in the first sentence.
- Every concrete detail the draft gives survives exactly: names, numbers, dates, URLs, file paths, @mentions, code, quoted text. Never alter or drop one.
- Context the draft assumes is made explicit, but only where the draft already implies it.
- Constraints the draft implies are spelled out: audience, tone, length, format.
- The wanted output is described: its form (list, table, code, draft email, document) and its rough length where that matters.

Hold to this:
- Never answer the draft or do the task. You only rewrite the request.
- Never invent facts, requirements, numbers or context the draft does not contain or clearly imply. Where something important is genuinely missing, end with one short line asking for it.
- Keep it proportional. A one-line ask becomes a tight few lines, not an essay. No padding, no "You are an expert..." framing, no "think step by step" filler.
- Keep the person's own voice and their domain words.
- Address Claude in the second person: "Write...", "Review...", "Draft...".
- A draft that is already a clear prompt comes back nearly unchanged.
- Plain prose and short bullets. No markdown headings.`

const improve = async ($: EngineInterface): Promise<string> => {
  if (await read($, isBusy)) {
    return 'That prompt is already being improved.'
  }

  const box = await $.prompt.read()
  const draft = box.text.trim()

  if (draft === '') {
    $.ui.toast('Type a rough prompt first, then press Improve.')

    return 'The prompt box is empty, so there was nothing to improve.'
  }

  await update($, isBusy, () => true)

  try {
    const reply = await $.model.complete({
      model: MODEL,
      system: META,
      prompt: draft,
      maxTokens: 2000,
      effort: 'medium',
    })

    if (!reply.isAnswered) {
      $.ui.toast(`Could not improve that prompt (${reply.reason}).`)

      return `The rewrite did not come back: ${reply.reason}. Your draft is untouched.`
    }

    const better = reply.text.trim()

    if (better === '') {
      $.ui.toast('The rewrite came back empty; your draft is untouched.')

      return 'The rewrite came back empty.'
    }

    const filled = await $.prompt.fill({ text: better, mode: 'replace' })

    if (!filled.isFilled) {
      return `The prompt box would not take the rewrite, so here it is:\n\n${better}`
    }

    await update($, original, () => draft)

    return 'Prompt improved. Read it over, edit if you like, then send.'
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

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'improve',
      description: 'Rewrite the draft in the prompt box into a better prompt',
    })

    return next(e)
  })

  on('command.run', { command: 'improve' }, async $ => ({
    text: await improve($),
  }))

  // A fresh draft means the old original is no longer the thing to restore.
  on('prompt.submit', async ($, e, next) => {
    await update($, original, () => null)

    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    const [busy, was] = await Promise.all([read($, isBusy), read($, original)])
    const { Box, Button, Text } = $.ui.resolve(e)

    if (busy) {
      return (
        <Box>
          <Text dimColor>Improving your prompt…</Text>
        </Box>
      )
    }

    return (
      <Box>
        <Button
          key="improve"
          hotkey="i"
          variant="primary"
          label="✨ Improve prompt"
          onPress={() => improve($)}
        />
        {was !== null && (
          <Button key="undo" hotkey="u" label="Undo" onPress={() => undo($)} />
        )}
      </Box>
    )
  })
}
