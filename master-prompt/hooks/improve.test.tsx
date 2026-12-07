import { expect, test } from 'claude-code/testing'

const NO_TOKENS = {
  input_tokens: 0,
  output_tokens: 0,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
} as const

const BAND = {
  plugin: 'master-prompt',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const

test('the button is drawn on every surface', async ($, on) => {
  on('command.register', () => ({ value: { command: 'improve' } }))

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })

    expect(await ui.find({ key: 'improve' })).toBeDefined()
    // Nothing to undo until a rewrite has happened.
    expect(await ui.find({ key: 'undo' })).toBeUndefined()
    await ui.unmount()
  }
})

test('a rewrite replaces the draft and offers an undo', async ($, on) => {
  let filled = ''

  on('command.register', () => ({ value: { command: 'improve' } }))
  on('prompt.read', () => ({ value: { text: 'blog post, make it good', cursor: 0 } }))
  on('model.complete', () => ({
    value: {
      isAnswered: true,
      text: 'Write a 600-word blog post about X for homeowners.',
      usage: { ...NO_TOKENS, input_tokens: 10, output_tokens: 20 },
    },
  }))
  on('prompt.fill', (_, e) => {
    filled = e.text

    return { isFilled: true, text: e.text, cursor: e.text.length }
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'improve' })

  expect(filled).toBe('Write a 600-word blog post about X for homeowners.')
  expect(await ui.find({ key: 'undo' })).toBeDefined()

  await ui.press({ key: 'undo' })
  expect(filled).toBe('blog post, make it good')
  await ui.unmount()
})

test('an empty box is left alone', async ($, on) => {
  let calls = 0

  on('command.register', () => ({ value: { command: 'improve' } }))
  on('prompt.read', () => ({ value: { text: '   ', cursor: 0 } }))
  on('model.complete', () => {
    calls += 1

    return { value: { isAnswered: false, reason: 'empty-reply', usage: NO_TOKENS } }
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'improve' })

  expect(calls).toBe(0)
  await ui.unmount()
})

test('a failed rewrite leaves the draft untouched', async ($, on) => {
  let fills = 0

  on('command.register', () => ({ value: { command: 'improve' } }))
  on('prompt.read', () => ({ value: { text: 'rough idea', cursor: 0 } }))
  on('model.complete', () => ({
    value: {
      isAnswered: false,
      reason: 'api-error',
      status: 429,
      error: 'rate_limit',
      usage: NO_TOKENS,
    },
  }))
  on('prompt.fill', (_, e) => {
    fills += 1

    return { isFilled: true, text: e.text, cursor: 0 }
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'improve' })

  expect(fills).toBe(0)
  expect(await ui.find({ key: 'undo' })).toBeUndefined()
  await ui.unmount()
})
