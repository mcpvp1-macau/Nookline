import DeviceArtwork from './DeviceArtwork'
import { ChevronRight } from 'lucide-react'
import { formatValue, type Device, type DeviceState } from './api'
import { Empty, historyLink, readingLabel } from './ui'

export default function DevicesPage({ devices, states, selected }: { devices: Device[]; states: Map<string, DeviceState>; selected: string | null }) {
  return <div className="devices-grid">
    {devices.slice().sort((left, right) => Number(right.id === selected) - Number(left.id === selected)).map(device => <section key={device.id} className="card">
      <div className="card-head">
        <div><h2>{device.label}</h2><p>{device.room ?? (device.kind === 'gateway' ? 'ESPHome' : '未分配房间')}</p></div>
        <DeviceArtwork kind={device.kind} />
      </div>
      {device.metrics.length === 0 ? <Empty title="在线状态未知">Home Assistant 尚未提供代理在线实体。</Empty> :
        <dl className="device-metrics">{device.metrics.map(metric => {
          const item = states.get(device.id)?.metrics.find(state => state.metric.key === metric.key)
          const raw = item?.reading.value
          const value = typeof raw === 'number' ? formatValue(raw) + (metric.unit ? ' ' + metric.unit : '') :
            raw === 'on' && metric.key === 'stabilized' ? '已稳定' : raw === 'off' && metric.key === 'stabilized' ? '待机' : raw ?? '—'
          return <div key={metric.key}>
            <div><dt>{metric.label}</dt><small>{readingLabel(item)}</small></div>
            <dd>{metric.history.length > 0 ? <a href={historyLink(device.id, metric.key)}>{value}<ChevronRight size={15} /></a> : value}</dd>
          </div>
        })}</dl>}
    </section>)}
  </div>
}
