import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { api, unwrap } from '../api/client'
import { LIVE, useStore } from '../app/store'
import { ago, qty, rupees, weekday } from '../lib/format'
import { Card, ErrorNote, PageHeader, Spinner } from '../ui/kit'

export function Overview() {
  const { storeId } = useStore()
  const stats = useQuery({
    queryKey: ['store', storeId, 'stats'],
    queryFn: () =>
      unwrap(
        api.GET('/v1/admin/stores/{store_id}/stats', { params: { path: { store_id: storeId } } }),
      ),
    refetchInterval: LIVE,
  })
  if (stats.isPending) return <Spinner />
  if (stats.isError) return <ErrorNote error={stats.error} onRetry={() => void stats.refetch()} />
  const s = stats.data
  const busiest = Math.max(1, ...s.last_days.map((day) => day.revenue_paise))

  return (
    <>
      <PageHeader title="Overview" subtitle="Today, in the store's own time." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Orders today" value={String(s.today_orders)} />
        <Tile label="Sales today" value={rupees(s.today_revenue_paise)} />
        <Tile
          label="New orders"
          value={String(s.new_orders)}
          highlight={s.new_orders > 0}
          note={
            <Link
              to="/s/$storeId/orders"
              params={{ storeId }}
              className="text-teal hover:underline"
            >
              {s.open_orders} open in all
            </Link>
          }
        />
        <Tile
          label="Refunds to make"
          value={String(s.refunds_pending)}
          highlight={s.refunds_pending > 0}
        />
        <Tile label="Items on sale" value={String(s.total_items)} />
        <Tile label="Low on stock" value={String(s.low_stock_items)} />
        <Tile label="Out of stock" value={String(s.out_of_stock_items)} />
        <Tile label="Customers" value={String(s.customers)} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-lg font-bold">Last 7 days</h2>
          <ol className="mt-4 flex h-44 items-end gap-2" aria-label="Sales by day">
            {s.last_days.map((day) => (
              <li key={day.day} className="flex h-full flex-1 flex-col justify-end text-center">
                <span className="text-[11px] text-muted">
                  {day.revenue_paise ? rupees(day.revenue_paise) : ''}
                </span>
                <div
                  className="mx-auto w-full max-w-10 rounded-t-md bg-teal"
                  style={{ height: `${Math.max(2, (day.revenue_paise / busiest) * 100)}%` }}
                  title={`${day.orders} orders`}
                />
                <span className="mt-1 text-xs text-muted">{weekday(day.day)}</span>
                <span className="text-[11px] text-faint">{day.orders} orders</span>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="p-5">
          <h2 className="text-lg font-bold">Best sellers, last 30 days</h2>
          {s.top_items.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No sales yet.</p>
          ) : (
            <ol className="mt-3 divide-y divide-line">
              {s.top_items.map((item, index) => (
                <li key={item.item_id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="flex size-6 items-center justify-center rounded-full bg-mint text-xs font-bold text-evergreen">
                    {index + 1}
                  </span>
                  <span className="flex-1 font-medium">{item.name}</span>
                  <span className="text-muted">Qty {qty(item.qty)}</span>
                  <span className="w-20 text-right font-semibold">
                    {rupees(item.revenue_paise)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <p className="mt-5 text-sm text-muted">
        Billing software sync:{' '}
        {s.last_sync_at ? `last worked ${ago(s.last_sync_at)}` : 'has not run yet'}.
      </p>
    </>
  )
}

function Tile({
  label,
  value,
  note,
  highlight = false,
}: {
  label: string
  value: string
  note?: ReactNode
  highlight?: boolean
}) {
  return (
    <Card className={`p-4 ${highlight ? 'border-turmeric bg-amber-50' : ''}`}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold text-evergreen">{value}</p>
      {note && <p className="mt-1 text-xs">{note}</p>}
    </Card>
  )
}
