import { useCallback, useEffect, useState } from 'react'
import type { components, paths } from './api-schema'

type Model = components['schemas']
export type Device = Model['Device']
export type Overview = Model['Overview']
export type MetricState = Model['MetricState']
export type DeviceState = Model['DeviceState']
export type History = Model['History']
export type WeighIns = Model['WeighIns']
export type Point = Model['Point']
type HistoryQuery = NonNullable<paths['/api/v1/history']['get']['parameters']['query']>

const zone = 'Asia/Shanghai'
export const DAY_MS = 86_400_000
const date = new Intl.DateTimeFormat('zh-CN', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
})
const time = new Intl.DateTimeFormat('zh-CN', { timeZone: zone, hour: '2-digit', minute: '2-digit', hour12: false })
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })
const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 })

export const dateLabel = (value: string) => date.format(new Date(value))
export const timeLabel = (value: string | number) => time.format(new Date(value))
export const dayLabel = (value: number) => day.format(value).slice(5)
export const dayInput = (value: number) => day.format(value)
export const formatValue = (value: number) => number.format(value)

async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch('/api/v1' + path, {
      signal, cache: 'no-store', headers: { Accept: 'application/json' },
    })
  } catch (error) {
    if (signal.aborted) throw signal.reason
    throw new Error('连接已断开', { cause: error })
  }
  if (!response.ok) throw new Error(response.status === 403 ? '当前 Tailscale 账号无权查看。' : '暂时无法读取数据。')
  return response.json()
}

export const loadDevices = (signal: AbortSignal) => get<Device[]>('/devices', signal)
export const loadOverview = (signal: AbortSignal) => get<Overview>('/overview', signal)
export const loadWeights = (signal: AbortSignal) => get<WeighIns>('/weigh-ins', signal)
export const historyLoader = (args: HistoryQuery) => {
  const params = new URLSearchParams({ ...args, resolution: args.resolution ?? 'raw' })
  return (signal: AbortSignal) => get<History>('/history?' + params, signal)
}

export function useResource<T>(loader: (signal: AbortSignal) => Promise<T>, interval?: number) {
  const [retryCount, setRetryCount] = useState(0)
  const retry = useCallback(() => setRetryCount(count => count + 1), [])
  const [response, setResponse] = useState<{
    loader: typeof loader; data?: T; error?: string; fetchedAt?: number
  }>({ loader })

  useEffect(() => {
    let controller: AbortController | undefined
    let timer: number | undefined
    function refresh() {
      if (controller || document.hidden) return
      const attempt = new AbortController()
      const timeout = window.setTimeout(() => attempt.abort(new Error('读取超时。')), 12_000)
      controller = attempt
      loader(attempt.signal).then(data => {
        if (!attempt.signal.aborted) setResponse({ loader, data, fetchedAt: Date.now() })
      }).catch((error: unknown) => {
        if (!attempt.signal.aborted || attempt.signal.reason instanceof Error && attempt.signal.reason.name !== 'AbortError') {
          const message = error instanceof Error ? error.message : '暂时无法读取数据。'
          setResponse(previous => ({ ...(previous.loader === loader ? previous : { loader }), error: message }))
        }
      }).finally(() => {
        window.clearTimeout(timeout)
        if (controller === attempt) controller = undefined
      })
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    if (interval) timer = window.setInterval(refresh, interval)
    return () => {
      controller?.abort()
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
      window.clearInterval(timer)
    }
  }, [loader, interval, retryCount])

  const current = response.loader === loader ? response : { loader }
  return { ...current, pending: current.data === undefined && !current.error, retry }
}
