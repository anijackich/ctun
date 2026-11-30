import type { ReactNode } from 'react'
import styles from './Form.module.css'

export function FormSection({ title, footer, children }: { title: string; footer?: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{title}</h2>
      <div className={styles.group}>{children}</div>
      {footer && <p className={styles.footer}>{footer}</p>}
    </section>
  )
}

interface FormRowProps {
  label: string
  hint?: string
  disabled?: boolean
  children: ReactNode
}

export function FormRow({ label, hint, disabled, children }: FormRowProps) {
  return (
    <div className={styles.row} data-disabled={disabled || undefined}>
      <div className={styles.label}>
        <span>{label}</span>
        {hint && <span className={styles.hint}>{hint}</span>}
      </div>
      <div className={styles.control} inert={disabled}>
        {children}
      </div>
    </div>
  )
}
