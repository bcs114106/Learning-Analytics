import { createContext, useContext } from 'react'
import type { RoleState } from './RoleContext'
export const RoleContext = createContext<RoleState | null>(null)
export function useRole() {
  const value = useContext(RoleContext)
  if (!value) throw new Error('useRole requires RoleProvider')
  return value
}
