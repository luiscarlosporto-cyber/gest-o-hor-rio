import { chipStyle } from '../domain/shiftFamily'
import { addDays, isSameDay, monthGrid, startOfDay, timeOf, toDateKey } from '../domain/dates'
import { commonFreeDays, firstName } from '../domain/people'
import { findType } from '../domain/shifts'
import type { AppData, Occurrence } from '../domain/types'

interface Props {
  cursor: Date
  occurrences: Occurrence[]
  /** Para mostrar o horário das outras pessoas e as folgas em comum. */
  data?: Pick<AppData, 'shiftDays' | 'shiftTypes' | 'people'>
  conflictKeys: Set<string>
  onDay: (d: Date) => void
  onOpen: (o: Occurrence) => void
}

const HEAD = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const MAX = 3

export function MonthView({ cursor, occurrences, data, conflictKeys, onDay, onOpen }: Props) {
  const grid = monthGrid(cursor)
  const people = data?.people ?? []
  const keys = grid.map(toDateKey)
  const others = people.map((p) => ({ p, days: new Map(p.shiftDays.map((d) => [d.date, d])), common: commonFreeDays(data!, p, keys) }))
  const today = new Date()
  return (
    <div className="month">
      <div className="month-head">
        {HEAD.map((h) => (
          <div key={h}>{h}</div>
        ))}
      </div>
      <div className="month-grid">
        {grid.map((d) => {
          const s = startOfDay(d)
          const e = addDays(s, 1)
          // Cada ocorrência aparece só no dia em que começa (a noite fica no dia em que começa).
          const list = occurrences.filter((o) => o.start >= s && o.start < e)
          const shift = list.find((o) => o.source === 'shift')
          const events = list.filter((o) => o.source !== 'shift')
          const key = toDateKey(d)
          const together = others.some((o) => o.common.has(key))
          const outside = d.getMonth() !== cursor.getMonth()
          const hasConflict = list.some((o) => conflictKeys.has(o.key))
          return (
            <div
              key={key}
              className={`month-cell${outside ? ' is-outside' : ''}${isSameDay(d, today) ? ' is-today' : ''}${together ? ' is-together' : ''}`}
              onClick={(ev) => ev.target === ev.currentTarget && onDay(d)}
            >
              <div className="month-cell-top">
                <button type="button" className="month-dom" onClick={() => onDay(d)} aria-label={`Abrir dia ${d.getDate()}`}>
                  {d.getDate()}
                </button>
                {hasConflict && <span className="dot-conflict" title="Conflito neste dia" />}
                {shift && (
                  <button
                    type="button"
                    className="chip chip-shift"
                    style={chipStyle(shift.color)}
                    onClick={() => onOpen(shift)}
                  >
                    {shift.title}
                  </button>
                )}
              </div>
              {others.map(({ p, days }) => {
                const sd = days.get(key)
                if (!sd) return null
                const t = findType(p.shiftTypes, sd.code)
                return (
                  <span key={p.id} className="chip chip-shift chip-person" style={chipStyle(t?.color)} title={`${p.name}: ${t?.label ?? sd.code}`}>
                    {firstName(p).slice(0, 1)} {sd.code}
                  </span>
                )
              })}
              {together && <span className="together" title="Folga dos dois">♥ folga dos dois</span>}
              {events.slice(0, MAX).map((o) => (
                <button
                  type="button"
                  key={o.key}
                  className={`month-event cat-${o.category}${conflictKeys.has(o.key) ? ' is-conflict' : ''}`}
                  onClick={() => onOpen(o)}
                >
                  <span className="month-event-dot" />
                  {!o.allDay && <span className="month-event-time">{timeOf(o.start)}</span>}
                  <span className="month-event-title">{o.title}</span>
                </button>
              ))}
              {events.length > MAX && (
                <button type="button" className="month-more" onClick={() => onDay(d)}>
                  +{events.length - MAX} mais
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
