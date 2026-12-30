import { useEffect, useState, type FormEvent } from 'react'
import { Bookmark, ChevronDown, Trash2 } from 'lucide-react'
import { api, ApiError, web, useResource } from './api'
import { Modal, State, Pager } from './Workspace'

type Product = {is_active:boolean;id:number;name:string;barcode:string|null;stock_quantity:number;selling_price:number}
type Line = {product:Product;quantity:string}
type Page = {products:Product[];pagination:{total:number;totalPages:number}}
type Props = {
  scope:string
  access:string
  money:(value:number)=>string
  close:(check:boolean)=>void
  done:(order:Awaited<ReturnType<typeof api.createOrder>>['order'])=>void
}

type Picks = { saved:string[]; counts:Record<string,number> }

function readPicks(key:string):Picks {
  try {
    const data=JSON.parse(localStorage.getItem(key) || 'null')
    if(Array.isArray(data?.saved) && data.counts) return data
  } catch { /* Storage may be disabled. */ }
  return {saved:[],counts:{}}
}

export function NewOrder({scope,access,money,close,done}:Props){
  const key='pos:order-picks:'+scope
  const [picks,setPicks]=useState(()=>readPicks(key))
  const [temporary,setTemporary]=useState(false)
  function save(next:Picks){
    setPicks(next)
    try { localStorage.setItem(key,JSON.stringify(next)) }
    catch { setTemporary(true) }
  }
  const [cart,setCart]=useState<Line[]>([])
  const [discount,setDiscount]=useState('0')
  const [busy,pending]=useState(false)
  const [error,fail]=useState('')
  const [uncertain,lock]=useState(false)
  const [matches,showMatches]=useState<string[]>([])
  const [checking,check]=useState(false)
  const [open,setOpen]=useState(false)
  const [tab,setTab]=useState('All')
  const [term,setTerm]=useState('')
  const [search,find]=useState('')
  const [page,setPage]=useState(1)
  useEffect(()=>{
    const timer=setTimeout(()=>find(term.trim()),250)
    return ()=>clearTimeout(timer)
  },[term])
  const waiting=search!==term.trim()
  const ids=tab==='Bookmarks'?picks.saved:
    Object.keys(picks.counts).sort((a,b)=>picks.counts[b]-picks.counts[a])
  const size=5
  const chunk=ids.slice((page-1)*size,page*size)
  const query=new URLSearchParams({page:String(page),limit:String(size),is_active:'true',search})
  const resource=tab==='All'?String(query):JSON.stringify([tab,page,chunk,ids.length])
  const list=useResource<Page>(open&&!waiting?resource:'',async()=>{
    if(tab==='All')return web<Page>(access,'user/products?'+query)
    const products=await Promise.all(chunk.map(async id=>{
      try {
        return (await web<{product:Product}>(access,'user/products/'+encodeURIComponent(id))).product
      } catch(err){
        if(err instanceof ApiError && err.status===404)return null
        throw err
      }
    }))
    return {products:products.filter((p):p is Product=>!!p && !!p.is_active),
      pagination:{total:ids.length,totalPages:Math.ceil(ids.length/size)}}
  })
  function choose(group:string){
    setTab(group);setTerm('');find('');setPage(1)
  }
  function bookmark(id:string){
    const saved=picks.saved.includes(id)?picks.saved.filter(x=>x!==id):[id,...picks.saved]
    if(tab==='Bookmarks' && saved.length<=(page-1)*size)setPage(Math.max(1,page-1))
    save({...picks,saved})
  }
  function available(p:Product){
    return Number(cart.find(l=>l.product.id===p.id)?.quantity||0)<Math.floor(p.stock_quantity)
  }
  const subtotal=Number(cart.reduce((sum,l)=>sum+Number(l.quantity)*l.product.selling_price,0).toFixed(2))
  const invalid=cart.some(l=>!Number.isSafeInteger(Number(l.quantity))||Number(l.quantity)<1||Number(l.quantity)>l.product.stock_quantity)
  const invalidDiscount=Number(discount)<0 || Number(discount)>subtotal
  async function review(method:string){
    check(true)
    try{
      type Bill={id:number;bill_number:string;payment_method:string;total_amount:number;created_at:string}
      const {orders}=await web<{orders:Bill[]}>(access,'user/orders?page=1&limit=10')
      const candidates=orders.filter(o=>o.payment_method===method &&
        Math.abs(Number(o.total_amount)-(subtotal-Number(discount)))<0.011)
      const found:string[]=[]
      for(const bill of candidates.slice(0,3)){
        const {order}=await web<{order:{items:{product_id:number;quantity:number}[]}}>(access,'user/orders/'+bill.id)
        if(order.items.length===cart.length && cart.every(line=>order.items.some(item=>
          String(item.product_id)===String(line.product.id) && Number(item.quantity)===Number(line.quantity))))
          found.push(bill.bill_number+' · '+new Date(bill.created_at).toLocaleString())
      }
      showMatches(found.length?found.map(b=>'Possible match: '+b):['No matching receipt found in the recent check. The sale may still be processing.'])
    }catch{
      showMatches(['Unable to check recent receipts. Review billing history before retrying.'])
    }finally{check(false)}
  }
  function quantity(id:number,value:string){
    setCart(cart.map(l=>l.product.id===id?{...l,quantity:value}:l))
  }
  function add(product:Product){
    if(!available(product))return
    setOpen(false);choose("All")
    const line=cart.find(l=>l.product.id===product.id)
    const next=String(Math.min(Math.max(0,Math.floor(Number(line?.quantity||0)))+1,Math.floor(product.stock_quantity)))
    if(line)quantity(product.id,next)
    else setCart([...cart,{product,quantity:next}])
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(busy||uncertain||invalid||invalidDiscount||!cart.length)return
    const fields=new FormData(e.currentTarget)
    const method=fields.get('payment')
    if(method!=='CASH'&&method!=='CARD'&&method!=='UPI')return
    pending(true);fail('')
    try{
      const {order}=await api.createOrder(access,{
        items:cart.map(l=>({productId:Number(l.product.id),quantity:Number(l.quantity)})),
        paymentMethod:method,discountAmount:Number(discount),customerId:Number(fields.get('customer'))||null
      })
      if(!order?.id) throw Error('The server did not return an order ID.')
      const counts={...picks.counts}
      for(const {product} of cart)counts[product.id]=(counts[product.id]||0)+1
      save({...picks,counts})
      done(order)
    }catch(err){
      if(err instanceof ApiError && err.status>=400 && err.status<500 && err.status!==408){
        fail(err.message)
        list.reload()
      }else{
        lock(true)
        const reason=err instanceof ApiError?'HTTP '+err.status+' · '+err.message:
          err instanceof Error?err.message:'No response received.'
        fail(reason+' Sale unconfirmed. Check the receipt before entering this order again.')
        await review(method)
      }
    }finally{pending(false)}
  }
  return <Modal title="New order" busy={busy} close={()=>{
    if(!cart.length||uncertain||confirm('Discard this order?'))close(uncertain)
  }}>
    <fieldset disabled={busy||uncertain} className="product-picker"
      onKeyDown={e=>{if(open && e.key==='Escape'){e.preventDefault();setOpen(false)}}}>
      <button type="button" className="control picker-toggle" aria-expanded={open}
        onClick={()=>setOpen(!open)}>Search products or scan a barcode <ChevronDown size={17}/></button>
      {open && <div className="picker-panel">
        <input autoFocus className="control" type="search" placeholder="Search all products by name or barcode"
          aria-label="Search all products" value={term}
          onChange={e=>{setTerm(e.target.value);setPage(1);setTab('All')}}
          onKeyDown={e=>{
            if(e.key==='Enter'){
              e.preventDefault()
              const products=list.data?.products||[]
              const match=products.find(p=>search && p.barcode===search) ||
                (list.data?.pagination.total===1?products[0]:undefined)
              if(match)add(match)
            }
          }}/>
        <div className="picker-tabs">
          {['All','Bookmarks','Frequent'].map(group=><button type="button" key={group}
            aria-pressed={tab===group} onClick={()=>choose(group)}>{group}</button>)}
        </div>
        <div className="order-list" key={resource}>
          {!list.data?<State {...list}/>:!list.data.products.length?
            <State empty={tab==='All'?'No active products found.':ids.length?'No active products on this page.':
              tab==='Bookmarks'?'Use the bookmark icon to save a product.':'Products appear here after confirmed orders in this browser.'}/>:
            list.data.products.map(p=>{
              const saved=picks.saved.includes(String(p.id))
              return <div key={p.id} className="picker-row">
                <button type="button" aria-label={'Bookmark '+p.name} aria-pressed={saved}
                  onClick={()=>bookmark(String(p.id))}><Bookmark size={17} fill={saved?'currentColor':'none'}/></button>
                <button type="button" className="line w-full text-left" disabled={!available(p)} onClick={()=>add(p)}>
                  <span>{p.name}<small>{p.barcode && p.barcode+' · '}{p.stock_quantity} available</small></span>
                  <strong>{money(p.selling_price)} ＋</strong>
                </button>
              </div>
            })}
        </div>
        {list.data && list.data.pagination.totalPages>1 && <Pager page={page} set={setPage} meta={list.data.pagination}/>}
        {temporary && <small>Browser storage unavailable. Bookmarks are temporary.</small>}
      </div>}
    </fieldset>
    <form onSubmit={submit}>
      <fieldset disabled={busy||uncertain}>
        <legend>Cart ({cart.length})</legend>
        {!cart.length && <p>Select a product above to add it.</p>}
        {cart.map(({product:p,quantity:q})=><div key={p.id} className="order-line">
          <span>{p.name}<small>{money(p.selling_price)} each · {p.stock_quantity} available</small></span>
          <input aria-label={'Quantity for '+p.name} type="number" required className="control" step="1" inputMode="numeric"
            min="1" max={Math.floor(p.stock_quantity)} value={q} onChange={e=>quantity(p.id,e.target.value)}/>
          <strong>{money(p.selling_price*Number(q))}</strong>
          <button type="button" className="danger" aria-label={'Remove '+p.name} onClick={()=>setCart(cart.filter(l=>l.product.id!==p.id))}><Trash2 size={16}/></button>
        </div>)}
        {invalid && <p role="alert">Enter positive whole numbers within the available stock.</p>}
        <div className="pair">
          <label>Payment method<select name="payment" className="control"><option value="CASH">Cash</option><option value="CARD">Card</option><option value="UPI">UPI</option></select></label>
          <label>Customer ID (optional)<input type="number" name="customer" min="1" step="1" max="9007199254740991" className="control" placeholder="Walk-in customer"/></label>
        </div>
        <div className="pair">
          <label>Discount amount<input className="control" type="number" value={discount} onChange={e=>setDiscount(e.target.value)} min="0" step="0.01" max={subtotal}/></label>
          <div><p>Subtotal · {money(subtotal)}</p><h2>Total {money(Math.max(0,subtotal-Number(discount)))}</h2></div>
        </div>
        {invalidDiscount && <p role="alert">Discount must be between zero and the subtotal.</p>}
        <p>Creating this order records the sale and deducts stock. Collect payment separately.</p>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {checking && <p role="status">Checking recent receipts…</p>}
      {matches.map(m=><p key={m} className="mt-2">{m}</p>)}
      {uncertain?<button type="button" disabled={busy} className="primary" onClick={()=>close(true)}>Refresh orders</button>:
        <button className="primary" disabled={busy||invalid||invalidDiscount||!cart.length}>{busy?'Creating order…':'Create order'}</button>}
    </form>
  </Modal>
}
