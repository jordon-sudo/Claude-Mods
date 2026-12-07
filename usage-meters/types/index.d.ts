declare module 'claude-code' {
  interface PluginState {
    'usage-meters': {
      latest: Shaped<Usage | null>
      tick: number
    }
  }
}

export type Reading = {
  percent: number | null
  resetsAt: string | null
}

export type Cache = {
  isWarm: boolean
  expiresAt: number | null
  ttl: '5m' | '1h' | null
  recacheTokens: number | null
}

export type Usage = {
  fiveHour: Reading
  weekly: Reading
  context: {
    percent: number | null
    tokens: number | null
    window: number | null
  }
  cache: Cache | null
  usd: number | null
}
