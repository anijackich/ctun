import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useT } from '../i18n'
import { copyText } from '../lib/clipboard'
import { Button } from './Button'
import styles from './CopyButton.module.css'

const COPIED_MS = 1500

interface CopyButtonProps {
  text: () => Promise<string>
  label: string
}

export function useCopy(text: () => Promise<string>) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = () =>
    text()
      .then(copyText)
      .then(() => setCopied(true), () => {})

  return [copied, copy] as const
}

export function CopyButton({ text, label }: CopyButtonProps) {
  const [copied, copy] = useCopy(text)
  return (
    <Button variant="plain" icon onClick={() => void copy()} aria-label={label} title={label}>
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </Button>
  )
}

export function CopyText({ value, label }: { value: string; label: string }) {
  const t = useT()
  const [copied, copy] = useCopy(() => Promise.resolve(value))
  return (
    <button
      type="button"
      className={`${styles.text} mono`}
      onClick={() => void copy()}
      title={label}
      aria-label={label}
    >
      <span className={styles.swap} data-copied={copied || undefined}>
        <span>{value}</span>
        <span className={styles.copied}>{t.common.copied}</span>
      </span>
    </button>
  )
}

export function CopyLabel({ copied }: { copied: boolean }) {
  const t = useT()
  return (
    <span className={styles.swap} data-copied={copied || undefined}>
      <span>
        <Copy size={13} />
        {t.common.copy}
      </span>
      <span>
        <Check size={13} />
        {t.common.copied}
      </span>
    </span>
  )
}
