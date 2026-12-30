import { useState } from 'react'
import {
  LayoutDashboard,
  Package,
  Boxes,
  ShoppingBag,
  ReceiptText,
  ChartColumn,
  Store,
  Wallet,
  TriangleAlert,
  Tags,
} from 'lucide-react'
import { web, useResource, type User } from './api'
import {
  Workspace,
  State,
  Stats,
  Heading,
  Table,
  Bars,
  date,
  Badge,
  Pager,
  Find,
  Modal,
} from './Workspace'
import { Catalog } from './Catalog'
import { NewOrder } from './NewOrder'

type Order = {
  id: number
  bill_number: string
  total_amount: number
  created_at: string
  status: string
  cashier_name: string
  items_count: number
  payment_method?: string
  subtotal: number
  discount_amount: number
  items: { id: number; product_name: string; quantity: number; unit_price: number; line_total: number }[]
}
type Bill = {
  id: number
  billNumber: string
  createdAt: string
  totalAmount: number
  status: string
  paymentMethod: string
  totalItems: number
}
type Orders = { orders: Order[]; data: Bill[]; pagination: { total: number; totalPages: number } }
type Daily = { sale_date: string; total_orders: number; total_revenue: number }
type Overview = {
  todaySales: number
  completedBillsCount: number
  totalProducts: number
  lowStockCount: number
  lowStockItems: { id: number; name: string; stock_quantity: number }[]
  recentOrders: Order[]
}
type Money = (n: number) => string
type Props = { access: string; money: Money }
export function Owner({ access, user, logout }: { access: string; user: User; logout: () => void }) {
  const [page, go] = useState('Overview')
  const [revision, refresh] = useState(0)
  const [id, select] = useState<number>()
  const business = user.business!
  const currency = new Intl.NumberFormat('en', { style: 'currency', currency: business.currency_code })
  const props = { access, money: (n: number) => currency.format(n) }
  return (
    <Workspace
      access={access}
      name={business.business_name}
      current={page}
      go={go}
      logout={logout}
      refresh={() => refresh((n) => n + 1)}
      items={[
        ['Overview', LayoutDashboard],
        ['Products', Package],
        ['Categories', Tags],
        ['Inventory', Boxes],
        ['Orders', ShoppingBag],
        ['Billing history', ReceiptText],
        ['Reports', ChartColumn],
        ['Business profile', Store],
      ]}
    >
      <div key={page + revision}>
        {page === 'Overview' ? (
          <>
            <Heading
              title={'Welcome, ' + user.name.split(' ')[0]}
              sub={business.business_name + ' · ' + business.company_code}
            >
              <button className="btn solid" onClick={() => go('Products')}>
                Manage products
              </button>
            </Heading>
            <Summary {...props} go={go} select={select} />
          </>
        ) : page === 'Reports' ? (
          <Reports {...props} />
        ) : page === 'Business profile' ? (
          <Profile access={access} user={user} />
        ) : page === 'Orders' || page === 'Billing history' ? (
          <OrdersView {...props} scope={JSON.stringify([user.business_id,user.id])} billing={page !== 'Orders'} select={select} />
        ) : (
          <Catalog {...props} page={page} />
        )}
      </div>
      {id && (
        <Modal title="Order details" close={() => select(undefined)}>
          <Receipt {...props} id={id} />
        </Modal>
      )}
    </Workspace>
  )
}

function Summary({
  access,
  money,
  go,
  select,
}: Props & { go: (s: string) => void; select: (n: number) => void }) {
  const summary = useResource('overview', () => web<Overview>(access, 'user/dashboard'))
  const s = summary.data
  if (!s) return <State {...summary} />
  return (
    <>
      <Stats
        items={[
          ["Today's sales", money(s.todaySales), Wallet],
          ['Completed bills', s.completedBillsCount, ReceiptText],
          ['Products', s.totalProducts, Package],
          ['Low stock', s.lowStockCount, TriangleAlert],
        ]}
      />
      <div className="charts">
        <SalesChart access={access} money={money} />
        <section className="panel">
          <div className="row">
            <h2>Low stock</h2>
            <button className="link" onClick={() => go('Inventory')}>
              Inventory
            </button>
          </div>
          {s.lowStockItems.length ? (
            s.lowStockItems.map((item) => (
              <div className="line" key={item.id}>
                {item.name}
                <b>{item.stock_quantity} left</b>
              </div>
            ))
          ) : (
            <State empty="No low-stock items" />
          )}
        </section>
      </div>
      <section className="panel flush">
        <div className="row pad">
          <h2>Recent orders</h2>
          <button className="link" onClick={() => go('Orders')}>
            View orders
          </button>
        </div>
        <OrderTable rows={s.recentOrders} select={select} money={money} />
      </section>
    </>
  )
}

function OrderTable({
  rows,
  select,
  money,
}: {
  rows: Order[]
  select: (id: number) => void
  money: Money
}) {
  if (!rows.length) return <State empty="No orders found." />
  return (
    <Table headers={['Bill', 'Date', 'Cashier', 'Items', 'Status', 'Amount']}>
      {rows.map((o) => (
        <tr className="clickable" key={o.id} onClick={() => select(o.id)}>
          <td>
            <button className="link">{o.bill_number}</button>
          </td>
          <td>{date(o.created_at)}</td>
          <td>{o.cashier_name}</td>
          <td>{o.items_count}</td>
          <td>
            <Badge active={o.status === 'COMPLETED'}>{o.status.toLowerCase()}</Badge>
          </td>
          <td>{money(o.total_amount)}</td>
        </tr>
      ))}
    </Table>
  )
}
function OrdersView({ scope,
  billing,
  access,
  money,
  select,
}: Props & { scope: string; billing: boolean; select: (id: number) => void }) {
  const [page, set] = useState(1)
  const [day, pick] = useState('')
  const [creating, create] = useState(false)
  const [notice, notify] = useState('')
  const [search, find] = useState('')
  const query = new URLSearchParams({ page: String(page), limit: '20' })
  if (day) query.set('date', day)
  if (search) query.set('search', search)
  const path = 'user/' + (billing ? 'sales-history' : 'orders') + '?' + query
  const result = useResource(path, () => web<Orders>(access, path))
  const list = result.data
  return (
    <>
      <Heading
        title={billing ? 'Billing history' : 'Orders'}
        sub="Select a bill to view its items and payment details."
      >
        {!billing && <button className="btn solid" onClick={()=>{notify('');create(true)}}>+ New order</button>}
      </Heading>
      {notice && <p role="status" className="success">{notice}</p>}
      {creating && <NewOrder scope={scope} access={access} money={money} close={check=>{
        create(false)
        if(check){
          set(1)
          pick('')
          result.reload()
        }
      }}
        done={order=>{
          create(false)
          pick('')
          set(1)
          result.reload()
          notify('Order '+order.bill_number+' created · '+money(order.total_amount))
          select(order.id)
        }}/>}
      <section className="panel flush">
        <div className="row pad">
          {billing && (
            <Find
              value={search}
              change={(s) => {
                find(s)
                set(1)
              }}
              placeholder="Search bills"
            />
          )}
          <input
            aria-label="Filter by date"
            type="date"
            value={day}
            onChange={(e) => {
              pick(e.target.value)
              set(1)
            }}
          />
        </div>
        {!list ? (
          <State {...result} />
        ) : (
          <>
            {!billing ? (
              <OrderTable rows={list.orders} select={select} money={money} />
            ) : !list.data.length ? (
              <State empty="No matching bills." />
            ) : (
              <Table headers={['Bill', 'Date', 'Payment', 'Items', 'Status', 'Total']}>
                {list.data.map((b) => (
                  <tr key={b.id} className="clickable" onClick={() => select(b.id)}>
                    <td>
                      <button className="link">{b.billNumber}</button>
                    </td>
                    <td>{date(b.createdAt)}</td>
                    <td>{b.paymentMethod}</td>
                    <td>{b.totalItems}</td>
                    <td>{b.status}</td>
                    <td>{money(b.totalAmount)}</td>
                  </tr>
                ))}
              </Table>
            )}
            <Pager meta={list.pagination} page={page} set={set} />
          </>
        )}
      </section>
    </>
  )
}
function Receipt({ access, money, id }: Props & { id: number }) {
  const receipt = useResource(String(id), () => web<{ order: Order }>(access, 'user/orders/' + id))
  const o = receipt.data?.order
  if (!o) return <State {...receipt} />
  return (
    <>
      <h3>
        {o.bill_number} · {o.status}
      </h3>
      <p>
        {date(o.created_at)} · {o.cashier_name} · {o.payment_method}
      </p>
      <Table headers={['Item', 'Qty', 'Price', 'Total']}>
        {o.items.map((i) => (
          <tr key={i.id}>
            <td>{i.product_name}</td>
            <td>{i.quantity}</td>
            <td>{money(i.unit_price)}</td>
            <td>{money(i.line_total)}</td>
          </tr>
        ))}
      </Table>
      <div className="line">
        Subtotal<b>{money(o.subtotal)}</b>
      </div>
      <div className="line">
        Discount<b>{money(o.discount_amount)}</b>
      </div>
      <div className="line">
        Amount paid<b>{money(o.total_amount)}</b>
      </div>
    </>
  )
}

function SalesChart({ access, money }: Props) {
  const [days, set] = useState(7)
  const result = useResource(String(days), () => web<Daily[]>(access, 'user/reports/daily?days=' + days))
  return (
    <section className="panel">
      <div className="row">
        <h2>Sales revenue</h2>
        <select aria-label="Sales period" value={days} onChange={(e) => set(+e.target.value)}>
          {[7, 14, 30].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
        </select>
      </div>
      {!result.data ? (
        <State {...result} />
      ) : !result.data.length ? (
        <State empty="No sales for this period." />
      ) : (
        <>
          <p>
            {money(result.data.reduce((sum, i) => sum + Number(i.total_revenue), 0))} on days with sales
          </p>
          <Bars
            points={[...result.data]
              .reverse()
              .map((i) => [i.sale_date.slice(5, 10), Number(i.total_revenue)])}
          />
        </>
      )}
    </section>
  )
}
function Reports({ access, money }: Props) {
  const [day, set] = useState('')
  const daily = useResource(day || 'today', () =>
    web<{
      date: string
      totalSales: number
      totalBills: number
      totalItemsSold: number
      paymentBreakdown: Record<string, number>
    }>(access, 'user/reports/daily-sales' + (day ? '?date=' + day : '')),
  )
  const monthly = useResource('months', () =>
    web<{ year: number; months: { sale_month: number; total_orders: number; total_revenue: number }[] }>(
      access,
      'user/reports/monthly',
    ),
  )
  const top = useResource('top', () =>
    web<{ product_name: string; total_units_sold: number; total_revenue: number }[]>(
      access,
      'user/reports/top-products?limit=10',
    ),
  )
  const d = daily.data
  return (
    <>
      <Heading title="Sales reports" sub="Daily totals, revenue trends and best sellers." />
      <div className="charts">
        <SalesChart access={access} money={money} />
        <section className="panel">
          <div className="row">
            <h2>Daily sales</h2>
            <input
              aria-label="Report date"
              type="date"
              value={day || d?.date || ''}
              onChange={(e) => set(e.target.value)}
            />
          </div>
          {!d ? (
            <State {...daily} />
          ) : (
            <>
              <h3>
                {money(d.totalSales)} · {d.totalBills} bills · {d.totalItemsSold} items
              </h3>
              {Object.entries(d.paymentBreakdown).map(([k, v]) => (
                <div className="line capitalize" key={k}>
                  {k}
                  <b>{money(v)}</b>
                </div>
              ))}
            </>
          )}
        </section>
      </div>
      <div className="charts">
        <section className="panel">
          <h2>Top products</h2>
          {!top.data?.length ? (
            <State {...top} empty={top.data ? 'No product sales.' : undefined} />
          ) : (
            top.data.map((p, i) => (
              <div key={i} className="line">
                {p.product_name} · {p.total_units_sold} units<b>{money(p.total_revenue)}</b>
              </div>
            ))
          )}
        </section>
        <section className="panel">
          <h2>Monthly sales · {monthly.data?.year}</h2>
          {!monthly.data?.months.length ? (
            <State {...monthly} empty={monthly.data ? 'No monthly sales.' : undefined} />
          ) : (
            monthly.data.months.map((m) => (
              <div key={m.sale_month} className="line">
                Month {m.sale_month} · {m.total_orders} orders<b>{money(m.total_revenue)}</b>
              </div>
            ))
          )}
        </section>
      </div>
    </>
  )
}

function Profile({ access, user }: { access: string; user: User }) {
  const profile = useResource('business', () =>
    web<Record<string, string | number>>(access, 'user/business'),
  )
  return (
    <>
      <Heading
        title="Business profile"
        sub="Contact the platform administrator to change business details or user permissions."
      />
      <section className="panel">
        <h2>{user.name}</h2>
        <p>
          {user.email} · {user.role}
        </p>
        {profile.data ? (
          Object.entries(profile.data).map(([k, v]) => (
            <div className="line capitalize" key={k}>
              {k.replace(/[A-Z]/g, (c) => ' ' + c)}
              <b>{v}</b>
            </div>
          ))
        ) : (
          <State {...profile} />
        )}
      </section>
    </>
  )
}
