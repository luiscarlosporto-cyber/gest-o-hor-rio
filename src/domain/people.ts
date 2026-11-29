// Horários de outras pessoas (ex.: a esposa), vistos ao lado do nosso.
import { findType, NIGHT_EXIT_CODE } from './shifts'
import type { AppData, DateKey, Person, ShiftDay, ShiftType } from './types'

export function newPerson(name: string, base: ShiftType[], id: string = crypto.randomUUID()): Person {
  return { id, name: name.trim(), shiftTypes: base.map((t) => ({ ...t })), shiftDays: [] }
}

export function updatePerson(data: AppData, id: string, fn: (p: Person) => Person): AppData {
  return { ...data, people: (data.people ?? []).map((p) => (p.id === id ? fn(p) : p)) }
}

export function removePerson(data: AppData, id: string): AppData {
  return { ...data, people: (data.people ?? []).filter((p) => p.id !== id) }
}

/** Primeiro nome, para mostrar em pouco espaço. */
export const firstName = (p: Person) => p.name.split(/\s+/)[0] || p.name

/**
 * Dia livre: sem turno de trabalho, ou só a saída da noite (D, que acaba às 9h).
 * Sem nada marcado não conta (não se sabe).
 */
export function isFreeDay(days: Map<DateKey, ShiftDay>, types: ShiftType[], date: DateKey): boolean {
  const d = days.get(date)
  if (!d) return false
  if (d.code === NIGHT_EXIT_CODE) return true
  const t = findType(types, d.code)
  return Boolean(t && !t.work)
}

/** Dias em que eu e a outra pessoa estamos os dois livres. */
export function commonFreeDays(me: Pick<AppData, 'shiftDays' | 'shiftTypes'>, other: Person, dates: DateKey[]): Set<DateKey> {
  const mine = new Map(me.shiftDays.map((d) => [d.date, d]))
  const theirs = new Map(other.shiftDays.map((d) => [d.date, d]))
  return new Set(dates.filter((k) => isFreeDay(mine, me.shiftTypes, k) && isFreeDay(theirs, other.shiftTypes, k)))
}

export interface PersonDayLabel {
  person: Person
  code: string
  /** ex.: "Ilda: N1 20:00–08:30" ou "Ilda: Folga" */
  text: string
  color?: string
  free: boolean
}

/** O que cada pessoa da família tem num dia (só quem tem algo marcado). */
export function peopleOn(people: Person[] | undefined, date: DateKey): PersonDayLabel[] {
  return (people ?? []).flatMap((p) => {
    const d = p.shiftDays.find((s) => s.date === date)
    if (!d) return []
    const t = findType(p.shiftTypes, d.code)
    const hours = t?.work && t.start && t.end ? ` ${t.start}–${t.end}` : ''
    const what = t?.work ? `${d.code}${hours}` : (t?.label ?? d.code)
    return [{ person: p, code: d.code, text: `${firstName(p)}: ${what}${d.extra ? ' (extra)' : ''}`, color: t?.color, free: !t?.work || d.code === NIGHT_EXIT_CODE }]
  })
}

/** Próximo dia (a partir de hoje, até 60 dias) em que os dois estão livres. */
export function nextCommonFreeDay(me: Pick<AppData, 'shiftDays' | 'shiftTypes'>, other: Person, from: DateKey): DateKey | undefined {
  const [y, m, d] = from.split('-').map(Number)
  const dates = Array.from({ length: 60 }, (_, i) => {
    const x = new Date(y, m - 1, d + i)
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  })
  return [...commonFreeDays(me, other, dates)].sort()[0]
}
