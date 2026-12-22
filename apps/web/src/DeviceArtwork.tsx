import { useId } from 'react'
import { Radio } from 'lucide-react'

// Small product silhouettes. The display is deliberately blank to avoid showing a second reading.
export default function DeviceArtwork({ kind }: { kind: string }) {
  const id = useId()
  if (!['gateway', 'climate_sensor', 'scale'].includes(kind)) return <Radio size={32} aria-hidden="true" />
  const metal = 'url(#metal' + id + ')'
  return <svg className="device-art" width="56" height="56" viewBox="0 0 64 64" aria-hidden="true">
    <defs>
      <linearGradient id={'metal' + id} x2="1" y2="0.65">
        <stop stopColor="#aaaeb0"/><stop offset=".5" stopColor="#eceeee"/><stop offset="1" stopColor="#a8acae"/>
      </linearGradient>
      <linearGradient id={'body' + id} x2=".35" y2="1">
        <stop stopColor="#fff"/><stop offset="1" stopColor="#eceeee"/>
      </linearGradient>
    </defs>
    {kind === 'gateway' ? <g>
      <rect x="16" y="5" width="32" height="54" rx="3" fill="#303438" stroke="#66696c"/>
      {[19,45].map(x => <path key={x} d={'M' + x + ' 8v49'} stroke="#d7c5a5" strokeWidth="3" strokeDasharray="1.7 2"/>)}
      <path d="M24 5h16v9H24z" fill="#181b1d"/>
      <path d="M26 12V7h3v4h3V7h3v4h3V7" fill="none" stroke="#bfa36d" strokeWidth=".9"/>
      <rect x="23" y="14" width="18" height="20" rx="1" fill={metal}/>
      <path d="M27 20h10m-10 3h10m-10 3h6" stroke="#9a9c9e"/>
      <path d="M24 38h6v6h-6zm10 3h6v6h-6z" fill="#171919"/>
      <circle cx="37" cy="37" r="1.5" fill="#ff6332"/>
      {[23,34].map(x => <rect key={x} x={x} y="51" width="7" height="9" rx="1" fill={metal}/>)}
    </g> : <g>
      <rect x="6" y="7" width="52" height="52" rx="10" fill="#c6c8c9"/>
      <rect x="6" y="5" width="52" height="52" rx="10" fill={'url(#body' + id + ')'} stroke="#c4c7c9"/>
      {kind === 'scale' ? <>
        {[17,47].map(cx => [16,46].map(cy => <circle key={cx + '-' + cy} cx={cx} cy={cy} r="6.4" fill={metal} stroke="#bcbec0" strokeWidth=".7"/>))}
        <rect x="29" y="28" width="6" height="6" rx="1.5" fill="#ced0d2"/>
      </> : <>
        <rect x="14" y="13" width="36" height="32" rx="2.5" fill="#bec4be" stroke="#979e99"/>
        <path d="M15 16h34" stroke="#a6ada7" strokeWidth="3"/>
        <path d="M20 25h7m3 0h7m-17 11h4m2 0h4" stroke="#525853" strokeWidth="2.3"/>
        <circle cx="41" cy="35" r="4" fill="none" stroke="#525853"/>
        <path d="M39 35.5q2 3 4 0" fill="none" stroke="#525853"/>
        <circle cx="45" cy="51" r="1" fill="#89918c"/>
      </>}
    </g>}
  </svg>
}
