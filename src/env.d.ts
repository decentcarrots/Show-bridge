/// <reference types="vite/client" />
interface Window {
  showBridge?: {
    onDeleteShortcut?: (callback: () => void) => () => void
    customTitlebar: boolean
    oscConnect: (
      target: 'qlab' | 'x32',
      endpoint: import('./lib/control').Endpoint,
    ) => Promise<{ connected: boolean }>
    oscSend: (
      target: 'qlab' | 'x32',
      address: string,
      args: unknown[],
    ) => Promise<{ sent: boolean; confirmed: boolean }>
    oscDisconnect: (target: import('./lib/control').Target) => Promise<void>
    oscExecute: (action: import('./lib/control').CueAction, name: string) => Promise<unknown>
    oscPanic: () => Promise<void>
    oscCancelFade: (id: string) => Promise<boolean>
    oscState: () => Promise<import('./lib/control').ControlState>
    onOscState: (callback: (state: import('./lib/control').ControlState) => void) => () => void
    save: (text: string, name: string) => Promise<boolean>
    setShowMode: (enabled: boolean) => Promise<void>
    windowAction: (action: 'minimize' | 'maximize' | 'close') => Promise<void>
  }
}
