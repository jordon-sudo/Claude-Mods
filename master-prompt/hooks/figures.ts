/** Drawing helpers for the band: kept apart so they can be tested directly. */

export type Tone = 'green' | 'yellow' | 'red' | 'gray'

/** Green while there is room, amber as it tightens, red near the ceiling. */
export const toneOf = (percent: number | null): Tone =>
  percent === null
    ? 'gray'
    : percent >= 85
      ? 'red'
      : percent >= 60
        ? 'yellow'
        : 'green'

export const INK: Record<Tone, string> = {
  green: '#30a46c',
  yellow: '#d79000',
  red: '#e5484d',
  gray: '#8b8b8b',
}

export const pct = (percent: number | null): string =>
  percent === null ? '--' : `${Math.round(percent)}%`

const FACE = 'system-ui,-apple-system,Segoe UI,sans-serif'

/**
 * A small donut in the shape the app already draws for context: the ring
 * carries its own name, the figure is drawn beside it as bold text.
 */
export const ring = (label: string, percent: number | null): string => {
  const radius = 9
  const circumference = 2 * Math.PI * radius
  const filled = (
    (Math.max(0, Math.min(100, percent ?? 0)) / 100) *
    circumference
  ).toFixed(2)
  // Math.max keeps a full ring from rendering as "-0.00".
  const rest = Math.max(0, circumference - Number(filled)).toFixed(2)
  const color = INK[toneOf(percent)]

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">',
    `<circle cx="12" cy="12" r="${radius}" fill="none" stroke="#8b8b8b" stroke-opacity="0.32" stroke-width="2.5"/>`,
    percent === null
      ? ''
      : `<circle cx="12" cy="12" r="${radius}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${filled} ${rest}" transform="rotate(-90 12 12)"/>`,
    `<text x="12" y="14.6" text-anchor="middle" font-family="${FACE}" font-size="7.5" fill="#9a9aa4">${label}</text>`,
    '</svg>',
  ].join('')
}

/** "2h 14m", "3d 4h", "47s" — the largest two units that still say something. */
export const left = (ms: number): string => {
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

export const RAINBOW = [
  '#ff5f6d',
  '#ff9f45',
  '#ffd93d',
  '#52d681',
  '#45c2ff',
  '#8b7bff',
]

export const LABEL = 'Enhance Prompt'

/** The four-pointed sparkle that sits in the button's chip. */
export const SPARKLE = '\u2726'

/** The rainbow repeats across the label, a colour a letter, as the band shows. */
export const sweep = (index: number): string =>
  RAINBOW[index % RAINBOW.length] ?? '#ffffff'
