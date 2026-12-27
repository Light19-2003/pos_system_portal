import { useEffect, useState } from 'react'

export type Details = {
  business_name: string
  country_code: string
  currency_code: string
  language_code: string
}
export type Registration = Details & { business_id: number; company_code: string }
export type Business = Registration & {
  is_active: boolean
  users_count: number
  created_at: string
  updated_at: string
  currency_symbol: string
}
export type Listing = { businesses: Business[]; pagination: { total: number; totalPages: number } }
export type Option = { name: string; code: string; symbol?: string }
export type Owner = { name: string; email: string; password: string }

export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}
async function request<T>(path: string, access = '', method = 'GET', body?: unknown): Promise<T> {
  const headers = new Headers({ 'X-Portal-Request': '1' })
  if (access) headers.set('Authorization', 'Bearer ' + access.replace(/^web:/, ''))
  if (body) headers.set('Content-Type', 'application/json')
  try {
    const response = await fetch('/portal-api/' + path, {
      headers,
      method,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25000),
    })
    if (!response.headers.get('content-type')?.includes('application/json')) {
      throw new ApiError(
        'Portal API unavailable (HTTP ' + response.status + '). Check the server deployment.',
        response.status,
      )
    }
    const result = await response.json()
    if (response.status === 401 && access && typeof window !== 'undefined')
      window.dispatchEvent(new CustomEvent('expired', { detail: access }))
    if (!response.ok || !result.success || (!result.data && method !== 'DELETE'))
      throw new ApiError(
        result.message || 'The POS service returned an invalid response.',
        response.status,
      )
    return result.data
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new Error('Portal unavailable. Check your connection and verify any changes before retrying.')
  }
}

export type User = {
  is_active: boolean
  id: number
  name: string
  email: string
  role: string
  business_id: number | null
  business?: Business
}
export const isWeb = (access: string) => access.startsWith('web:')
const businessPath = (access: string) => (isWeb(access) ? 'web/admin/businesses' : 'business')
export function web<T>(access: string, path: string, method = 'GET', body?: unknown) {
  return request<T>('web/' + path, access, method, body)
}
export const api = {
  createOrder: (access: string, body: {
    items: { productId: number; quantity: number }[]
    paymentMethod: 'CASH' | 'CARD' | 'UPI'
    discountAmount: number
    customerId: number | null
  }) => web<{order:{id:number;bill_number:string;total_amount:number}}>(access,'user/orders','POST',body),
  signIn: (email: string, password: string) =>
    web<{ user: User; token: string }>('', 'auth/login', 'POST', { email, password }),
  signup: (fields: Owner & { company_code: string }) => web('', 'auth/register', 'POST', fields),
  login: (username: string, password: string) =>
    request<{ token: string }>('session', '', 'POST', { username, password }),
  logout: (token: string) => request('session', token, 'DELETE'),
  countries: () => request<Option[]>('public/countries'),
  currencies: (country: string) =>
    request<{ defaultCurrency: string; currencies: Option[] }>(
      'public/countries/' + encodeURIComponent(country) + '/currencies',
    ),
  register: async (details: Details, access: string) => {
    const data = await request<Registration>(
      isWeb(access) ? businessPath(access) : 'business/register',
      access,
      'POST',
      details,
    )
    if (!data.business_id || !data.company_code)
      throw new Error('Missing registration identifiers. Check the dashboard before retrying.')
    return data
  },
  owner: (access: string, id: number, owner: Owner) =>
    request(businessPath(access) + '/' + id + '/owner', access, 'POST', { ...owner, role: 'owner' }),
  list: (access: string, page: number, search: string, status: string) => {
    const query = new URLSearchParams({ page: String(page), limit: '20', search })
    // The backend interprets an empty is_active as false.
    if (status) query.set('is_active', status)
    return request<Listing>(businessPath(access) + '?' + query, access)
  },
  get: (access: string, id: number) =>
    request<{ business: Business }>(businessPath(access) + '/' + id, access),
  edit: (access: string, id: number, details: Details) =>
    request(businessPath(access) + '/' + id, access, 'PUT', details),
  status: (access: string, id: number, is_active: boolean) =>
    request(businessPath(access) + '/' + id + '/status', access, 'PATCH', { is_active }),
}

export function useResource<T>(key: string, load: () => Promise<T>) {
  const [version, retry] = useState(0)
  const tag = key + ':' + version
  const [state, set] = useState<{ tag: string; data?: T; error?: Error }>()
  useEffect(() => {
    if (!key) return
    let current = true
    load().then(
      (data) => current && set({ tag, data }),
      (error) => current && set({ tag, error }),
    )
    return () => {
      current = false
    }
  }, [tag])
  return {
    data: state?.tag === tag ? state.data : undefined,
    error: state?.tag === tag ? state.error : undefined,
    reload: () => retry((n) => n + 1),
  }
}

