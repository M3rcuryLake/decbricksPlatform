export type AccountStatus = 'onboarding' | 'applied' | 'active' | 'rejected' | 'suspended'

// Where each account state belongs (docs/PRD.md, Account states).
export function destinationForStatus(status: AccountStatus): string {
  switch (status) {
    case 'active':
      return '/'
    case 'onboarding':
      return '/onboarding'
    case 'applied':
    case 'rejected':
    case 'suspended':
      return '/status'
  }
}
