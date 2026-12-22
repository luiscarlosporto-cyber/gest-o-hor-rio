import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { LocalStore, type DataStore } from './data/store'
import { isNative, signInWithGoogle, supabase } from './data/supabase'
import { useAppData } from './state/useAppData'
import { needsReconnect, useCloud } from './state/useCloud'
import type { View } from './ui/CalendarPage'
import type { Theme } from './ui/SettingsPage'
import { IconAssistant, IconCalendar, IconHome, IconMore, IconReport, IconRetro, IconSearch, IconSettings, IconShifts, IconTasks } from './ui/icons'
import ritmiaMark from './assets/ritmia-mark.png'
import { GlobalSearch } from './ui/GlobalSearch'
import { HomePage } from './ui/HomePage'
import { pendingCount } from './domain/tasks'
import { onUpdateReady } from './pwa'
import { scheduleOnDevice, uploadReminders } from './data/push'
import { parseLocal } from './domain/dates'

// Cada ecrã é carregado só quando é aberto (o Início vem logo no arranque).
const CalendarPage = lazy(() => import('./ui/CalendarPage').then((m) => ({ default: m.CalendarPage })))
const SettingsPage = lazy(() => import('./ui/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const ShiftsPage = lazy(() => import('./ui/ShiftsPage').then((m) => ({ default: m.ShiftsPage })))
const ReportsPage = lazy(() => import('./ui/ReportsPage').then((m) => ({ default: m.ReportsPage })))
const AssistantPage = lazy(() => import('./ui/AssistantPage').then((m) => ({ default: m.AssistantPage })))
const RetroPage = lazy(() => import('./ui/RetroPage').then((m) => ({ default: m.RetroPage })))
const TasksPage = lazy(() => import('./ui/TasksPage').then((m) => ({ default: m.TasksPage })))

/** Assistente IA desligado a pedido do utilizador (23/11/2026): não usar a API paga. O código fica guardado. */
const ASSISTANT_ENABLED = false

type Page = 'home' | 'calendar' | 'tasks' | 'assistant' | 'shifts' | 'reports' | 'retro' | 'settings'

const readPref = <T extends string>(key: string, fallback: T): T => {
  try {
    return (localStorage.getItem(key) as T) || fallback
  } catch {
    return fallback
  }
}

export default function App({ store: injected }: { store?: DataStore }) {
  const cloud = useCloud(injected)
  const { store } = cloud
  const { data, loaded, error, update, undo, reload } = useAppData(store)
  cloud.onSynced.current = reload
  const googleLinked = Boolean(cloud.google)
  const { syncNow } = cloud
  const [page, setPage] = useState<Page>('home')
  const [moreOpen, setMoreOpen] = useState(false)
  const go = (p: Page) => {
    setMoreOpen(false)
    setPage(p)
  }
  const [view, setView] = useState<View>(() => readPref<View>('gh:view', 'week'))
  const [cursor, setCursor] = useState(() => new Date())
  const [theme, setTheme] = useState<Theme>(() => readPref<Theme>('gh:theme', 'system'))
  const [signInError, setSignInError] = useState<string | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [applyUpdate, setApplyUpdate] = useState<(() => void) | null>(null)
  useEffect(() => onUpdateReady((apply) => setApplyUpdate(() => apply)), [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme === 'system' ? '' : theme
    try {
      localStorage.setItem('gh:theme', theme)
    } catch {
      /* sem armazenamento */
    }
  }, [theme])
  useEffect(() => {
    try {
      localStorage.setItem('gh:view', view)
    } catch {
      /* sem armazenamento */
    }
  }, [view])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.isContentEditable
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault()
        setSearchOpen(true)
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !['INPUT', 'TEXTAREA'].includes(t.tagName)) {
        e.preventDefault()
        undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo])

  // Primeira entrada na conta: se a nuvem estiver vazia, envia os dados que estavam neste browser.
  const migrated = useRef(false)
  useEffect(() => {
    if (store.kind !== 'supabase' || !loaded || migrated.current) return
    migrated.current = true
    if (data.events.length || data.shiftDays.length || data.tasks.length) return
    new LocalStore().load().then((local) => {
      if (local.events.length || local.shiftDays.length || local.tasks.length) update(() => local)
    })
  }, [store, loaded, data, update])

  // Sincronizar ao abrir, de 5 em 5 minutos e pouco depois de cada alteração.
  useEffect(() => {
    if (store.kind !== 'supabase' || !loaded || !googleLinked) return
    syncNow()
    const t = window.setInterval(() => document.visibilityState === 'visible' && syncNow(), 5 * 60_000)
    return () => window.clearInterval(t)
  }, [store, loaded, googleLinked, syncNow])
  const firstData = useRef(true)
  useEffect(() => {
    if (firstData.current) {
      firstData.current = false
      return
    }
    if (store.kind !== 'supabase' || !googleLinked) return
    const t = window.setTimeout(() => syncNow(), 4000)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  // Lembretes: envia ao servidor os avisos dos próximos 14 dias, ao abrir e depois de cada alteração.
  const reminderSig = useRef('')
  useEffect(() => {
    if (store.kind !== 'supabase' || !loaded || !data.reminders) return
    const t = window.setTimeout(() => {
      uploadReminders(data, data.reminders)
        .then(() => (reminderSig.current = 'ok'))
        .catch(() => (reminderSig.current = 'erro'))
    }, reminderSig.current ? 5000 : 500)
    return () => window.clearTimeout(t)
  }, [store, loaded, data])

  // App Android: os lembretes ficam agendados no próprio telemóvel (funciona sem rede e sem conta).
  useEffect(() => {
    if (!isNative || !loaded) return
    const t = window.setTimeout(() => scheduleOnDevice(data, data.reminders).catch(() => undefined), 1500)
    return () => window.clearTimeout(t)
  }, [loaded, data])

  useEffect(() => {
    if (!moreOpen) return
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setMoreOpen(false)
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [moreOpen])

  // Abrir a partir de uma notificação: #dia/AAAA-MM-DD, #turnos/AAAA-MM-DD, #tarefas.
  useEffect(() => {
    const go = () => {
      const h = decodeURIComponent(window.location.hash.slice(1))
      if (!h) return
      const [where, date] = h.split('/')
      const d = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? parseLocal(date) : null
      if (where === 'dia' && d) {
        setCursor(d)
        setView('day')
        setPage('calendar')
      } else if (where === 'turnos') {
        if (d) setCursor(d)
        setPage('shifts')
      } else if (where === 'tarefas') setPage('tasks')
      else if (where === 'assistente' && ASSISTANT_ENABLED) setPage('assistant')
      else return // outros (ex.: resposta do login) não são nossos
      history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    go()
    window.addEventListener('hashchange', go)
    return () => window.removeEventListener('hashchange', go)
  }, [])

  if (!cloud.ready || !loaded) return <div className="splash">A carregar…</div>

  return (
    <div className="app">
      {/* No telemóvel a pesquisa fica no canto de cima, fora da barra (o desfoque da barra prendia-a por cima de "Mais"). */}
      <button className="global-search-btn global-search-fab" onClick={() => setSearchOpen(true)} aria-label="Abrir a pesquisa">
        <IconSearch />
      </button>
      <nav className="sidebar" aria-label="Navegação">
        <div className="brand">
          <img className="brand-mark" src={ritmiaMark} alt="" width={36} height={36} />
          <span className="brand-name">
            <span className="brand-word">ritmia</span>
            <span className="brand-sub">gestão horário</span>
          </span>
        </div>
        <button className="global-search-btn" onClick={() => setSearchOpen(true)} aria-label="Pesquisar em toda a app">
          <IconSearch />
          <span>Pesquisar</span>
          <kbd>Ctrl K</kbd>
        </button>
        <NavItem icon={<IconHome />} label="Início" short="Hoje" active={page === 'home'} onClick={() => go('home')} />
        <NavItem icon={<IconCalendar />} label="Calendário" short="Agenda" active={page === 'calendar'} onClick={() => go('calendar')} />
        <NavItem icon={<IconShifts />} label="Turnos" active={page === 'shifts'} onClick={() => go('shifts')} />
        <NavItem icon={<IconTasks />} label="Tarefas" badge={pendingCount(data.tasks, new Date())} active={page === 'tasks'} onClick={() => go('tasks')} />
        {ASSISTANT_ENABLED && <NavItem icon={<IconAssistant />} label="Assistente" secondary active={page === 'assistant'} onClick={() => go('assistant')} />}
        <NavItem icon={<IconReport />} label="Relatórios" secondary active={page === 'reports'} onClick={() => go('reports')} />
        <NavItem icon={<IconRetro />} label="Retroativos" secondary active={page === 'retro'} onClick={() => go('retro')} />
        <NavItem icon={<IconSettings />} label="Definições" secondary active={page === 'settings'} onClick={() => go('settings')} />
        <NavItem
          icon={<IconMore />}
          label="Mais"
          mobileOnly
          expanded={moreOpen}
          active={moreOpen || page === 'assistant' || page === 'reports' || page === 'retro' || page === 'settings'}
          onClick={() => setMoreOpen((o) => !o)}
        />
        <div className="sidebar-foot small">
          {supabase && !cloud.session && (
            <button className="btn btn-google" onClick={() => signInWithGoogle().catch((e) => setSignInError(String(e)))}>
              Entrar com Google
            </button>
          )}
          {cloud.session ? (
            <button className="sync-status" onClick={() => setPage('settings')} title={cloud.syncMessage ?? undefined}>
              <span className={`sync-dot is-${cloud.sync}${googleLinked ? '' : ' is-off'}`} />
              <span className="muted">
                {cloud.sync === 'syncing'
                  ? 'A sincronizar…'
                  : cloud.sync === 'error'
                    ? 'Erro na sincronização'
                    : googleLinked
                      ? 'Google Calendar ligado'
                      : 'Google não ligado'}
              </span>
            </button>
          ) : (
            <span className="muted">Dados neste browser</span>
          )}
        </div>
      </nav>
      <main className="main">
        {applyUpdate && (
          <div className="update banner" role="status">
            <span>Há uma versão nova da app.</span>
            <button className="btn btn-sm btn-primary" onClick={applyUpdate}>
              Atualizar
            </button>
          </div>
        )}
        {(error || signInError) && (
          <div className="error banner" role="alert">
            {error ?? signInError}
          </div>
        )}
        {page !== 'settings' && cloud.sync !== 'syncing' && needsReconnect(cloud.google) && (
          <div className="update banner" role="status">
            <span>O Google Calendar deixou de sincronizar.</span>
            <button className="btn btn-sm btn-primary" onClick={() => cloud.reconnectGoogle().catch((e) => setSignInError(String(e)))}>
              Voltar a ligar
            </button>
          </div>
        )}
        <Suspense fallback={<div className="page-loading" aria-busy="true" />}>
        {page === 'home' && (
          <HomePage
            data={data}
            update={update}
            go={(p, date) => {
              if (date) setCursor(date)
              setPage(p)
            }}
          />
        )}
        {page === 'reports' && <ReportsPage data={data} update={update} cursor={cursor} setCursor={setCursor} />}
        {page === 'retro' && <RetroPage data={data} update={update} />}
        {page === 'calendar' && <CalendarPage data={data} update={update} cursor={cursor} setCursor={setCursor} view={view} setView={setView} />}
        {page === 'tasks' && <TasksPage data={data} update={update} cloud={cloud} />}
        {ASSISTANT_ENABLED && page === 'assistant' && <AssistantPage data={data} update={update} signedIn={store.kind === 'supabase' && Boolean(cloud.session)} />}
        {page === 'shifts' && <ShiftsPage data={data} update={update} cursor={cursor} setCursor={setCursor} />}
        {page === 'settings' && <SettingsPage data={data} store={store} theme={theme} setTheme={setTheme} update={update} cloud={cloud} />}
        </Suspense>
      </main>
      {moreOpen && (
        <div className="more-sheet-backdrop" onClick={() => setMoreOpen(false)}>
          <div className="more-sheet" role="menu" aria-label="Mais" onClick={(e) => e.stopPropagation()}>
            {ASSISTANT_ENABLED && (
              <button role="menuitem" className="more-item" onClick={() => go('assistant')}>
                <IconAssistant /> <span>Assistente IA</span>
              </button>
            )}
            <button role="menuitem" className="more-item" onClick={() => go('reports')}>
              <IconReport /> <span>Relatórios e vencimento</span>
            </button>
            <button role="menuitem" className="more-item" onClick={() => go('retro')}>
              <IconRetro /> <span>Retroativos</span>
            </button>
            <button role="menuitem" className="more-item" onClick={() => go('settings')}>
              <IconSettings /> <span>Definições</span>
            </button>
            <button role="menuitem" className="more-item" onClick={() => { setMoreOpen(false); setSearchOpen(true) }}>
              <IconSearch /> <span>Pesquisar</span>
            </button>
          </div>
        </div>
      )}
      {searchOpen && (
        <GlobalSearch
          data={data}
          onClose={() => setSearchOpen(false)}
          openDay={(d) => {
            setCursor(d)
            setView('day')
            setPage('calendar')
          }}
          openShifts={(d) => {
            setCursor(d)
            setPage('shifts')
          }}
          openTasks={() => setPage('tasks')}
        />
      )}
    </div>
  )
}

function NavItem({
  icon,
  label,
  short,
  active,
  onClick,
  badge,
  secondary,
  mobileOnly,
  expanded,
}: {
  icon: ReactNode
  label: string
  short?: string
  active: boolean
  onClick: () => void
  badge?: number
  /** No telemóvel fica dentro de "Mais". */
  secondary?: boolean
  /** Só aparece no telemóvel. */
  mobileOnly?: boolean
  expanded?: boolean
}) {
  const cls = `nav-item${active ? ' is-active' : ''}${secondary ? ' nav-secondary' : ''}${mobileOnly ? ' nav-mobile-only' : ''}`
  return (
    <button
      className={cls}
      onClick={onClick}
      aria-current={active && !mobileOnly ? 'page' : undefined}
      aria-expanded={mobileOnly ? Boolean(expanded) : undefined}
    >
      <span className="nav-icon" aria-hidden>
        {icon}
      </span>
      {short ? (
        <span className="nav-label" aria-label={label}>
          <span className="nav-long">{label}</span>
          <span className="nav-short" aria-hidden>
            {short}
          </span>
        </span>
      ) : (
        <span className="nav-label">{label}</span>
      )}
      {badge ? (
        <span className="nav-badge" aria-label={`${badge} para hoje ou atrasadas`}>
          {badge}
        </span>
      ) : null}
    </button>
  )
}
