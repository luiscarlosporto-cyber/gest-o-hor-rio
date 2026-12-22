import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  emit: (() => {}) as (event: string, session: unknown) => void,
  callGoogle: vi.fn(),
  signIn: vi.fn(),
}))

vi.mock('../data/supabase', () => ({
  callGoogle: h.callGoogle,
  signInWithGoogle: h.signIn,
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: (cb: typeof h.emit) => {
        h.emit = cb
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
    },
    from: () => ({ select: () => ({ maybeSingle: async () => ({ data: { last_error: null, gmail_enabled: true } }) }) }),
  },
}))

import { useCloud } from './useCloud'

const login = (at: string, token: string) => ({ user: { id: 'u1', last_sign_in_at: at }, provider_refresh_token: token })

describe('ligação ao Google', () => {
  beforeEach(() => {
    localStorage.clear()
    h.callGoogle.mockReset().mockResolvedValue({ ok: true })
    h.signIn.mockReset().mockResolvedValue(undefined)
  })

  it('envia o token uma vez por login, mas repete se tiver falhado', async () => {
    renderHook(() => useCloud())
    h.callGoogle.mockResolvedValueOnce({ error: 'sem rede' })
    await act(async () => h.emit('SIGNED_IN', login('a', 't1')))
    await act(async () => h.emit('SIGNED_IN', login('a', 't1')))
    await act(async () => h.emit('SIGNED_IN', login('a', 't1')))
    expect(h.callGoogle).toHaveBeenCalledTimes(2)
    await act(async () => h.emit('SIGNED_IN', login('b', 't2')))
    expect(h.callGoogle).toHaveBeenLastCalledWith('connect', { refresh_token: 't2' })
  })

  it('voltar a ligar mantém o acesso ao Gmail', async () => {
    const { result } = renderHook(() => useCloud())
    await waitFor(() => expect(result.current.ready).toBe(true))
    await act(async () => h.emit('SIGNED_IN', login('a', 't1')))
    await act(async () => {})
    // O estado da ligação tem de ficar visível logo a seguir ao login, sem recarregar a app.
    expect(result.current.google?.gmail_enabled).toBe(true)
    await act(() => result.current.reconnectGoogle())
    expect(h.signIn).toHaveBeenCalledWith({ gmail: true })
  })
})
