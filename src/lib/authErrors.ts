import type { AuthError } from '@supabase/supabase-js'

// Maps Supabase auth errors to short, friendly messages.
export function friendlyAuthError(error: AuthError): string {
  const message = error.message.toLowerCase()

  if (error.status === 429 || message.includes('rate limit') || message.includes('too many')) {
    return 'Too many attempts. Wait a minute and try again.'
  }
  if (message.includes('invalid login credentials')) {
    return 'Email or password is incorrect.'
  }
  if (message.includes('email not confirmed')) {
    return 'Confirm your email first. Check your inbox for the link.'
  }
  if (message.includes('user already registered')) {
    return 'That email already has an account. Sign in instead.'
  }
  if (message.includes('password should be at least')) {
    return 'That password is too short.'
  }
  if (message.includes('unable to validate email address')) {
    return 'That email address looks invalid.'
  }
  if (message.includes('captcha')) {
    return 'The captcha failed. Try again.'
  }
  return error.message
}
