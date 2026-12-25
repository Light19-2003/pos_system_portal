import {useState,type FormEvent} from 'react'
import {Eye,EyeOff,UserRound,LoaderCircle,Copy} from 'lucide-react'
import {api,ApiError,type Registration} from './api'

export function Field({label, name, placeholder, autoComplete}: {
  label:string, name:string, placeholder:string, autoComplete:string
}) {
  const [visible, show] = useState(false)
  const secret = autoComplete === 'new-password'
  const action = (visible?'Hide ':'Show ')+label.toLowerCase()
  return <div>
    <label htmlFor={name}>{label}</label>
    <div className="relative">
      <input id={name} name={name} required autoComplete={autoComplete}
        className={'control '+(secret?'pr-11':'')} placeholder={placeholder}
        type={secret && !visible?'password':name==='email'?'email':'text'}
        maxLength={secret?100:name==='email'?255:150} minLength={secret?8:undefined} pattern={secret?undefined:'.*\\S.*'}
        onInput={e=>e.currentTarget.setCustomValidity('')}/>
      {secret && <button type="button" aria-label={action} title={action}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-500 hover:text-blue-600"
        onClick={()=>show(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>}
    </div>
  </div>
}


export function CompanyCode({business}:{business:Registration}){
  const [note,setNote]=useState('Copy')
  return <div className="my-5 rounded-lg bg-blue-50 p-4">
    <p>{business.business_name} · Business ID {business.business_id}</p>
    <div className="mt-2 flex flex-wrap items-center gap-3">Company code <strong className="select-all text-lg">{business.company_code}</strong>
      <button type="button" className="flex items-center gap-1 text-blue-700" onClick={async()=>{
        try { await navigator.clipboard.writeText(business.company_code);setNote('Copied') }
        catch {setNote('Select code to copy manually')}
      }}><Copy size={15}/>{note}</button>
    </div>
  </div>
}

export function OwnerForm({business,access='',onDone,recover}:{business:Registration,access?:string,onDone:()=>void,recover?:()=>void}){
  const [expired,setExpired]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(busy)return
    const data=new FormData(e.currentTarget)
    const value=(key:string)=>String(data.get(key)||'')
    if(value('password')!==value('confirm')) return setError('Passwords do not match.')
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('email')))return setError('Enter a valid email address.')

    setBusy(true);setError('')
    try{
      await api.owner(access,business.business_id,{name:value('owner').trim(),email:value('email').trim(),password:value('password')})
      onDone()
    }catch(err){
      if(recover && err instanceof ApiError && err.status===401)setExpired(true)
      setError((err as Error).message)
    }
    finally{setBusy(false)}
  }
  if(expired)return <div className="my-6">
    <p role="alert">This business is already registered. Your setup session is no longer valid. Save the company code above and ask an administrator to finish owner setup.</p>
    <button className="primary" onClick={recover}>Open business in dashboard</button>
  </div>
  return <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <legend><UserRound/>Owner Account Details</legend>
          <Field label="Owner Full Name" name="owner" autoComplete="name" placeholder="e.g. Rajesh Kumar"/>
          <Field label="Email Address" name="email" autoComplete="email" placeholder="owner@yourshop.com"/>
          <div className="pair">
            <Field label="Password" name="password" autoComplete="new-password" placeholder="At least 8 characters"/>
            <Field label="Confirm Password" name="confirm" autoComplete="new-password" placeholder="Re-enter your password"/>
          </div>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy && <LoaderCircle className="animate-spin"/>}Create owner account</button>
  </form>
}


