import { useEffect, useRef } from 'react'
import { LineChart, ScatterChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { init, use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsCoreOption } from 'echarts/core'
import { dateLabel, dayLabel, formatValue, timeLabel, type History } from './api'

use([LineChart, ScatterChart, GridComponent, TooltipComponent, CanvasRenderer])

export default function TrendChart({ history, label, tone, weight = false, compact = false }: {
  history: History; label: string; tone: string; weight?: boolean; compact?: boolean
}) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = container.current
    if (!element) return
    const chart = init(element, undefined, { renderer: 'canvas' })
    const points: [number, number | null, number?][] = []
    const start = Date.parse(history.start)
    const end = Date.parse(history.end)
    const stateHistory = !weight && history.resolution === 'raw'
    const initial = history.initial_state
    if (stateHistory && initial && typeof initial.value === 'number') {
      points.push([start, initial.value, Date.parse(initial.at)])
    }
    for (const point of history.points) {
      const at = Date.parse(point.at)
      const value = history.resolution === 'hour' ? point.mean : point.value
      const previous = points.at(-1)
      if (stateHistory && previous && previous[1] !== null && value == null && at > previous[0]) {
        points.push([at - 1, previous[1], previous[2] ?? previous[0]])
      } else if (history.resolution === 'hour' && previous && at - previous[0] > 3_600_000) {
        points.push([previous[0] + 3_600_000, null])
      }
      points.push([at, typeof value === 'number' ? value : null])
    }
    const last = points.at(-1)
    if (stateHistory && last && last[1] !== null && !history.truncated && last[0] < end) {
      points.push([end, last[1], last[2] ?? last[0]])
    }
    const duration = end - start
    const timeOfDay = duration <= 48 * 60 * 60 * 1000
    const unit = history.unit ?? ''
    function draw() {
      if (!element) return
      const palette = getComputedStyle(element)
      const accent = palette.getPropertyValue(tone).trim()
      const muted = palette.getPropertyValue('--muted').trim()
      const line = palette.getPropertyValue('--line').trim()
      const option: EChartsCoreOption = {
        animation: false,
        grid: { left: 0, right: 10, top: 14, bottom: 2, containLabel: true },
        textStyle: { fontFamily: palette.fontFamily },
        tooltip: {
          trigger: 'axis',
          backgroundColor: palette.getPropertyValue('--bg').trim(),
          borderColor: line,
          textStyle: { color: palette.getPropertyValue('--ink').trim(), fontSize: 13 },
          axisPointer: { lineStyle: { color: muted, type: 'dotted' } },
          confine: true,
          renderMode: 'richText',
          formatter: (params: { value: [number, number | null, number?] }[]) => {
            const [at, value, carriedFrom] = params[0]?.value ?? []
            if (value == null) return ''
            const observed = dateLabel(new Date(carriedFrom ?? at).toISOString())
            return (carriedFrom === undefined ? '' : '沿用 ') + observed + '\n' + label + '  ' + formatValue(value) + ' ' + unit
          },
        },
        xAxis: {
          type: 'time', min: start, max: end,
          splitNumber: compact ? 4 : 6,
          axisLabel: { margin: 12, color: muted, fontSize: 11, hideOverlap: true, formatter: timeOfDay ? timeLabel : dayLabel },
          axisLine: { lineStyle: { color: line } },
          axisTick: { show: true, length: 4, lineStyle: {color: line} }, splitLine: { show: false },
        },
        yAxis: {
          type: 'value', scale: true, splitNumber: compact ? 3 : 4,
          axisLabel: { color: muted, fontSize: 11, formatter: (value: number) => formatValue(value) + unit },
          splitLine: { lineStyle: { color: line, type: 'solid' } },
        },
        series: [{
          type: weight ? 'scatter' : 'line',
          data: stateHistory && last && last[1] !== null ? [
            ...points.slice(0, -1), { value: last, symbol: 'circle', symbolSize: 7 },
          ] : points,
          encode: { x: 0, y: 1 },
          step: stateHistory ? 'end' : undefined,
          showSymbol: true,
          showAllSymbol: true,
          symbol: !stateHistory || points.length === 1 ? 'circle' : 'none',
          symbolSize: weight ? 9 : points.length === 1 ? 6 : 3,
          lineStyle: { width: 2, color: accent },
          itemStyle: { color: accent },
          connectNulls: false,
        }],
      }
      chart.setOption(option)
    }
    draw()
    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(element)
    const theme = window.matchMedia('(prefers-color-scheme: dark)')
    theme.addEventListener('change', draw)
    return () => {
      observer.disconnect()
      theme.removeEventListener('change', draw)
      chart.dispose()
    }
  }, [history, label, tone, weight, compact])

  return <div className={compact ? 'chart chart-compact' : 'chart'} ref={container} role="img" aria-label={label + '趋势曲线'} />
}
