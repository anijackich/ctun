import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type Modifier,
} from '@dnd-kit/core'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, ChevronUp, CircleHelp } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import menu from '../../components/Menu.module.css'
import { Segmented } from '../../components/Segmented'
import { Switch } from '../../components/Switch'
import { useT } from '../../i18n'
import { routing as routingApi } from '../../lib/backend'
import { useReorderAnimation } from '../../lib/useReorderAnimation'
import type { EntryError, ListTarget, RouteList, RouteTarget, RoutingProfile, RoutingProfileState } from '../../lib/types'
import styles from './RoutingProfile.module.css'

const SAVE_DELAY_MS = 600
const FINAL_TARGETS: RouteTarget[] = ['proxy', 'direct', 'block']
const MIN_ROWS = 3
const MAX_ROWS = 16
const SHIFT_TRANSITION = { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }

const comparable = (p: RoutingProfile) =>
  JSON.stringify({
    ...p,
    lists: p.lists.map((l) => {
      const entries = [...l.entries]
      while (entries.length && !entries.at(-1)?.trim()) entries.pop()
      return { ...l, entries }
    }),
  })

export function ProfileEditor({ state }: { state: RoutingProfileState }) {
  const t = useT()
  const [draft, setDraft] = useState(state.profile)
  const [errors, setErrors] = useState(state.errors)
  const latest = useRef(draft)
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Adopt changes made elsewhere (tray, another edit) unless they only differ by what saving
  // normalizes, so the cursor is never yanked mid-typing.
  useEffect(() => {
    if (pending.current === undefined && comparable(state.profile) !== comparable(latest.current)) {
      latest.current = state.profile
      setDraft(state.profile)
    }
    setErrors(state.errors)
  }, [state])

  const save = (next: RoutingProfile) => {
    clearTimeout(pending.current)
    pending.current = undefined
    void routingApi.saveProfile(next).then((saved) => setErrors(saved.errors), () => {})
  }

  useEffect(
    () => () => {
      if (pending.current !== undefined) save(latest.current)
    },
    [],
  )

  const change = (next: RoutingProfile, debounce = false) => {
    latest.current = next
    setDraft(next)
    if (!debounce) {
      save(next)
      return
    }
    clearTimeout(pending.current)
    pending.current = setTimeout(() => save(next), SAVE_DELAY_MS)
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))
  const ids = useMemo(() => draft.lists.map((l) => l.target), [draft.lists])

  const { capture, slot } = useReorderAnimation()
  const listsRef = useRef<HTMLDivElement>(null)
  const withinLists = useMemo<Modifier>(
    () =>
      ({ transform, draggingNodeRect }) => {
        const box = listsRef.current?.getBoundingClientRect()
        if (!box || !draggingNodeRect) return transform
        const y = Math.min(Math.max(transform.y, box.top - draggingNodeRect.top), box.bottom - draggingNodeRect.bottom)
        return { ...transform, y }
      },
    [],
  )

  const reorder = (from: number, to: number) => {
    capture()
    change({ ...draft, lists: arrayMove(draft.lists, from, to) })
  }

  const drop = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) reorder(ids.indexOf(active.id as ListTarget), ids.indexOf(over.id as ListTarget))
    else capture()
  }

  const update = (index: number, patch: Partial<RouteList>, debounce = false) =>
    change({ ...draft, lists: draft.lists.map((l, j) => (j === index ? { ...l, ...patch } : l)) }, debounce)

  return (
    <div className={styles.editor}>
      <label className={styles.setting}>
        <span>
          {t.routingProfile.lan}
          <span className={styles.settingHint}>{t.routingProfile.lanHint}</span>
        </span>
        <Switch
          checked={!draft.proxyLan}
          onCheckedChange={(direct) => change({ ...draft, proxyLan: !direct })}
          aria-label={t.routingProfile.lan}
        />
      </label>
      <p className={styles.hint}>{t.routingProfile.order}</p>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, withinLists]}
        onDragEnd={drop}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <div ref={listsRef} className={styles.lists}>
            {draft.lists.map((list, i) => {
              const order = {
                canMoveUp: i > 0,
                canMoveDown: i < draft.lists.length - 1,
                onMove: (by: -1 | 1) => reorder(i, i + by),
              }
              return (
                <div key={list.target} ref={slot(list.target)} className={styles.slot}>
                  {list.target === 'subscription' ? (
                    <SubscriptionCard
                      enabled={!list.disabled}
                      onEnabledChange={(enabled) => update(i, { disabled: !enabled })}
                      {...order}
                    />
                  ) : (
                    <ListCard
                      target={list.target}
                      entries={list.entries}
                      errors={errors.filter((e) => e.target === list.target)}
                      onChange={(entries) => update(i, { entries }, true)}
                      {...order}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </SortableContext>
      </DndContext>
      <div className={styles.final}>
        <span>{t.routingProfile.final}</span>
        <Segmented
          aria-label={t.routingProfile.final}
          value={draft.final}
          options={FINAL_TARGETS.map((value) => ({ value, label: t.routingProfile.targets[value] }))}
          onChange={(final) => change({ ...draft, final })}
        />
      </div>
    </div>
  )
}

interface OrderProps {
  canMoveUp: boolean
  canMoveDown: boolean
  onMove: (by: -1 | 1) => void
}

function useSortableCard(id: ListTarget) {
  const { setNodeRef, setActivatorNodeRef, listeners, transform, transition, isDragging } = useSortable({
    id,
    animateLayoutChanges: () => false,
    transition: SHIFT_TRANSITION,
  })
  return {
    card: {
      ref: setNodeRef,
      style: { transform: CSS.Translate.toString(transform), transition },
      'data-dragging': isDragging || undefined,
    },
    handle: { ref: setActivatorNodeRef, ...listeners },
  }
}

function MoveButtons({ canMoveUp, canMoveDown, onMove }: OrderProps) {
  const t = useT()
  return (
    <>
      <Button icon variant="plain" disabled={!canMoveUp} onClick={() => onMove(-1)} title={t.routingProfile.moveUp} aria-label={t.routingProfile.moveUp}>
        <ChevronUp size={15} />
      </Button>
      <Button icon variant="plain" disabled={!canMoveDown} onClick={() => onMove(1)} title={t.routingProfile.moveDown} aria-label={t.routingProfile.moveDown}>
        <ChevronDown size={15} />
      </Button>
    </>
  )
}

interface SubscriptionCardProps extends OrderProps {
  enabled: boolean
  onEnabledChange: (enabled: boolean) => void
}

function SubscriptionCard({ enabled, onEnabledChange, ...order }: SubscriptionCardProps) {
  const t = useT()
  const s = t.routingProfile.subscriptionRules
  const { card, handle } = useSortableCard('subscription')
  return (
    <section className={styles.card} data-target="subscription" data-disabled={!enabled || undefined} {...card}>
      <header className={styles.cardHeader} {...handle}>
        <span className={styles.dot} />
        <h3>{s.title}</h3>
        <span className={styles.targetHint}>{enabled ? s.on : s.off}</span>
        <span className={styles.spacer} />
        <Switch checked={enabled} onCheckedChange={onEnabledChange} aria-label={s.toggle} title={s.toggle} />
        <MoveButtons {...order} />
      </header>
    </section>
  )
}

interface ListCardProps extends OrderProps {
  target: RouteTarget
  entries: string[]
  errors: EntryError[]
  onChange: (entries: string[]) => void
}

function ListCard({ target, entries, errors, onChange, ...order }: ListCardProps) {
  const t = useT()
  const count = entries.filter((e) => e.trim() && !e.trim().startsWith('#')).length
  const rows = Math.min(MAX_ROWS, Math.max(MIN_ROWS, entries.length + 1))
  const { card, handle } = useSortableCard(target)

  return (
    <section className={styles.card} data-target={target} {...card}>
      <header className={styles.cardHeader} {...handle}>
        <span className={styles.dot} />
        <h3>{t.routingProfile.targets[target]}</h3>
        <span className={styles.targetHint}>{t.routingProfile.targetHints[target]}</span>
        <span className={`${styles.count} mono`}>{t.routingProfile.entries(count)}</span>
        <span className={styles.spacer} />
        <MoveButtons {...order} />
      </header>
      <textarea
        className={`${styles.entries} mono`}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        rows={rows}
        placeholder={t.routingProfile.placeholder[target]}
        value={entries.join('\n')}
        onChange={(e) => onChange(e.target.value.split('\n'))}
        aria-label={t.routingProfile.targets[target]}
      />
      {errors.length > 0 && (
        <ul className={styles.errors}>
          {errors.map((e) => (
            <li key={`${e.line}:${e.entry}`}>
              <span className="mono">{t.routingProfile.line(e.line)}</span> {e.message}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function SyntaxHelp() {
  const t = useT()
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="plain">
          <CircleHelp size={14} />
          {t.routingProfile.syntaxTitle}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className={`${menu.content} ${styles.syntax}`} align="end" sideOffset={6}>
          {t.routingProfile.syntax.map(([sample, meaning]) => (
            <div key={sample} className={styles.syntaxRow}>
              <code className="mono selectable">{sample}</code>
              <span>{meaning}</span>
            </div>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
