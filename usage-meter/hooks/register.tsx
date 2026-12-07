import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Cache, Reading, Usage } from '../types'

const latest = atom(
  { plugin: 'usage-meter', key: 'latest' } as const,
  null,
  { shape: 'usage-2' },
)
const tick = atom({ plugin: 'usage-meter', key: 'tick' } as const, 0)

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

const measure = async ($: EngineInterface): Promise<Usage> => {
  const usage = await $.session.usage()
  const cache: Cache | null =
    usage.promptCache === undefined
      ? null
      : {
          isWarm: usage.promptCache.isWarm,
          expiresAt: usage.promptCache.expiresAt ?? null,
          ttl: usage.promptCache.ttl,
          recacheTokens: usage.promptCache.recacheTokens ?? null,
          lastMissCauses: [...(usage.promptCache.lastMissCauses ?? [])],
        }

  return {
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
}

const refresh = async ($: EngineInterface) => {
  const now = await measure($)
  await update($, latest, () => now)
}

/** Green while there is room, amber as it tightens, red near the ceiling. */
const toneOf = (percent: number | null): 'green' | 'yellow' | 'red' | 'gray' =>
  percent === null
    ? 'gray'
    : percent >= 85
      ? 'red'
      : percent >= 60
        ? 'yellow'
        : 'green'

const IN_SVG = {
  green: '#30a46c',
  yellow: '#e0a000',
  red: '#e5484d',
  gray: '#8b8b8b',
} as const

/** A donut in the shape of the ring the app already draws for context. */
const ring = (percent: number | null, tone: keyof typeof IN_SVG): string => {
  const radius = 9
  const circumference = 2 * Math.PI * radius
  const filled = ((Math.max(0, Math.min(100, percent ?? 0)) / 100) * circumference)
    .toFixed(2)
  const rest = (circumference - Number(filled)).toFixed(2)

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">',
    `<circle cx="12" cy="12" r="${radius}" fill="none" stroke="#8b8b8b" stroke-opacity="0.3" stroke-width="3"/>`,
    percent === null
      ? ''
      : `<circle cx="12" cy="12" r="${radius}" fill="none" stroke="${IN_SVG[tone]}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${filled} ${rest}" transform="rotate(-90 12 12)"/>`,
    '</svg>',
  ].join('')
}

const pct = (percent: number | null): string =>
  percent === null ? '--' : `${Math.round(percent)}%`

/** "2h 14m", "3d 4h", "47s" — the largest two units that still say something. */
const left = (ms: number): string => {
  if (ms <= 0) {
    return 'now'
  }

  const minutes = Math.floor(ms / 60_000)
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)

  if (days > 0) {
    return `${days}d ${hours}h`
  }

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`
  }

  return minutes > 0 ? `${minutes}m` : `${Math.max(1, Math.round(ms / 1000))}s`
}

const resetIn = (reading: Reading, now: number): string =>
  reading.resetsAt === null
    ? ''
    : ` · resets in ${left(Date.parse(reading.resetsAt) - now)}`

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

const report = (usage: Usage | null, now: number): string => {
  if (usage === null) {
    return 'No reading yet. Send a message and the windows report themselves.'
  }

  const { tokens: used, window: whole } = usage.context
  const tokens =
    used === null || whole === null || whole === 0
      ? ''
      : ` (${Math.round(used / 1000)}k of ${Math.round(whole / 1000)}k tokens)`

  return [
    `5-hour window: ${pct(usage.fiveHour.percent)}${resetIn(usage.fiveHour, now)}`,
    `Weekly window: ${pct(usage.weekly.percent)}${resetIn(usage.weekly, now)}`,
    `Context: ${pct(usage.context.percent)}${tokens}`,
    `Prompt ${cacheLine(usage.cache, now)}`,
    usage.usd === null
      ? ''
      : `Session cost: about $${usage.usd.toFixed(2)} (a local estimate, not your bill)`,
  ]
    .filter(line => line !== '')
    .join('\n')
}

export const register: Register = on => {
  let timer: Timer | undefined

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'plan-usage',
      description: 'Show the 5-hour, weekly, context and prompt-cache figures',
    })
    await refresh($)

    // The windows and the cache run down on their own, so redraw on a timer.
    // The figures are already in hand above, so a host that refuses timers
    // loses only the countdown between turns: the .catch carries the chain on.
    timer?.cancel()
    timer = $.clock.every(30_000, () => void update($, tick, n => n + 1))

    return next(e)
  }).catch(($, e, next) => {
    timer = undefined

    return next.called ? next(e) : next(e)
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

  on('command.run', { command: 'plan-usage' }, async $ => ({
    text: report(await read($, latest), await $.clock.now()),
  })).catch(() => ({ text: 'The usage figures could not be read just now.' }))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }

    await read($, tick)
    const usage = await read($, latest)

    if (usage === null) {
      return next(e)
    }

    const now = await $.clock.now()
    const cells = [
      { key: 'five', label: '5h', reading: usage.fiveHour },
      { key: 'week', label: '7d', reading: usage.weekly },
      {
        key: 'ctx',
        label: 'ctx',
        reading: { percent: usage.context.percent, resetsAt: null },
      },
    ] as const

    if (e.surface === 'desktop' || e.surface === 'mobile') {
      const { Box, Svg, Text } = $.ui.resolve(e)

      return (
        <Box>
          {cells.map(cell => (
            <Box key={cell.key} alignItems="center" marginRight={2}>
              <Svg
                source={ring(cell.reading.percent, toneOf(cell.reading.percent))}
                alt={`${cell.label} ${pct(cell.reading.percent)} used`}
                width={24}
                height={24}
              />
              <Text color={toneOf(cell.reading.percent)}>
                {' '}
                {cell.label} {pct(cell.reading.percent)}
              </Text>
              {cell.reading.resetsAt !== null && (
                <Text dimColor>
                  {' '}
                  {left(Date.parse(cell.reading.resetsAt) - now)}
                </Text>
              )}
            </Box>
          ))}
          <Text dimColor>{cacheLine(usage.cache, now)}</Text>
        </Box>
      )
    }

    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box>
        {cells.map(cell => (
          <Box key={cell.key}>
            <Text color={toneOf(cell.reading.percent)}>
              {cell.label} {pct(cell.reading.percent)}
              {cell.reading.resetsAt === null
                ? '  '
                : ` (${left(Date.parse(cell.reading.resetsAt) - now)})  `}
            </Text>
          </Box>
        ))}
        <Text dimColor>{cacheLine(usage.cache, now)}</Text>
      </Box>
    )
  })
}
