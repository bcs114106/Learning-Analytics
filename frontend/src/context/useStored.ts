import { useLayoutEffect, useState } from 'react'
import { hosted } from '@/api/client'

const prefix = 'learning:v2:' + (hosted ? 'static:' : 'api:')

export function readStored<T>(key: string, fallback: T, local = false): T {
  try {
    const raw = (local ? localStorage : sessionStorage).getItem(prefix + key)
    if (raw === null) return fallback
    const value = JSON.parse(raw)
    if (
      value === null ||
      typeof value !== typeof fallback ||
      Array.isArray(value) !== Array.isArray(fallback)
    )
      return fallback
    if (
      typeof fallback === 'object' &&
      Object.keys(fallback!).some((k) => typeof value[k] !== typeof (fallback as Record<string, unknown>)[k])
    )
      return fallback
    return value
  } catch {
    return fallback
  }
}

export function writeStored(key: string, value: unknown, local = false) {
  try {
    const storage = local ? localStorage : sessionStorage
    storage.setItem(prefix + key, JSON.stringify(value))
  } catch {
    /* Keep the in-memory state when browser storage is unavailable. */
  }
}

export function useStored<T>(key: string, fallback: T, local = false) {
  const [value, setValue] = useState<T>(() => readStored(key, fallback, local))
  useLayoutEffect(() => writeStored(key, value, local), [key, value, local])
  return [value, setValue] as const
}
