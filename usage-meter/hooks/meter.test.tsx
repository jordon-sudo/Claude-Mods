import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'usage-meter',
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

test('all four readings are drawn on every surface', async ($, on) => {
  on('command.register', () => ({ value: { command: 'plan-usage' } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })

    expect(await ui.find({ type: 'Text', text: /5h 24%/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /7d 88%/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /ctx 21%/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /cache warm 45m left \(1h\)/ })).toBeDefined()
    await ui.unmount()
  }
})

test('the desktop draws a ring per window', async ($, on) => {
  on('command.register', () => ({ value: { command: 'plan-usage' } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({ value: READING }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  // One ring each for the five-hour window, the weekly window and context.
  expect(await ui.findAll({ type: 'Svg' })).toHaveLength(3)
  expect(await ui.findAll({ type: 'Box' })).toHaveLength(4) // the row plus one per ring

  // The terminal has no Svg, so the same band must fall back to text alone.
  const term = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await term.find({ type: 'Svg' })).toBeUndefined()
  expect(await term.find({ type: 'Text', text: /5h 24%/ })).toBeDefined()
  await term.unmount()
  await ui.unmount()
})

test('the band stays out of the way before any reading', async ($, on) => {
  on('command.register', () => ({ value: { command: 'plan-usage' } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({
    value: { startedAt: NOW, context: { window: 200_000 }, rateLimits: [] },
  }))

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  expect(await ui.find({ type: 'Text', text: /5h/ })).toBeUndefined()
  await ui.unmount()
})

test('a cold cache says what refilling it costs', async ($, on) => {
  on('command.register', () => ({ value: { command: 'plan-usage' } }))
  on('clock.now', () => ({ value: NOW }))
  on('session.usage', () => ({
    value: {
      ...READING,
      promptCache: { isWarm: false, ttl: '5m' as const, recacheTokens: 38_400 },
    },
  }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })

  expect(
    await ui.find({ type: 'Text', text: /cache cold · 38k to refill/ }),
  ).toBeDefined()
  await ui.unmount()
})
