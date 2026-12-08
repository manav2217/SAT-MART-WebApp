import { describe, expect, it } from 'vitest'
import { can, type Ability } from './roles'

const ALL: Ability[] = [
  'orders',
  'catalogue',
  'stats',
  'sync',
  'deliveries',
  'settings',
  'refunds',
  'members',
  'manage-members',
  'agent-keys',
]
const allowed = (role: Parameters<typeof can>[0]) => ALL.filter((ability) => can(role, ability))

// Mirrors backend app/modules/tenancy/permissions.py. If these differ the API
// still refuses; the dashboard would only show a page that cannot load.
describe('can', () => {
  it('lets the owner do everything', () => {
    expect(allowed('owner')).toEqual(ALL)
  })

  it('keeps staff changes and sync keys from a manager', () => {
    expect(allowed('manager')).toEqual(
      ALL.filter((a) => a !== 'manage-members' && a !== 'agent-keys'),
    )
  })

  it('gives staff the shop floor only', () => {
    expect(allowed('staff')).toEqual(['orders', 'catalogue', 'stats', 'sync', 'deliveries'])
  })

  it('gives delivery the delivery screen only', () => {
    expect(allowed('delivery')).toEqual(['deliveries'])
  })
})
