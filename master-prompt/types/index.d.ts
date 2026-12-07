declare module 'claude-code' {
  interface PluginState {
    'master-prompt': {
      latest: Shaped<Usage | null>
      tick: number
      isBusy: boolean
      /** Desktop only: whether Enter is intercepted and rewritten. */
      isOn: boolean
      /** The draft as it was before the last in-place rewrite, for Revert. */
      before: string | null
      /** One-shot: let the next send through untouched, after a rewrite. */
      pass: boolean
      /** A rewrite waiting above the box for you to pick one of the two. */
      offer: { mine: string; better: string } | null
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
