import { describe, expect, it, vi } from 'vitest'
import { emitUnreadDelta, emitUnreadSet, subscribeUnread } from '../../src/lib/notificationsSync.ts'

describe('notificationsSync', () => {
  it('delivers delta and set events and stops after unsubscribe', () => {
    const spy = vi.fn()
    const unsubscribe = subscribeUnread(spy)

    emitUnreadDelta(-1)
    emitUnreadSet(0)
    emitUnreadSet(-5)

    expect(spy).toHaveBeenNthCalledWith(1, { type: 'delta', value: -1 })
    expect(spy).toHaveBeenNthCalledWith(2, { type: 'set', value: 0 })
    expect(spy).toHaveBeenNthCalledWith(3, { type: 'set', value: 0 })

    unsubscribe()
    emitUnreadDelta(1)
    expect(spy).toHaveBeenCalledTimes(3)
  })
})
