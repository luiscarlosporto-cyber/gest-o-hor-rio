import { useState } from 'react'
import { daysInMonth, formatMonthYear } from '../domain/dates'
import { commonFreeDays, firstName, newPerson, removePerson, updatePerson } from '../domain/people'
import { chipStyle } from '../domain/shiftFamily'
import { findType } from '../domain/shifts'
import { applyRoster } from '../domain/sisqual'
import type { AppData, Person } from '../domain/types'
import { ShiftTypesEditor } from './ShiftsPage'
import { SisqualImportFor } from './SisqualImport'

interface Props {
  data: AppData
  cursor: Date
  update: (fn: (d: AppData) => AppData) => void
  setCursor: (d: Date) => void
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Horários da família (ex.: a esposa): carregar do SISQUAL e ver as folgas em comum. */
export function PeopleCard({ data, cursor, update, setCursor }: Props) {
  const people = data.people ?? []
  const [name, setName] = useState('')
  const add = () => {
    if (!name.trim()) return
    update((d) => ({ ...d, people: [...(d.people ?? []), newPerson(name, d.shiftTypes)] }))
    setName('')
  }
  return (
    <section className="card">
      <h2>Horário da família</h2>
      <p className="muted">Junta o horário de outra pessoa (por exemplo a tua esposa) para veres os dois lado a lado no calendário e as folgas em comum. Fica só na tua conta: não vai para o Google nem conta para o vencimento.</p>
      {people.map((p) => (
        <PersonBlock key={p.id} person={p} data={data} cursor={cursor} update={update} setCursor={setCursor} />
      ))}
      <div className="sisqual-row">
        <label className="field">
          <span>{people.length ? 'Juntar outra pessoa' : 'Nome'}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ex.: Ilda Nunes" onKeyDown={(e) => e.key === 'Enter' && add()} />
        </label>
        <button className="btn" onClick={add} disabled={!name.trim()}>
          Adicionar
        </button>
      </div>
    </section>
  )
}

function PersonBlock({ person, data, cursor, update, setCursor }: { person: Person } & Props) {
  const [editTypes, setEditTypes] = useState(false)
  const set = (fn: (p: Person) => Person) => update((d) => updatePerson(d, person.id, fn))
  const year = cursor.getFullYear()
  const month = cursor.getMonth()
  const dates = Array.from({ length: daysInMonth(year, month) }, (_, i) => `${year}-${pad(month + 1)}-${pad(i + 1)}`)
  const byDate = new Map(person.shiftDays.map((d) => [d.date, d]))
  const common = commonFreeDays(data, person, dates)
  const filled = dates.filter((k) => byDate.has(k)).length
  return (
    <div className="person">
      <div className="card-head">
        <h3>{person.name}</h3>
        <button
          className="btn btn-sm"
          onClick={() => {
            if (window.confirm(`Tirar o horário de ${person.name} da app?`)) update((d) => removePerson(d, person.id))
          }}
        >
          Remover
        </button>
      </div>
      <SisqualImportFor
        title={`Horário de ${firstName(person)} (PDF do SISQUAL)`}
        employee={person.employeeNumber ?? ''}
        setEmployee={(n) => set((p) => ({ ...p, employeeNumber: n.trim() || undefined }))}
        shiftDays={person.shiftDays}
        shiftTypes={person.shiftTypes}
        apply={(roster) => set((p) => applyRoster(p, roster))}
        onApplied={setCursor}
      />
      <p className="small">
        <strong>{formatMonthYear(cursor)}</strong>: {filled} de {dates.length} dias preenchidos
        {filled > 0 && <>; folgas em comum: {common.size ? [...common].map((k) => Number(k.slice(8))).join(', ') : 'nenhuma'}</>}.
      </p>
      {filled > 0 && (
        <div className="preview-strip">
          {dates.map((k) => {
            const d = byDate.get(k)
            const t = d && findType(person.shiftTypes, d.code)
            return (
              <span key={k} className={`badge${d && !t ? ' is-unknown' : ''}${common.has(k) ? ' is-common' : ''}`} style={chipStyle(t?.color)} title={k}>
                <small>{Number(k.slice(8))}</small>
                {d?.code ?? '·'}
              </span>
            )
          })}
        </div>
      )}
      <button className="btn btn-sm" onClick={() => setEditTypes((v) => !v)}>
        {editTypes ? 'Fechar códigos' : `Códigos e horas de ${firstName(person)}`}
      </button>
      {editTypes && <ShiftTypesEditor types={person.shiftTypes} onChange={(t) => set((p) => ({ ...p, shiftTypes: t }))} />}
    </div>
  )
}
