import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, CircleCheck, LoaderCircle, Store, X } from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import './style.css'
import { Storefront } from './Storefront'
import { useLocationFields } from './Picker'


import {api,type Registration} from './api'
import {CompanyCode,OwnerForm,Field} from './Account'
import {Dashboard} from './Dashboard'
const info = {
  'Terms of Service': 'Only register businesses you are authorized to manage.',
  'Privacy Policy': 'Your business and account details are sent to the POS service for registration and account management.'
}

const pendingKey='tillora.pendingBusiness'
function restoreBusiness():Registration|undefined{
  try {
    const saved=JSON.parse(sessionStorage.getItem(pendingKey) || 'null')
    if(saved?.business_id && saved.company_code)return saved
  } catch { /* Registration can still proceed without browser storage. */ }
}

function App(){
  const [status,setStatus] = useState<'idle'|'loading'|'done'>('idle')
  const [page,setPage] = useState<keyof typeof info>('Terms of Service')
  const dialog = useRef<HTMLDialogElement>(null)
  function link(title:keyof typeof info){
    return <a href={'#'+title.toLowerCase().replaceAll(' ','-')} onClick={e=>{
      e.preventDefault()
      setPage(title)
      dialog.current?.showModal()
    }}>{title}</a>
  }

  const [admin,showAdmin]=useState(location.pathname.replace(/\/$/,'')==='/admin')
  function setAdmin(open:boolean){
    history.pushState(null,'',open?'/admin':'/')
    showAdmin(open)
  }
  useEffect(()=>{
    const sync=()=>showAdmin(location.pathname.replace(/\/$/,'')==='/admin')
    window.addEventListener('popstate',sync)
    return ()=>window.removeEventListener('popstate',sync)
  },[])
  const [access,setAccess]=useState('')
  const [business,setBusiness]=useState<Registration|undefined>(restoreBusiness)
  function clearPending(){
    try { sessionStorage.removeItem(pendingKey) } catch { /* Storage unavailable */ }
  }
  const [error,setError]=useState('')
  const geo=useLocationFields()
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(!geo.ready || status==='loading')return
    const business_name=String(new FormData(e.currentTarget).get('company')).trim()
    setStatus('loading');setError('')
    try{
      const result=await api.register({business_name,country_code:geo.country_code,currency_code:geo.currency_code,language_code:'en'})
      setBusiness(result)
      try { sessionStorage.setItem(pendingKey,JSON.stringify(result)) } catch { /* Keep in memory */ }
    }catch(err){setError((err as Error).message)}
    finally{setStatus('idle')}
  }
  if(admin)return <Dashboard initialId={status==='done'?undefined:business?.business_id} access={access} unlock={setAccess} back={()=>setAdmin(false)}/>
  return <div className="shell">
    <aside>
      <div className="flex items-center gap-2.5 text-[26px] font-bold tracking-[-1px]">
        <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
          <rect width="36" height="36" rx="10" fill="#2463eb"/>
          <path fill="white" d="M7 9h22l-2 5H7zm8 7h6v12h-6z"/>
          <path fill="#aaccff" d="M23 16h5l-2 5h-3z"/>
        </svg>Tillora
      </div>
      <div className="pitch">
        <h2>One platform for<br/><span>every store.</span></h2>
        <p>Manage sales, inventory, and teams across all your locations with Tillora POS.</p>
      </div>
      <div className="scene"><Storefront/></div>
    </aside>
    <main>

      {business ? <section className="mx-auto my-auto w-full max-w-[560px] py-6">
        <CircleCheck className="mb-3 text-blue-600" size={36}/>
        <h1 role="status">{status==='done'?'Owner account created':'Business registered'}</h1>
        <CompanyCode business={business}/>
        {status!=='done' && <OwnerForm business={business} recover={()=>setAdmin(true)} onDone={()=>{clearPending();setStatus('done')}}/>}
        <button className="text-blue-700" onClick={()=>{clearPending();setBusiness(undefined);setStatus('idle')}}>Register another business</button>
      </section> :
      <form onSubmit={submit}>
        <h1>Register your business</h1>
        <p className="mt-2 text-[15px]">Enter your business details to get your company code.</p>
        <fieldset disabled={status==='loading'}>
          <legend><Store/>Business Details</legend>
          <Field label="Store / Company Name" name="company" autoComplete="organization" placeholder="e.g. Metro Supermarket"/>
          {geo.fields}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <button disabled={!geo.ready || status==='loading'} className="primary">
          {status==='loading'? <><LoaderCircle size={19} className="animate-spin"/>Registering…</>:<>Register business <ArrowRight size={18}/></>}
        </button>
      </form>}
      <footer><button disabled={status==='loading'} onClick={()=>setAdmin(true)}>Dashboard</button> · {link('Terms of Service')}<span aria-hidden="true">·</span>{link('Privacy Policy')}</footer>
    </main>
    <dialog ref={dialog} aria-labelledby="title" className="m-auto w-[90%] max-w-md rounded-xl p-7 shadow-xl backdrop:bg-slate-900/30">
      <button aria-label="Close" className="float-right" onClick={()=>dialog.current?.close()}><X size={20}/></button>
      <h2 id="title" className="mb-3 text-xl font-semibold">{page}</h2><p>{info[page]}</p>
    </dialog>
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)







