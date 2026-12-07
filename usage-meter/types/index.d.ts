/** One rate-limit window, as the account last reported it. */
export type Reading = {
  /** 0 to 100, or null before the account has reported this window. */
  percent: number | null
  /** ISO 8601 timestamp the window resets at, or null. */
  resetsAt: string | null
}

/** The main conversation's prompt cache. */
export type Cache = {
  isWarm: boolean
  /** Epoch milliseconds the cache goes cold at, or null. */
  expiresAt: number | null
  ttl: '5m' | '1h' | null
  /** Tokens the next request pays to cache again while cold. */
  recacheTokens: number | null
  /** Why the last miss missed; empty when there has been none. */
  lastMissCauses: string[]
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
  /** A local estimate of this session's spend in USD, never the bill. */
  usd: number | null
}

declare module 'claude-code' {
  interface PluginState {
    'usage-meter': { latest: Shaped<Usage | null>; tick: number }
  }
}
