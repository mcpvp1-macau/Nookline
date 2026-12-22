import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { DAY_MS, dateLabel, formatValue, historyLoader, timeLabel, useResource, type Device, type DeviceState, type MetricState } from './api'
import { ChartBody, DataError, Loading, historyLink, readingLabel, type Metric } from './ui'
import DeviceArtwork from './DeviceArtwork'
import ComfortCard from './ComfortCard'

function MetricCard({ device, metric, state }: {
  device: Device; metric: Metric; state?: MetricState
}) {
  const value = state?.reading.value
  const ready = typeof value === 'number'
  const isWeight = metric.kind === 'mass'
  return <a className={'metric-card metric-' + metric.kind} href={historyLink(device.id, metric.key)}>
    <span className="metric-top">{metric.label}<ChevronRight size={14} aria-hidden="true" /></span>
    {ready ? <div className="metric-value">
      <span>{formatValue(value)}</span><span className="unit">{metric.unit}</span>
    </div> : <div className="metric-value metric-empty">{isWeight && state?.reading.status === 'empty' ? '等待第一次称重' : '暂无数据'}</div>}
    {(!isWeight || ready && state?.reading.received_at) && <p className="metric-meta">
      {isWeight && state?.reading.received_at ? dateLabel(state.reading.received_at) : readingLabel(state)}
    </p>}
  </a>
}

function OverviewTrend({ climate, anchor }: { climate: Device; anchor: number }) {
  const graphs = climate.metrics.filter(metric => metric.history.includes('raw') && ['temperature', 'humidity'].includes(metric.kind))
  const [selected, setSelected] = useState('')
  const metric = graphs.find(item => item.key === selected) ?? graphs[0]
  const load = useMemo(() => historyLoader({
    device_id: climate.id, metric: metric.key, start: new Date(anchor - DAY_MS).toISOString(), end: new Date(anchor).toISOString(),
  }), [climate.id, metric.key, anchor])
  const resource = useResource(load)
  return <section className="card chart-card overview-chart" aria-labelledby="overview-trend">
    <div className="card-head">
      <h2 id="overview-trend">过去 24 小时</h2>
      <div className="segments" aria-label="环境指标">
        {graphs.map(item => <button type="button" key={item.key} aria-pressed={item.key === metric.key}
          onClick={() => setSelected(item.key)}>{item.kind === 'humidity' ? '湿度' : item.label}</button>)}
      </div>
    </div>
    {resource.pending ? <Loading /> : resource.data ? <ChartBody history={resource.data} metric={metric} compact /> :
      <DataError retry={resource.retry} message={resource.error} />}
  </section>
}

function DeviceSummary({ devices, state }: { devices: Device[]; state: Map<string, DeviceState> }) {
  return <section className="card device-summary" aria-labelledby="device-summary">
    <div className="card-head"><h2 id="device-summary">设备状态</h2></div>
    <div className="device-list">{devices.map(device => {
      const deviceState = state.get(device.id)
      const battery = deviceState?.metrics.find(item => item.metric.kind === 'battery')?.reading.value
      const weight = deviceState?.metrics.find(item => item.metric.source === 'weigh_ins')?.reading
      const detail = device.kind === 'scale' ? weight?.received_at ? '最近称重 ' + timeLabel(weight.received_at) : '等待称重'
        : device.metrics.length === 0 ? '状态未知' : typeof battery === 'number' ? '电量 ' + formatValue(battery) + '%' :
          deviceState?.status === 'available' ? '已收到数据' : '暂无读数'
      return <div className="device-item" key={device.id}>
        <DeviceArtwork kind={device.kind} />
        <span><strong>{device.label}</strong><small>{detail}</small></span>
      </div>
    })}</div>
  </section>
}

export default function Dashboard({ devices, states, anchor }: { devices: Device[]; states: Map<string, DeviceState>; anchor: number }) {
  const climate = devices.find(device => device.kind === 'climate_sensor' && device.metrics.some(metric => metric.history.includes('raw') && ['temperature', 'humidity'].includes(metric.kind)))
  const scale = devices.find(device => device.metrics.some(metric => metric.source === 'weigh_ins'))
  function readings(device: Device) {
    return device.metrics.filter(metric => ['temperature', 'humidity', 'mass'].includes(metric.kind) && metric.history.includes('raw'))
      .map(metric => <MetricCard key={metric.key} device={device} metric={metric}
        state={states.get(device.id)?.metrics.find(item => item.metric.key === metric.key)} />)
  }
  return <div className="dashboard-grid">
    {climate ? <section className="environment">
      <ComfortCard comfort={states.get(climate.id)?.thermal_comfort} room={climate.room} />
      <div className="metric-grid">{readings(climate)}</div>
      <OverviewTrend climate={climate} anchor={anchor} />
    </section> : <h1>家庭概览</h1>}
    <div className="secondary">
      {scale && readings(scale)}
      <DeviceSummary devices={devices} state={states} />
    </div>
  </div>
}
