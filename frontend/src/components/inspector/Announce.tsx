import { ChevronDown } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../../i18n'
import styles from './Inspector.module.css'

const collapsedLines = 3

export function Announce({ text }: { text: string }) {
  const t = useT()
  const ref = useRef<HTMLParagraphElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [full, setFull] = useState(0)
  const [collapsed, setCollapsed] = useState(0)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      setFull(el.scrollHeight)
      setCollapsed(parseFloat(getComputedStyle(el).lineHeight) * collapsedLines)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [text])

  const clamped = collapsed > 0 && full > collapsed + 1

  return (
    <div
      className={styles.announce}
      role="note"
      data-clamped={clamped || undefined}
      onClick={clamped ? () => !window.getSelection()?.toString() && setExpanded(!expanded) : undefined}
    >
      <p
        ref={ref}
        className={styles.announceText}
        data-fade={(clamped && !expanded) || undefined}
        style={{ maxHeight: (expanded ? full : collapsed) || undefined }}
      >
        {text}
      </p>
      {clamped && (
        <button
          type="button"
          className={styles.announceToggle}
          data-expanded={expanded || undefined}
          aria-expanded={expanded}
          aria-label={expanded ? t.subscription.showLess : t.subscription.showMore}
          title={expanded ? t.subscription.showLess : t.subscription.showMore}
        >
          <ChevronDown size={14} />
        </button>
      )}
    </div>
  )
}
