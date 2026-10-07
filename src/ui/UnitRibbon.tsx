import { UNIT_LABELS, type Unit } from '../lib/types'

const BG: Record<Unit, string> = {
  sound: 'bg-unit-sound',
  stage: 'bg-unit-stage',
  multimedia: 'bg-unit-multimedia',
  power: 'bg-unit-power',
}

/** The fixed unit colour every member carries on their pass. */
export default function UnitRibbon({ unit, className = '' }: { unit: Unit; className?: string }) {
  return (
    <span className={`tabcap caps text-white ${BG[unit]} ${className}`}>
      {UNIT_LABELS[unit]}
    </span>
  )
}

export function unitBar(unit: Unit) {
  return BG[unit]
}
