import { useQuery } from '@tanstack/react-query'
import { createContext, use } from 'react'
import { api, unwrap } from '../api/client'
import type { components } from '../api/schema'
import { can, type Ability, type Role } from '../lib/roles'

export type StaffRole = components['schemas']['MyStaffRole']

/** The signed-in person's staff role at the shop, or null for someone who is not staff. */
export function useStaffRole() {
  return useQuery({
    queryKey: ['staff-role'],
    queryFn: () => unwrap(api.GET('/v1/me/staff')),
  })
}

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => unwrap(api.GET('/v1/me')) })
}

type Staff = { shopName: string; role: Role; can: (ability: Ability) => boolean }

export const StaffContext = createContext<Staff | null>(null)

export function staffFrom(staff: StaffRole): Staff {
  return {
    shopName: staff.shop_name,
    role: staff.role,
    can: (ability) => can(staff.role, ability),
  }
}

/** The shop's name, and what the signed-in person may do there. */
export function useStaff(): Staff {
  const staff = use(StaffContext)
  if (!staff) throw new Error('useStaff is only for pages inside the dashboard')
  return staff
}

/** How often lists that change on their own (orders, notifications) are re-read. */
export const LIVE = 20_000
