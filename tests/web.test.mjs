import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { portal } from '../portal.mjs'
import { api, web } from '../src/api.ts'

const proxy = portal()
const server = createServer((req, res) => proxy(req, res, () => res.writeHead(404).end()))
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
test.after(() => server.close())
const root = 'http://127.0.0.1:' + server.address().port

test('web routes pass only the web bearer token and preserve request bodies', async (t) => {
  const send = globalThis.fetch
  let calls = 0
  let last
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path.startsWith('/portal-api/')) return send(root + path, options)
    calls++
    last = { path, options }
    throw Error('Stop before live requests')
  })
  const access = 'web:session-token'
  await assert.rejects(web('', 'user/orders'), /sign in/i)
  await assert.rejects(web(access, 'user/business/2'), /unknown/i)
  assert.equal(calls, 0)
  const order = {items:[{productId:1,quantity:2}],paymentMethod:'CASH',discountAmount:0,customerId:null}
  await assert.rejects(api.createOrder('',order),/sign in/i)
  assert.equal(calls,0)
  await assert.rejects(api.createOrder(access,order),/Could not confirm/)
  assert.equal(last.path,'https://services.rs-apps.online/pos_system/api/web/user/orders')
  assert.equal(last.options.method,'POST')
  assert.equal(last.options.headers.Authorization,'Bearer session-token')
  assert.equal(last.options.headers['x-portal-admin-key'],undefined)
  assert.deepEqual(JSON.parse(last.options.body),order)
  const fields = { name: 'Product', sellingPrice: 32, stockQuantity: 4 }
  const cases = [
    ['GET', 'auth/profile'],
    [
      'POST',
      'admin/admins',
      { name: 'Test', email: 'admin@example.invalid', password: 'test-only', role: 'admin' },
    ],
    ['GET', 'admin/web-users?page=1&limit=20&search=&role=super_admin'],
    ['GET', 'user/products/search?q=Milk'],
    ['GET', 'user/products/4'],
    ['GET', 'user/orders/3'],
    ['GET', 'user/sales-history?page=1'],
    ['GET', 'user/reports/monthly'],
    ['POST', 'user/products', fields],
    ['PUT', 'user/products/4', fields],
    ['DELETE', 'user/products/4'],
    ['GET', 'user/dashboard'],
    ['GET', 'user/business'],
    ['POST', 'user/categories', { name: 'Category' }],
    ['GET', 'admin/dashboard'],
    ['POST', 'admin/businesses/3/web-users', { role: 'user' }],
    ['PATCH', 'admin/web-users/3/status', { is_active: false }],
  ]
  for (const [method, path, body] of cases) {
    await assert.rejects(web(access, path, method, body), /Could not confirm/)
    assert.equal(last.path, 'https://services.rs-apps.online/pos_system/api/web/' + path)
    assert.equal(last.options.method, method)
    assert.equal(last.options.headers.Authorization, 'Bearer session-token')
    assert.equal(last.options.headers['x-portal-admin-key'], undefined)
    assert.equal(last.options.body?.toString(), JSON.stringify(body))
  }
  await assert.rejects(api.status(access, 4, false), /Could not confirm/)
  assert.ok(last.path.endsWith('/web/admin/businesses/4/status'))
  await assert.rejects(api.signIn('user@example.invalid', 'testing'), /Could not confirm/)
  assert.equal(last.options.headers.Authorization, undefined)
  assert.ok(last.path.endsWith('/web/auth/login'))
})

test('product conflicts explain duplicate barcodes even when the host returns HTML',async t=>{
  const send=globalThis.fetch
  t.mock.method(globalThis,'fetch',async(path,options)=>{
    if(path.startsWith('/portal-api/'))return send(root+path,options)
    return new Response('Conflict',{status:409,headers:{'content-type':'text/html'}})
  })
  for(const [path,method] of [['user/products','POST'],['user/products/4','PUT']]){
    await assert.rejects(web('web:test',path,method,{barcode:'12345678'}),err=>
      err.status===409 && err.message.includes('barcode'))
  }
})
