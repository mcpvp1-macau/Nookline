import { useMemo, useState } from 'react'
import { ArrowDownToLine, ChevronDown, Clock3, RotateCw } from 'lucide-react'
import { DAY_MS, dateLabel, dayInput, formatValue, historyLoader, loadWeights, useResource, type Device, type History, type Point } from './api'
import { ChartBody, DataError, Empty, Loading, historyLink, type Metric } from './ui'

type Period = '24h' | '7d' | '30d' | '1y' | 'custom'
const intervals: { id: Period; label: string; days?: number }[] = [
  { id: '24h', label: '24 小时', days: 1 },
  { id: '7d', label: '7 天', days: 7 },
  { id: '30d', label: '30 天', days: 30 },
  { id: '1y', label: '1 年', days: 365 },
  { id: 'custom', label: '自定义' },
]

function pointValue(point: Point) {
  const value = point.value ?? point.mean
  return typeof value === 'number' ? formatValue(value) : (value ?? '—')
}

function HistoryTable({ history, unit }: { history: History; unit?: string | null }) {
  const [limit, setLimit] = useState(40)
  const records = history.points.slice().reverse()
  if (!records.length) {
    const initial = history.initial_state
    return <Empty title="这段时间没有新记录" icon={<Clock3 size={22} />}>
      {typeof initial?.value === 'number' ? '区间起点沿用 ' + dateLabel(initial.at) + ' 的读数。' : '换一个时间范围查看。'}
    </Empty>
  }
  return <>
    <div className="table-wrap"><table>
      <thead><tr><th scope="col">记录时间</th><th scope="col">{history.resolution === 'hour' ? '小时均值' : '读数'} {unit && '· ' + unit}</th>
        {history.resolution === 'hour' && <th scope="col">最低 / 最高</th>}</tr></thead>
      <tbody>{records.slice(0, limit).map((point, index) => <tr key={point.at + ':' + index}>
        <td>{dateLabel(point.at)}</td><td>{pointValue(point)}</td>
        {history.resolution === 'hour' && <td>{point.minimum ?? '—'} / {point.maximum ?? '—'}</td>}
      </tr>)}</tbody>
    </table></div>
    {limit < records.length && <button className="button show-more" onClick={() => setLimit(limit + 40)}>查看更多记录</button>}
  </>
}

function ExportWeights() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function download() {
    const signal = new AbortController()
    const timer = window.setTimeout(() => signal.abort(), 12_000)
    setBusy(true)
    setMessage('')
    try {
      const data = await loadWeights(signal.signal)
      if (!data.records.length) {
        setMessage('目前没有可导出的体重记录。')
        return
      }
      const lines = ['称重时间,体重（kg）', ...data.records.map(row => row.at + ',' + row.kg)]
      const blob = new Blob(['\uFEFF', lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'Nookline-体重记录.csv'
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch {
      setMessage('暂时无法导出，请重试。')
    } finally {
      window.clearTimeout(timer)
      setBusy(false)
    }
  }
  return <div className="export-group">
    <button type="button" className="button" onClick={download} disabled={busy}><ArrowDownToLine size={16} />{busy ? '正在导出' : '导出全部体重'}</button>
    {message && <p role="status">{message}</p>}
  </div>
}

function HistoryResult({ device, metric, start, end, table }: {
  device: Device; metric: Metric; start: number; end: number; table: boolean
}) {
  const hourly = metric.history.includes('hour') && end - start > 7 * DAY_MS
  const load = useMemo(() => historyLoader({
    device_id: device.id, metric: metric.key, start: new Date(start).toISOString(), end: new Date(end).toISOString(),
    resolution: hourly ? 'hour' : 'raw',
  }), [device.id, metric.key, start, end, hourly])
  const result = useResource(load)
  const history = result.data
  return <div className="history-result">
    <div className="history-refresh"><span>北京时间</span><button type="button" className="button" onClick={result.retry}>
      <RotateCw size={16} />刷新历史
    </button></div>
    {result.error && history && <p className="alert-banner" role="status">刷新失败，显示上次记录。</p>}
    {result.pending ? <Loading /> : !history ? <DataError retry={result.retry} message={result.error} /> : <>
      {table ? <HistoryTable key={start + ':' + end} history={history} unit={metric.unit} /> : <ChartBody history={history} metric={metric} />}
      <div className="card-foot"><span>{hourly ? '小时聚合' : '原始记录'} · {history.points.length} 条
        {!table && !hourly && metric.source === 'home_assistant' ? ' · 阶梯线表示上次读数' : ''}
        {history.truncated ? ' · 请缩小时间范围以查看完整记录' : ''}</span>
        {history.points.length > 0 && <span>{dateLabel(history.points[0].at)} 起有记录</span>}
      </div>
    </>}
  </div>
}

export default function HistoryPage({ devices, query, anchor }: { devices: Device[]; query: URLSearchParams; anchor: number }) {
  const options = devices.flatMap(device => device.metrics.filter(metric => metric.history.length)
    .map(metric => ({ device, metric, key: device.id + ':' + metric.key })))
  const target = options.find(({ device, metric }) => device.id === query.get('device') && metric.key === query.get('metric')) ?? options[0]
  const [period, setPeriod] = useState<Period>('24h')
  const [from, setFrom] = useState(() => dayInput(Date.now() - 6 * DAY_MS))
  const [to, setTo] = useState(() => dayInput(Date.now()))
  const [table, setTable] = useState(false)
  if (!target) return <section className="card"><Empty title="暂无可查看历史的设备" /></section>
  const { device, metric } = target
  const allowedIntervals = intervals.filter(option => !option.days || option.days <= 7 || metric.history.includes('hour') || metric.source === 'weigh_ins')
  const activePeriod = allowedIntervals.some(option => option.id === period) ? period : '7d'
  const end = activePeriod === 'custom' ? Date.parse(to + 'T00:00:00+08:00') + DAY_MS : anchor
  const start = activePeriod === 'custom' ? Date.parse(from + 'T00:00:00+08:00') :
    end - (allowedIntervals.find(option => option.id === activePeriod)?.days ?? 1) * DAY_MS
  const maxDays = metric.history.includes('hour') || metric.source === 'weigh_ins' ? 366 : 10
  const valid = Number.isFinite(start) && Number.isFinite(end) && end > start && end - start <= maxDays * DAY_MS
  return <section className="card chart-card history-card">
    <div className="history-toolbar">
      <label className="metric-select"><select aria-label="指标" value={target.key} onChange={event => {
        const choice = options.find(option => option.key === event.target.value)
        if (choice) location.hash = historyLink(choice.device.id, choice.metric.key)
      }}>{options.map(option => <option key={option.key} value={option.key}>{option.device.room ?? option.device.label} · {option.metric.label}</option>)}</select><ChevronDown size={17} /></label>
      <div className="segments" aria-label="时间范围">{allowedIntervals.map(option => <button key={option.id}
        aria-pressed={activePeriod === option.id} type="button" onClick={() => setPeriod(option.id)}>{option.label}</button>)}</div>
      <div className="segments" aria-label="显示方式">
        <button type="button" aria-pressed={!table} onClick={() => setTable(false)}>图表</button>
        <button type="button" aria-pressed={table} onClick={() => setTable(true)}>表格</button>
      </div>
    </div>
    {metric.source === 'weigh_ins' && <ExportWeights />}
    {activePeriod === 'custom' && <div className="date-fields">
      <label>开始日期<input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} /></label>
      <label>结束日期<input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} /></label>
    </div>}
    {valid ? <HistoryResult device={device} metric={metric} start={start} end={end} table={table} /> :
      <Empty title="请选择有效日期" icon={<Clock3 size={24} />}>当前指标单次可查询 {maxDays} 天。</Empty>}
  </section>
}
