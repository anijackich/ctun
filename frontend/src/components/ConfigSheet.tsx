import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useT } from '../i18n'
import { profiles } from '../lib/backend'
import { errorMessage } from '../lib/errors'
import type { Profile } from '../lib/types'
import { Button } from './Button'
import { CopyLabel, useCopy } from './CopyButton'
import styles from './Sheet.module.css'
import { SheetForm } from './SheetForm'

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g

function highlight(json: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const match of json.matchAll(TOKEN)) {
    const [text, string, colon, number] = match
    out.push(json.slice(last, match.index))
    const kind = string ? (colon ? styles.jsonKey : styles.jsonString) : number ? styles.jsonNumber : styles.jsonLiteral
    out.push(
      <span key={match.index} className={kind}>
        {colon ? string : text}
      </span>,
    )
    if (colon) out.push(colon)
    last = match.index + text.length
  }
  out.push(json.slice(last))
  return out
}

export function ConfigSheet({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const t = useT()
  const [text, setText] = useState<string>()
  const [failed, setFailed] = useState(false)
  const [copied, copy] = useCopy(() => Promise.resolve(text ?? ''))
  const highlighted = useMemo(() => (text && !failed ? highlight(text) : text), [text, failed])

  useEffect(() => {
    profiles.config(profile.id).then(setText, (err: unknown) => {
      setFailed(true)
      setText(errorMessage(err))
    })
  }, [profile.id])

  return (
    <SheetForm
      title={profile.name}
      wide
      extra={
        <Button type="button" disabled={!text || failed} onClick={() => void copy()}>
          <CopyLabel copied={copied} />
        </Button>
      }
      onClose={onClose}
    >
      <pre className={`${styles.code} mono selectable`} data-highlighted={(text && !failed) || undefined}>
        {highlighted ?? t.common.checking}
      </pre>
    </SheetForm>
  )
}
