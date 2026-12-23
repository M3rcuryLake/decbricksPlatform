import { useEffect, useRef } from 'react'

type TurnstileOptions = {
  sitekey: string
  callback: (token: string) => void
  'expired-callback'?: () => void
  'error-callback'?: () => void
}

type TurnstileApi = {
  render: (element: HTMLElement, options: TurnstileOptions) => string
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined
const SCRIPT_ID = 'cf-turnstile-script'

// Renders the Cloudflare Turnstile widget when a site key is configured.
// Locally there is no key and captcha is off, so it renders nothing.
export function Turnstile({ onToken }: { onToken: (token: string | null) => void }) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!SITE_KEY || !container.current) return

    let cancelled = false
    const element = container.current

    function render() {
      if (cancelled || !window.turnstile || element.childElementCount > 0) return
      window.turnstile.render(element, {
        sitekey: SITE_KEY!,
        callback: onToken,
        'expired-callback': () => onToken(null),
        'error-callback': () => onToken(null),
      })
    }

    if (window.turnstile) {
      render()
    } else if (document.getElementById(SCRIPT_ID)) {
      document.getElementById(SCRIPT_ID)?.addEventListener('load', render)
    } else {
      const script = document.createElement('script')
      script.id = SCRIPT_ID
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.addEventListener('load', render)
      document.head.appendChild(script)
    }

    return () => {
      cancelled = true
    }
  }, [onToken])

  if (!SITE_KEY) return null
  return <div ref={container} />
}
