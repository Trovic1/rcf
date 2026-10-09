import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, FileDown, MessageCircle } from 'lucide-react'
import { shareFile, shareText } from '../../lib/share'
import Coupon, { CouponField, CouponHead, Perforation } from '../../ui/Coupon'
import { lagosYearMonth } from '../../ui/format'
import { fetchMemberNames, fetchMonth, fetchServiceInputs, fetchSettings } from './api'
import { formatHours, formatNaira, monthLabel, monthSummary, serviceStatus, whatsappSummary, type ServiceStatus } from './calc'
import { buildPowerPdf } from './report'
import PeriodSwitcher from '../../ui/PeriodSwitcher'
import type { PowerLog } from './types'

const EMPTY: PowerLog = { runs: [], fuel: [], maintenance: [] }

export default function PowerSummaryPage() {
  const current = lagosYearMonth()
  const [ym, setYm] = useState(current)
  const [log, setLog] = useState<PowerLog>(EMPTY)
  const [service, setService] = useState<ServiceStatus>({ hoursSince: 0, dueIn: 0, overdue: false, lastServiceAt: null })
  const [names, setNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [making, setMaking] = useState(false)

  useEffect(() => {
    let live = true
    setLoading(true)
    setLog(EMPTY) // never show (or share) one month's entries under another month's name
    fetchMonth(ym.year, ym.month)
      .then((l) => { if (live) { setLog(l); setError(null) } })
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setLoading(false))
    return () => { live = false }
  }, [ym])

  useEffect(() => {
    Promise.all([fetchServiceInputs(), fetchSettings(), fetchMemberNames()])
      .then(([s, st, n]) => {
        setService(serviceStatus(s.runs, s.maintenance, st.service_interval_hours))
        setNames(n)
      })
      .catch(() => undefined)
  }, [])

  const summary = useMemo(() => monthSummary(log, ym.year, ym.month), [log, ym])
  const isCurrent = ym.year === current.year && ym.month === current.month

  const step = (delta: number) =>
    setYm(({ year, month }) => {
      const m = month + delta
      return m < 1 ? { year: year - 1, month: 12 } : m > 12 ? { year: year + 1, month: 1 } : { year, month: m }
    })

  async function downloadPdf() {
    setMaking(true)
    try {
      const blob = await buildPowerPdf(log, summary, service, names, ym.year, ym.month)
      await shareFile(blob, `rcf-power-${ym.year}-${String(ym.month).padStart(2, '0')}.pdf`)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setMaking(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Link to="/power" className="caps flex min-h-11 items-center gap-1.5 self-start px-1 text-[0.75rem] text-ink-2">
        <ArrowLeft aria-hidden="true" size={15} /> Power
      </Link>
      <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">Power report</h1>
      <PeriodSwitcher unit="month" label={monthLabel(ym.year, ym.month)} onStep={step} nextDisabled={isCurrent} />

      {error && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{error}</p>}

      <Coupon as="section" aria-label="Totals">
        <CouponHead>Totals</CouponHead>
        <div className={`flex flex-col gap-4 px-5 pb-5 pt-4 ${loading ? 'opacity-50' : ''}`}>
          <div>
            <p className="caps text-[0.75rem] text-ink-2">Total spent</p>
            <p className="carbon text-[2.2rem] leading-none">{formatNaira(summary.totalCost)}</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <CouponField label="Fuel"><span className="carbon">{summary.litres} L</span></CouponField>
            <CouponField label="Fuel cost"><span className="carbon">{formatNaira(summary.fuelCost)}</span></CouponField>
            <CouponField label="Maintenance"><span className="carbon">{formatNaira(summary.maintenanceCost)}</span></CouponField>
            <CouponField label="Run time"><span className="carbon">{formatHours(summary.runHours)} h</span></CouponField>
            <CouponField label="Runs"><span className="carbon">{summary.runCount}</span></CouponField>
          </div>
        </div>
        <Perforation />
        <div className="flex items-center justify-between px-5 py-3">
          <span className="caps text-[0.75rem] text-ink-2">Next service</span>
          <span className={`carbon text-[0.82rem] ${service.overdue ? '!text-void' : ''}`}>
            {service.overdue ? `Overdue ${formatHours(-service.dueIn)} h` : `In ${formatHours(service.dueIn)} h`}
          </span>
        </div>
      </Coupon>

      <div className="flex flex-col gap-3">
        <button className="btn btn-primary w-full" disabled={loading || !!error} onClick={() => void shareText(whatsappSummary(summary, ym.year, ym.month, service))}>
          <MessageCircle aria-hidden="true" size={17} strokeWidth={2.5} /> Share to WhatsApp
        </button>
        <button className="btn btn-ghost w-full" disabled={making || loading || !!error} onClick={() => void downloadPdf()}>
          <FileDown aria-hidden="true" size={17} strokeWidth={2.5} /> {making ? 'Making PDF…' : 'Download PDF'}
        </button>
      </div>
    </div>
  )
}
