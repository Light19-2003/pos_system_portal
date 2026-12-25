import {randomBytes, timingSafeEqual} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {homedir} from 'node:os'

const base = 'https://services.rs-apps.online/pos_system/api'
const routes = [
  ['POST', /^\/session$/, false],
  ['DELETE', /^\/session$/, false],
  ['GET', /^\/public\/countries(?:\/[A-Z]{2}\/currencies)?$/, false],
  ['POST', /^\/business\/register$/, false],
  ['GET', /^\/business(?:\/[1-9]\d*)?$/, true],
  ['PUT', /^\/business\/[1-9]\d*$/, true],
  ['PATCH', /^\/business\/[1-9]\d*\/status$/, true],
  ['POST', /^\/business\/[1-9]\d*\/owner$/, true]
]

export function portal({local=false}={}) {
  const file = '../pos_app/backend/.env'
  const readKey = () => process.env.PORTAL_ADMIN_KEY || (local && existsSync(file) && parseEnv(readFileSync(file,'utf8')).PORTAL_ADMIN_KEY)
  const credentialsFile=homedir()+'/.tillora/admin.env'
  const settings=local && existsSync(credentialsFile) ? parseEnv(readFileSync(credentialsFile,'utf8')) : {}
  const username=process.env.PORTAL_ACCESS_USERNAME || settings.PORTAL_ACCESS_USERNAME || 'admin'
  const password=process.env.PORTAL_ACCESS_PASSWORD || settings.PORTAL_ACCESS_PASSWORD
  const sessions=new Set()
  // Vite can reload the middleware without restarting the Node process.
  const pending = local ? (globalThis[Symbol.for('tillora.pendingOwners')] ??= new Map()) : new Map()
  const lifetime = 30 * 60 * 1000

  return async (req,res,next) => {
    if(!req.url.startsWith('/portal-api/')) return next()
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control','no-store')
    const fail = (status,message) => {
      res.statusCode=status
      res.end(JSON.stringify({success:false,message}))
    }
    try {
      const url = new URL(req.url,'http://localhost')
      const path = url.pathname.slice('/portal-api'.length)
      const route = routes.find(([method,re])=>method===req.method && re.test(path))
      if(!route) return fail(404,'Unknown portal request.')
      if(req.headers['x-portal-request']!=='1' || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))
        return fail(403,'Open this request from the portal.')
      const headers = {Accept:'application/json'}
      let body
      if(req.method!=='GET'){
        const chunks=[]
        let size=0
        // Vercel may have parsed the body before invoking the Node handler.
        const parsed=req.body
        const source=parsed===undefined ? req : [Buffer.from(
          typeof parsed==='string' || Buffer.isBuffer(parsed) ? parsed : JSON.stringify(parsed)
        )]
        for await(const chunk of source){
          size+=chunk.length
          if(size>16384) return fail(413,'Form is too large.')
          chunks.push(chunk)
        }
        body=Buffer.concat(chunks)
        headers['Content-Type']='application/json'
      }
      const owner = path.endsWith('/owner')
      const authorization=req.headers.authorization || ''
      if(path==='/session'){
        if(req.method==='DELETE'){
          sessions.delete(authorization)
          return res.end(JSON.stringify({success:true,data:{}}))
        }
        if(!password || password===readKey()) return fail(503,'Dashboard access is not configured.')
        let login
        try { login=JSON.parse(body.toString()) } catch { return fail(400,'Invalid login request.') }
        const given=Buffer.from(typeof login?.password==='string'?login.password:'')
        const expected=Buffer.from(password)
        if(login?.username!==username || given.length!==expected.length || !timingSafeEqual(given,expected))
          return fail(401,'Incorrect username or password.')
        const token=randomBytes(32).toString('hex')
        sessions.add('Bearer '+token)
        setTimeout(()=>sessions.delete('Bearer '+token),8*60*60*1000).unref()
        return res.end(JSON.stringify({success:true,data:{token}}))
      }
      let grant
      if(route[2]){
        const key=readKey()
        if(!key) return fail(503,'The portal server needs POS credentials. Contact your administrator.')
        if(owner && !req.headers.authorization){
          const token=req.headers.cookie?.match(/(?:^|;\s*)pos_initial_owner=([a-f0-9]{64})(?:;|$)/)?.[1]
          grant=pending.get(path)
          if(!grant || grant.expires<=Date.now() || grant.token!==token)
            return fail(401,'Owner setup is unavailable for this session. Contact your administrator with your company code.')
          let fields
          try { fields=JSON.parse(body.toString()) } catch { return fail(400,'Invalid owner details.') }
          if(!fields || !['name','email','password'].every(k=>typeof fields[k]==='string' && fields[k].trim()))
            return fail(400,'Complete all owner fields.')
          const {name,email,password:secret}=fields
          body=JSON.stringify({name,email,password:secret,role:'owner'})
          // Claim before awaiting the upstream response so concurrent requests cannot reuse it.
          pending.delete(path)
        } else {
          if(!sessions.has(authorization)) return fail(401,'Sign in to the dashboard again.')
        }
        headers['x-portal-admin-key']=key
      }
      const response=await fetch(base+path+(owner?'':url.search),{
        method:req.method,headers,body,redirect:'error',signal:AbortSignal.timeout(20000)
      })
      // Retry only definite rejections. A timeout or 5xx could follow a committed write.
      if(grant && grant.expires>Date.now() && [400,401,403,422,429].includes(response.status)) pending.set(path,grant)
      if(response.status===401 && route[2]) return fail(502,'The POS service rejected the server credentials. Contact your administrator.')
      if(!response.headers.get('content-type')?.includes('application/json')) {
        const messages={
          400:'Check the required fields and country and currency combination.',
          403:'The POS service denied this operation.',
          404:'The requested POS record or endpoint was not found.',
          409:'This record already exists. Check the business and owner details.',
          429:'Too many requests. Please try again later.'
        }
        return fail(messages[response.status]?response.status:502,messages[response.status] || 'Unexpected POS response (HTTP '+response.status+'). Check the business before retrying a change.')
      }
      const data=await response.json()
      if(response.ok && data.success){
        if(path==='/business/register' && /^[1-9]\d*$/.test(data.data?.business_id)){
          const target='/business/'+data.data.business_id+'/owner'
          const token=randomBytes(32).toString('hex')
          pending.set(target,{token,expires:Date.now()+lifetime})
          setTimeout(()=>pending.delete(target),lifetime).unref()
          res.setHeader('Set-Cookie','pos_initial_owner='+token+'; Path=/portal-api'+target+'; HttpOnly; SameSite=Strict; Max-Age=1800'+(local?'':'; Secure'))
        }
        if(owner) pending.delete(path)
      }
      if(response.status>=500) return fail(502,'POS service error. Check the business before retrying a change.')

      res.statusCode=response.status
      res.end(JSON.stringify(data))
    } catch {
      fail(502,'Could not confirm the POS response. Check the business before retrying a change.')
    }
  }
}


