export type AccountStatus = 'onboarding' | 'applied' | 'active' | 'rejected' | 'suspended'

export function canAccessDashboard(status: AccountStatus): boolean {
  return status === 'active' || status === 'applied' || status === 'rejected'
}

// Where each account state lands after sign-in or onboarding submission.
export function destinationForStatus(status: AccountStatus): string {
  switch (status) {
    case 'active':
    case 'applied':
    case 'rejected':
      return '/'
    case 'onboarding':
      return '/onboarding'
    case 'suspended':
      return '/status'
  }
}
