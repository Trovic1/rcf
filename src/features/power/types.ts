export interface GeneratorRun {
  id: string
  client_id: string
  started_at: string
  stopped_at: string | null
  started_by: string
  stopped_by: string | null
  notes: string | null
  /** Why it was put on (Service, Rehearsal, …); older runs have none. */
  reason?: string | null
  created_at: string
}

export interface FuelPurchase {
  id: string
  client_id: string
  purchased_at: string
  litres: number
  cost_naira: number
  bought_by: string
  receipt_path: string | null
  created_by: string
  created_at: string
}

export type MaintenanceKind = 'oil_change' | 'servicing' | 'repair'

export const MAINTENANCE_LABELS: Record<MaintenanceKind, string> = {
  oil_change: 'Oil change',
  servicing: 'Servicing',
  repair: 'Repair',
}

export interface Maintenance {
  id: string
  client_id: string
  done_at: string
  kind: MaintenanceKind
  cost_naira: number
  notes: string | null
  created_by: string
  created_at: string
}

export interface PowerSettings {
  service_interval_hours: number
  fuel_price_per_litre: number | null
}

export interface PowerLog {
  runs: GeneratorRun[]
  fuel: FuelPurchase[]
  maintenance: Maintenance[]
}
