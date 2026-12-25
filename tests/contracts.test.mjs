import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {portal} from '../portal.mjs'
import {api} from '../src/api.ts'

// Inspect outbound requests without sending test data or simulating successful API responses.
const password=randomUUID()
process.env.PORTAL_ACCESS_PASSWORD=password
process.env.PORTAL_ACCESS_USERNAME='admin'
process.env.PORTAL_ADMIN_KEY=randomUUID()
const proxy=portal()
const server=createServer((req,res)=>proxy(req,res,()=>res.writeHead(404).end()))
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
test.after(()=>server.close())
const root='http://127.0.0.1:'+server.address().port
const login=async username=>fetch(root+'/portal-api/session',{method:'POST',headers:{'X-Portal-Request':'1'},body:JSON.stringify({username,password})})
const access=(await (await login('admin')).json()).data.token
test('username required and signed-out tokens rejected',async()=>{
  assert.equal((await login('other')).status,401)
  const session=(await (await login('admin')).json()).data.token
  const headers={'X-Portal-Request':'1',authorization:'Bearer '+session}
  assert.equal((await fetch(root+'/portal-api/session',{method:'DELETE',headers})).status,200)
  assert.equal((await fetch(root+'/portal-api/business',{headers})).status,401)
})
const details={business_name:'Contract check',country_code:'IN',currency_code:'INR',language_code:'en'}
const owner={name:'Contract check',email:'test@example.invalid',password:randomUUID()}
const cases=[
  ['POST','business/register',()=>api.register(details),details],
  ['POST','business/42/owner',()=>api.owner(access,42,owner),{...owner,role:'owner'}],
  ['GET','business?page=1&limit=20&search=',()=>api.list(access,1,'','')],
  ['GET','business?page=2&limit=20&search=A%26B&is_active=false',()=>api.list(access,2,'A&B','false')],
  ['GET','business?page=1&limit=20&search=&is_active=true',()=>api.list(access,1,'','true')],
  ['GET','business/42',()=>api.get(access,42)],
  ['PUT','business/42',()=>api.edit(access,42,details),details],
  ...[false,true].map(is_active=>['PATCH','business/42/status',()=>api.status(access,42,is_active),{is_active}])
]
for(const [method,path,run,body] of cases){
  test(method+' '+path+' '+(body?.is_active??''),async t=>{
    const localFetch=globalThis.fetch
    let outbound
    t.mock.method(globalThis,'fetch',(url,options)=>{
      if(url.startsWith('/portal-api/'))return localFetch(root+url,options)
      outbound={url,...options}
      throw Error('Stopped before network')
    })
    await assert.rejects(run,/Could not confirm/)
    assert.equal(outbound.url,'https://services.rs-apps.online/pos_system/api/'+path)
    assert.equal(outbound.method,method)
    assert.equal(outbound.headers['x-portal-admin-key'],path==='business/register'?undefined:process.env.PORTAL_ADMIN_KEY)
    assert.equal(outbound.headers.Authorization,undefined)
    assert.deepEqual(outbound.body && JSON.parse(outbound.body.toString()),body)
  })
}

test('registration authorizes only one initial owner for the returned business',async t=>{
  const localFetch=globalThis.fetch
  const calls=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push(options)
    return Response.json({success:true,data:{business_id:42,company_code:'TEST'}})
  })
  const post=(path,cookie='')=>localFetch(root+'/portal-api/business/'+path,{
    method:'POST',headers:{'X-Portal-Request':'1',cookie},body:JSON.stringify({...owner,role:'admin'})
  })
  const registration=await post('register')
  const cookie=registration.headers.get('set-cookie').split(';')[0]
  assert.equal((await post('43/owner',cookie)).status,401)
  assert.equal((await post('42/owner')).status,401)
  const results=await Promise.all([post('42/owner',cookie),post('42/owner',cookie)])
  assert.deepEqual(results.map(r=>r.status).sort(),[200,401])
  assert.equal(calls.length,2)
  assert.equal(JSON.parse(calls[1].body).role,'owner')
  assert.equal((await post('42/owner',cookie)).status,401)
})

test('a rejected server key does not consume initial owner setup',async t=>{
  const localFetch=globalThis.fetch
  let attempts=0
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.endsWith('/register'))return Response.json({success:true,data:{business_id:77}})
    if(++attempts===1)return new Response('Unauthorized',{status:401})
    return Response.json({success:true,data:{}})
  })
  const post=(path,cookie='')=>localFetch(root+'/portal-api/business/'+path,{
    method:'POST',headers:{'x-portal-request':'1',cookie},body:JSON.stringify(owner)
  })
  const registration=await post('register')
  const cookie=registration.headers.get('set-cookie').split(';')[0]
  assert.equal((await post('77/owner',cookie)).status,502)
  assert.equal((await post('77/owner',cookie)).status,200)
  assert.equal((await post('77/owner',cookie)).status,401)
  assert.equal(attempts,2)
})

