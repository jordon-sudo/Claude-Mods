declare module 'claude-code' {
  interface PluginState {
    'master-prompt': { isBusy: boolean; original: string | null }
  }
}
