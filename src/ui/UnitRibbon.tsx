import { placementLabel, UNIT_LABELS, type Level, type Unit } from '../lib/types'

const BG: Record<Unit, string> = {
  sound: 'bg-unit-sound',
  stage: 'bg-unit-stage',
  multimedia: 'bg-unit-multimedia',
  power: 'bg-unit-power',
}

/**
 * The placement every member carries on their pass: a 400L member's fixed unit colour,
 * or an uncoloured tag for members who rotate weekly (100-300L) or serve anywhere (500L).
 */
export default function UnitRibbon({ unit, level, className = '' }: { unit: Unit | null; level: Level; className?: string }) {
  if (unit) {
    return <span className={`tabcap caps text-white ${BG[unit]} ${className}`}>{UNIT_LABELS[unit]}</span>
  }
  return (
    <span className={`tabcap caps bg-carbon-wash text-carbon ${className}`}>{placementLabel({ unit, level })}</span>
  )
}
