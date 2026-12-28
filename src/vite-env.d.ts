/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set to "true" on a local dev server to allow the direct master-key mode. Ignored in builds. */
  readonly VITE_AEGIS_DIRECT_MODE?: string
}
