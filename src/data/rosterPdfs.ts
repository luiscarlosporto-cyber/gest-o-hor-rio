// PDFs originais do horário (SISQUAL), guardados por mês no Supabase.
import type { SupabaseClient } from '@supabase/supabase-js'

export interface RosterPdfInfo {
  owner: string
  year: number
  month: number // 1-12
  kind: 'inicial' | 'atual' | 'final'
  size: number
  fetched_at: string
}

export async function listRosterPdfs(db: SupabaseClient): Promise<RosterPdfInfo[]> {
  const { data, error } = await db.from('roster_pdfs').select('owner, year, month, kind, size, fetched_at').order('year', { ascending: false }).order('month', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as RosterPdfInfo[]
}

/** bytea chega como "\\x…" (hex). */
export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const h = hex.startsWith('\\x') ? hex.slice(2) : hex
  const out = new Uint8Array(new ArrayBuffer(h.length / 2))
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16)
  return out
}

export async function openRosterPdf(db: SupabaseClient, p: Pick<RosterPdfInfo, 'owner' | 'year' | 'month' | 'kind'>): Promise<Blob> {
  const { data, error } = await db.from('roster_pdfs').select('pdf').eq('owner', p.owner).eq('year', p.year).eq('month', p.month).eq('kind', p.kind).single()
  if (error) throw new Error(error.message)
  return new Blob([hexToBytes((data as { pdf: string }).pdf)], { type: 'application/pdf' })
}
