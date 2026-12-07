import { expect, test } from 'claude-code/testing'

import { INK, LABEL, left, pct, ring, sweep, toneOf } from './figures'

test('each ring carries its name and figure inside the circle', () => {
  const svg = ring('5h', 23.5)

  // Both <text> nodes sit at the circle's centre (cx = 22), inside r = 17.
  expect(svg).toContain('>5h</text>')
  expect(svg).toContain('>24%</text>')
  expect(svg).toContain('x="22" y="20"')
  expect(svg).toContain('x="22" y="31.5"')
  expect(svg).toContain('<circle cx="22" cy="22" r="17"')
})

test('the arc is the share used, and absent before a reading', () => {
  const circumference = 2 * Math.PI * 17

  expect(ring('7d', 100)).toContain(`stroke-dasharray="${circumference.toFixed(2)} 0.00"`)
  expect(ring('7d', 50)).toContain(`stroke-dasharray="${(circumference / 2).toFixed(2)}`)
  // No reading: the track alone, so exactly one circle is drawn.
  expect(ring('7d', null).match(/<circle/g)).toHaveLength(1)
  expect(ring('7d', null)).toContain('>--</text>')
})

test('the figure is coloured by how tight the window is', () => {
  expect(toneOf(10)).toBe('green')
  expect(toneOf(60)).toBe('yellow')
  expect(toneOf(85)).toBe('red')
  expect(toneOf(null)).toBe('gray')
  expect(ring('ctx', 92)).toContain(INK.red)
})

test('pct and left read the way a person would say them', () => {
  expect(pct(null)).toBe('--')
  expect(pct(23.5)).toBe('24%')
  expect(left(2_700_000)).toBe('45m')
  expect(left(7_200_000)).toBe('2h 0m')
  expect(left(259_200_000)).toBe('3d 0h')
  expect(left(0)).toBe('now')
})

test('the rainbow sweeps once across the label, never repeating', () => {
  const colours = [...LABEL].map((_, i) => sweep(i))

  expect(colours[0]).toBe('#ff5f6d')
  expect(colours[LABEL.length - 1]).toBe('#e06bff')
  // One sweep: each colour's positions are contiguous, so no colour returns.
  const order = colours.filter((c, i) => c !== colours[i - 1])
  expect(new Set(order).size).toBe(order.length)
})
