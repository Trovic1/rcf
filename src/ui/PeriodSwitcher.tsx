import { ChevronLeft, ChevronRight } from 'lucide-react'

/** The week / month stepper used on Roster, Attendance and the Power report. */
export default function PeriodSwitcher({ label, unit, onStep, nextDisabled = false }: {
  label: string
  unit: 'week' | 'month'
  onStep: (direction: -1 | 1) => void
  nextDisabled?: boolean
}) {
  const btn = 'grid size-11 place-items-center rounded-md text-ink hover:bg-coupon disabled:opacity-30'
  return (
    <div className="flex items-center justify-between gap-2">
      <button aria-label={`Previous ${unit}`} className={btn} onClick={() => onStep(-1)}>
        <ChevronLeft aria-hidden="true" size={20} />
      </button>
      <p className="carbon whitespace-nowrap text-[0.95rem]">{label}</p>
      <button aria-label={`Next ${unit}`} className={btn} disabled={nextDisabled} onClick={() => onStep(1)}>
        <ChevronRight aria-hidden="true" size={20} />
      </button>
    </div>
  )
}
