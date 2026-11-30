import { PanelRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useT } from '../i18n'
import { useApp } from '../store/app'
import { Button } from './Button'
import styles from './PageHeader.module.css'

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  const t = useT()
  const inspectorOpen = useApp((s) => s.inspectorOpen)
  const toggleInspector = useApp((s) => s.toggleInspector)
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>{title}</h1>
      <div className={styles.actions}>
        {children}
        <Button
          variant="plain"
          icon
          data-fx="panel"
          aria-pressed={inspectorOpen}
          aria-label={t.inspector.toggle}
          title={t.inspector.toggle}
          onClick={toggleInspector}
        >
          <PanelRight size={16} />
        </Button>
      </div>
    </header>
  )
}
