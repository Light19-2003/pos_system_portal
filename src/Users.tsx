import { useState } from 'react'
import { type Business, web, useResource } from './api'
import { Badge, Find, Pager, State, Table } from './Workspace'
import { Field } from './Account'

type Member = {
  id: number
  name: string
  email: string
  role: string
  is_active: boolean
  business_name?: string
}
type Members = {
  web_users: Member[]
  pos_users?: Member[]
  pagination?: { total: number; totalPages: number }
}
export function UserList({ access, business }: { access: string; business?: Business }) {
  const [page, set] = useState(1)
  const [search, find] = useState('')
  const [role, filter] = useState('')
  const [adding, add] = useState(false)
  const [busy, pending] = useState(false)
  const [error, fail] = useState('')
  const [notice, note] = useState('')
  const prefix = 'admin/businesses/' + business?.business_id
  const path = business
    ? prefix + '/users'
    : 'admin/web-users?' + new URLSearchParams({ page: String(page), limit: '20', search, role })
  const list = useResource(path, () => web<Members>(access, path))
  async function change(action: () => Promise<unknown>, message: string) {
    if (busy) return
    pending(true)
    fail('')
    note('')
    try {
      await action()
      add(false)
      note(message)
      list.reload()
    } catch (err) {
      fail((err as Error).message)
    } finally {
      pending(false)
    }
  }
  return (
    <section className="panel flush mt-5">
      <div className="row pad">
        {business ? (
          <>
            <h3>Business accounts</h3>
            <button className="link" disabled={busy || !business.is_active} onClick={() => add(!adding)}>
              {adding ? 'Cancel' : '+ Web account'}
            </button>
          </>
        ) : (
          <>
            <Find
              placeholder="Search web accounts"
              value={search}
              change={(s) => {
                find(s)
                set(1)
              }}
            />
            <select
              aria-label="Filter by role"
              value={role}
              onChange={(e) => {
                filter(e.target.value)
                set(1)
              }}
            >
              <option value="">All roles</option>
              <option value="user">Business user</option>
              <option value="admin">Admin</option>
              <option value="super_admin">Super admin</option>
            </select>
            <button
              className="btn solid"
              disabled={busy}
              onClick={() => {
                add(!adding)
                fail('')
                note('')
              }}
            >
              {adding ? 'Cancel' : '+ Add administrator'}
            </button>
          </>
        )}
      </div>
      {adding && (
        <form
          className="pad"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const fields = {
              name: String(data.get('name')).trim(),
              email: String(data.get('email')).trim(),
              password: data.get('password'),
              role: business ? 'user' : String(data.get('role')),
            }
            if (
              !business &&
              !confirm(
                'Grant ' +
                  fields.role.replace('_', ' ') +
                  ' access across all businesses to ' +
                  fields.email +
                  '?',
              )
            )
              return
            change(
              () => web(access, business ? prefix + '/web-users' : 'admin/admins', 'POST', fields),
              business ? 'Web account created.' : 'Administrator created.',
            )
          }}
        >
          <fieldset disabled={busy}>
            {!business && (
              <>
                <h2>New platform administrator</h2>
                <label>
                  Platform role
                  <select name="role" className="control">
                    <option value="admin">Admin</option>
                    <option value="super_admin">Super admin</option>
                  </select>
                </label>
              </>
            )}
            <Field label="Full name" name="name" placeholder="Account holder" autoComplete="name" />
            <Field label="Email" name="email" placeholder="owner@company.com" autoComplete="email" />
            <Field
              label="Password"
              name="password"
              placeholder="At least 8 characters"
              autoComplete="new-password"
            />
            <button className="btn solid">
              {busy ? 'Creating…' : business ? 'Create web account' : 'Create administrator'}
            </button>
          </fieldset>
        </form>
      )}
      {error && (
        <p role="alert" className="pad">
          {error}
        </p>
      )}
      {notice && <p className="success">{notice}</p>}
      {!list.data ? (
        <State {...list} />
      ) : (
        <>
          <Table headers={['Account', business ? 'Access' : 'Business', 'Status', '']}>
            {list.data.pos_users?.map((u) => (
              <tr key={'pos' + u.id}>
                <td>
                  {u.name}
                  <small>{u.email}</small>
                </td>
                <td>POS · {u.role}</td>
                <td>
                  <Badge active={u.is_active} />
                </td>
                <td />
              </tr>
            ))}
            {list.data.web_users.map((u) => (
              <tr key={u.id}>
                <td>
                  {u.name}
                  <small>{u.email}</small>
                </td>
                <td>
                  {business ? (
                    'Web · ' + u.role
                  ) : (
                    <>
                      {u.business_name || 'Platform'}
                      <small>{u.role.replace('_', ' ')}</small>
                    </>
                  )}
                </td>
                <td>
                  <Badge active={u.is_active} />
                </td>
                <td>
                  {u.role === 'user' && (
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() => {
                        if (!u.is_active || confirm('Disable web access for ' + u.name + '?'))
                          change(
                            () =>
                              web(access, 'admin/web-users/' + u.id + '/status', 'PATCH', {
                                is_active: !u.is_active,
                              }),
                            'Web access updated.',
                          )
                      }}
                    >
                      {u.is_active ? 'Disable' : 'Enable'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
          {!list.data.web_users.length && !list.data.pos_users?.length && (
            <State empty="No accounts found." />
          )}
          {list.data.pagination && <Pager page={page} set={set} meta={list.data.pagination} />}
        </>
      )}
    </section>
  )
}
