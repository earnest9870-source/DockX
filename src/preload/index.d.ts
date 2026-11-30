import type { WorkbenchApi } from './index'

declare global {
  interface Window {
    workbenchApi: WorkbenchApi
  }
}

export {}
