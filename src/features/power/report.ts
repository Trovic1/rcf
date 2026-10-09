import { lagosTime } from '../../ui/format'
import { formatHours, formatNaira, monthLabel, runHours, type MonthSummary, type ServiceStatus } from './calc'
import { MAINTENANCE_LABELS, type PowerLog } from './types'

const NAVY: [number, number, number] = [23, 16, 50]
const MUTED: [number, number, number] = [74, 71, 102]

/** Builds the monthly power report PDF for church leadership. jsPDF is loaded only when needed. */
export async function buildPowerPdf(log: PowerLog, summary: MonthSummary, service: ServiceStatus, names: Record<string, string>, year: number, month: number): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const left = 48
  let y = 64

  doc.setFillColor(...NAVY)
  doc.rect(0, 0, 595, 40, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('RCF FUTA · MEDIA ORGANIZING UNIT', left, 25)

  doc.setTextColor(...NAVY)
  doc.setFontSize(20)
  doc.text(`Power report – ${monthLabel(year, month)}`, left, y + 10)
  y += 44

  const rows: Array<[string, string]> = [
    ['Generator run time', `${formatHours(summary.runHours)} h over ${summary.runCount} runs`],
    ['Fuel bought', `${summary.litres} L`],
    ['Fuel cost', formatNaira(summary.fuelCost)],
    ['Maintenance cost', formatNaira(summary.maintenanceCost)],
    ['Total spent', formatNaira(summary.totalCost)],
    ['Service', service.overdue ? `Overdue by ${formatHours(-service.dueIn)} h` : `Due in ${formatHours(service.dueIn)} h`],
  ]
  doc.setFontSize(11)
  for (const [label, value] of rows) {
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...MUTED)
    doc.text(label, left, y)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...NAVY)
    doc.text(value.replace('₦', 'NGN '), 300, y)
    y += 20
  }

  y += 16
  doc.setFontSize(13)
  doc.text('Entries', left, y)
  y += 18
  doc.setFontSize(9.5)
  const who = (id: string) => names[id] ?? 'Member'
  const entries = [
    ...log.runs.map((r) => ({ at: r.started_at, text: `Generator ${lagosTime(r.started_at)}${r.stopped_at ? `–${lagosTime(r.stopped_at)}` : ' (running)'} · ${r.reason ? `${r.reason} · ` : ''}${who(r.started_by)}`, value: `${formatHours(runHours(r))} h` })),
    ...log.fuel.map((f) => ({ at: f.purchased_at, text: `Fuel ${Number(f.litres)} L · bought by ${who(f.bought_by)}`, value: formatNaira(Number(f.cost_naira)) })),
    ...log.maintenance.map((m) => ({ at: m.done_at, text: `${MAINTENANCE_LABELS[m.kind]} · ${who(m.created_by)}${m.notes ? ` · ${m.notes}` : ''}`, value: formatNaira(Number(m.cost_naira)) })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))

  for (const e of entries) {
    if (y > 790) {
      doc.addPage()
      y = 56
    }
    const date = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', day: '2-digit', month: 'short' }).format(new Date(e.at))
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...MUTED)
    doc.text(date, left, y)
    doc.setTextColor(...NAVY)
    doc.text(doc.splitTextToSize(e.text, 340)[0] as string, left + 50, y)
    doc.text(e.value.replace('₦', 'NGN '), 547, y, { align: 'right' })
    y += 15
  }
  if (entries.length === 0) {
    doc.setTextColor(...MUTED)
    doc.text('No entries this month.', left, y)
  }

  doc.setFontSize(8)
  doc.setTextColor(...MUTED)
  doc.text(`Generated ${new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos' })} · OC-HUB app`, left, 820)
  return doc.output('blob')
}
