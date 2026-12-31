import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Menu,
  LogOut,
  X,
  ChevronRight,
  ChevronLeft,
  LoaderCircle,
  RefreshCw,
  Search,
  UserRound,
  PanelsTopLeft,
  ShieldCheck,
  Store,
  type LucideIcon,
} from 'lucide-react'

export function Brand() {
  return (
    <span className="brand">
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="#2463eb" />
        <path fill="white" fillRule="evenodd" d="M10 7h9a7 7 0 0 1 2.5 13.54L28 29h-6l-6-8h-1v8h-5zm5 5v4h4a2 2 0 0 0 0-4z" />
      </svg>
      RS POS
    </span>
  )
}

type Nav = [string, LucideIcon]
import { isWeb, web, useResource, type User } from './api'

function Profile({ access }: { access: string }) {
  const result = useResource('profile', () => web<{ user: User }>(access, 'auth/profile'))
  const user = result.data?.user
  if (!user) return <State {...result} />
  return (
    <>
      <h3>{user.name}</h3>
      <p>{user.email}</p>
      <div className="line">
        Role<strong>{user.role.replace('_', ' ')}</strong>
      </div>
      {user.business && (
        <div className="line">
          Business<strong>{user.business.business_name}</strong>
        </div>
      )}
      <div className="line">
        Account status
        <Badge active={user.is_active} />
      </div>
    </>
  )
}

export function Workspace({
  access,
  name,
  admin = false,
  items,
  current,
  go,
  logout,
  children,
  refresh,
}: {
  name: string
  admin?: boolean
  items: Nav[]
  current: string
  go: (page: string) => void
  logout: () => void
  access: string
  children: ReactNode
  refresh: () => void
}) {
  const [open, toggle] = useState(false)
  const [profile, show] = useState(false)
  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
  const role = admin ? 'Super admin' : 'Business workspace'
  return (
    <div className="workspace">
      {open && <button aria-label="Close navigation" className="shade" onClick={() => toggle(false)} />}
      <nav className={'rail ' + (open ? 'open' : '')}>
        <Brand />
        <div className="identity">
          {admin ? <ShieldCheck /> : <Store />}
          <div>
            <strong>{name}</strong>
            <small>{role}</small>
          </div>
        </div>
        <small className="section-label">{admin ? 'Platform' : 'Workspace'}</small>
        {items.map(([label, Icon]) => (
          <button
            key={label}
            aria-current={label === current ? 'page' : undefined}
            onClick={() => {
              go(label)
              toggle(false)
            }}
          >
            <Icon />
            {label}
          </button>
        ))}
        <div className="grow" />

        <button
          onClick={() => {
            toggle(false)
            show(true)
          }}
        >
          <UserRound />
          Account
        </button>
        <button onClick={logout}>
          <LogOut />
          Sign out
        </button>
      </nav>
      <div className="desk">
        <div className="topbar">
          <button className="toggle-nav" aria-label="Open navigation" onClick={() => toggle(true)}>
            <Menu />
          </button>
          <span>{admin ? 'Platform' : 'Workspace'}</span>
          <ChevronRight size={15} />
          <strong>{current}</strong>
          <button className="ml-auto" onClick={refresh} aria-label="Refresh data" title="Refresh data">
            <RefreshCw size={17} />
          </button>
          <button className="avatar" aria-label="Account" onClick={() => show(true)}>
            {initials}
          </button>
        </div>
        <div className="content">{children}</div>
      </div>
      {profile && (
        <Modal title="Account" close={() => show(false)}>
          {isWeb(access) ? (
            <Profile access={access} />
          ) : (
            <>
              <h3>{name}</h3>
              <p>{role}</p>
            </>
          )}
          <button className="btn mt-6" onClick={logout}>
            Sign out
          </button>
        </Modal>
      )}
    </div>
  )
}

export function Modal({
  title,
  close,
  children,
  busy = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      className="sheet"
    >
      <div className="row">
        <h2>{title}</h2>
        <button disabled={busy} onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function State({ error, reload, empty }: { error?: Error; reload?: () => void; empty?: string }) {
  return (
    <div className="feedback" role={error ? 'alert' : 'status'}>
      {error ? (
        <>
          {error.message}{' '}
          <button className="link" onClick={reload}>
            Retry
          </button>
        </>
      ) : (
        empty || (
          <>
            <LoaderCircle className="animate-spin" /> Loading…
          </>
        )
      )}
    </div>
  )
}
export function Stats({ items }: { items: [string, string | number, LucideIcon][] }) {
  return (
    <div className="stats">
      {items.map(([name, value, Icon]) => (
        <div key={name}>
          <span>
            <Icon />
            {name}
          </span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}
export function Heading({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  return (
    <div className="row heading">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {children}
    </div>
  )
}
export function Pager({
  page,
  set,
  meta,
}: {
  page: number
  set: (p: number) => void
  meta: { totalPages: number; total?: number; totalRecords?: number }
}) {
  return (
    <div className="pager">
      <p>{meta.total ?? meta.totalRecords} results</p>
      <button
        className="btn"
        disabled={page <= 1}
        onClick={() => set(page - 1)}
        aria-label="Previous page"
      >
        <ChevronLeft />
      </button>
      {page} / {Math.max(1, meta.totalPages)}
      <button
        className="btn"
        disabled={page >= meta.totalPages}
        onClick={() => set(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight />
      </button>
    </div>
  )
}
export function Find({
  value,
  change,
  placeholder,
}: {
  value: string
  change: (s: string) => void
  placeholder: string
}) {
  return (
    <form
      className="find"
      onSubmit={(e) => {
        e.preventDefault()
        change(String(new FormData(e.currentTarget).get('q')).trim())
      }}
    >
      <button aria-label="Search">
        <Search size={17} />
      </button>
      <input
        aria-label={placeholder}
        type="search"
        name="q"
        defaultValue={value}
        placeholder={placeholder}
        onChange={(e) => {
          if (!e.target.value) change('')
        }}
      />
    </form>
  )
}
export function Table({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
export function Badge({ active, children }: { active: boolean; children?: ReactNode }) {
  return (
    <span className={'badge ' + (active ? 'positive' : '')}>
      {children || (active ? 'Active' : 'Inactive')}
    </span>
  )
}
export const date = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
export function Bars({ points }: { points: [string, number][] }) {
  const max = Math.max(1, ...points.map((p) => p[1]))
  const step = Math.max(1, Math.ceil(max / 4))
  return (
    <div className="chart">
      {[4, 3, 2, 1, 0].map((i) => (
        <div className="axis" key={i}>
          <span>{Intl.NumberFormat('en', { notation: 'compact' }).format(i * step)}</span>
        </div>
      ))}
      <div className="bars">
        {points.map(([label, n], i) => (
          <div key={label} tabIndex={0} aria-label={label + ': ' + n}>
            <i style={{ height: (n / (4 * step)) * 100 + '%' }} />
            <b>
              {label} · {n.toLocaleString()}
            </b>
            {i % Math.ceil(points.length / 6) === 0 && <small>{label}</small>}
          </div>
        ))}
      </div>
    </div>
  )
}
