import { useLocation } from 'react-router'
import { useRole } from './useRole'
import { useStored } from './useStored'

export function usePageState<T>(field: string, initial: T) {
  const { role, scopeKey } = useRole()
  const { pathname } = useLocation()
  return useStored([role, scopeKey, pathname, field].join(':'), initial)
}
