import { useState, type FormEvent } from 'react'
import {
  Building2,
  LayoutDashboard,
  ChartColumn,
  Users,
  Plus,
  ArrowRight,
  ChevronRight,
} from 'lucide-react'
import { api, isWeb, useResource, web, type Business, type Registration } from './api'
import { CompanyCode, OwnerForm, Field } from './Account'
import { useLocationFields } from './Picker'
import { Workspace, State, Heading, Pager, Table, Badge, Find, Modal, date } from './Workspace'
import { AdminOverview } from './AdminOverview'
import { UserList } from './Users'

type Props = { initialId?: number; access: string; name: string; logout: () => void }
export function Dashboard({ initialId, access, name, logout }: Props) {
  const [page, change] = useState(initialId ? 'Businesses' : 'Overview')
  const [revision, refresh] = useState(0)
  const [id, select] = useState(initialId)
  const [filter, status] = useState('')
  const [notice, notify] = useState('')
  const [add, register] = useState(false)
  function go(next: string, active = '') {
    change(next)
    status(active)
    select(undefined)
    notify('')
  }
  const overview = page === 'Overview'
  return (
    <Workspace
      access={access}
      admin
      name={name}
      current={page}
      go={go}
      logout={logout}
      refresh={() => refresh((n) => n + 1)}
      items={
        isWeb(access)
          ? [
              ['Overview', LayoutDashboard],
              ['Businesses', Building2],
              ['Web users', Users],
              ['Analytics', ChartColumn],
            ]
          : [
              ['Overview', LayoutDashboard],
              ['Businesses', Building2],
              ['Analytics', ChartColumn],
            ]
      }
    >
      <Heading
        title={overview ? 'Platform overview' : page}
        sub={
          overview
            ? 'Track registrations and business access across Tillora.'
            : page === 'Analytics'
              ? 'Registration trends by UTC date.'
              : page === 'Businesses'
                ? 'Manage business details, access and owner accounts.'
                : 'Review web accounts and control portal access.'
        }
      >
        <button className="btn solid" onClick={() => register(true)}>
          <Plus />
          Register business
        </button>
      </Heading>
      {notice && (
        <p className="success" role="status">
          {notice}
        </p>
      )}
      {(overview || page === 'Analytics') && (
        <AdminOverview
          expanded={!overview}
          key={revision}
          access={access}
          filter={(s) => go('Businesses', s)}
        />
      )}
      {page === 'Web users' ? (
        <UserList key={revision} access={access} />
      ) : (
        page !== 'Analytics' && (
          <Directory
            key={page + filter}
            access={access}
            revision={revision}
            overview={overview}
            select={select}
            initial={filter}
            all={() => go('Businesses')}
          />
        )
      )}
      {id && (
        <Modal title="Business details" close={() => select(undefined)}>
          <DetailsView
            key={id}
            id={id}
            access={access}
            back={() => select(undefined)}
            refresh={(msg) => {
              notify(msg)
              refresh((n) => n + 1)
            }}
          />
        </Modal>
      )}
      {add && (
        <RegistrationDialog
          access={access}
          close={() => register(false)}
          refresh={() => refresh((n) => n + 1)}
        />
      )}
    </Workspace>
  )
}

function Directory({
  access,
  revision,
  overview,
  select,
  initial,
  all,
}: {
  access: string
  revision: number
  overview: boolean
  select: (n: number) => void
  initial: string
  all: () => void
}) {
  const [page, set] = useState(1)
  const [search, find] = useState('')
  const [status, filter] = useState(initial)
  const list = useResource(JSON.stringify([revision, page, search, status]), () =>
    api.list(access, page, search, status),
  )
  const rows = list.data?.businesses.slice(0, overview ? 5 : 20)
  return (
    <section className="panel flush">
      <div className="row pad">
        {overview ? (
          <>
            <h2>Recent registrations</h2>
            <button className="link" onClick={all}>
              View all <ArrowRight />
            </button>
          </>
        ) : (
          <>
            <Find
              value={search}
              change={(s) => {
                find(s)
                set(1)
              }}
              placeholder="Search business or company code"
            />
            <select
              aria-label="Business status"
              value={status}
              onChange={(e) => {
                filter(e.target.value)
                set(1)
              }}
            >
              <option value="">All statuses</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </>
        )}
      </div>
      {!rows ? (
        <State {...list} />
      ) : !rows.length ? (
        <State empty="No matching businesses." />
      ) : (
        <Table
          headers={['Business', 'ID', 'Country', 'Currency', 'Language', 'Registered', 'Status', '']}
        >
          {rows.map((b) => (
            <tr key={b.business_id} className="clickable" onClick={() => select(b.business_id)}>
              <td>
                <button className="entity">
                  <span>{b.business_name.slice(0, 1).toUpperCase()}</span>
                  <div>
                    {b.business_name}
                    <small>{b.company_code}</small>
                  </div>
                </button>
              </td>
              <td>#{b.business_id}</td>
              <td>{b.country_code}</td>
              <td>{b.currency_code}</td>
              <td>{b.language_code}</td>
              <td>{date(b.created_at)}</td>
              <td>
                <Badge active={b.is_active} />
              </td>
              <td>
                <ChevronRight size={16} />
              </td>
            </tr>
          ))}
        </Table>
      )}
      {!overview && list.data && <Pager page={page} set={set} meta={list.data.pagination} />}
    </section>
  )
}

function RegistrationDialog({
  access,
  close,
  refresh,
}: {
  access: string
  close: () => void
  refresh: () => void
}) {
  const geo = useLocationFields()
  const [busy, pending] = useState(false)
  const [error, fail] = useState('')
  const [business, save] = useState<Registration>()
  const [done, complete] = useState(false)
  return (
    <Modal busy={busy} title={business ? 'Business registered' : 'Register business'} close={close}>
      {!business ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!geo.ready || busy) return
            pending(true)
            fail('')
            try {
              save(
                await api.register(
                  {
                    business_name: String(new FormData(e.currentTarget).get('company')).trim(),
                    country_code: geo.country_code,
                    currency_code: geo.currency_code,
                    language_code: 'en',
                  },
                  access,
                ),
              )
              refresh()
            } catch (err) {
              fail((err as Error).message)
            } finally {
              pending(false)
            }
          }}
        >
          <fieldset disabled={busy}>
            <Field
              name="company"
              label="Business name"
              placeholder="e.g. Metro Supermarket"
              autoComplete="organization"
            />
            {geo.fields}
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <button disabled={!geo.ready || busy} className="primary">
            {busy ? 'Registering…' : 'Register and continue'}
          </button>
        </form>
      ) : (
        <>
          <CompanyCode business={business} />
          {done ? (
            <p role="status" className="success">
              POS owner created. {isWeb(access) && 'Create separate web access in Business details.'}
            </p>
          ) : (
            <OwnerForm
              business={business}
              access={access}
              onDone={() => {
                complete(true)
                refresh()
              }}
            />
          )}
          <button className="link" onClick={close}>
            {done ? 'Done' : 'Set up owner later'}
          </button>
        </>
      )}
    </Modal>
  )
}

type ViewProps = { id: number; access: string; back: () => void; refresh: (message: string) => void }
function DetailsView({ id, access, back, refresh }: ViewProps) {
  const detail = useResource(String(id), () => api.get(access, id))
  const [mode, setMode] = useState<'view' | 'edit' | 'owner'>('view')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const b = detail.data?.business
  function done(message: string) {
    setMode('view')
    setError('')
    detail.reload()
    refresh(message)
  }
  async function change(run: () => Promise<unknown>, message: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await run()
      done(message)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="details">
      <button
        disabled={busy}
        className="mb-5"
        onClick={() => {
          setError('')
          if (mode === 'view') back()
          else setMode('view')
        }}
      >
        ← {mode === 'view' ? 'Close details' : 'Cancel'}
      </button>
      {detail.error ? (
        <p role="alert">
          {detail.error.message} <button onClick={detail.reload}>Retry</button>
        </p>
      ) : !b ? (
        <p role="status">Loading details…</p>
      ) : (
        <>
          <h1>{b.business_name}</h1>
          <CompanyCode business={b} />
          <div className="line">
            Subscription access <Badge active={b.is_active}>{b.is_active ? 'Enabled' : 'Stopped'}</Badge>
          </div>
          {mode === 'owner' ? (
            <OwnerForm business={b} access={access} onDone={() => done('Owner account created.')} />
          ) : mode === 'edit' ? (
            <Edit
              business={b}
              busy={busy}
              save={(details) => change(() => api.edit(access, id, details), 'Business updated.')}
            />
          ) : (
            <>
              <dl>
                {Object.entries(b)
                  .filter(([key]) => !['business_name', 'business_id', 'company_code'].includes(key))
                  .map(([key, value]) => (
                    <div key={key} className="flex justify-between gap-3 border-b border-slate-200 py-3">
                      <dt className="capitalize text-slate-500">
                        {key === 'is_active' ? 'Status' : key.replaceAll('_', ' ')}
                      </dt>
                      <dd>
                        {key === 'is_active'
                          ? value
                            ? 'Active'
                            : 'Inactive'
                          : key.endsWith('_at') && value
                            ? new Date(String(value)).toLocaleString()
                            : String(value ?? '—')}
                      </dd>
                    </div>
                  ))}
              </dl>
              {isWeb(access) && <UserList access={access} business={b} />}
              <div className="actions">
                <button disabled={busy} onClick={() => setMode('edit')}>
                  Edit business
                </button>
                {b.is_active && b.users_count === 0 && (
                  <button disabled={busy} onClick={() => setMode('owner')}>
                    Create owner
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() => {
                    if (!b.is_active || window.confirm('Suspend access for ' + b.business_name + '?'))
                      change(
                        () => api.status(access, id, !b.is_active),
                        b.is_active ? 'Business deactivated.' : 'Business activated.',
                      )
                  }}
                >
                  {busy ? 'Updating…' : b.is_active ? 'Suspend' : 'Activate'}
                </button>
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </section>
  )
}

function Edit({
  business: b,
  busy,
  save,
}: {
  business: Business
  busy: boolean
  save: (details: import('./api').Details) => void
}) {
  const geo = useLocationFields(b)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    if (geo.ready)
      save({
        business_name: String(data.get('company')).trim(),
        language_code: String(data.get('language')).trim(),
        country_code: geo.country_code,
        currency_code: geo.currency_code,
      })
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>
          Business name
          <input
            className="control"
            name="company"
            defaultValue={b.business_name}
            maxLength={150}
            required
            pattern=".*\S.*"
          />
        </label>
        {geo.fields}
        <label>
          Language code
          <input
            className="control"
            name="language"
            defaultValue={b.language_code}
            required
            pattern="[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,6})?"
            maxLength={10}
          />
        </label>
        <button className="primary" disabled={!geo.ready || busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </fieldset>
    </form>
  )
}
