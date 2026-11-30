import { useState } from 'react'
import { FormRow, FormSection } from '../components/Form'
import { NumberInput } from '../components/NumberInput'
import { Segmented } from '../components/Segmented'
import { Switch } from '../components/Switch'
import { useT } from '../i18n'
import { LATENCY_METHODS, type LatencySettings } from '../lib/types'
import { isSubscriptionUrl } from '../lib/url'
import { useApp } from '../store/app'
import styles from './LatencySection.module.css'

const TIMEOUT_RANGE = { min: 500, max: 30000 } as const
const CONCURRENCY_RANGE = { min: 1, max: 64 } as const

export function LatencySection({ latency }: { latency: LatencySettings }) {
  const t = useT()
  const l = t.settings.latency
  const updateSettings = useApp((s) => s.updateSettings)
  const update = (patch: Partial<LatencySettings>) => updateSettings({ latency: { ...latency, ...patch } })
  const throughProxy = latency.method === 'head' || latency.method === 'get'

  return (
    <FormSection title={l.title}>
      <FormRow label={l.method} hint={l.methodHints[latency.method]}>
        <Segmented
          aria-label={l.method}
          value={latency.method}
          options={LATENCY_METHODS.map((value) => ({ value, label: l.methods[value] }))}
          onChange={(method) => update({ method })}
        />
      </FormRow>
      <FormRow label={l.url} hint={l.urlHint} disabled={!throughProxy}>
        <UrlInput key={latency.url} value={latency.url} onCommit={(url) => update({ url })} />
      </FormRow>
      <FormRow label={l.unified} hint={l.unifiedHint} disabled={!throughProxy}>
        <Switch checked={latency.unified} onCheckedChange={(unified) => update({ unified })} aria-label={l.unified} />
      </FormRow>
      <FormRow label={l.timeout}>
        <span className={styles.unit}>
          <NumberInput
            key={latency.timeoutMs}
            value={latency.timeoutMs}
            {...TIMEOUT_RANGE}
            onCommit={(timeoutMs) => update({ timeoutMs })}
          />
          {l.ms}
        </span>
      </FormRow>
      <FormRow label={l.concurrency} hint={l.concurrencyHint}>
        <NumberInput
          key={latency.concurrency}
          value={latency.concurrency}
          {...CONCURRENCY_RANGE}
          onCommit={(concurrency) => update({ concurrency })}
        />
      </FormRow>
    </FormSection>
  )
}

function UrlInput({ value, onCommit }: { value: string; onCommit: (url: string) => void }) {
  const [draft, setDraft] = useState(value)

  const commit = () => {
    const url = draft.trim()
    if (isSubscriptionUrl(url)) {
      if (url !== value) onCommit(url)
    } else {
      setDraft(value)
    }
  }

  return (
    <input
      type="text"
      className="mono"
      spellCheck={false}
      style={{ width: `calc(${draft.length} * (1ch - 0.01em) + 16px)`, minWidth: 160, maxWidth: 380 }}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}
