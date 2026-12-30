/// <reference types="vite/client" />
interface Window {
  showBridge?: {
    save: (text: string, name: string) => Promise<boolean>
    setShowMode: (enabled: boolean) => Promise<void>
  }
}
