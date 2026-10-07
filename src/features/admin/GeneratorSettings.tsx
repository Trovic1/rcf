import { useEffect, useState, type FormEvent } from 'react'
import { Zap } from 'lucide-react'
import Coupon, { CouponHead, Perforation } from '../../ui/Coupon'
import Field from '../../ui/Field'
import { fetchSettings, updateSettings } from '../power/api'

export default function GeneratorSettings() {
  const [interval, setIntervalHours] = useState('')
  const [price, setPrice] = useState('')
  const [intervalError, setIntervalError] = useState<string | undefined>()
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchSettings()
      .then((s) => {
        setIntervalHours(String(s.service_interval_hours))
        setPrice(s.fuel_price_per_litre == null ? '' : String(s.fuel_price_per_litre))
      })
      .catch((e: Error) => setStatus(e.message))
  }, [])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const hours = Number(interval)
    if (!Number.isInteger(hours) || hours < 10 || hours > 2000) {
      setIntervalError('Use between 10 and 2000 hours.')
      return
    }
    setIntervalError(undefined)
    setBusy(true)
    try {
      await updateSettings({ service_interval_hours: hours, fuel_price_per_litre: price === '' ? null : Number(price) })
      setStatus('Saved.')
    } catch (err) {
      setStatus((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Generator settings" className="flex flex-col gap-3">
      <h2 className="px-1 text-lg font-bold [font-stretch:90%]">Generator settings</h2>
      <Coupon as="div">
        <CouponHead><Zap aria-hidden="true" size={14} strokeWidth={2.5} /> Power</CouponHead>
        <form onSubmit={onSubmit} noValidate>
          <div className="grid grid-cols-2 gap-3 px-5 pb-5 pt-4">
            <Field label="Service every (hours)" error={intervalError}>
              <input className="field-input tnum" type="number" inputMode="numeric" value={interval} onChange={(e) => setIntervalHours(e.target.value)} />
            </Field>
            <Field label="Fuel price per litre (₦)" hint="Fills in fuel costs.">
              <input className="field-input tnum" type="number" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} />
            </Field>
          </div>
          <Perforation />
          <div className="flex items-center gap-3 px-5 py-3">
            <button className="btn btn-navy btn-sm" disabled={busy}>Save settings</button>
            {status && <span role="status" className="text-sm text-ink-2">{status}</span>}
          </div>
        </form>
      </Coupon>
    </section>
  )
}
