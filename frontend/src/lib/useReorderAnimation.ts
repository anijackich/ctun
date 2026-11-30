import { useLayoutEffect, useRef, useState } from 'react'

const DURATION_MS = 280
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

const top = (slot: HTMLElement) => (slot.firstElementChild ?? slot).getBoundingClientRect().top

// FLIP for reordered items: capture() records where every slot is drawn right now (mid-drag
// transforms and running animations included), and after the next commit each slot glides from
// there to its new place. Slots are wrappers React never styles, so inline styles on the item
// itself (drag transforms) cannot clobber the animation.
export function useReorderAnimation() {
  const slots = useRef(new Map<string, HTMLElement>())
  const before = useRef<Map<string, number>>(undefined)
  const [captured, setCaptured] = useState(0)

  useLayoutEffect(() => {
    const from = before.current
    before.current = undefined
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    for (const [id, slot] of slots.current) {
      for (const animation of slot.getAnimations()) animation.cancel()
      const start = from.get(id)
      const dy = start === undefined ? 0 : start - top(slot)
      if (Math.abs(dy) < 1) continue
      slot.style.zIndex = '1'
      const animation = slot.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
        duration: DURATION_MS,
        easing: EASING,
      })
      animation.onfinish = animation.oncancel = () => slot.style.removeProperty('z-index')
    }
  }, [captured])

  const capture = () => {
    before.current = new Map([...slots.current].map(([id, slot]) => [id, top(slot)]))
    setCaptured((n) => n + 1)
  }

  const slot = (id: string) => (el: HTMLElement | null) => {
    if (el) slots.current.set(id, el)
    else slots.current.delete(id)
  }

  return { capture, slot }
}
