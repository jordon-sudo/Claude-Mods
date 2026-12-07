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

test('rings and the Master Prompt button share one row', async ($, on) => {
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  // One row: three rings, the cache note, and the button, all in one tree.
  expect(await ui.findAll({ type: 'Svg' })).toHaveLength(3)
  expect(await ui.find({ type: 'Text', text: /cache warm 45m left \(1h\)/ })).toBeDefined()
  expect(await ui.find({ key: 'master' })).toBeDefined()
  // The label reads "Master Prompt", one Text per letter for the rainbow.
  expect(await ui.findAll({ type: 'Text', text: /^M$/ })).toHaveLength(1)
  await ui.unmount()
})

test('the terminal gets the same row without Svg', async ($, on) => {
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  // The name and the figure are separate runs, so each is coloured its own way.
  for (const name of ['5h', '7d', 'ctx']) {
    expect(await ui.find({ type: 'Text', text: new RegExp(`^${name} $`) })).toBeDefined()
  }
  for (const figure of ['24%', '88%', '21%']) {
    expect(await ui.find({ type: 'Text', text: figure })).toBeDefined()
  }
  expect(await ui.find({ key: 'master' })).toBeDefined()
  await ui.unmount()
})

test('the button rewrites through Groq, not through your Claude plan', async ($, on) => {
  let sent: { url: string; body: string; auth: string } | undefined
  let modelCalls = 0
  let filled = ''

  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('model.complete', () => {
    modelCalls += 1

    return { value: { isAnswered: false, reason: 'empty-reply', usage: {
      input_tokens: 0, output_tokens: 0,
      cache_read_input_tokens: 0, cache_creation_input_tokens: 0,
    } } }
  })
  on('prompt.read', () => ({ value: { text: 'blog post, make it good', cursor: 0 } }))
  on('http.fetch', (_, e) => {
    sent = {
      url: e.url,
      body: typeof e.init?.body === 'string' ? e.init.body : '',
      auth: e.init?.headers?.authorization ?? '',
    }

    return { value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) } }
  })
  on('prompt.fill', (_, e) => {
    filled = e.text

    return { isFilled: true, text: e.text, cursor: e.text.length }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'master' })

  expect(sent?.url).toBe('https://api.groq.com/openai/v1/chat/completions')
  expect(sent?.auth).toBe('Bearer gsk_testkey')
  expect(sent?.body).toContain('blog post, make it good')
  expect(filled).toBe(REWRITE)
  // Nothing was spent on the user's Claude plan.
  expect(modelCalls).toBe(0)
  await ui.unmount()
})

test('it still fixes the box when $.prompt.read() sees nothing', async ($, on) => {
  let filled = ''

  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  // A surface that draws its own box: the read comes back empty...
  on('prompt.read', () => ({ value: { text: '', cursor: 0 } }))
  // ...but the person's typing still passes through prompt.edit.
  on('prompt.edit', (_, e) => ({ text: e.text, cursor: e.cursor }))
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) },
  }))
  on('prompt.fill', (_, e) => {
    filled = e.text

    return { isFilled: true, text: e.text, cursor: e.text.length }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // The kit raises the event, though its own typings do not list `edit`.
  const raise = $.prompt as unknown as {
    edit: (input: Record<string, unknown>) => Promise<unknown>
  }
  await raise.edit({
    text: 'blog post, make it good',
    cursor: 23,
    start: 23,
    end: 23,
    inputText: '',
    origin: { kind: 'key' },
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'master' })

  expect(filled).toBe(REWRITE)
  await ui.unmount()
})

test('a missing key says where to get one, and spends nothing', async ($, on) => {
  let fetches = 0

  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('env.get', () => ({ value: undefined }))
  on('http.fetch', () => {
    fetches += 1

    return { value: { status: 200, ok: true, headers: {}, text: '{}' } }
  })

  const answer = await $.command.run({ ...RUN, command: 'master-prompt', args: 'fix my site' })

  expect(answer.text).toContain('console.groq.com')
  expect(fetches).toBe(0)
})

test('/master-prompt with text needs no message box at all', async ($, on) => {
  let reads = 0

  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('prompt.read', () => {
    reads += 1

    return { value: { text: '', cursor: 0 } }
  })
  on('http.fetch', () => ({
    value: { status: 200, ok: true, headers: {}, text: groqSaid(REWRITE) },
  }))

  const answer = await $.command.run({ ...RUN, command: 'master-prompt', args: 'blog post, make it good' })

  expect(answer.text).toBe(REWRITE)
  expect(reads).toBe(0)
})

test('a rate-limited Groq says so plainly', async ($, on) => {
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('env.get', () => ({ value: 'gsk_testkey' }))
  on('http.fetch', () => ({
    value: { status: 429, ok: false, headers: {}, text: 'slow down' },
  }))

  const answer = await $.command.run({ ...RUN, command: 'master-prompt', args: 'hello' })

  expect(answer.text).toContain('429')
})
