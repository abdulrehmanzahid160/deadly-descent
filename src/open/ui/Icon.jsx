import { ICONS } from './icons.js'

export default function Icon({ name, size = '1.25em' }) {
  const { d, line } = ICONS[name]
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill={line ? 'none' : 'currentColor'} fillRule="evenodd" stroke={line ? 'currentColor' : 'none'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}
