declare module 'claude-code' {
  interface PluginState {
    'grok-enhancer': {
      /** Whether Enter is intercepted and rewritten. */
      isOn: boolean
      /** A rewrite waiting above the box, with the words it came from. */
      pending: { mine: string; grok: string } | null
      /** True while a call to xAI is in flight. */
      isBusy: boolean
      /** One-shot: let the next send through untouched. */
      pass: boolean
    }
  }
}
