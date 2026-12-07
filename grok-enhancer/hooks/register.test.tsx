import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'grok-enhancer',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false, isCollapsed: false, isWorking: false,
    maxRows: 10, bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 10 }, view: {},
  },
} as const

const RUN = {
  origin: { kind: 'composer' } as const,
  presentation: { isFullscreen: false, columns: 100 },
}

const MINE = 'write a post about my coffee shop'
const GROK = 'Goal: Write a 300-word post about my coffee shop for Instagram.'

const xaiSaid = (text: string) =>
  JSON.stringify({ choices: [{ message: { role: 'assistant', content: text } }] })

/** A session with the key set in the plugin's own settings. */
const SESSION = (on: any, ownSubmit = false, ownStore = false) => {
  on('command.register', (_: any, e: any) => ({ value: { command: e.name } }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  if (!ownStore) {
    on('store.get', () => ({ value: undefined }))
    on('store.set', () => ({ value: undefined }))
  }
  if (!ownSubmit) {
    on('prompt.submit', (_: any, e: any) => ({ text: e.text }) as any)
  }
}

const KEYED = { xai_api_key: 'xai-testkey', grok_model: 'grok-4.3', mode: 'review' }

test('Enter is rewritten, the send is dropped, and the draft waits to be edited',
  { options: KEYED },
  async ($, on) => {
    let sentToXai = ''

    SESSION(on)
    on('http.fetch', (_: any, e: any) => {
      sentToXai = typeof e.init?.body === 'string' ? e.init.body : ''

      return { value: { status: 200, ok: true, headers: {}, text: xaiSaid(GROK) } }
    })

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await $.command.run({ command: 'grok-mode', args: '', ...RUN })
    const sent = await $.prompt.submit({
      text: MINE, wait: true, origin: { kind: 'composer' },
    })

    expect(sentToXai).toContain(MINE)
    expect(sentToXai).toContain('grok-4.3')
    // Nothing reached Claude.
    expect(sent.drop).toBeDefined()

    // The rewrite is waiting in an editable field above the box.
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await ui.find({ key: 'grok-draft' })).toBeDefined()
    expect(await ui.find({ key: 'grok-keep' })).toBeDefined()
    await ui.unmount()
  })

test('editing the field and pressing Enter sends what you edited',
  { options: KEYED },
  async ($, on) => {
    let submitted = ''

    SESSION(on, true)
    on('prompt.submit', (_: any, e: any) => {
      submitted = e.text

      return { text: e.text } as any
    })
    on('http.fetch', () => ({
      value: { status: 200, ok: true, headers: {}, text: xaiSaid(GROK) },
    }))

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await $.command.run({ command: 'grok', args: MINE, ...RUN })

    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    await ui.input({ key: 'grok-draft', text: `${GROK} Keep it warm.` })

    expect(submitted).toBe(`${GROK} Keep it warm.`)
    await ui.unmount()
  })

test('Keep mine sends your own words', { options: KEYED }, async ($, on) => {
  let submitted = ''

  SESSION(on, true)
  on('prompt.submit', (_: any, e: any) => {
    submitted = e.text

    return { text: e.text } as any
  })
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: xaiSaid(GROK) },
  }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'grok', args: MINE, ...RUN })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'grok-keep' })

  expect(submitted).toBe(MINE)
  await ui.unmount()
})

test('swap mode sends the rewrite straight away',
  { options: { ...KEYED, mode: 'swap' } },
  async ($, on) => {
    SESSION(on)
    on('http.fetch', () => ({
      value: { status: 200, ok: true, headers: {}, text: xaiSaid(GROK) },
    }))

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await $.command.run({ command: 'grok-mode', args: '', ...RUN })
    const sent = await $.prompt.submit({
      text: MINE, wait: true, origin: { kind: 'composer' },
    })

    expect(sent.text).toBe(GROK)
  })

test('the ++ prefix rewrites one message with the mode off',
  { options: KEYED },
  async ($, on) => {
    let sentToXai = ''

    SESSION(on)
    on('http.fetch', (_: any, e: any) => {
      sentToXai = typeof e.init?.body === 'string' ? e.init.body : ''

      return { value: { status: 200, ok: true, headers: {}, text: xaiSaid(GROK) } }
    })

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const sent = await $.prompt.submit({
      text: `++${MINE}`, wait: true, origin: { kind: 'composer' },
    })

    // The prefix is stripped before Grok sees it, and the send is held.
    expect(sentToXai).toContain(MINE)
    expect(sentToXai).not.toContain('++')
    expect(sent.drop).toBeDefined()
  })

test('with the mode off and no prefix, nothing is sent to xAI',
  { options: KEYED },
  async ($, on) => {
    let calls = 0

    SESSION(on)
    on('http.fetch', () => {
      calls += 1

      return { value: { status: 200, ok: true, headers: {}, text: xaiSaid(GROK) } }
    })

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const sent = await $.prompt.submit({
      text: MINE, wait: true, origin: { kind: 'composer' },
    })

    expect(sent.text).toBe(MINE)
    expect(calls).toBe(0)
  })

test('a failed call never traps your message', { options: KEYED }, async ($, on) => {
  SESSION(on)
  on('http.fetch', () => ({
    value: { status: 429, ok: false, headers: {}, text: '' },
  }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'grok-mode', args: '', ...RUN })
  const sent = await $.prompt.submit({
    text: MINE, wait: true, origin: { kind: 'composer' },
  })

  // xAI said no, so the person's own words go through.
  expect(sent.text).toBe(MINE)
})

test('with no key anywhere, it says where to set one and spends nothing',
  { options: { grok_model: 'grok-4.3', mode: 'review' } },
  async ($, on) => {
    let calls = 0

    SESSION(on)
    on('env.get', () => ({ value: undefined }))
    on('http.fetch', () => {
      calls += 1

      return { value: { status: 200, ok: true, headers: {}, text: xaiSaid(GROK) } }
    })

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    const out = await $.command.run({ command: 'grok', args: MINE, ...RUN })

    expect(out.text).toContain('console.x.ai')
    expect(calls).toBe(0)
  })

test('the environment key is used when the setting is empty',
  { options: { grok_model: 'grok-4.3', mode: 'review' } },
  async ($, on) => {
    let auth = ''

    SESSION(on)
    on('env.get', () => ({ value: 'xai-from-env' }))
    on('http.fetch', (_: any, e: any) => {
      auth = String(e.init?.headers?.authorization ?? '')

      return { value: { status: 200, ok: true, headers: {}, text: xaiSaid(GROK) } }
    })

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await $.command.run({ command: 'grok', args: MINE, ...RUN })

    expect(auth).toBe('Bearer xai-from-env')
  })

test('a slash command is never sent to xAI', { options: KEYED }, async ($, on) => {
  let calls = 0

  SESSION(on)
  on('http.fetch', () => {
    calls += 1

    return { value: { status: 200, ok: true, headers: {}, text: xaiSaid(GROK) } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'grok-mode', args: '', ...RUN })
  await $.prompt.submit({
    text: '/help',
    wait: true,
    origin: { kind: 'composer' },
    command: { name: 'help', args: '' },
  })

  expect(calls).toBe(0)
})

test('the profile is saved and rides along with the rewrite',
  { options: KEYED },
  async ($, on) => {
    let body = ''
    let stored = ''

    SESSION(on, false, true)
    on('store.set', (_: any, e: any) => {
      stored = String(e.value)

      return { value: undefined }
    })
    on('store.get', () => ({ value: '10th grader, bio test tomorrow' }))
    on('http.fetch', (_: any, e: any) => {
      body = typeof e.init?.body === 'string' ? e.init.body : ''

      return { value: { status: 200, ok: true, headers: {}, text: xaiSaid(GROK) } }
    })

    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await $.command.run({
      command: 'grok-profile', args: '10th grader, bio test tomorrow', ...RUN,
    })
    await $.command.run({ command: 'grok', args: 'explain photosynthesis', ...RUN })

    expect(stored).toBe('10th grader, bio test tomorrow')
    expect(body).toContain('10th grader, bio test tomorrow')
  })
