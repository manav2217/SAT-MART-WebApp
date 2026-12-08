import { useQuery } from '@tanstack/react-query'
import { createContext, use } from 'react'
import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'
import { can, type Ability, type Role } from '../lib/roles'

export type Membership = components['schemas']['MyMembership']

export function useMemberships() {
  return useQuery({
    queryKey: ['memberships'],
    queryFn: () => unwrap(api.GET('/v1/me/memberships')),
  })
}

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => unwrap(api.GET('/v1/me')) })
}

type Store = { storeId: string; name: string; role: Role; can: (ability: Ability) => boolean }

export const StoreContext = createContext<Store | null>(null)

export function storeFrom(membership: Membership): Store {
  return {
    storeId: membership.store_id,
    name: membership.store_name,
    role: membership.role,
    can: (ability) => can(membership.role, ability),
  }
}

/** The store the current page is about, and what the signed-in person may do there. */
export function useStore(): Store {
  const store = use(StoreContext)
  if (!store) throw new Error('useStore is only for pages inside a store')
  return store
}

/** How often lists that change on their own (orders, notifications) are re-read. */
export const LIVE = 20_000
