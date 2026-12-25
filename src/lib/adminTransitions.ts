import type { AccountStatus } from './statusRouting.ts'

export function validStatusTransitions(current: AccountStatus): AccountStatus[] {
  switch (current) {
    case 'applied':
      return ['active', 'rejected']
    case 'active':
      return ['suspended']
    case 'suspended':
      return ['active']
    case 'onboarding':
    case 'rejected':
      return []
  }
}
