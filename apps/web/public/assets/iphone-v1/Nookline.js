// Nookline · Scriptable for iPhone. Only the private Nookline server is queried.
const site = "__NOOKLINE_ORIGIN__"
const preferred = (args.widgetParameter || "").trim()
const family = config.widgetFamily || "medium"
const small = family === "small"
const large = ["large","extraLarge","extraLargePortrait"].includes(family)
const metrics = [
  {key:"temperature", title:"温度", unit:"°C"},
  {key:"humidity", title:"湿度", unit:"%"}
]
const now = Date.now()
const start = now - 86400000
const fm = FileManager.local()
const cache = fm.joinPath(fm.cacheDirectory(), "nookline-" + site.split("/")[2].replace(/:/g,"-") + "-" + encodeURIComponent(preferred || "default") + ".json")

async function fetchData(path) {
  const r = new Request(site + "/api/v1/" + path)
  r.timeoutInterval = 5
  r.headers = {"Accept":"application/json","Cache-Control":"no-cache"}
  const data = await r.loadJSON()
  if (r.response.statusCode !== 200) throw new Error("Nookline unavailable")
  return data
}
async function latest() {
  try {
    const response = await fetchData("overview")
    const d = response.devices.find(item =>
      (!preferred || item.id === preferred) &&
      item.metrics.some(row => metrics.some(m => row.metric.kind === m.key)))
    if (!d) return {missing:true}
    const result = {id:d.id, at:now, comfort:d.thermal_comfort}
    for (const m of metrics) {
      const row = d.metrics.find(item => item.metric.key === m.key)
      const r = row && row.reading
      if (r && r.status === "available" && Number.isFinite(r.value))
        result[m.key] = {value:r.value, time:r.received_at}
    }
    // Cache only the climate fields locally, never the full overview.
    try { fm.writeString(cache, JSON.stringify(result)) } catch {}
    return result
  } catch {
    try {
      const saved = JSON.parse(fm.readString(cache))
      if (saved.at >= start && saved.at <= now) return {...saved, offline:true}
    } catch {}
    return {offline:true}
  }
}
async function history(m) {
  const period = "&start=" + encodeURIComponent(new Date(start).toISOString()) +
                 "&end=" + encodeURIComponent(new Date(now).toISOString())
  try {
    const data = await fetchData("history?device_id=" + device + "&metric=" + m.key + period)
    const points = data.points.map(p => ({at:Date.parse(p.at),value:p.value}))
    if (data.initial_state) points.unshift({at:start,value:data.initial_state.value})
    const values = points.map(p => p.value).filter(Number.isFinite)
    if (!values.length) return null
    return {points, truncated:data.truncated, low:Math.min(...values), high:Math.max(...values)}
  } catch { return null }
}
const data = await latest()
const device = encodeURIComponent(data.id || preferred)
const days = small || data.offline || data.missing ? [] : await Promise.all(metrics.map(history))
const widget = new ListWidget()
const pair = (a,b) => Color.dynamic(new Color(a),new Color(b))
const ink = pair("#191a1c","#f2f3f4")
const muted = pair("#696c71","#aaacb0")
const blue = pair("#1765b5","#72baff")
const orange = pair("#bf420e","#ff8b60")
const red = pair("#b52e1b","#ff8478")
const green = pair("#26765c","#80cdb2")
widget.backgroundColor = pair("#ffffff","#151617")
widget.setPadding(12,14,12,14)
widget.refreshAfterDate = new Date(now + (data.offline ? 10 : 20)*60000)
const link = m => site + "/#history?device=" + device + "&metric=" + m.key
widget.url = small ? link(metrics[0]) : site + "/#overview"

function text(parent, value, size, color=ink, bold=false) {
  const t = parent.addText(value)
  t.font = bold ? Font.semiboldSystemFont(size) : Font.regularSystemFont(size)
  t.textColor = color
  t.lineLimit = 1
  t.minimumScaleFactor = 0.65
  return t
}
function row(parent) {
  const r = parent.addStack()
  r.layoutHorizontally()
  r.centerAlignContent()
  return r
}
function stamp(at) {
  if (!at || !Number.isFinite(Date.parse(at))) return "暂无更新时间"
  const d = new Date(at)
  const pad = n => String(n).padStart(2,"0")
  const date = d.toDateString() === new Date(now).toDateString() ? "" : pad(d.getMonth()+1)+"-"+pad(d.getDate())+" "
  return date + pad(d.getHours()) + ":" + pad(d.getMinutes()) + " 更新"
}
function number(parent,m,size) {
  const item = data[m.key]
  const n = parent.addStack()
  n.topAlignContent()
  text(n,item ? String(Number(item.value.toFixed(2))) : "—",size)
  if (item) {
    n.addSpacer(2)
    const unit = n.addStack()
    unit.setPadding(4,0,0,0)
    text(unit,m.unit,size*0.37)
  }
}
function status() {
  const h = row(widget)
  if (!small) { text(h,"室内环境",14,ink,true); h.addSpacer() }
  if (data.offline || data.missing) {
    text(h,data.missing ? "未找到温湿度计" : data.at ? "离线 · 上次读数" : "暂时无法连接",12,red,true)
    return
  }
  const c = data.comfort
  if (!c) { text(h,"待评估",11,muted); return }
  const [name,color] = ({
    cold:["snowflake",blue],comfortable:["face.smiling",green],
    slightly_warm:["sun.max",orange],warm:["sun.max",orange]
  })[c.band] || ["flame",red]
  const icon = h.addImage(SFSymbol.named(name).image)
  icon.imageSize = new Size(14,14)
  icon.tintColor = color
  h.addSpacer(4)
  text(h,c.label,small?11:12,color,true)
  if (small) h.addSpacer()
  else h.addSpacer(8)
  text(h,"THI "+c.thi.toFixed(2),small?10:11,muted)
}
function trend(m,day) {
  const holder = widget.addStack()
  holder.layoutVertically()
  holder.url = link(m)
  text(holder,m.title,11,ink,true)
  if (!day) { text(holder,"暂无历史",11,muted); return }
  const g = new DrawContext()
  g.size = new Size(300,50)
  g.respectScreenScale = true
  g.opaque = false
  const path = new Path()
  const x = at => 3 + 294*(at-start)/(now-start)
  const y = value => 46 - 42*(value-day.low+0.5)/(day.high-day.low+1)
  let last = null
  for (const p of day.points) {
    if (last !== null) path.addLine(new Point(x(p.at),y(last)))
    if (!Number.isFinite(p.value)) { last = null; continue }
    const pos = new Point(x(p.at),y(p.value))
    if (last === null) path.move(pos)
    else path.addLine(pos)
    last = p.value
  }
  if (last !== null && !day.truncated) path.addLine(new Point(x(now),y(last)))
  const color = new Color(m.key === "temperature" ? "#e65b29" : "#3985cc")
  g.setLineWidth(1.5)
  g.setStrokeColor(color)
  g.addPath(path)
  g.strokePath()
  if (last !== null && !day.truncated) {
    g.setFillColor(color)
    g.fillEllipse(new Rect(294.5,y(last)-2.5,5,5))
  }
  const image = holder.addImage(g.getImage())
  image.imageSize = new Size(300,50)
  image.applyFittingContentMode()
}
status()
widget.addSpacer()
if (!data.temperature && !data.humidity) {
  text(widget,"暂无温湿度读数",small?14:18,ink,true)
  widget.addSpacer(6)
  text(widget,data.offline ? "检查 Tailscale 和 Mac" : "等待设备上报",11,muted)
  widget.addSpacer()
} else if (small) {
  for (const m of metrics) {
    const r = row(widget)
    text(r,m.title,11,ink,true)
    r.addSpacer()
    number(r,m,32)
  }
  widget.addSpacer()
  const times = metrics.map(m => data[m.key] && data[m.key].time).filter(Boolean).sort()
  text(widget,stamp(times[times.length-1]),10,muted)
} else {
  const columns = widget.addStack()
  columns.layoutHorizontally()
  for (const [i,m] of metrics.entries()) {
    const col = columns.addStack()
    col.layoutVertically()
    col.url = link(m)
    text(col,m.title + "  ›",12,ink,true)
    number(col,m,large?42:38)
    text(col,stamp(data[m.key] && data[m.key].time),11,muted)
    const day = days[i]
    if (day) text(col,"24 小时 " + day.low + "–" + day.high + m.unit,10,muted)
    columns.addSpacer()
  }
  if (large && !data.offline) {
    widget.addSpacer()
    text(widget,"过去 24 小时趋势",12,ink,true)
    for (const [i,m] of metrics.entries()) { widget.addSpacer(); trend(m,days[i]) }
  }
}
if (!config.runsInWidget) await widget.presentMedium()
Script.setWidget(widget)
Script.complete()
