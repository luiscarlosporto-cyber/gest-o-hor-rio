import { useEffect, useState } from 'react'
import { listRosterPdfs, openRosterPdf, type RosterPdfInfo } from '../data/rosterPdfs'
import { supabase } from '../data/supabase'
import { formatMonthYear } from '../domain/dates'
import type { Person } from '../domain/types'

const KIND: Record<RosterPdfInfo['kind'], string> = { inicial: 'Inicial', atual: 'Atual', final: 'Final' }

/** Lista os PDFs do SISQUAL guardados na conta e abre o original. */
export function RosterPdfsCard({ people }: { people: Person[] }) {
  const [list, setList] = useState<RosterPdfInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    listRosterPdfs(supabase).then(setList, (e: Error) => setError(e.message))
  }, [])

  if (!supabase) return null
  const who = (owner: string) => (owner === 'me' ? 'Eu' : (people.find((p) => p.id === owner)?.name ?? owner))
  const open = async (p: RosterPdfInfo) => {
    const key = `${p.owner}-${p.year}-${p.month}-${p.kind}`
    setBusy(key)
    // Abre já a janela (no telemóvel, abrir depois de esperar é bloqueado).
    const win = window.open('', '_blank')
    try {
      const url = URL.createObjectURL(await openRosterPdf(supabase!, p))
      if (win) win.location.href = url
      else window.location.href = url
    } catch (e) {
      win?.close()
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }
  return (
    <section className="card">
      <h2>PDFs do horário</h2>
      <p className="muted">Os PDFs originais do SISQUAL, guardados por mês na tua conta.</p>
      {error && <p className="warn">{error}</p>}
      {list === null && !error && <p className="muted">A carregar…</p>}
      {list?.length === 0 && <p className="muted">Ainda não há PDFs guardados.</p>}
      {list && list.length > 0 && (
        <ul className="pdf-list">
          {list.map((p) => {
            const key = `${p.owner}-${p.year}-${p.month}-${p.kind}`
            return (
              <li key={key}>
                <button className="btn btn-sm" onClick={() => open(p)} disabled={busy === key}>
                  {busy === key ? 'A abrir…' : 'Abrir'}
                </button>
                <span>
                  <strong>{formatMonthYear(new Date(p.year, p.month - 1, 1))}</strong> · {KIND[p.kind]} · {who(p.owner)}
                </span>
                <span className="muted small">{Math.round(p.size / 1024)} KB</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
