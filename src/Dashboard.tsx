import {useState,type FormEvent} from 'react'
import {api,ApiError,useResource,type Business} from './api'
import {CompanyCode,OwnerForm} from './Account'
import {useLocationFields} from './Picker'

type Props={initialId?:number,access:string,unlock:(pass:string)=>void,back:()=>void}
export function Dashboard({initialId,access,unlock,back}:Props){
  const [search,setSearch]=useState('')
  const [status,setStatus]=useState('')
  const [page,setPage]=useState(1)
  const [id,select]=useState<number|undefined>(initialId)
  const [notice,notify]=useState('')
  const [signingIn,setSigningIn]=useState(false)
  const [loginError,setLoginError]=useState('')
  const list=useResource(access?JSON.stringify([access,page,search,status]):'',()=>api.list(access,page,search,status))
  const locked=!access || (list.error instanceof ApiError && list.error.status===401)
  const pagination=list.data?.pagination
  function refresh(message:string){
    notify(message)
    list.reload()
  }
  return <div className="dashboard">
    <nav className="flex flex-wrap items-center gap-5 border-b border-slate-200 pb-5">
      <strong className="mr-auto text-2xl tracking-tight">Tillora</strong>
      <button onClick={back}>Registration</button>
      {access && <button onClick={()=>{void api.logout(access).catch(()=>setLoginError('Signed out locally. The server session could not be closed.'));unlock('');select(undefined);notify('')}}>Sign out</button>}
    </nav>
    {locked ? <form onSubmit={async e=>{
      e.preventDefault()
      if(signingIn)return
      const fields=new FormData(e.currentTarget)
      setSigningIn(true);setLoginError('')
      try{
        const result=await api.login(String(fields.get('username')).trim(),String(fields.get('password')))
        unlock(result.token)
      }catch(err){setLoginError((err as Error).message)}
      finally{setSigningIn(false)}
    }}>
      <h1>Admin sign in</h1>
      <p className="mt-2">Manage registered businesses and owner accounts.</p>
      <label className="mt-6">Username<input className="control mt-2" name="username" autoComplete="username" required/></label>
      <label className="mt-4">Password<input className="control mt-2" type="password" name="password" autoComplete="current-password" required/></label>
      {(loginError || list.error) && <p role="alert">{loginError || list.error?.message}</p>}
      <button className="primary" disabled={signingIn}>{signingIn?'Signing in…':'Sign in'}</button>
    </form> : <>
      {notice && <p role="status" className="my-4 rounded-lg bg-green-50 p-3 text-green-800">{notice}</p>}
      {id ? <DetailsView id={id} access={access} back={()=>{select(undefined);notify('')}} refresh={refresh}/> :
      <>
        <h1 className="mt-9">Businesses</h1>
        <form className="filters" onSubmit={e=>{
          e.preventDefault()
          setSearch(String(new FormData(e.currentTarget).get('search')).trim())
          setPage(1)
        }}>
          <input name="search" defaultValue={search} type="search" className="control" aria-label="Search businesses" placeholder="Search by name or company code"/>
          <select aria-label="Status" className="control" value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}>
            <option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option>
          </select>
          <button className="primary" disabled={!list.data && !list.error}>Search</button>
        </form>
        {list.error ? <p role="alert">{list.error.message} <button onClick={list.reload}>Retry</button></p> :
          !list.data ? <p role="status">Loading businesses…</p> :
          !list.data.businesses.length ? <p>No businesses found.</p> :
          <div className="overflow-auto rounded-lg border border-slate-200">
            <table className="w-full text-left">
              <thead><tr>{['Business','ID','Country','Currency','Language','Status'].map(s=><th key={s}>{s}</th>)}</tr></thead>
              <tbody>{list.data.businesses.map(b=><tr key={b.business_id} onClick={()=>select(b.business_id)}>
                <td><button className="font-semibold">{b.business_name}</button><p>{b.company_code}</p></td>
                <td>{b.business_id}</td><td>{b.country_code}</td><td>{b.currency_code}</td><td>{b.language_code}</td>
                <td className={b.is_active?'text-green-700':'text-slate-500'}>{b.is_active?'Active':'Inactive'}</td>
              </tr>)}</tbody>
            </table>
          </div>}
        {pagination && <div className="mt-5 flex flex-wrap gap-4">
          <span className="mr-auto">{pagination.total} businesses · Page {page} of {pagination.totalPages}</span>
          <button disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button>
          <button disabled={page>=pagination.totalPages} onClick={()=>setPage(page+1)}>Next</button>
        </div>}
      </>}
    </>}
  </div>
}

type ViewProps={id:number,access:string,back:()=>void,refresh:(message:string)=>void}
function DetailsView({id,access,back,refresh}:ViewProps){
  const detail=useResource(String(id),()=>api.get(access,id))
  const [mode,setMode]=useState<'view'|'edit'|'owner'>('view')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const b=detail.data?.business
  function done(message:string){
    setMode('view');setError('');detail.reload();refresh(message)
  }
  async function change(run:()=>Promise<unknown>,message:string){
    if(busy)return
    setBusy(true);setError('')
    try{await run();done(message)}
    catch(err){setError((err as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="mx-auto max-w-[560px] py-8">
    <button disabled={busy} className="mb-5" onClick={()=>{setError('');if(mode==='view')back();else setMode('view')}}>← {mode==='view'?'All businesses':'Cancel'}</button>
    {detail.error ? <p role="alert">{detail.error.message} <button onClick={detail.reload}>Retry</button></p> :
      !b ? <p role="status">Loading details…</p> : <>
      <h1>{b.business_name}</h1>
      <CompanyCode business={b}/>
      {mode==='owner' ? <OwnerForm business={b} access={access} onDone={()=>done('Owner account created.')}/> :
        mode==='edit' ? <Edit business={b} busy={busy} save={details=>change(()=>api.edit(access,id,details),'Business updated.')}/> :
        <>
          <dl>{Object.entries(b).filter(([key])=>!['business_name','business_id','company_code'].includes(key)).map(([key,value])=>
            <div key={key} className="flex justify-between gap-3 border-b border-slate-200 py-3">
              <dt className="capitalize text-slate-500">{key==='is_active'?'Status':key.replaceAll('_',' ')}</dt>
              <dd>{key==='is_active'?(value?'Active':'Inactive'):key.endsWith('_at') && value?new Date(String(value)).toLocaleString():String(value??'—')}</dd>
            </div>)}</dl>
          <div className="mt-6 flex flex-wrap gap-5">
            <button disabled={busy} onClick={()=>setMode('edit')}>Edit business</button>
            {b.is_active && b.users_count===0 && <button disabled={busy} onClick={()=>setMode('owner')}>Create owner</button>}
            <button disabled={busy} onClick={()=>{
              if(!b.is_active || window.confirm('Deactivate '+b.business_name+'?'))
                change(()=>api.status(access,id,!b.is_active),b.is_active?'Business deactivated.':'Business activated.')
            }}>{busy?'Updating…':b.is_active?'Deactivate':'Activate'}</button>
          </div>
        </>}
      {error && <p role="alert">{error}</p>}
    </>}
  </section>
}

function Edit({business:b,busy,save}:{business:Business,busy:boolean,save:(details:import('./api').Details)=>void}){
  const geo=useLocationFields(b)
  function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    if(geo.ready)save({business_name:String(data.get('company')).trim(),language_code:String(data.get('language')).trim(),country_code:geo.country_code,currency_code:geo.currency_code})
  }
  return <form onSubmit={submit}>
    <fieldset disabled={busy}>
      <label>Business name<input className="control" name="company" defaultValue={b.business_name} maxLength={150} required pattern=".*\S.*"/></label>
      {geo.fields}
      <label>Language code<input className="control" name="language" defaultValue={b.language_code} required pattern="[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,6})?" maxLength={10}/></label>
      <button className="primary" disabled={!geo.ready || busy}>{busy?'Saving…':'Save changes'}</button>
    </fieldset>
  </form>
}
