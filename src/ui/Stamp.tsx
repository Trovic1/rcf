export type StampTone = 'carbon' | 'void' | 'ok' | 'navy'

const TONE: Record<StampTone, string> = {
  carbon: 'text-carbon',
  void: 'text-void',
  ok: 'text-ok',
  navy: 'text-navy',
}

/** An inked rubber stamp. `press` plays the one-time stamp-down animation. */
export default function Stamp({ label, tone = 'carbon', press = false, className = '' }: {
  label: string
  tone?: StampTone
  press?: boolean
  className?: string
}) {
  return <span className={`stamp ${TONE[tone]} ${press ? 'stamp-press' : ''} ${className}`}>{label}</span>
}
