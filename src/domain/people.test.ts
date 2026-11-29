import { describe, expect, it } from 'vitest'
import { commonFreeDays, newPerson, removePerson, updatePerson } from './people'
import { DEFAULT_SHIFT_TYPES } from './shifts'
import { applyRoster } from './sisqual'
import type { AppData } from './types'

const base = (): AppData => ({
  version: 1,
  events: [],
  tasks: [],
  shiftTypes: DEFAULT_SHIFT_TYPES,
  shiftDays: [
    { date: '2026-12-01', code: 'M' },
    { date: '2026-12-02', code: 'DS' },
    { date: '2026-12-03', code: 'N' },
    { date: '2026-12-04', code: 'D' },
  ],
})

describe('horário da família', () => {
  it('junta, atualiza e remove uma pessoa sem mexer no horário próprio', () => {
    const ilda = newPerson('  Ilda Nunes ', DEFAULT_SHIFT_TYPES, 'p1')
    let d: AppData = { ...base(), people: [ilda] }
    expect(d.people![0].name).toBe('Ilda Nunes')
    d = updatePerson(d, 'p1', (p) =>
      applyRoster(p, { year: 2026, month: 11, kind: 'final', days: [{ date: '2026-12-02', code: 'F', raw: 'F' }, { date: '2026-12-05', code: 'X9', raw: 'X9', unknown: true }] }),
    )
    expect(d.people![0].shiftDays.map((s) => s.code)).toEqual(['F', 'X9'])
    expect(d.people![0].shiftTypes.some((t) => t.code === 'X9')).toBe(true)
    expect(d.shiftTypes.some((t) => t.code === 'X9')).toBe(false)
    expect(d.shiftDays).toHaveLength(4)
    expect(removePerson(d, 'p1').people).toEqual([])
  })

  it('folgas em comum: os dois sem trabalho (a saída D conta como livre; dia vazio não)', () => {
    const ilda = {
      ...newPerson('Ilda', DEFAULT_SHIFT_TYPES, 'p1'),
      shiftDays: [
        { date: '2026-12-01', code: 'F' },
        { date: '2026-12-02', code: 'F' },
        { date: '2026-12-03', code: 'L' },
        { date: '2026-12-04', code: 'DS' },
      ],
    }
    const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']
    expect([...commonFreeDays(base(), ilda, dates)]).toEqual(['2026-12-02', '2026-12-04'])
  })
})
