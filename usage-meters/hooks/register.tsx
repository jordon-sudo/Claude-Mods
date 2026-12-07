import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Cache, Reading, Usage } from '../types'
import { left, pct, ring, toneOf } from './figures'

const latest = atom({ plugin: 'usage-meters', key: 'latest' } as const, null, {
  shape: 'usage-2',
})
const tick = atom({ plugin: 'usage-meters', key: 'tick' } as const, 0)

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

export const register: Register = on => {
  let timer: Timer | undefined

  on('session.start', async ($, e, next) => {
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
    ]

    if (e.surface === 'desktop' || e.surface === 'mobile') {
      const { Box, Svg, Text } = $.ui.resolve(e)

      return (
        <Box alignItems="center">
          {cells.map(cell => (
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
          <Text dimColor>{cacheLine(usage.cache, now)}</Text>
        </Box>
      )
    }

    const { Box, Text } = $.ui.resolve(e)

    return (
      <Box>
        {cells.map(cell => (
          <Box key={cell.key}>
            <Text color={toneOf(cell.reading.percent)}>{cell.label} </Text>
            <Text bold>
              {pct(cell.reading.percent)}
              {'  '}
            </Text>
          </Box>
        ))}
        <Text dimColor>{cacheLine(usage.cache, now)}</Text>
      </Box>
    )
  })
}
