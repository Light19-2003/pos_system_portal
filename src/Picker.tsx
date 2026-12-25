import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import {api,useResource,type Option,type Details} from './api'

const flags = import.meta.glob('/node_modules/flag-icons/flags/4x3/*.svg', {
  eager: true, query: '?url', import: 'default'
}) as Record<string,string>

type Item = Option
function Picker({label,items,value,select}:{label:string,items:Item[],value:Item,select:(item:Item)=>void}) {
  const [open, toggle] = useState(false)
  const [query, search] = useState('')
  const [active, highlight] = useState(0)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const matches = items.filter(i => [i.code,i.name,i.symbol].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({block:'nearest'})
  }, [active,query,open])

  function choose(item?: typeof value) {
    if(item) select(item)
    toggle(false)
    trigger.current?.focus()
  }
  function display(item: typeof value) {
    return <>
      {label==='Country' ? <img alt="" className="w-5 rounded-xs" src={flags["/node_modules/flag-icons/flags/4x3/"+item.code.toLowerCase()+".svg"]}/> : <span className="font-medium">{item.symbol}</span>}
      <span className="truncate">{item.name}</span>
      <span className="text-slate-500">{label==='Country' ? item.code : '('+item.code+')'}</span>
    </>
  }
  return <div className="relative min-w-0" onBlur={e => {
    if(!e.currentTarget.contains(e.relatedTarget)) toggle(false)
  }}>
    <label id={label} htmlFor={label+'-button'}>{label}</label>
    <button type="button" ref={trigger} id={label+'-button'} aria-haspopup="listbox" aria-expanded={open}
      className="control flex items-center gap-2" onClick={() => {
        search(''); highlight(0); toggle(!open)
      }}>
      {display(value)}<ChevronDown size={16} className="ml-auto shrink-0 text-slate-500"/>
    </button>
    {open && <div className="absolute z-10 mt-1 w-full rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
      <div className="flex items-center gap-2 border-b border-slate-200 px-2">
        <Search size={16}/>
        <input autoFocus role="combobox" aria-label={'Search '+label} aria-expanded aria-controls={label+'-list'}
          aria-activedescendant={matches.length ? label+active : undefined}
          className="h-10 min-w-0 flex-1 outline-none" placeholder={'Search '+label.toLowerCase()}
          value={query} onChange={e => {search(e.target.value); highlight(0)}}
          onKeyDown={e => {
            if(e.key === 'Escape') choose()
            if(e.key === 'Enter') {e.preventDefault(); if(matches[active]) choose(matches[active])}
            if(['ArrowUp','ArrowDown'].includes(e.key)){
              e.preventDefault()
              highlight(Math.max(0,Math.min(matches.length-1,active+(e.key==='ArrowUp'?-1:1))))
            }
          }}/>
      </div>
      <div role="listbox" aria-labelledby={label} id={label+'-list'} ref={list} className="max-h-48 overflow-auto">
        {matches.map((item,index) => <div role="option" key={item.code} id={label+index}
          aria-selected={item===value} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(item)}
          className={'flex cursor-pointer items-center gap-2 rounded px-2 py-2.5 hover:bg-blue-50 '+(index===active?'bg-slate-100':'')}>
          {display(item)}{value===item && <Check size={15} className="ml-auto shrink-0 text-blue-600"/>}
        </div>)}
        {!matches.length && <p className="p-3">No matches found</p>}
      </div>
    </div>}
  </div>
}


export function useLocationFields(initial?:Details){
  const countries=useResource('countries',api.countries)
  const [chosen,setCountry]=useState(initial?.country_code || 'IN')
  const [money,setMoney]=useState(initial?.currency_code)
  const country=countries.data?.find(c=>c.code===chosen) || countries.data?.[0]
  const code=country?.code || ''
  const currencies=useResource(code,()=>api.currencies(code))
  const options=currencies.data?.currencies
  const currency=options?.find(c=>c.code===(money || currencies.data?.defaultCurrency)) || options?.[0]
  const error=countries.error || currencies.error
  const retry=countries.error || !country ? countries.reload : currencies.reload
  const empty=(countries.data && !country) || (options && !currency)
  const replaced=initial && currency && ((chosen===initial.country_code && code!==chosen) || (money===initial.currency_code && currency.code!==money))
  const fields=<>
    {replaced && <p role="alert">The current country or currency is unavailable. Review the new selection before saving.</p>}
    <div className="pair">
      {country && countries.data && <Picker label="Country" items={countries.data} value={country}
        select={item=>{setCountry(item.code);setMoney(undefined)}}/>}
      {currency && options && <Picker label="Currency" items={options} value={currency} select={item=>setMoney(item.code)}/>}
    </div>
    {(error || empty) ? <div role="alert">{error?.message || 'No supported options available.'} <button type="button" onClick={retry}>Retry</button></div>
      : !currency && <p role="status">Loading {country?'currencies':'countries'}…</p>}
  </>
  return {fields,ready:!!currency,country_code:code,currency_code:currency?.code || ''}
}

