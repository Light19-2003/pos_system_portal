import { useState } from 'react'
import { Building2, CalendarDays, CheckCircle2, PauseCircle, Users, ReceiptText } from 'lucide-react'
import { api, isWeb, useResource, web } from './api'
import { Bars, Stats, State, Table } from './Workspace'

type Summary = {
  totalBusinesses: number
  activeBusinesses: number
  inactiveBusinesses: number
  totalPosUsers: number
  totalWebUsers: number
  totalOrders: number
}

async function registrations(access: string, days: number) {
  const buckets = new Map<string, number>()
  const today = new Date()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setUTCDate(d.getUTCDate() - i)
    buckets.set(d.toISOString().slice(0, 10), 0)
  }
  const first = Array.from(buckets.keys())[0]
  const seen = new Set<number>()
  let page = 1
  while (true) {
    const data = await api.list(access, page, '', '')
    for (const b of data.businesses) {
      if (seen.has(b.business_id)) continue
      seen.add(b.business_id)
      const key = b.created_at.slice(0, 10)
      if (buckets.has(key)) buckets.set(key, buckets.get(key)! + 1)
    }
    if (
      page >= data.pagination.totalPages ||
      !data.businesses.length ||
      data.businesses.at(-1)!.created_at.slice(0, 10) < first
    )
      break
    page++
  }
  return Array.from(buckets, ([key, n]): [string, number] => [
    new Date(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
    n,
  ])
}

async function summary(access: string) {
  if (isWeb(access)) return web<Summary>(access, 'admin/dashboard')
  const [all, active, inactive] = await Promise.all(
    ['', 'true', 'false'].map((status) => api.list(access, 1, '', status)),
  )
  return {
    totalBusinesses: all.pagination.total,
    activeBusinesses: active.pagination.total,
    inactiveBusinesses: inactive.pagination.total,
  }
}

export function AdminOverview({
  access,
  filter,
  expanded,
}: {
  access: string
  filter: (status: string) => void
  expanded: boolean
}) {
  const [days, setDays] = useState(14)
  const totals = useResource('summary', () => summary(access))
  const trend = useResource(String(days), () => registrations(access, days))
  const s = totals.data
  if (!s) return <State {...totals} />
  const ratio = s.totalBusinesses ? s.activeBusinesses / s.totalBusinesses : 0
  return (
    <>
      <Stats
        items={[
          ['Total businesses', s.totalBusinesses, Building2],
          ['Active', s.activeBusinesses, CheckCircle2],
          ['Inactive', s.inactiveBusinesses, PauseCircle],
          [
            'New in ' + days + ' days',
            trend.data?.reduce((sum, p) => sum + p[1], 0) ?? '—',
            CalendarDays,
          ],
        ]}
      />
      <div className="charts">
        <section className="panel">
          <div className="row">
            <h2>Business registrations</h2>
            <select
              aria-label="Registration period"
              value={days}
              onChange={(e) => setDays(+e.target.value)}
            >
              {[7, 14, 30].map((d) => (
                <option key={d} value={d}>
                  Last {d} days
                </option>
              ))}
            </select>
          </div>
          {trend.data ? <Bars points={trend.data} /> : <State {...trend} />}
        </section>
        <section className="panel">
          <h2>Access status</h2>
          <div
            className="ring"
            style={{ background: 'conic-gradient(#3167eb ' + ratio * 100 + '%,#e6ebf5 0)' }}
          >
            <div>
              <strong>{Math.round(ratio * 100)}%</strong>
              <small>Active</small>
            </div>
          </div>
          <div className="legend">
            <button onClick={() => filter('true')}>
              Active <b>{s.activeBusinesses}</b>
            </button>
            <button onClick={() => filter('false')}>
              Inactive <b>{s.inactiveBusinesses}</b>
            </button>
          </div>
        </section>
      </div>
      {'totalWebUsers' in s && (
        <Stats
          items={[
            ['Web users', s.totalWebUsers, Users],
            ['POS users', s.totalPosUsers, Users],
            ['Orders', s.totalOrders, ReceiptText],
          ]}
        />
      )}
      {expanded && trend.data && (
        <section className="panel flush">
          <h2 className="pad">Daily registration breakdown</h2>
          <Table headers={['Date (UTC)', 'New businesses', 'Cumulative in period']}>
            {trend.data
              .map(([day, count], index, points) => (
                <tr key={day}>
                  <td>{day}</td>
                  <td>{count}</td>
                  <td>{points.slice(0, index + 1).reduce((n, p) => n + p[1], 0)}</td>
                </tr>
              ))
              .reverse()}
          </Table>
        </section>
      )}
    </>
  )
}
