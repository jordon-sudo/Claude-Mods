import { expect, test } from 'claude-code/testing'

import { INK, LABEL, left, pct, ring, sweep, toneOf } from './figures'

test('the ring carries its name inside, and no figure', () => {
  const svg = ring('5h', 23.5)

  // The name sits at the circle's centre; the figure is drawn beside it.
  expect(svg).toContain('>5h</text>')
  expect(svg).not.toContain('24%')
  expect(svg).toContain('x="12" y="14.6"')
  // Back to the original size: a 24px box around r = 9.
  expect(svg).toContain('viewBox="0 0 24 24" width="24" height="24"')
  expect(svg).toContain('<circle cx="12" cy="12" r="9"')
})

test('the arc is the share used, and absent before a reading', () => {
  const circumference = 2 * Math.PI * 9

  expect(ring('7d', 100)).toContain(`stroke-dasharray="${circumference.toFixed(2)} 0.00"`)
  expect(ring('7d', 50)).toContain(`stroke-dasharray="${(circumference / 2).toFixed(2)}`)
  // No reading: the track alone, so exactly one circle is drawn.
  expect(ring('7d', null).match(/<circle/g)).toHaveLength(1)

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

test('the rainbow runs a colour per letter and repeats', () => {
  const colours = [...LABEL].map((_, i) => sweep(i))

  expect(colours[0]).toBe('#ff5f6d')
  expect(colours[1]).toBe('#ff9f45')
  // Six colours, so the seventh letter starts the cycle again.
  expect(colours[6]).toBe(colours[0])
  expect(new Set(colours).size).toBe(6)
})
