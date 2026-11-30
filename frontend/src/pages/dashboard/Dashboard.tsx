import { ArrowDown, ArrowUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card } from '../../components/Card'
import { CopyText } from '../../components/CopyButton'
import { Latency } from '../../components/Latency'
import { PageHeader } from '../../components/PageHeader'
import { Protocol } from '../../components/Protocol'
import { Sparkline } from '../../components/Sparkline'
import { useFormat, useT } from '../../i18n'
import { countryFlag, GENERIC_FLAG, parseServerName } from '../../lib/flag'
import { useApp } from '../../store/app'
import { TRAFFIC_HISTORY } from '../../store/core'
import { useActiveNode } from '../../store/selectors'
import { ConnectionCard } from './ConnectionCard'
import styles from './Dashboard.module.css'

export function Dashboard() {
  const t = useT()
  return (
    <>
      <PageHeader title={t.dashboard.title} />
      <div className={styles.content}>
        <div className="enter">
          <ConnectionCard />
        </div>
        <div className={styles.grid}>
          <div className={`${styles.wide} enter`} style={{ animationDelay: '60ms' }}>
            <TrafficCard />
          </div>
          <div className="enter" style={{ animationDelay: '120ms' }}>
            <ExitNodeCard />
          </div>
          <div className="enter" style={{ animationDelay: '160ms' }}>
            <MemoryCard />
          </div>
        </div>
      </div>
    </>
  )
}

function TrafficCard() {
  const t = useT()
  const format = useFormat()
  const traffic = useApp((s) => s.traffic)
  const session = useApp((s) => s.session)
  const running = useApp((s) => s.status === 'running')
  const latest = traffic.at(-1)

  return (
    <Card title={t.dashboard.traffic}>
      <div className={styles.speeds}>
        <Metric icon={<ArrowDown size={14} className={styles.down} />} value={format.speed(latest?.down ?? 0)} large />
        <Metric icon={<ArrowUp size={14} className={styles.up} />} value={format.speed(latest?.up ?? 0)} large />
        <div className={styles.spacer} />
        <Metric label={t.dashboard.downloaded} value={format.bytes(session.downloaded)} />
        <Metric label={t.dashboard.uploaded} value={format.bytes(session.uploaded)} />
      </div>
      <div className={styles.chart}>
        <Sparkline points={traffic} capacity={TRAFFIC_HISTORY} height={110} />
        {!running && <span className={styles.idle}>{t.dashboard.idle}</span>}
      </div>
    </Card>
  )
}

function ExitNodeCard() {
  const t = useT()
  const node = useActiveNode()
  const exit = useApp((s) => s.exit)
  const running = useApp((s) => s.status === 'running')
  const { flag, title: name } = node ? parseServerName(node.name) : { flag: GENERIC_FLAG, title: '—' }

  return (
    <Card title={t.dashboard.exitNode}>
      <div className={styles.node}>
        <span className={styles.nodeFlag}>{flag}</span>
        <span className={styles.nodeText}>
          <span className={styles.nodeName}>{name}</span>
          <Protocol value={node?.protocol} className={styles.muted} />
        </span>
      </div>
      <dl className={styles.facts}>
        <dt>{t.dashboard.latency}</dt>
        <dd>
          <Latency delay={node?.delay} />
        </dd>
        <dt>{t.dashboard.exitIp}</dt>
        <dd>
          {exit ? (
            <CopyText value={exit.ip} label={t.dashboard.copyIp} />
          ) : (
            <span className={styles.muted}>{running ? t.dashboard.exitLookup : '—'}</span>
          )}
        </dd>
        <dt>{t.dashboard.exitLocation}</dt>
        <dd>
          {exit ? (
            <span title={exit.org}>
              {[countryFlag(exit.country), exit.city || exit.country].filter(Boolean).join(' ')}
            </span>
          ) : (
            <span className={styles.muted}>{running ? t.dashboard.exitLookup : '—'}</span>
          )}
        </dd>
      </dl>
    </Card>
  )
}

function MemoryCard() {
  const t = useT()
  const format = useFormat()
  const session = useApp((s) => s.session)
  const running = useApp((s) => s.status === 'running')
  const total = session.totalMemory
  const share = (bytes: number) => `${total > 0 ? (bytes / total) * 100 : 0}%`

  return (
    <Card title={t.dashboard.memory}>
      <div className={styles.memoryBar}>
        {running && (
          <>
            <span className={styles.memoryApp} style={{ width: share(session.appMemory) }} />
            <span className={styles.memoryCore} style={{ width: share(session.memory) }} />
          </>
        )}
      </div>
      <dl className={styles.facts}>
        <dt className={styles.legend} data-part="app">
          {t.dashboard.memoryApp}
        </dt>
        <dd className="mono tabular">{running ? format.bytes(session.appMemory) : '—'}</dd>
        <dt className={styles.legend} data-part="core">
          {t.dashboard.memoryCore}
        </dt>
        <dd className="mono tabular">{running ? format.bytes(session.memory) : '—'}</dd>
      </dl>
    </Card>
  )
}

interface MetricProps {
  icon?: ReactNode
  label?: string
  value: string
  large?: boolean
}

function Metric({ icon, label, value, large }: MetricProps) {
  return (
    <span className={styles.metric} data-large={large || undefined}>
      {label && <span className={styles.metricLabel}>{label}</span>}
      <span className="mono tabular">
        {icon}
        {value}
      </span>
    </span>
  )
}
