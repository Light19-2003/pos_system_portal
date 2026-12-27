import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {portal} from './portal.mjs'

const api=portal()
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.woff2':'font/woff2'}
createServer((req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  api(req,res,async()=>{
    const path=req.url.split('?')[0]
    const file=['/','/admin','/admin/','/owner','/owner/'].includes(path)?'/index.html':path
    try{
      if(file!=='/index.html' && !/^\/assets\/[\w.-]+$/.test(file)) throw Error()
      const data=await readFile(new URL('./dist'+file,import.meta.url))
      res.setHeader('Content-Type',types[extname(file)] || 'application/octet-stream')
      res.end(data)
    }catch{
      res.writeHead(404).end()
    }
  })
}).listen(Number(process.env.PORT || 4173),'127.0.0.1')

