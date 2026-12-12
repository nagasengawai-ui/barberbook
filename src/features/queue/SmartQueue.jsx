
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/config/api';

const moneyTime = n => !Number(n) ? '0 min' : `${Number(n)} min`;
const badge = status => ({waiting:'#f59e0b',called:'#2563eb',in_service:'#7c3aed',completed:'#059669',skipped:'#64748b',cancelled:'#64748b'})[status] || '#64748b';

export default function SmartQueue({ token, shopSlug }) {
  const [data,setData]=useState({entries:[],staff:[],services:[],summary:{}});
  const [settings,setSettings]=useState({status:'open',capacity:100,qrEnabled:true,allowPublicJoin:true});
  const [form,setForm]=useState({customerName:'',customerPhone:'',serviceId:'',preferenceType:'any',preferredStaffId:''});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [lastTracking,setLastTracking]=useState('');
  const [qrData,setQrData]=useState(null);

  const load=useCallback(async()=>{
    if(!token)return;
    try {
      const [live,config,qr]=await Promise.all([
        apiRequest('/queue/live',token),
        apiRequest('/queue/settings',token),
        apiRequest('/queue/qr',token)
      ]);
      setData(live); setSettings(config.queue || settings); setQrData(qr);
    } catch(e){setError(e.message);}
  },[token]);

  useEffect(()=>{load();const id=setInterval(load,12000);return()=>clearInterval(id);},[load]);

  const waiting=useMemo(()=>data.entries.filter(e=>e.status==='waiting'),[data.entries]);
  const active=useMemo(()=>data.entries.filter(e=>['called','in_service'].includes(e.status)),[data.entries]);
  const publicJoinAvailable = settings.status === 'open'
    && !!settings.qrEnabled
    && !!settings.allowPublicJoin;
  const publicUrl = shopSlug && publicJoinAvailable
    ? `${window.location.origin}/queue/${encodeURIComponent(shopSlug)}`
    : '';

  async function run(path,body={},method='POST'){
    setBusy(true);setError('');setNotice('');
    try{await apiRequest(path,token,{method,body:JSON.stringify(body)});setNotice('Queue updated.');await load();}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function join(e){
    e.preventDefault();setBusy(true);setError('');setNotice('');
    try{
      const r=await apiRequest('/queue/join',token,{method:'POST',body:JSON.stringify(form)});
      setLastTracking(r.entry.trackingToken);setNotice(`Token ${r.entry.token} created. Share the private tracking link with customer.`);
      setForm({customerName:'',customerPhone:'',serviceId:'',preferenceType:'any',preferredStaffId:''});
      await load();
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  const updateSettings=(key,value)=>setSettings(s=>({...s,[key]:value}));
  async function saveSettings(){await run('/queue/settings',settings,'PATCH');}
  const action=(id,name)=>run(`/queue/${id}/${name}`);

  return <main style={{padding:24,maxWidth:1440,margin:'0 auto',color:'var(--text,#172033)'}}>
    <header style={{display:'flex',justifyContent:'space-between',gap:16,alignItems:'center',flexWrap:'wrap'}}>
      <div><div style={{fontSize:12,fontWeight:800,letterSpacing:2,color:'#64748b'}}>BOOKIER OPERATIONS</div><h1 style={{margin:'6px 0'}}>Smart Crowd & Queue</h1><p style={{margin:0,color:'#64748b'}}>Walk-ins, QR entries aur staff workload ek live queue mein.</p></div>
      <button onClick={load} style={btn}>Refresh</button>
    </header>
    {error&&<p style={alert}>{error}</p>}{notice&&<p style={success}>{notice}</p>}
    <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:12,margin:'22px 0'}}>
      {[['Waiting',data.summary?.waiting||0],['Being served',data.summary?.active||0],['Completed today',data.summary?.completed||0],['Active staff',data.staff?.filter(s=>s.active).length||0]].map(([label,value])=><article key={label} style={stat}><span style={{color:'#64748b',fontSize:13}}>{label}</span><strong style={{fontSize:30}}>{value}</strong></article>)}
    </section>
    <section style={panel}>
      <h2 style={h2}>Queue control</h2>
      <div style={{display:'flex',gap:12,flexWrap:'wrap',alignItems:'end'}}>
        <label style={field}>Queue status<select style={input} value={settings.status} onChange={e=>updateSettings('status',e.target.value)}><option value="open">Open</option><option value="paused">Paused</option><option value="closed">Closed</option></select></label>
        <label style={field}>Maximum active queue<input style={input} type="number" min="1" max="2000" value={settings.capacity} onChange={e=>updateSettings('capacity',Number(e.target.value))}/></label>
        <label style={check}><input type="checkbox" checked={!!settings.qrEnabled} onChange={e=>updateSettings('qrEnabled',e.target.checked)}/> QR join enabled</label>
        <label style={check}><input type="checkbox" checked={!!settings.allowPublicJoin} onChange={e=>updateSettings('allowPublicJoin',e.target.checked)}/> Customer self-join enabled</label>
        <button style={btnPrimary} disabled={busy} onClick={saveSettings}>Save queue settings</button>
      </div>
      {publicUrl&&<div style={{display:'flex',gap:16,alignItems:'center',flexWrap:'wrap',marginTop:12}}>
        {settings.qrEnabled&&qrData?.qrDataUrl&&<img src={qrData.qrDataUrl} alt="Customer queue QR code" width="150" height="150" style={{border:'1px solid #e2e8f0',borderRadius:10,padding:6}}/>}
        <div><strong>Customer QR / join URL</strong><p style={{margin:'5px 0'}}><a href={publicUrl} target="_blank" rel="noreferrer">{publicUrl}</a></p><small style={{color:'#64748b'}}>Print this QR code and place it at your shop entrance.</small></div>
      </div>}
    </section>
    <section style={panel}>
      <h2 style={h2}>Add walk-in customer</h2>
      <form onSubmit={join} style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:12,alignItems:'end'}}>
        <label style={field}>Customer name<input style={input} value={form.customerName} onChange={e=>setForm({...form,customerName:e.target.value})} placeholder="Optional"/></label>
        <label style={field}>Phone<input style={input} value={form.customerPhone} onChange={e=>setForm({...form,customerPhone:e.target.value})} placeholder="Optional"/></label>
        <label style={field}>Service<select required style={input} value={form.serviceId} onChange={e=>setForm({...form,serviceId:e.target.value})}><option value="">Choose service</option>{data.services.map(s=><option key={s.id} value={s.id}>{s.name} Â· {s.duration} min</option>)}</select></label>
        <label style={field}>Staff preference<select style={input} value={form.preferenceType} onChange={e=>setForm({...form,preferenceType:e.target.value,preferredStaffId:''})}><option value="any">Any available staff (smart assign)</option><option value="preferred">Preferred staff</option></select></label>
        {form.preferenceType==='preferred'&&<label style={field}>Preferred staff<select required style={input} value={form.preferredStaffId} onChange={e=>setForm({...form,preferredStaffId:e.target.value})}><option value="">Choose staff</option>{data.staff.filter(s=>s.active===true || s.active===1).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
        <button style={btnPrimary} disabled={busy||!data.services.length}>Add to queue</button>
      </form>
      {lastTracking&&<p>Private tracking link: <a href={`/queue/track/${lastTracking}`} target="_blank" rel="noreferrer">Open customer tracking</a></p>}
    </section>
    <section style={panel}>
      <h2 style={h2}>Live queue <small style={{fontSize:13,color:'#64748b',fontWeight:400}}>Auto refreshes every 12 seconds</small></h2>
      <div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',minWidth:760}}>
        <thead><tr>{['Token / Customer','Service','Staff','Status','Wait estimate','Actions'].map(x=><th key={x} style={th}>{x}</th>)}</tr></thead>
        <tbody>{data.entries.filter(e=>!['completed','cancelled','skipped','no_show','left'].includes(e.status)).map(e=><tr key={e.id}>
          <td style={td}><strong>{e.token}</strong><div>{e.customerName||'Walk-in'} {e.customerPhone?`Â· ${e.customerPhone}`:''}</div><small style={{color:'#64748b'}}>#{e.sequenceNumber}</small></td>
          <td style={td}>{e.serviceName}</td><td style={td}>{e.assignedStaffName||e.preferredStaffName||'Not assigned'}</td>
          <td style={td}><span style={{background:badge(e.status)+'18',color:badge(e.status),padding:'5px 9px',borderRadius:20,fontWeight:700,fontSize:12}}>{e.status.replace('_',' ')}</span></td>
          <td style={td}>{moneyTime(e.estimatedWaitMinutes)}</td>
          <td style={td}><div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
            {e.status==='waiting'&&<button style={smallBtn} disabled={busy} onClick={()=>action(e.id,'call')}>Call</button>}
            {e.status==='called'&&<button style={smallBtn} disabled={busy} onClick={()=>action(e.id,'start')}>Start</button>}
            {e.status==='in_service'&&<button style={smallBtn} disabled={busy} onClick={()=>action(e.id,'complete')}>Complete</button>}
            {e.status==='waiting'&&<button style={smallBtn} disabled={busy} onClick={()=>action(e.id,'skip')}>Skip</button>}
            {['waiting','called'].includes(e.status)&&<button style={smallBtn} disabled={busy} onClick={()=>action(e.id,'cancel')}>Cancel</button>}
          </div></td>
        </tr>)}</tbody>
      </table>{!data.entries.some(e=>!['completed','cancelled','skipped','no_show','left'].includes(e.status))&&<p style={{color:'#64748b'}}>Queue is empty. Add a walk-in or enable customer QR joining.</p>}</div>
    </section>
    <section style={panel}><h2 style={h2}>Staff availability</h2><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:10}}>{data.staff.map(s=><div key={s.id} style={staffCard}><strong>{s.name}</strong><span style={{color:'#64748b'}}>{s.role}</span><span>{s.active_jobs?'Busy with a customer':'Available'}</span></div>)}</div></section>
  </main>;
}
const btn={padding:'10px 16px',border:'1px solid #cbd5e1',borderRadius:9,background:'#fff',cursor:'pointer'};
const btnPrimary={...btn,background:'#1e40af',color:'#fff',borderColor:'#1e40af',fontWeight:700};
const smallBtn={...btn,padding:'6px 9px',fontSize:12};
const panel={background:'var(--card,#fff)',border:'1px solid #e2e8f0',borderRadius:14,padding:18,marginTop:16};
const stat={background:'#fff',border:'1px solid #e2e8f0',borderRadius:12,padding:16,display:'flex',flexDirection:'column',gap:6};
const h2={fontSize:18,margin:'0 0 14px'};
const field={display:'flex',flexDirection:'column',gap:6,fontSize:13,fontWeight:600};
const input={padding:10,border:'1px solid #cbd5e1',borderRadius:8,minWidth:0};
const check={display:'flex',gap:8,alignItems:'center',padding:'10px 0',fontSize:13};
const th={textAlign:'left',padding:10,borderBottom:'1px solid #e2e8f0',fontSize:12,color:'#64748b'};
const td={padding:10,borderBottom:'1px solid #f1f5f9',fontSize:13,verticalAlign:'top'};
const alert={background:'#fee2e2',color:'#991b1b',padding:10,borderRadius:8};
const success={background:'#dcfce7',color:'#166534',padding:10,borderRadius:8};
const staffCard={display:'flex',flexDirection:'column',gap:5,border:'1px solid #e2e8f0',borderRadius:10,padding:12,fontSize:13};


