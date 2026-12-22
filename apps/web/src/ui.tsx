import { lazy, Suspense, type ReactNode } from 'react'
import { ChartNoAxesCombined, CircleAlert, RotateCw } from 'lucide-react'
import { dateLabel, timeLabel, type Device, type History, type MetricState } from './api'
const TrendChart = lazy(() => import('./TrendChart'))
export type Metric = Device['metrics'][number]
export const graphColors: Record<string, string> = { temperature: '--accent', humidity: '--humidity', mass: '--ink' }

export function historyLink(deviceId: string, metric: string) {
  return '#history?' + new URLSearchParams({ device: deviceId, metric })
}

export function Empty({ icon, title, children, action }: {
  icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode
}) {
  return <div className="empty">
    {icon && <div className="empty-icon">{icon}</div>}
    <strong>{title}</strong>
    {children && <p>{children}</p>}
    {action}
  </div>
}

export function DataError({ retry, message = '暂时无法读取数据。' }: { retry: () => void; message?: string }) {
  return <Empty icon={<CircleAlert size={21} />} title={message}
    action={<button type="button" className="button" onClick={retry}><RotateCw size={15} />重试</button>} />
}

export function Loading({ text = '正在读取数据…' }: { text?: string }) {
  return <p className="loading" role="status"><span aria-hidden="true" />{text}</p>
}

export function readingLabel(metricState?: MetricState) {
  const reading = metricState?.reading
  if (reading?.received_at) return timeLabel(reading.received_at) + ' 收到'
  if (reading?.status === 'unavailable') return '设备暂不可用'
  return '等待设备上报'
}

export function ChartBody({ history, metric, compact = false }: { history: History; metric: Metric; compact?: boolean }) {
  if (typeof history.initial_state?.value !== 'number' &&
    !history.points.some(point => typeof (point.value ?? point.mean) === 'number')) {
    return <Empty icon={<ChartNoAxesCombined size={24} />} title="这段时间暂无记录">
      {history.recording_started_at ? '记录起点为 ' + dateLabel(history.recording_started_at) : '换一个时间范围查看。'}
    </Empty>
  }
  return <Suspense fallback={<Loading text="正在绘制图表…" />}>
    <TrendChart history={history} label={metric.label} tone={graphColors[metric.kind] ?? '--ink'}
      weight={metric.source === 'weigh_ins'} compact={compact} />
  </Suspense>
}
