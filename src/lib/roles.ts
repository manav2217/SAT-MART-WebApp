import type { components } from '../api/schema'

export type Role = components['schemas']['Role']

/**
 * What each role may do. The API decides for real
 * (backend: app/modules/tenancy/permissions.py); this copy only hides what
 * would be refused anyway.
 */
const SHOP_FLOOR = ['orders', 'catalogue', 'stats', 'sync', 'deliveries'] as const
const ALLOWED = {
  owner: [...SHOP_FLOOR, 'settings', 'refunds', 'members', 'manage-members', 'agent-keys'],
  manager: [...SHOP_FLOOR, 'settings', 'refunds', 'members'],
  staff: [...SHOP_FLOOR],
  delivery: ['deliveries'],
} as const satisfies Record<Role, readonly string[]>

export type Ability = (typeof ALLOWED)[Role][number]

export function can(role: Role, ability: Ability): boolean {
  return (ALLOWED[role] as readonly string[]).includes(ability)
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  manager: 'Manager',
  staff: 'Staff',
  delivery: 'Delivery',
}

export const ROLE_HELP: Record<Role, string> = {
  owner: 'Everything, including staff and sync keys',
  manager: 'Orders, catalogue, settings and refunds',
  staff: 'Orders and catalogue',
  delivery: 'Only the delivery screen',
}
