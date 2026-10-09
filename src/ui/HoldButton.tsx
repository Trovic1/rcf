import { useEffect, useRef, useState, type ReactNode } from 'react'

const HOLD_MS = 1200

/**
 * A button that only acts after being held down (1.2 s), so a stray tap can't start or end a live stream.
 * The fill sweeps across while held. Holding Space or Enter works the same from a keyboard.
 */
export default function HoldButton({ label, onConfirm, disabled = false, tone = 'primary', icon }: {
  label: string
  onConfirm: () => void
  disabled?: boolean
  tone?: 'primary' | 'danger' | 'navy'
  icon?: ReactNode
}) {
  const [holding, setHolding] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function start() {
    if (disabled || timer.current) return
    setHolding(true)
    timer.current = setTimeout(() => {
      timer.current = null
      setHolding(false)
      onConfirm()
    }, HOLD_MS)
  }

  function cancel() {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setHolding(false)
  }

  // a hold in progress is dropped if the button turns into another action or becomes unavailable
  useEffect(() => cancel, [label, disabled])

  const colours = {
    primary: 'bg-yellow text-navy',
    danger: 'bg-void text-white',
    navy: 'bg-navy text-on-navy',
  }[tone]
  const fill = tone === 'primary' ? 'bg-navy/20' : 'bg-white/25'

  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      data-offline-ok
      className={`btn relative w-full select-none overflow-hidden ${colours}`}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault()
          start()
        }
      }}
      onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && cancel()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span
        aria-hidden="true"
        className={`absolute inset-0 origin-left ${fill}`}
        style={{ transform: `scaleX(${holding ? 1 : 0})`, transition: holding ? `transform ${HOLD_MS}ms linear` : 'transform 150ms ease-out' }}
      />
      <span className="relative flex items-center gap-2">
        {icon}
        {holding ? 'Keep holding…' : label}
      </span>
    </button>
  )
}
