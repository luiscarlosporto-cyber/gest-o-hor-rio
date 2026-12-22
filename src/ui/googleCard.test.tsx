import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { useCloud } from '../state/useCloud'
import { GoogleCard } from './SettingsPage'

const EXPIRED = 'A ligação ao Google expirou ou foi retirada. Volta a ligar a conta.'

function fakeCloud(last_error: string | null) {
  return {
    session: { user: { email: 'eu@exemplo.pt' } },
    google: { google_email: 'eu@exemplo.pt', last_synced_at: '2026-11-30T08:44:00Z', last_error, gmail_enabled: true },
    sync: last_error ? 'error' : 'idle',
    syncMessage: last_error,
    syncNow: vi.fn(),
    reconnectGoogle: vi.fn().mockResolvedValue(undefined),
    disconnectGoogle: vi.fn(),
    signOut: vi.fn(),
  } as unknown as ReturnType<typeof useCloud>
}

describe('cartão do Google Calendar', () => {
  it('com a ligação expirada, avisa uma só vez e deixa voltar a ligar', async () => {
    const cloud = fakeCloud(EXPIRED)
    render(<GoogleCard cloud={cloud} />)
    expect(screen.getAllByText(EXPIRED)).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Sincronizar agora' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Voltar a ligar o Google' }))
    expect(cloud.reconnectGoogle).toHaveBeenCalledOnce()
  })

  it('com a ligação a funcionar, ou com um erro passageiro, só deixa sincronizar', () => {
    for (const err of [null, 'Google 503: indisponível']) {
      const { unmount } = render(<GoogleCard cloud={fakeCloud(err)} />)
      expect(screen.getByRole('button', { name: 'Sincronizar agora' })).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Voltar a ligar o Google' })).toBeNull()
      unmount()
    }
  })
})
