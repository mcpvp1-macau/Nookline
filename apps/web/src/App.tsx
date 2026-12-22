import { useEffect, useState } from 'react'
import { ChartNoAxesCombined, CircleAlert, House, Radio } from 'lucide-react'
import { loadDevices, loadOverview, useResource } from './api'
import Dashboard from './Dashboard'
import DevicesPage from './DevicesPage'
import HistoryPage from './HistoryPage'
import { DataError, Loading } from './ui'

const routes = [
  { id: 'overview', label: '概览', Icon: House },
  { id: 'history', label: '历史', Icon: ChartNoAxesCombined },
  { id: 'devices', label: '设备', Icon: Radio },
] as const
type Page = typeof routes[number]['id']

function useRoute() {
  const [hash, setHash] = useState(location.hash.slice(1))
  useEffect(() => {
    function sync() {
      setHash(location.hash.slice(1))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const [candidate, query] = hash.split('?')
  const page = routes.find(route => route.id === candidate)?.id ?? 'overview'
  return { page, query: new URLSearchParams(query) }
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

function Navigation({ page }: { page: Page }) {
  return <nav aria-label="主导航">
    {routes.map(({ id, label, Icon }) => (
      <a key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined}>
        <Icon size={20} aria-hidden="true" /><span>{label}</span>
      </a>
    ))}
  </nav>
}

export default function App() {
  const { page, query } = useRoute()
  const online = useOnline()
  const catalog = useResource(loadDevices)
  const snapshot = useResource(loadOverview, 10_000)
  const states = new Map(snapshot.data?.devices.map(device => [device.id, device]))
  const anchor = Math.ceil((snapshot.fetchedAt ?? Date.now()) / 60_000) * 60_000
  const title = page === 'history' ? '历史记录' : '设备'
  return <div className="layout">
    <header className="masthead">
      <a className="brand" href="#overview" aria-label="Nookline 概览">
        <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
          <path d="M3 24V12m5.5 12V7m5.5 17V2m5.5 22V7m5.5 17v-7" stroke="currentColor" strokeWidth="3.5" />
          <circle cx="25" cy="12" r="2.2" fill="var(--accent)" />
        </svg>
        Nookline
      </a>
      <Navigation page={page} />
    </header>
    <main id="main-content" className="content">
      {snapshot.data?.provider === 'demo' && <p className="demo-note">演示模式 · 模拟数据</p>}
      {page !== 'overview' && <h1>{title}</h1>}
      {(!online || snapshot.error) && <p className="alert-banner" role="status"><CircleAlert size={18} />
        {snapshot.data ? '连接中断，显示上次读数' : '连接中断，暂时无法读取数据'}
      </p>}
      {catalog.data ? page === 'overview' ? <Dashboard devices={catalog.data} states={states} anchor={anchor} /> :
        page === 'history' ? <HistoryPage devices={catalog.data} query={query} anchor={anchor} /> :
          <DevicesPage devices={catalog.data} states={states} selected={query.get('device')} />
        : <section className="card">{catalog.pending && online ? <Loading /> : <DataError retry={catalog.retry}
          message={!online ? '连接已断开' : catalog.error} />}</section>}
    </main>
  </div>
}
