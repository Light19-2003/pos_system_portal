import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {portal} from '../portal.mjs'

process.env.PORTAL_ACCESS_PASSWORD=randomBytes(24).toString('hex')
process.env.PORTAL_ACCESS_USERNAME='admin'
const middleware=portal({local:true})
const server=createServer((req,res)=>middleware(req,res,()=>res.writeHead(404).end()))
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
test.after(()=>server.close())
const url='http://127.0.0.1:'+server.address().port+'/portal-api/'
const headers={'X-Portal-Request':'1'}
test('registration requires admin access',async()=>{
  for(const path of ['business/register','web/admin/businesses'])assert.equal((await fetch(url+path,{method:'POST',headers,body:'{}'})).status,401)
})
test('block unauthenticated management and owner requests',async()=>{
  for(const [method,path] of [['GET',''],['GET','/1'],['POST','/1/owner'],['PUT','/1'],['PATCH','/1/status']]){
    const r=await fetch(url+'business'+path,{method,headers})
    assert.ok([401,503].includes(r.status))
  }
})
test('reject foreign origins and non-collection routes',async()=>{
  assert.equal((await fetch(url+'business',{headers:{...headers,'sec-fetch-site':'cross-site'}})).status,403)
  assert.equal((await fetch(url+'business/1',{method:'DELETE',headers})).status,404)
})
if(process.env.LIVE_CHECK){
  const session=await fetch(url+'session',{method:'POST',headers,body:JSON.stringify({username:'admin',password:process.env.PORTAL_ACCESS_PASSWORD})})
  const token=(await session.json()).data.token
  const get=async(path,admin=false)=>{
    const response=await fetch(url+path,{headers:admin?{...headers,Authorization:'Bearer '+token}:headers})
    const json=await response.json()
    assert.ok(response.ok,json.message)
    return json.data
  }
  test('live countries and per-country currency defaults',async()=>{
    const countries=await get('public/countries')
    for(const code of ['IN','US']){
      assert.ok(countries.some(c=>c.code===code))
      const data=await get('public/countries/'+code+'/currencies')
      assert.equal(data.countryCode,code)
      assert.ok(data.currencies.some(c=>c.code===data.defaultCurrency))
    }
  })
  test('reject empty registration',async()=>{
    const r=await fetch(url+'business/register',{method:'POST',headers:{...headers,Authorization:'Bearer '+token},body:'{}'})
    assert.equal(r.status,400)
  })
  test('live list, pagination, status, search and details',async()=>{
    const list=await get('business?page=1&limit=20&search=',true)
    assert.ok(Array.isArray(list.businesses))
    assert.ok(list.pagination.totalPages>=1)
    const b=list.businesses[0]
    if(!b)return
    const match=await get('business?page=1&limit=20&search='+encodeURIComponent(b.company_code)+'&is_active='+b.is_active,true)
    assert.ok(match.businesses.some(row=>row.business_id===b.business_id))
    const detail=await get('business/'+b.business_id,true)
    assert.equal(detail.business.business_id,b.business_id)
    if(list.pagination.totalPages>1)assert.equal((await get('business?page=2&limit=20&search=',true)).pagination.page,2)
  })
}
