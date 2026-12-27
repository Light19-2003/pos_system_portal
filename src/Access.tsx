import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, ShieldCheck, Store } from 'lucide-react'
import { api, isWeb, type User } from './api'
import { Brand } from './Workspace'
import { Storefront } from './Storefront'
import { Dashboard } from './Dashboard'
import { Owner } from './Owner'

type Login = { token: string; name: string; user?: User }
export function Access({ admin, id }: { admin: boolean; id?: number }) {
  const [session, set] = useState<Login>()
  const [signup, create] = useState(false)
  const [visible, show] = useState(false)
  const [busy, pending] = useState(false)
  const [error, fail] = useState('')
  const [message, note] = useState('')
  useEffect(() => {
    function expired(e: Event) {
      if (session && (e as CustomEvent).detail === session.token) {
        set(undefined)
        fail('Your session has expired. Sign in again.')
      }
    }
    window.addEventListener('expired', expired)
    return () => window.removeEventListener('expired', expired)
  }, [session])
  function logout() {
    if (session && !isWeb(session.token))
      void api.logout(session.token).catch(() => fail('Signed out locally.'))
    set(undefined)
    show(false)
    note('')
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const form = e.currentTarget
    const data = new FormData(form)
    const email = String(data.get('email')).trim()
    const password = String(data.get('password'))
    fail('')
    note('')
    pending(true)
    try {
      if (signup) {
        await api.signup({
          email,
          password,
          name: String(data.get('name')).trim(),
          company_code: String(data.get('code')).trim(),
        })
        form.reset()
        create(false)
        show(false)
        note('Web account created. Sign in with your email.')
      } else if (admin && !email.includes('@')) {
        set({ ...(await api.login(email, password)), name: email })
      } else {
        const { user, token } = await api.signIn(email, password)
        const privileged = ['admin', 'super_admin'].includes(user.role)
        if (
          admin !== privileged ||
          (!admin &&
            (!user.business_id || !user.business || user.business.business_id !== user.business_id))
        )
          throw Error(
            admin
              ? 'A platform administrator account is required.'
              : 'Use a web account linked to an active business.',
          )
        set({ name: user.name, token: 'web:' + token, user })
      }
    } catch (err) {
      fail((err as Error).message)
    } finally {
      pending(false)
    }
  }
  if (session)
    return admin ? (
      <Dashboard access={session.token} name={session.name} initialId={id} logout={logout} />
    ) : (
      <Owner access={session.token} user={session.user!} logout={logout} />
    )
  return (
    <div className="shell">
      <aside>
        <Brand />
        <div className="pitch">
          <h2>
            {admin ? 'Every business,' : 'Your business,'}
            <br />
            <span>in one place.</span>
          </h2>
          <p>
            {admin
              ? 'Manage registrations, owner accounts and platform access.'
              : 'Track sales, review orders and keep stock up to date.'}
          </p>
        </div>
        <div className="scene">
          <Storefront />
        </div>
      </aside>
      <main>
        <form className="signin" onSubmit={submit}>
          <div className="eyebrow">
            {admin ? <ShieldCheck /> : <Store />}
            {admin ? 'Platform administration' : 'Business portal'}
          </div>
          <h1>{signup ? 'Create web account' : admin ? 'Admin sign in' : 'Welcome back'}</h1>
          <p>
            {admin
              ? 'Use your web admin email or dashboard username.'
              : signup
                ? 'Use the company code provided by your administrator.'
                : 'Sign in with your business web account.'}
          </p>
          <fieldset disabled={busy}>
            {signup && (
              <>
                <label>
                  Company code
                  <input className="control" name="code" required minLength={3} maxLength={30} />
                </label>
                <label>
                  Full name
                  <input className="control" name="name" required maxLength={100} pattern=".*\S.*" />
                </label>
              </>
            )}
            <label>
              {admin ? 'Email or username' : 'Email address'}
              <input
                className="control"
                type={admin ? 'text' : 'email'}
                name="email"
                autoComplete="username"
                placeholder={admin ? 'Admin email or username' : 'you@company.com'}
                required
              />
            </label>
            <label>
              Password
              <div className="relative">
                <input
                  className="control pr-11"
                  type={visible ? 'text' : 'password'}
                  name="password"
                  placeholder="Enter your password"
                  minLength={signup ? 8 : 1}
                  autoComplete={signup ? 'new-password' : 'current-password'}
                  required
                />
                <button
                  type="button"
                  className="absolute right-3 top-3.5"
                  aria-label={visible ? 'Hide password' : 'Show password'}
                  onClick={() => show(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
          </fieldset>
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
            <ArrowRight size={17} />
          </button>
          {!admin && (
            <button
              type="button"
              className="link mt-5"
              disabled={busy}
              onClick={() => {
                create(!signup)
                fail('')
                note('')
              }}
            >
              {signup ? 'Back to sign in' : 'Create a web account with a company code'}
            </button>
          )}
        </form>
        <footer>
          <details><summary>Terms of Service</summary>Only register businesses you are authorized to manage.</details> · <details><summary>Privacy Policy</summary>Account and business details are sent to the POS service for registration and account management.</details> ·{' '}
          <a href={admin ? '/owner' : '/admin'}>{admin ? 'Business portal' : 'Admin portal'}</a>
        </footer>
      </main>
    </div>
  )
}

