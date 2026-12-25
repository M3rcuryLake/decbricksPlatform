type UnreadEvent = { type: 'delta'; value: number } | { type: 'set'; value: number }

const bus = new EventTarget()
const EVENT_NAME = 'decbricks:unread'

export function emitUnreadDelta(delta: number): void {
  bus.dispatchEvent(new CustomEvent<UnreadEvent>(EVENT_NAME, { detail: { type: 'delta', value: delta } }))
}

export function emitUnreadSet(count: number): void {
  bus.dispatchEvent(new CustomEvent<UnreadEvent>(EVENT_NAME, { detail: { type: 'set', value: Math.max(0, count) } }))
}

export function subscribeUnread(listener: (event: UnreadEvent) => void): () => void {
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<UnreadEvent>).detail
    if (detail) listener(detail)
  }
  bus.addEventListener(EVENT_NAME, handler)
  return () => bus.removeEventListener(EVENT_NAME, handler)
}
