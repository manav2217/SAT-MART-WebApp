import type { components } from '../api/schema'
import { msg } from '../i18n'

export type Role = components['schemas']['Role']

/**
 * What each role may do. The API decides for real
 * (backend: app/modules/shop/permissions.py); this copy only hides what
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
  owner: msg('Owner'),
  manager: msg('Manager'),
  staff: msg('Staff'),
  delivery: msg('Delivery'),
}

export const ROLE_HELP: Record<Role, string> = {
  owner: msg('Everything, including staff and sync keys'),
  manager: msg('Orders, catalogue, settings and refunds'),
  staff: msg('Orders and catalogue'),
  delivery: msg('Only the delivery screen'),
}
