import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { api, ApiError, web, useResource } from './api'
import { Modal, State, Find, Pager } from './Workspace'

type Product = {id:number;name:string;barcode:string|null;stock_quantity:number;selling_price:number}
type Line = {product:Product;quantity:string}
type Page = {products:Product[];pagination:{total:number;totalPages:number}}
type Props = {
  access:string
  money:(value:number)=>string
  close:(check:boolean)=>void
  done:(order:Awaited<ReturnType<typeof api.createOrder>>['order'])=>void
}

export function NewOrder({access,money,close,done}:Props){
  const [search,find]=useState('')
  const [page,setPage]=useState(1)
  const [cart,setCart]=useState<Line[]>([])
  const [discount,setDiscount]=useState('0')
  const [busy,pending]=useState(false)
  const [error,fail]=useState('')
  const [uncertain,lock]=useState(false)
  const [matches,showMatches]=useState<string[]>([])
  const [checking,check]=useState(false)
  const query=new URLSearchParams({page:String(page),limit:'5',is_active:'true',search})
  const list=useResource(String(query),()=>web<Page>(access,'user/products?'+query))
  const subtotal=Number(cart.reduce((sum,l)=>sum+Number(l.quantity)*l.product.selling_price,0).toFixed(2))
  const invalid=cart.some(l=>!(Number(l.quantity)>0)||Number(l.quantity)>l.product.stock_quantity)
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
    const line=cart.find(l=>l.product.id===product.id)
    const next=String(Math.min(Number(line?.quantity||0)+1,Number(product.stock_quantity)))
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
    <Find value={search} placeholder="Search product or barcode" change={s=>{find(s);setPage(1)}}/>
    <div className="order-list">
      {!list.data?<State {...list}/>:!list.data.products.length?<State empty="No active products found."/>:
        list.data.products.map(p=><button type="button" key={p.id} className="line w-full text-left"
          disabled={busy||uncertain||Number(cart.find(l=>l.product.id===p.id)?.quantity||0)>=Number(p.stock_quantity)}
          onClick={()=>add(p)}>
          <span>{p.name}<small>{p.barcode} · {p.stock_quantity} available</small></span>
          <strong>{money(p.selling_price)} ＋</strong>
        </button>)}
      {list.data && list.data.pagination.totalPages>1 && <Pager page={page} set={setPage} meta={list.data.pagination}/>}
    </div>
    <form onSubmit={submit}>
      <fieldset disabled={busy||uncertain}>
        <legend>Cart ({cart.length})</legend>
        {!cart.length && <p>Select a product above to add it.</p>}
        {cart.map(({product:p,quantity:q})=><div key={p.id} className="order-line">
          <span>{p.name}<small>{money(p.selling_price)} each · {p.stock_quantity} available</small></span>
          <input aria-label={'Quantity for '+p.name} type="number" required className="control" step="0.001"
            min="0.001" max={p.stock_quantity} value={q} onChange={e=>quantity(p.id,e.target.value)}/>
          <strong>{money(p.selling_price*Number(q))}</strong>
          <button type="button" className="danger" aria-label={'Remove '+p.name} onClick={()=>setCart(cart.filter(l=>l.product.id!==p.id))}><Trash2 size={16}/></button>
        </div>)}
        {invalid && <p role="alert">Enter positive quantities within the available stock.</p>}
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
