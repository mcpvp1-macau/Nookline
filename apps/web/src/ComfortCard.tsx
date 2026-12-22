import { CircleHelp, Info, Flame, Smile, Snowflake, Sun, ThermometerSun } from 'lucide-react'
import { dateLabel, type DeviceState } from './api'

const icons = {
  cold: Snowflake, comfortable: Smile, slightly_warm: Sun, warm: ThermometerSun,
  hot: ThermometerSun, very_hot: Flame, extreme: Flame,
}

export default function ComfortCard({ comfort, room }: {
  comfort: DeviceState['thermal_comfort']; room?: string | null
}) {
  const Icon = comfort ? icons[comfort.band] : CircleHelp
  return (
    <div className={'comfort comfort-' + (comfort?.band ?? 'unknown')}>
      <h1>{room ?? '室内'}环境</h1>
      <details className="comfort-details">
        <summary title="指数说明">
          <span className="comfort-status"><Icon size={20} aria-hidden="true" />
            {comfort?.label ?? '等待读数'}</span>
          <span className="comfort-score">THI {comfort?.thi.toFixed(2) ?? '—'}</span>
          <Info size={15} aria-label="指数说明" />
        </summary>
        <p>THI 由温度和相对湿度计算。按 Thom 热不适指数分档，以低于 18 °C 的室温单独提示偏冷。实际体感还会受风速、辐射和衣着影响。</p>
        {comfort && <p>两项读数中较早的一项来自 {dateLabel(comfort.based_on)}。</p>}
        <p><a href="https://www.mdpi.com/3042-5743/35/1/48" target="_blank" rel="noreferrer">Thom 公式与热不适分档</a>
          {' · '}<a href="https://www.ncbi.nlm.nih.gov/books/NBK535294/?report=classic" target="_blank" rel="noreferrer">WHO 住宅室温指南</a></p>
      </details>
    </div>
  )
}
