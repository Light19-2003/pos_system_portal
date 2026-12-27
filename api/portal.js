import { portal } from '../portal.mjs'

const handle = portal()

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost')
  // Vercel can preserve the original path or pass the rewrite parameter.
  const original = url.pathname.startsWith('/portal-api/')
  const route = original ? url.pathname.slice('/portal-api/'.length)
    : url.searchParams.get('route') ?? req.query?.route
  if (typeof route !== 'string' || !/^[a-zA-Z0-9/-]+$/.test(route)) {
    res.writeHead(404).end()
    return
  }
  url.searchParams.delete('route')
  req.url = '/portal-api/' + route + url.search
  return handle(req, res, () => res.writeHead(404).end())
}
