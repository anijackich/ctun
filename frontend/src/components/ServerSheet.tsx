import { useEffect, useState, type ReactNode } from 'react'
import { useT } from '../i18n'
import { profiles } from '../lib/backend'
import { errorMessage } from '../lib/errors'
import type { ServerParams } from '../lib/types'
import { useApp } from '../store/app'
import styles from './Sheet.module.css'
import { CopyText } from './CopyButton'
import { SheetForm } from './SheetForm'
import { Switch } from './Switch'

const OUTBOUND = ['type', 'server', 'port', 'uuid', 'username', 'password', 'cipher', 'encryption', 'alterId', 'flow', 'packet-encoding']
const TRANSPORT = ['network', 'ws-opts', 'grpc-opts', 'h2-opts', 'http-opts', 'xhttp-opts']
const SECURITY = ['servername', 'sni', 'client-fingerprint', 'fingerprint', 'alpn', 'skip-cert-verify', 'reality-opts', 'ech-opts']
const HIDDEN = ['name', 'tls']

const LABELS: Record<string, string> = {
  type: 'Protocol',
  server: 'Address',
  uuid: 'UUID',
  alterId: 'Alter ID',
  network: 'Transport',
  servername: 'Server Name',
  sni: 'Server Name',
  'client-fingerprint': 'Fingerprint',
  fingerprint: 'Certificate Fingerprint',
  'short-id': 'Short ID',
  'spider-x': 'SpiderX',
  'grpc-service-name': 'Service Name',
  'skip-cert-verify': 'Skip Certificate Check',
  tfo: 'TCP Fast Open',
}
const ACRONYMS = new Set(['udp', 'xudp', 'tls', 'ip', 'id', 'alpn', 'ech', 'mptcp', 'tcp', 'http', 'smux', 'h2', 'ws', 'grpc', 'url', 'dns'])

const label = (key: string) =>
  LABELS[key] ??
  key
    .split('-')
    .map((word) => (ACRONYMS.has(word.toLowerCase()) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ')

const security = (params: ServerParams) => (params['reality-opts'] ? 'Reality' : params.tls ? 'TLS' : 'None')

type SectionName = 'outbound' | 'transport' | 'security' | 'other'
const SECTION_ORDER: SectionName[] = ['outbound', 'transport', 'security', 'other']

const sectionOf = (key: string): SectionName =>
  OUTBOUND.includes(key) ? 'outbound' : TRANSPORT.includes(key) ? 'transport' : SECURITY.includes(key) ? 'security' : 'other'

const rank = (key: string) => {
  const order = [...OUTBOUND, ...TRANSPORT, ...SECURITY]
  return order.includes(key) ? order.indexOf(key) : order.length
}

const isGroup = (value: unknown): value is ServerParams =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const setIn = (params: ServerParams, [key, ...rest]: string[], value: unknown): ServerParams => ({
  ...params,
  [key]: rest.length ? setIn(params[key] as ServerParams, rest, value) : value,
})

interface ServerSheetProps {
  profileId: string
  name: string
  editable: boolean
  onClose: () => void
}

export function ServerSheet({ profileId, name, editable, onClose }: ServerSheetProps) {
  const t = useT()
  const loadGroups = useApp((s) => s.loadGroups)
  const [params, setParams] = useState<ServerParams>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    profiles.server(profileId, name).then(setParams, (err: unknown) => setError(errorMessage(err)))
  }, [profileId, name])

  const save = async () => {
    if (!params) return
    await profiles.saveServer(profileId, name, params)
    await loadGroups(profileId)
  }

  return (
    <SheetForm
      title={name}
      wide
      bare={params !== undefined}
      submit={t.common.save}
      canSubmit={params !== undefined}
      onSubmit={editable ? save : undefined}
      onClose={onClose}
    >
      {params ? (
        <Fields params={params} readOnly={!editable} onChange={(path, value) => setParams(setIn(params, path, value))} />
      ) : (
        <p className={styles.code}>{error ?? t.common.checking}</p>
      )}
    </SheetForm>
  )
}

interface Entry {
  path: string[]
  value: unknown
}

function leaves(value: ServerParams, path: string[]): Entry[] {
  return Object.keys(value)
    .sort((a, b) => a.localeCompare(b))
    .flatMap((key) => (isGroup(value[key]) ? leaves(value[key], [...path, key]) : [{ path: [...path, key], value: value[key] }]))
}

function sections(params: ServerParams) {
  const grouped = new Map<SectionName, Entry[]>(SECTION_ORDER.map((name) => [name, []]))
  const keys = Object.keys(params)
    .filter((key) => !HIDDEN.includes(key))
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  for (const key of keys) {
    const value = params[key]
    grouped.get(sectionOf(key))!.push(...(isGroup(value) ? leaves(value, [key]) : [{ path: [key], value }]))
  }
  if (!params.network) grouped.get('transport')!.unshift({ path: ['network'], value: 'tcp' })
  return SECTION_ORDER.map((name) => ({ name, entries: grouped.get(name)! })).filter((s) => s.entries.length || s.name === 'security')
}

interface FieldsProps {
  params: ServerParams
  readOnly: boolean
  onChange: (path: string[], value: unknown) => void
}

function Fields({ params, readOnly, onChange }: FieldsProps) {
  const t = useT()
  return sections(params).map(({ name, entries }) => (
    <section key={name} className={styles.section}>
      <h3 className={styles.sectionTitle}>{t.servers.sections[name]}</h3>
      <div className={styles.fields}>
        {name === 'security' && (
          <div className={styles.field}>
            <span className={styles.key}>Security</span>
            <span className={`${styles.text} mono`}>{security(params)}</span>
          </div>
        )}
        {entries.map(({ path, value }) => (
          <Row key={path.join('.')} readOnly={readOnly}>
            <span className={styles.key}>{label(path.at(-1)!)}</span>
            <Value label={label(path.at(-1)!)} value={value} readOnly={readOnly} onChange={(next) => onChange(path, next)} />
          </Row>
        ))}
      </div>
    </section>
  ))
}

function Row({ readOnly, children }: { readOnly: boolean; children: ReactNode }) {
  return readOnly ? <div className={styles.field}>{children}</div> : <label className={styles.field}>{children}</label>
}

interface ValueProps {
  label: string
  value: unknown
  readOnly: boolean
  onChange: (value: unknown) => void
}

function Value({ label, value, readOnly, onChange }: ValueProps) {
  const t = useT()
  if (readOnly && typeof value !== 'boolean') {
    const text = Array.isArray(value) ? value.map((item) => (isGroup(item) ? JSON.stringify(item) : String(item))).join(', ') : String(value ?? '')
    return <CopyText value={text} label={t.common.copy} />
  }
  if (typeof value === 'boolean') {
    return <Switch checked={value} disabled={readOnly} onCheckedChange={onChange} aria-label={label} />
  }
  if (typeof value === 'number') {
    return (
      <input
        type="number"
        className="mono"
        readOnly={readOnly}
        value={value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    )
  }
  if (Array.isArray(value) && value.some(isGroup)) {
    return <input className="mono selectable" readOnly value={JSON.stringify(value)} />
  }
  if (Array.isArray(value)) {
    const text = value.map(String).join(', ')
    return (
      <input
        className="mono"
        readOnly={readOnly}
        spellCheck={false}
        value={text}
        onChange={(e) => onChange(e.target.value.split(',').map((item) => item.trim()).filter(Boolean))}
      />
    )
  }
  return (
    <input
      className="mono selectable"
      readOnly={readOnly}
      spellCheck={false}
      value={value == null ? '' : String(value)}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}
