import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import handler from '../api/portal.js'

test('Vercel forwards public reads and parsed JSON only to allowed POS routes',async t=>{
  const send=globalThis.fetch
  const requests=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    requests.push({url,body:options.body})
    return Response.json({success:true,data:[]})
  })
  const server=createServer((req,res)=>{
    if(req.method==='POST')req.body={business_name:'Example'}
    return handler(req,res)
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port
  const headers={'X-Portal-Request':'1'}
  for(const path of ['/portal-api/public/countries','/api/portal?route=public%2Fcountries']){
    assert.equal((await send(base+path,{headers})).status,200)
    assert.equal(requests.at(-1).url,'https://services.rs-apps.online/pos_system/api/public/countries')
  }
  const post=await send(base+'/api/portal?route=web/auth/register',{headers,method:'POST'})
  assert.equal(post.status,200)
  assert.deepEqual(JSON.parse(requests.at(-1).body),{business_name:'Example'})
  assert.equal((await send(base+'/admin',{headers})).status,404)
  assert.equal((await send(base+'/api/portal?route=unlisted',{headers})).status,404)
  assert.equal(requests.length,3)
})

test('hyphenated portal routes reach authentication on Vercel', async t => {
  const server = createServer(handler)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const headers = {'X-Portal-Request':'1'}
  for (const [method, route] of [
    ['GET','web/admin/web-users'],
    ['PATCH','web/admin/web-users/1/status'],
    ['POST','web/admin/businesses/1/web-users'],
    ['GET','web/user/sales-history'],
    ['GET','web/user/reports/daily-sales'],
    ['GET','web/user/reports/top-products'],
  ]) {
    for (const path of ['/portal-api/'+route, '/api/portal?route='+encodeURIComponent(route)]) {
      const response = await fetch(base+path,{method,headers})
      assert.equal(response.status,401,path)
      assert.equal((await response.json()).message,'Please sign in.')
    }
  }
  assert.equal((await fetch(base+'/portal-api/web/admin/unknown-route',{headers})).status,404)
})
