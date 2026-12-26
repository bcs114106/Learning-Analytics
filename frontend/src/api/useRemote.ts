import { useEffect, useState } from 'react'
import type { Remote } from '@/types/common'
import { apiFetch } from './client'
export function useRemote<T>(url: string | null) {
  const [state, setState] = useState<Remote<T>>({
    url: null,
    data: null,
    error: '',
    loading: false,
  })
  if (state.url !== url) setState({ url, data: null, error: '', loading: !!url })
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()

    apiFetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('HTTP ' + response.status)
        return response.json() as Promise<T>
      })
      .then((data) => {
        if (!controller.signal.aborted) setState({ url, data, error: '', loading: false })
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setState({ url, data: null, error: '資料載入失敗，請確認分析資料或後端服務。', loading: false })
      })
    return () => controller.abort()
  }, [url])
  return state.url === url ? state : { url, data: null, error: '', loading: !!url }
}
