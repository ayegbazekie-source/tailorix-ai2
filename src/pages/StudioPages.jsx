import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Camera, Check, Download, Expand, FileImage, Plus, Scissors, Sparkles, Trash2, UploadCloud, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { createDeconstruction, deleteAllDeconstructions, deleteDeconstruction, getDeconstruction, getDeconstructions, isSupabaseConfigured, saveDeconstruction, supabase, uploadGarmentPhoto } from '../services/supabaseClient';

const DEFAULT_RULES = 'D-Kadris bespoke drafting method with 1.5cm seam allowance';
const MEASUREMENTS = [
  ['bust','Bust'],['underbust','Underbust'],['waist','Waist'],['hip','Hip'],['shoulder','Shoulder'],
  ['nippleToNipple','Nipple-to-Nipple'],['shoulderToUnderbust','Shoulder-to-Underbust'],['halfLength','Half-Length'],['gownLength','Full Length'],
];
const emptyMeasurements = Object.fromEntries(MEASUREMENTS.map(([key]) => [key,'']));

function normalizeDeconstruction(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const pieces = Array.isArray(source.pieces) ? source.pieces.filter(piece => piece && typeof piece === 'object').map((piece, index) => {
    const dimensions = piece.dimensions && typeof piece.dimensions === 'object' ? piece.dimensions : {};
    return {...piece,name:typeof piece.name==='string'&&piece.name.trim()?piece.name:`Pattern piece ${index+1}`,qty:Number.isFinite(Number(piece.qty))&&Number(piece.qty)>0?Number(piece.qty):1,dimensions:{...dimensions,width:dimensions.width??'Auto',height:dimensions.height??'Auto',unit:dimensions.unit||'cm'}};
  }) : [];
  const guide=Array.isArray(source.constructionGuide)?source.constructionGuide:Array.isArray(source.construction_guide)?source.construction_guide:[];
  return {...source,garment_type:source.garment_type||source.garmentType||'Garment deconstruction',original_image_url:source.original_image_url||source.originalImageUrl||'',pieces,reconstruction_svg:typeof(source.reconstruction_svg??source.reconstructionSvg)==='string'?(source.reconstruction_svg??source.reconstructionSvg):'',cutting_table_svg:typeof(source.cutting_table_svg??source.cuttingTableSvg)==='string'?(source.cutting_table_svg??source.cuttingTableSvg):'',construction_guide:guide.filter(step=>typeof step==='string'&&step.trim())};
}
function dateLabel(value){return value ? new Date(value).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}) : 'Recently saved';}
function safeSvg(markup){
  if(!markup || typeof markup !== 'string') return '';
  try{
    const doc = new DOMParser().parseFromString(markup,'image/svg+xml');
    const root = doc.documentElement;
    if(root.tagName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return '';
    root.querySelectorAll('script,foreignObject,iframe,object,embed').forEach(node=>node.remove());
    root.querySelectorAll('*').forEach(node=>{
      [...node.attributes].forEach(attr=>{
        const name=attr.name.toLowerCase(), value=attr.value.trim().toLowerCase();
        if(name.startsWith('on') || ((name==='href'||name==='xlink:href') && (value.startsWith('javascript:')||value.startsWith('data:text/html:')))) node.removeAttribute(attr.name);
      });
    });
    return new XMLSerializer().serializeToString(root);
  }catch{return '';}
}
function Blueprint({title,svg,onZoom,onDownload}){
  const clean = useMemo(()=>safeSvg(svg),[svg]);
  return <section className="blueprint-card">
    <div className="blueprint-head"><h3>{title}</h3><div><button className="text-button" onClick={onZoom}><Expand size={13}/> Zoom</button>{onDownload&&<button className="text-button" onClick={onDownload}><Download size={13}/> SVG</button>}</div></div>
    <div className="blueprint-stage">{clean?<div style={{width:'100%',height:'100%'}} dangerouslySetInnerHTML={{__html:clean}}/>:<span className="muted" style={{fontSize:12}}>No illustration returned.</span>}</div>
  </section>;
}

export function AuthPage(){
  const {signIn,signUp}=useAuth(); const [mode,setMode]=useState('login'); const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [busy,setBusy]=useState(false); const [error,setError]=useState(''); const [notice,setNotice]=useState('');
  const submit=async(e)=>{e.preventDefault();setBusy(true);setError('');setNotice('');try{const result=mode==='login'?await signIn(email,password):await signUp(email,password);if(result.error)throw result.error;if(mode==='signup'&&!result.data.session)setNotice('Account created. Check your email to confirm your address, then sign in.');}catch(err){setError(err.message||'Unable to authenticate.');}finally{setBusy(false);}};
  return <div className="auth-screen"><div className="auth-card">
    <div className="brand"><span className="brand-mark"><Scissors size={19}/></span><span>TAILORIX <small>AI</small></span></div>
    <p className="eyebrow" style={{marginTop:35}}>The bespoke atelier</p><h1>{mode==='login'?'Welcome back.':'Create your studio.'}</h1><p className="muted" style={{fontSize:13,lineHeight:1.7}}>Deconstruct garments, study every pattern piece, and keep your work close.</p>
    {!isSupabaseConfigured&&<div className="error-banner">Supabase is not configured in this build. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Cloudflare Pages and redeploy.</div>}
    <form onSubmit={submit} style={{marginTop:22}}>
      <div className="field"><label>Email address</label><input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@atelier.com"/></div>
      <div className="field"><label>Password</label><input type="password" minLength={6} autoComplete={mode==='login'?'current-password':'new-password'} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/></div>
      {error&&<div className="error-banner">{error}</div>}{notice&&<div className="notice-banner">{notice}</div>}
      <button className="primary-button" style={{width:'100%',marginTop:8}} disabled={busy||!isSupabaseConfigured}>{busy?'Please wait…':mode==='login'?'Sign in to your studio':'Create account'} <ArrowRight size={16}/></button>
    </form>
    <p className="auth-switch">{mode==='login'?'New to Tailorix?':'Already have an account?'} <button onClick={()=>{setMode(mode==='login'?'signup':'login');setError('');setNotice('')}}>{mode==='login'?'Create an account':'Sign in'}</button></p>
    <p className="auth-foot">BUILT FOR THE ART OF MAKING</p>
  </div></div>;
}

export function DashboardPage(){
  const {user}=useAuth();const navigate=useNavigate();const [items,setItems]=useState([]);const [busy,setBusy]=useState(true);const [error,setError]=useState('');
  useEffect(()=>{let live=true;getDeconstructions(user.id).then(data=>{if(live)setItems(data)}).catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setBusy(false)});return()=>{live=false}},[user.id]);
  return <div>
    <div className="page-heading"><div><span className="eyebrow">Your tailoring workspace</span><h1>Good to see you.</h1><p>Your atelier is ready. What are we deconstructing today?</p></div><button className="primary-button" onClick={()=>navigate('/new')}><Plus size={17}/> New deconstruction</button></div>
    <section className="hero-panel"><span className="eyebrow">Tailorix AI · Studio</span><h2>From garment to pattern, with clarity.</h2><p>Upload a garment reference, add your measurements, and let Tailorix Intelligence prepare the deconstruction board and cutting notes.</p><button className="primary-button" style={{background:'#e2c47e',color:'#171817',borderColor:'#e2c47e'}} onClick={()=>navigate('/new')}>Start a new garment <ArrowRight size={16}/></button></section>
    <div className="section-title studio-recent-heading">Recent deconstructions <span className="muted" style={{fontSize:11,fontWeight:500}}>· {items.length}</span>{items.length>0&&<button className="text-button" onClick={()=>navigate("/history")}>View history <ArrowRight size={14}/></button>}</div>
    {error&&<div className="error-banner">{error}</div>}
    {busy?<div className="panel" style={{textAlign:'center',padding:35}}><span className="spinner"/></div>:items.length===0?<div className="empty-state"><FileImage size={28} style={{margin:'0 auto',color:'#9b7839'}}/><h3>Your first blueprint starts here</h3><p>Completed garment studies will be saved here for easy access.</p><button className="primary-button" onClick={()=>navigate('/new')}>Deconstruct a garment <ArrowRight size={15}/></button></div>:
      <div className="history-grid">{items.slice(0,3).map(item=><article className="history-card" key={item.id} onClick={()=>navigate('/deconstructions/'+item.id)}><div className="history-image">{item.original_image_url?<img src={item.original_image_url} alt={item.garment_type}/>:<Scissors size={27} color="#a18a5e"/>}</div><div className="history-content"><h3>{item.garment_type}</h3><p>{dateLabel(item.created_at)} · {item.pieces?.length||0} pattern pieces</p></div></article>)}</div>}
  </div>;
}

export function NewDeconstructionPage(){
  const {user}=useAuth();const navigate=useNavigate();const [garmentType,setGarmentType]=useState('');const [measurements,setMeasurements]=useState(emptyMeasurements);const [rules,setRules]=useState(DEFAULT_RULES);const [file,setFile]=useState(null);const [preview,setPreview]=useState('');const [busy,setBusy]=useState(false);const [stage,setStage]=useState(0);const [elapsedSeconds,setElapsedSeconds]=useState(0);const [error,setError]=useState('');
  const stages=['Uploading your garment reference…','Analyzing garment seams with Vision AI…','Drafting digital pattern pieces…','Preparing your reconstruction board…'];
  useEffect(()=>{if(!file)return;const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url)},[file]);
  useEffect(()=>{if(!busy){setElapsedSeconds(0);return;}const started=Date.now();const clock=setInterval(()=>setElapsedSeconds(Math.floor((Date.now()-started)/1000)),1000);const timer=setInterval(()=>setStage(s=>(s+1)%stages.length),5200);return()=>{clearInterval(clock);clearInterval(timer)}},[busy]);
  const submit=async(e)=>{e.preventDefault();setError('');if(!file){setError('Please choose a garment photo first.');return}
    const garmentTypeValue=garmentType.trim()||'Auto-detect from uploaded garment image';
    const numeric=Object.fromEntries(MEASUREMENTS.map(([key,label])=>[key,Number(measurements[key])]));
    const invalid=MEASUREMENTS.find(([key])=>!Number.isFinite(numeric[key])||numeric[key]<=0);if(invalid){setError('Enter a valid measurement for '+invalid[1]+'.');return}
    if(!isSupabaseConfigured){setError('Supabase is not configured.');return}
    setBusy(true);setStage(0);
    try{
      const imageUrl=await uploadGarmentPhoto(file,user.id);
      const result=await createDeconstruction({garmentType:garmentTypeValue,measurements:numeric,tailoringRules:rules.trim()||DEFAULT_RULES,image:imageUrl});
      const deconstruction=normalizeDeconstruction({...result,garment_type:garmentTypeValue,measurements:numeric,tailoring_rules:rules.trim()||DEFAULT_RULES,original_image_url:imageUrl});
      navigate('/deconstructions/result',{replace:true,state:{deconstruction}});
      setBusy(false);
      saveDeconstruction({user_id:user.id,garment_type:deconstruction.garment_type,measurements:numeric,tailoring_rules:rules.trim()||DEFAULT_RULES,original_image_url:imageUrl,pieces:deconstruction.pieces,reconstruction_svg:deconstruction.reconstruction_svg,cutting_table_svg:deconstruction.cutting_table_svg,construction_guide:deconstruction.construction_guide})
        .then(saved=>navigate('/deconstructions/'+saved.id,{replace:true,state:{deconstruction:{...deconstruction,id:saved.id,created_at:saved.created_at}}}))
        .catch(saveError=>navigate('/deconstructions/result',{replace:true,state:{deconstruction,saveError:saveError?.message||'The board is ready, but saving to your studio failed.'}}));
    }catch(err){setError(err.message||'Something went wrong while preparing this deconstruction.');setBusy(false)}
  };
  if(busy)return <div className="panel loading-panel"><div>{preview&&<img className="upload-progress-preview" src={preview} alt="Selected garment preview"/>}<span className="spinner" style={{width:42,height:42,borderWidth:4}}/><h2>{stages[stage]}</h2><p>Please wait while Tailorix studies your garment and prepares the results. This step can take up to 2 minutes, depending on image complexity and service availability. Keep this page open and avoid submitting the same garment again.</p><span className="eyebrow" role="status">Elapsed time: {Math.floor(elapsedSeconds/60)}:{String(elapsedSeconds%60).padStart(2,'0')} · Please keep this page open</span></div></div>;
  return <div><div className="page-heading"><div><Link to="/studio" className="muted" style={{fontSize:12,display:'inline-flex',gap:6,alignItems:'center'}}><ArrowLeft size={14}/> Back to studio</Link><span className="eyebrow" style={{display:'block',marginTop:18}}>New study · 01</span><h1>Garment deconstruction</h1><p>Give the intelligence engine the reference and measurements it needs.</p></div></div>
    <form onSubmit={submit}><div className="form-layout">
      <section className="panel"><h2>01 · Garment reference</h2><label className="upload-box" htmlFor="garment-reference-file"><input id="garment-reference-file" className="upload-file-input" type="file" accept="image/*" onChange={e=>setFile(e.target.files?.[0]||null)}/>{preview?<img src={preview} alt="Garment preview"/>:<div><UploadCloud size={27} color="#a1844c"/><strong>Choose a garment photo</strong><span>Tap anywhere to use your camera or select an image from your gallery.</span></div>}</label>
        <div className="field" style={{marginTop:16}}><label>Optional style hint / notes (AI detects garment automatically from photo)</label><input value={garmentType} onChange={e=>setGarmentType(e.target.value)} placeholder="Optional details about the style, fabric, or design…"/></div>
        <div className="field"><label>Tailoring rules</label><textarea value={rules} onChange={e=>setRules(e.target.value)}/></div>
      </section>
      <section className="panel"><h2>02 · Body measurements <span className="muted" style={{fontSize:10,fontWeight:500}}>· cm / inches as used in your method</span></h2><div className="measurement-grid">{MEASUREMENTS.map(([key,label])=><div className="field" key={key}><label>{label}</label><input type="number" min="0" step="0.1" inputMode="decimal" required value={measurements[key]} onChange={e=>setMeasurements(v=>({...v,[key]:e.target.value}))} placeholder="0.0"/></div>)}</div></section>
    </div>{error&&<div className="error-banner">{error}</div>}<div className="form-actions"><button className="primary-button" type="submit"><Sparkles size={16}/> Generate deconstruction <ArrowRight size={16}/></button></div></form>
  </div>;
}

export function DeconstructionBoardPage(){
  const {id}=useParams();const {user}=useAuth();const navigate=useNavigate();const location=useLocation();
  const [record,setRecord]=useState(()=>location.state?.deconstruction?normalizeDeconstruction(location.state.deconstruction):null);
  const [busy,setBusy]=useState(()=>!location.state?.deconstruction);const [error,setError]=useState('');const [zoom,setZoom]=useState(null);
  const saveError=location.state?.saveError;
  useEffect(()=>{
    if(location.state?.deconstruction){setRecord(normalizeDeconstruction(location.state.deconstruction));setBusy(false);setError('');return;}
    if(id==='result'){setBusy(false);setError('This temporary result is no longer available. Please open a saved study or create a new one.');return;}
    let live=true;setBusy(true);
    getDeconstruction(id,user.id).then(data=>{if(live)setRecord(normalizeDeconstruction(data))}).catch(e=>{if(live)setError(e?.message||'Unable to load this deconstruction.')}).finally(()=>{if(live)setBusy(false)});
    return()=>{live=false};
  },[id,user.id,location.state]);
  const download=()=>{if(!record?.cutting_table_svg)return;const clean=safeSvg(record.cutting_table_svg);if(!clean)return;const blob=new Blob([clean],{type:'image/svg+xml'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='tailorix-cutting-table.svg';a.click();URL.revokeObjectURL(url)};
  if(busy)return <div className="panel loading-panel"><span className="spinner"/></div>;
  if(error||!record)return <div className="panel"><div className="error-banner">{error||'Deconstruction not found.'}</div><button className="secondary-button" onClick={()=>navigate('/studio')}>Back to studio</button></div>;
  const pieces=Array.isArray(record.pieces)?record.pieces:[];const guide=Array.isArray(record.construction_guide)?record.construction_guide:[];
  return <div>
    {saveError&&<div className="notice-banner">Your deconstruction is displayed, but could not be saved to your studio: {saveError}</div>}
    <div className="board-top"><div><Link to="/studio" className="muted" style={{fontSize:12,display:'inline-flex',alignItems:'center',gap:6}}><ArrowLeft size={14}/> Studio</Link><span className="eyebrow" style={{display:'block',marginTop:12}}>Deconstruction board · {dateLabel(record.created_at)}</span><h1>{record.garment_type||'Garment deconstruction'}</h1></div><button className="secondary-button" onClick={()=>navigate('/new')}><Plus size={15}/> New study</button></div>
    <div className="board-grid">
      <section className="blueprint-card"><div className="blueprint-head"><h3>Original garment reference</h3></div><div className="blueprint-stage">{record.original_image_url?<img src={record.original_image_url} alt={record.garment_type||'Garment reference'}/>:<span className="muted">No reference image</span>}</div></section>
      <Blueprint title="Reconstruction illustration" svg={record.reconstruction_svg} onZoom={()=>setZoom({title:'Reconstruction illustration',svg:record.reconstruction_svg})}/>
      <Blueprint title="Digital cutting table" svg={record.cutting_table_svg} onZoom={()=>setZoom({title:'Digital cutting table',svg:record.cutting_table_svg})} onDownload={download}/>
      {guide.length>0&&<section className="panel"><h2>Construction guide</h2><ol className="guide-list">{guide.map((step,i)=><li key={i}><span>{i+1}</span><div>{step}</div></li>)}</ol></section>}
    </div>
    <h2 className="section-title">Pattern pieces breakdown <span className="muted" style={{fontSize:11,fontWeight:500}}>· {pieces.length} pieces</span></h2>
    {pieces.length===0?<div className="empty-state"><p>No pattern pieces were returned for this deconstruction.</p></div>:<div className="pieces-grid">{pieces.map((piece,i)=><article className="piece-card" key={piece.id||i}><h3>{piece.name||'Pattern piece '+(i+1)}</h3><div className="piece-meta"><span className="badge">Cut × {piece.qty??1}</span><span className="badge">{piece.dimensions?.width??'Auto'} × {piece.dimensions?.height??'Auto'} {piece.dimensions?.unit||'cm'}</span><span className="badge">{piece.seamAllowance??1.5} cm SA</span></div>{piece.dimensions?.notes&&<p>{piece.dimensions.notes}</p>}{piece.cuttingNotes&&<p><strong>D-Kadris notes:</strong> {piece.cuttingNotes}</p>}</article>)}</div>}
    {zoom&&<div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={zoom.title} onClick={()=>setZoom(null)}><div className="modal-content" onClick={e=>e.stopPropagation()}><div className="blueprint-head"><h3>{zoom.title}</h3><button className="icon-button" onClick={()=>setZoom(null)} aria-label="Close"><X size={18}/></button></div><div className="blueprint-stage">{safeSvg(zoom.svg)?<div style={{width:'100%',height:'100%'}} dangerouslySetInnerHTML={{__html:safeSvg(zoom.svg)}}/>:<span className="muted">No illustration returned.</span>}</div></div></div>}
  </div>;
}


export function HistoryPage(){
  const {user}=useAuth(); const navigate=useNavigate();
  const [items,setItems]=useState([]); const [busy,setBusy]=useState(true); const [error,setError]=useState('');
  const [deletingIds,setDeletingIds]=useState([]);
  const [deleteAllBusy,setDeleteAllBusy]=useState(false);const [deleteConfirmation,setDeleteConfirmation]=useState(null);
  useEffect(()=>{let live=true;getDeconstructions(user.id).then(data=>{if(live)setItems(data)}).catch(e=>{if(live)setError(e.message||'Unable to load history.')}).finally(()=>{if(live)setBusy(false)});return()=>{live=false}},[user.id]);
  const deleteOne=async(item)=>{setDeleteConfirmation({type:'one',item});};
  const confirmDeleteOne=async(item)=>{
    setDeleteConfirmation(null);setError('');setDeletingIds(ids=>[...ids,item.id]);
    try{await deleteDeconstruction(item.id,user.id);setItems(current=>current.filter(entry=>entry.id!==item.id));}
    catch(e){setError(String(e.message||'').includes('deconstruction_lookup_failed')?'Tailorix couldn’t verify this saved garment right now. Nothing was deleted. Please try again shortly.':'We couldn’t delete this garment. Your saved work is still safe. Please try again.');}
    finally{setDeletingIds(ids=>ids.filter(id=>id!==item.id));}
  };
  const deleteAll=async()=>{if(items.length)setDeleteConfirmation({type:'all',count:items.length});};
  const confirmDeleteAll=async()=>{
    setDeleteConfirmation(null);setError('');setDeleteAllBusy(true);
    try{await deleteAllDeconstructions(user.id);setItems([]);}
    catch(e){setError(String(e.message||'').includes('deconstruction_lookup_failed')?'Tailorix couldn’t verify your saved garments right now. Nothing was deleted. Please try again shortly.':'We couldn’t delete your history. Your saved work is still safe. Please try again.');}
    finally{setDeleteAllBusy(false);}
  };
  return <div>
    <div className="page-heading"><div><span className="eyebrow">Your saved work</span><h1>Deconstruction history</h1><p>Open a saved garment to review its reconstruction and pattern pieces.</p></div><div style={{display:'flex',gap:10,flexWrap:'wrap'}}>{items.length>0&&<button className="secondary-button" type="button" disabled={deleteAllBusy||deletingIds.length>0} onClick={deleteAll}><Trash2 size={15}/>{deleteAllBusy?'Deleting history…':'Delete all history'}</button>}<button className="primary-button" onClick={()=>navigate('/new')}><Plus size={16}/> New deconstruction</button></div></div>
    {error&&<div className="history-action-error" role="alert"><strong>History wasn’t changed.</strong><span>{error}</span></div>}
    {deleteConfirmation&&<div className="history-confirm-backdrop" role="dialog" aria-modal="true" aria-labelledby="history-confirm-title"><section className="history-confirm-card"><span className="history-confirm-icon"><Trash2 size={20}/></span><h2 id="history-confirm-title">{deleteConfirmation.type==='all'?'Delete all saved work?':'Delete this garment study?'}</h2><p>{deleteConfirmation.type==='all'?`You’re about to permanently delete ${deleteConfirmation.count} saved garment studies from your History.`:`You’re about to permanently delete “${deleteConfirmation.item.garment_type||'Garment study'}” from your History.`} This action cannot be undone.</p><div><button type="button" className="secondary-button" onClick={()=>setDeleteConfirmation(null)}>Keep my work</button><button type="button" className="danger-confirm-button" disabled={deleteAllBusy||deletingIds.length>0} onClick={()=>deleteConfirmation.type==='all'?confirmDeleteAll():confirmDeleteOne(deleteConfirmation.item)}>Delete permanently</button></div></section></div>}
    {busy?<div className="panel loading-panel"><span className="spinner"/></div>:items.length===0?<div className="empty-state"><FileImage size={28} style={{margin:'0 auto',color:'#9b7839'}}/><h3>No saved deconstructions yet</h3><p>Your completed garment studies will appear here.</p><button className="primary-button" onClick={()=>navigate('/new')}>Start a deconstruction <ArrowRight size={15}/></button></div>:<div className="history-grid">{items.map(item=><article className="history-card" key={item.id} style={{position:'relative'}}><button type="button" className="icon-button" disabled={deleteAllBusy||deletingIds.includes(item.id)} onClick={()=>deleteOne(item)} aria-label={'Delete '+(item.garment_type||'garment study')} title="Delete saved deconstruction" style={{position:'absolute',right:10,top:10,zIndex:2,background:'rgba(15,16,18,.88)',color:'#fca5a5',border:'1px solid rgba(248,113,113,.35)'}}>{deletingIds.includes(item.id)?<span className="spinner" style={{width:14,height:14}}/>:<Trash2 size={15}/>}</button><div role="button" tabIndex={0} onClick={()=>navigate('/deconstructions/'+item.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')navigate('/deconstructions/'+item.id)}}><div className="history-image">{item.original_image_url?<img src={item.original_image_url} alt={item.garment_type||'Saved garment'}/>:<Scissors size={27} color="#a18a5e"/>}</div><div className="history-content"><h3>{item.garment_type||'Garment study'}</h3><p>{dateLabel(item.created_at)} · {item.pieces?.length||0} pattern pieces</p></div></div></article>)}</div>}
  </div>;
}
