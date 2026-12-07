import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'master-prompt',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false, isCollapsed: false, isWorking: false,
    maxRows: 10, bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 }, view: {},
  },
} as const

const NOW = 1_800_000_000_000

const READING = {
  startedAt: NOW - 600_000,
  context: { tokens: 42_000, window: 200_000, percent: 21 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 23.5, resetsAt: new Date(NOW + 7_200_000).toISOString() },
    { kind: 'seven_day', percentUsed: 88, resetsAt: new Date(NOW + 259_200_000).toISOString() },
  ],
  cost: { usd: 1.234 },
  promptCache: { isWarm: true, expiresAt: NOW + 2_700_000, ttl: '1h' as const },
}

const RUN = {
  origin: { kind: 'composer' } as const,
  presentation: { isFullscreen: false, columns: 100 },
}

const REWRITE = 'Write a 600-word blog post about X for homeowners.'

const groqSaid = (text: string) =>
  JSON.stringify({ choices: [{ message: { role: 'assistant', content: text } }] })

/** A session on a surface whose box a mod may write (a terminal). */
const WRITABLE = (on: any, ownFill = false) => {
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: false }))
  on('prompt.submit', (_: any, e: any) => ({ text: e.text }) as any)
  if (!ownFill) {
    on('prompt.fill', () => ({ isFilled: true, text: '', cursor: 0 }) as any)
  }
}

/** A session on the Claude desktop app, which draws its own composer. */
const OWN_COMPOSER_SESSION = (on: any, ownSubmit = false) => {
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('prompt.fill', () =>
    ({ isFilled: false, refusal: 'no_composer', text: '', cursor: 0 }) as any)
  if (!ownSubmit) {
    on('prompt.submit', (_: any, e: any) => ({ text: e.text }) as any)
  }
}

test('rings and the Enhance Prompt button share one row', async ($, on) => {
  OWN_COMPOSER_SESSION(on)
  on('store.get', () => ({ value: false }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  // One row: three rings, the cache note, and the button, all in one tree.
  expect(await ui.findAll({ type: 'Svg' })).toHaveLength(3)
  expect(await ui.find({ type: 'Text', text: /cache warm 45m left \(1h\)/ })).toBeDefined()
  expect(await ui.find({ key: 'master' })).toBeDefined()
  // The label reads "Enhance Prompt", one Text per letter for the rainbow.
  expect(await ui.findAll({ type: 'Text', text: /^E$/ })).toHaveLength(1)
  // Nothing rewritten yet, so no way back.
  expect(await ui.find({ key: 'revert' })).toBeUndefined()
  await ui.unmount()
})

test('the terminal gets the same row without Svg', async ($, on) => {
  WRITABLE(on)

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  expect(await ui.findAll({ type: 'Svg' })).toHaveLength(0)
  expect(await ui.find({ key: 'master' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /5h/ })).toBeDefined()
  await ui.unmount()
})

test('in a terminal the button rewrites the box in place', async ($, on) => {
  let box = 'blog post, make it good'
  let modelCalls = 0

  WRITABLE(on, true)
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('model.complete', () => {
    modelCalls += 1

    return { value: { isAnswered: false, reason: 'empty-reply', usage: {
      input_tokens: 0, output_tokens: 0,
      cache_read_input_tokens: 0, cache_creation_input_tokens: 0,
    } } }
  })
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) },
  }))
  on('prompt.read', () => ({ value: { text: box, cursor: box.length } }))
  on('prompt.fill', (_, e: any) => {
    if (e.mode !== 'append') box = e.text

    return { isFilled: true, text: box, cursor: box.length } as any
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await ui.press({ key: 'master' })

  // The box now holds the rewrite, and nothing was spent on the Claude plan.
  expect(box).toBe(REWRITE)
  expect(modelCalls).toBe(0)
  await ui.unmount()
})

test('on the desktop, Enter is rewritten and the send is dropped', async ($, on) => {
  let copied = ''

  OWN_COMPOSER_SESSION(on)
  on('store.get', () => ({ value: true }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('ui.copy', (_, e: any) => {
    copied = e.text

    return { value: { isCopied: true } }
  })
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) },
  }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const sent = await $.prompt.submit({ text: 'blog post, make it good', wait: true, origin: { kind: 'composer' } })

  // Nothing reached Claude; the rewrite is on the clipboard to paste back.
  expect(sent.drop).toContain(REWRITE)
  expect(copied).toBe(REWRITE)
})

test('the send straight after a rewrite goes through untouched', async ($, on) => {
  let fetches = 0

  OWN_COMPOSER_SESSION(on)
  on('store.get', () => ({ value: true }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('ui.copy', () => ({ value: { isCopied: true } }))
  on('http.fetch', () => {
    fetches += 1

    return { value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'blog post, make it good', wait: true, origin: { kind: 'composer' } })
  const second = await $.prompt.submit({ text: REWRITE, wait: true, origin: { kind: 'composer' } })

  // The second send is the pasted rewrite: it is sent, not rewritten again.
  expect(second.text).toBe(REWRITE)
  expect(fetches).toBe(1)
})

test('with the toggle off, your words go through untouched', async ($, on) => {
  let fetches = 0

  OWN_COMPOSER_SESSION(on)
  on('store.get', () => ({ value: false }))
  on('http.fetch', () => {
    fetches += 1

    return { value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const sent = await $.prompt.submit({ text: 'blog post, make it good', wait: true, origin: { kind: 'composer' } })

  expect(sent.text).toBe('blog post, make it good')
  expect(fetches).toBe(0)
})

test('a failed rewrite never swallows the turn', async ($, on) => {
  OWN_COMPOSER_SESSION(on)
  on('store.get', () => ({ value: true }))
  on('env.get', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const sent = await $.prompt.submit({ text: 'blog post, make it good', wait: true, origin: { kind: 'composer' } })

  // No key, so no rewrite: the original is sent rather than lost.
  expect(sent.text).toBe('blog post, make it good')
})

test('a rate-limited Groq says so plainly and sends your words', async ($, on) => {
  OWN_COMPOSER_SESSION(on)
  on('store.get', () => ({ value: true }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('http.fetch', () => ({
    value: { status: 429, ok: false, headers: {}, text: '' },
  }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const sent = await $.prompt.submit({ text: 'blog post, make it good', wait: true, origin: { kind: 'composer' } })

  expect(sent.text).toBe('blog post, make it good')
})

test('/master-prompt with text needs no message box at all', async ($, on) => {
  OWN_COMPOSER_SESSION(on)
  on('store.get', () => ({ value: false }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) },
  }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const out = await $.command.run({
    command: 'master-prompt', args: 'blog post, make it good', ...RUN,
  })

  expect(out.text).toContain('Pick one')
})

test('a desktop press arms the Enter path, it never dead-ends', async ($, on) => {
  let kept: unknown
  let said = ''

  OWN_COMPOSER_SESSION(on)
  on('store.get', () => ({ value: false }))
  on('store.set', (_: any, e: any) => {
    kept = e.value

    return { value: undefined }
  })
  // The app's own box: a read shows a mod nothing, whatever is typed in it.
  on('prompt.read', () => ({ value: { text: '', cursor: 0 } }))
  on('ui.status', (_: any, e: any) => {
    said = String(e?.text ?? e)

    return { value: undefined }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'master' })

  // Armed and remembered, rather than "nothing in the box to enhance".
  expect(kept).toBe(true)
  expect(said).not.toContain('Nothing in the box')
  await ui.unmount()
})

test('a terminal press is unaffected by that fallback', async ($, on) => {
  let box = 'blog post, make it good'

  WRITABLE(on, true)
  on('store.set', () => ({ value: undefined }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) },
  }))
  on('prompt.read', () => ({ value: { text: box, cursor: box.length } }))
  on('prompt.fill', (_: any, e: any) => {
    box = e.text

    return { isFilled: true, text: box, cursor: box.length } as any
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await ui.press({ key: 'master' })

  expect(box).toBe(REWRITE)
  await ui.unmount()
})

test('/messy-prompt offers the rewrite above the box, and you pick', async ($, on) => {
  let submitted = ''

  OWN_COMPOSER_SESSION(on, true)
  on('store.get', () => ({ value: false }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) },
  }))
  on('prompt.submit', (_: any, e: any) => {
    submitted = e.text

    return { text: e.text } as any
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const out = await $.command.run({
    command: 'messy-prompt', args: 'write a post about my coffee shop', ...RUN,
  })

  expect(out.text).toContain('Pick one')

  // The rewrite is drawn above the box, with both choices, and nothing sent.
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: new RegExp(REWRITE.slice(0, 20)) })).toBeDefined()
  expect(await ui.find({ key: 'take-mine' })).toBeDefined()
  expect(submitted).toBe('')

  // Picking the rewrite sends it, as your own words.
  await ui.press({ key: 'take-better' })
  expect(submitted).toBe(REWRITE)
  await ui.unmount()
})

test('Keep mine sends your own words instead', async ($, on) => {
  let submitted = ''
  const MINE = 'write a post about my coffee shop'

  OWN_COMPOSER_SESSION(on, true)
  on('store.get', () => ({ value: false }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) },
  }))
  on('prompt.submit', (_: any, e: any) => {
    submitted = e.text

    return { text: e.text } as any
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'messy-prompt', args: MINE, ...RUN })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'take-mine' })

  expect(submitted).toBe(MINE)
  await ui.unmount()
})

test('with the box unreadable, the button uses what you selected', async ($, on) => {
  const MINE = 'write a post about my coffee shop'

  OWN_COMPOSER_SESSION(on)
  on('store.get', () => ({ value: false }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('prompt.read', () => ({ value: { text: '', cursor: 0 } }))
  on('ui.selection', () => ({ value: { text: MINE } }))
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) },
  }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'master' })

  // The selected draft became the offer, with both choices above the box.
  expect(await ui.find({ key: 'take-better' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: new RegExp(REWRITE.slice(0, 20)) })).toBeDefined()
  await ui.unmount()
})
