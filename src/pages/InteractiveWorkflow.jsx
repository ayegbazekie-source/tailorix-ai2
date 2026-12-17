import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Download, Expand, Plus, Sparkles, UploadCloud, X, RefreshCw, PencilLine } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import './InteractiveWorkflow.css';
import { analyzeGarment, createDeconstruction, getDeconstruction, isSupabaseConfigured, saveDeconstruction, updateDeconstruction, uploadGarmentPhoto } from '../services/supabaseClient';

const DEFAULT_RULES = 'D-Kadris bespoke drafting method with 1.5cm seam allowance';
const BASE_MEASUREMENTS = [
  ['bust','Bust'],['underbust','Underbust'],['waist','Waist'],['hip','Hip'],['shoulder','Shoulder'],
  ['nippleToNipple','Nipple-to-Nipple'],['shoulderToUnderbust','Shoulder-to-Underbust'],['halfLength','Half-Length'],['gownLength','Full Length'],
  ['chest','Chest'],['neck','Neck'],['sleeveLength','Sleeve Length'],['armhole','Armhole'],['thigh','Thigh'],['knee','Knee'],['inseam','Inseam'],['outseam','Outseam'],['trouserLength','Trouser Length']
];
const emptyMeasurements = Object.fromEntries(BASE_MEASUREMENTS.map(([key]) => [key,'']));
function normalizeDeconstruction(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const pieces = Array.isArray(source.pieces) ? source.pieces.filter(Boolean).map((piece,index)=>({
    ...piece,
    name: piece.name || piece.piece_name || `Pattern piece ${index+1}`,
    notes: piece.notes || piece.cuttingNotes || piece.cutting_notes || '',
    qty: Number(piece.qty ?? piece.quantity) > 0 ? Number(piece.qty ?? piece.quantity) : 1,
    dimensions: {...(piece.dimensions || {}),width:piece.dimensions?.width ?? 'Auto',height:piece.dimensions?.height ?? 'Auto',unit:piece.dimensions?.unit || 'cm'}
  })) : [];
  const guide = Array.isArray(source.constructionGuide) ? source.constructionGuide : Array.isArray(source.construction_guide) ? source.construction_guide : [];
  return {...source,garment_type:source.garment_type || source.garmentType || 'Garment deconstruction',original_image_url:source.original_image_url || source.originalImageUrl || '',pieces,reconstruction_svg:source.reconstruction_svg ?? source.reconstructionSvg ?? '',reconstruction_image_url:source.reconstruction_image_url ?? source.reconstructionImageUrl ?? '',cutting_table_svg:source.cutting_table_svg ?? source.cuttingTableSvg ?? '',construction_guide:guide.filter(x=>typeof x==='string')};
}
function normalizeVisionAnalysis(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const garment = source.detectedGarment ?? source.garmentType ?? source.garment_type?.value ?? source.garment_type ?? '';
  const construction = source.constructionDetails ?? source.silhouetteSummary ?? source.construction_clues ?? source.construction_notes ?? [];
  const rawPieces = source.pieces ?? source.pattern_piece_inventory?.pieces ?? source.likely_pattern_piece_hints ?? [];
  const visionPieces = Array.isArray(rawPieces) ? rawPieces.map(piece => {
    if (typeof piece === 'string') return piece;
    if (!piece || typeof piece !== 'object') return '';
    return { ...piece, name: piece.name ?? piece.piece_name ?? piece.piece ?? piece.component, qty: piece.qty ?? piece.quantity ?? piece.likely_quantity, cuttingNotes: piece.cuttingNotes ?? piece.cutting_notes ?? piece.notes ?? piece.evidence };
  }).filter(Boolean) : [];
  const visionConstruction = Array.isArray(construction) ? construction : construction ? [String(construction)] : [];
  const visionGarment = typeof garment === 'string' ? garment : garment?.name ?? garment?.value ?? garment?.type ?? '';
  return { ...source, visionGarment, visionConstruction, visionPieces };
}
function dateLabel(value){return value ? new Date(value).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}) : 'Recently saved';}
function safeSvg(markup){
  if(!markup || typeof markup!=='string') return '';
  try{const doc=new DOMParser().parseFromString(markup,'image/svg+xml');const root=doc.documentElement;if(root.tagName.toLowerCase()!=='svg'||doc.querySelector('parsererror'))return '';root.querySelectorAll('script,foreignObject,iframe,object,embed').forEach(n=>n.remove());root.querySelectorAll('*').forEach(n=>[...n.attributes].forEach(a=>{const v=a.value.trim().toLowerCase(),k=a.name.toLowerCase();if(k.startsWith('on')||((k==='href'||k==='xlink:href')&&(v.startsWith('javascript:')||v.startsWith('data:text/html:'))))n.removeAttribute(a.name)}));return new XMLSerializer().serializeToString(root)}catch{return ''}
}
function Blueprint({title,svg,onZoom,onDownload}){const clean=useMemo(()=>safeSvg(svg),[svg]);return <section className="blueprint-card"><div className="blueprint-head"><h3>{title}</h3><div><button className="text-button" onClick={onZoom}><Expand size={13}/> Zoom</button>{onDownload&&<button className="text-button" onClick={onDownload}><Download size={13}/> SVG</button>}</div></div><div className="blueprint-stage">{clean?<div style={{width:'100%',height:'100%'}} dangerouslySetInnerHTML={{__html:clean}}/>:<span className="muted">No illustration returned.</span>}</div></section>}
function ReconstructionIllustration({imageUrl,svg,onZoom}){const clean=useMemo(()=>safeSvg(svg),[svg]);return <section className="blueprint-card"><div className="blueprint-head"><h3>Reconstruction illustration</h3><button className="text-button" onClick={onZoom}><Expand size={13}/> Zoom</button></div><div className="blueprint-stage">{imageUrl?<img src={imageUrl} alt="1:1 Technical CAD Reconstruction" className="w-full h-auto object-contain bg-white"/>:clean?<div style={{width:'100%',height:'100%'}} dangerouslySetInnerHTML={{__html:clean}}/>:<span className="muted">No illustration returned.</span>}</div></section>}

export function NewDeconstructionPage(){
  const {user}=useAuth();const navigate=useNavigate();
  const [garmentType,setGarmentType]=useState('');const [measurements,setMeasurements]=useState(emptyMeasurements);const [customFields,setCustomFields]=useState([]);const [newField,setNewField]=useState('');
  const [rules,setRules]=useState(DEFAULT_RULES);const [file,setFile]=useState(null);const [preview,setPreview]=useState('');const [imageUrl,setImageUrl]=useState('');
  const [analysis,setAnalysis]=useState(null);const [analysisBusy,setAnalysisBusy]=useState(false);const [analysisError,setAnalysisError]=useState('');const [tailorNotes,setTailorNotes]=useState('');
  const [busy,setBusy]=useState(false);const [stage,setStage]=useState('');const [error,setError]=useState('');
  useEffect(()=>{if(!file){setPreview('');return;}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url)},[file]);
  const runAnalysis=async(url,notes='')=>{setAnalysisBusy(true);setAnalysisError('');setAnalysis(null);try{const result=await analyzeGarment(url,notes);setAnalysis(normalizeVisionAnalysis(result));return result}catch(e){setAnalysisError(e.message||'Vision analysis could not be completed.');return null}finally{setAnalysisBusy(false)}};
  const onSelectImage=async(nextFile)=>{setFile(nextFile);setAnalysis(null);setImageUrl('');setAnalysisError('');setTailorNotes('');if(!nextFile)return;if(!isSupabaseConfigured){setAnalysisError('Supabase is not configured.');return;}setAnalysisBusy(true);try{const uploaded=await uploadGarmentPhoto(nextFile,user.id);setImageUrl(uploaded);await runAnalysis(uploaded)}catch(e){setAnalysisError(e.message||'Unable to upload or analyze this photo.');setAnalysisBusy(false)}};
  const reanalyze=()=>imageUrl&&runAnalysis(imageUrl,tailorNotes);
  const addCustomField=()=>{const label=newField.trim();if(!label)return;const key='custom_'+label.toLowerCase().replace(/[^a-z0-9]+/g,'_')+'_'+Date.now();setCustomFields(v=>[...v,{key,label}]);setMeasurements(v=>({...v,[key]:''}));setNewField('')};
  const submit=async(e)=>{e.preventDefault();setError('');if(!file||!imageUrl){setError('Choose a garment photo and wait for it to finish uploading.');return;}if(!isSupabaseConfigured){setError('Supabase is not configured.');return;}
    const numeric=Object.fromEntries(Object.entries(measurements).filter(([,v])=>String(v).trim()!=='').map(([k,v])=>[k,Number(v)]).filter(([,v])=>Number.isFinite(v)&&v>0));
    const requestedGarmentType=garmentType.trim()||'Auto-detected garment from image';
    setBusy(true);setStage('Tailorix is preparing your deconstruction…');
    try{const result=await createDeconstruction({garmentType:requestedGarmentType,measurements:numeric,tailoringRules:rules.trim()||DEFAULT_RULES,image:imageUrl,tailorFeedback:tailorNotes,previousAnalysis:analysis||undefined});
      const record=normalizeDeconstruction({...result,garment_type:requestedGarmentType,measurements:numeric,tailoring_rules:rules.trim()||DEFAULT_RULES,original_image_url:imageUrl,vision_analysis:analysis,tailor_reference_notes:tailorNotes});
      navigate('/deconstructions/result',{replace:true,state:{deconstruction:record}});setBusy(false);
      saveDeconstruction({user_id:user.id,garment_type:record.garment_type,measurements:numeric,tailoring_rules:rules.trim()||DEFAULT_RULES,original_image_url:imageUrl,pieces:record.pieces,reconstruction_svg:record.reconstruction_svg,reconstruction_image_url:record.reconstruction_image_url,cutting_table_svg:record.cutting_table_svg,construction_guide:record.construction_guide}).then(saved=>navigate('/deconstructions/'+saved.id,{replace:true,state:{deconstruction:{...record,id:saved.id,created_at:saved.created_at}}})).catch(saveError=>navigate('/deconstructions/result',{replace:true,state:{deconstruction:record,saveError:saveError?.message}}));
    }catch(e){setError(e.message||'Deconstruction failed.');setBusy(false)}
  };
  if(busy)return <div className="panel loading-panel"><span className="spinner" style={{width:42,height:42,borderWidth:4}}/><h2>{stage}</h2><p>Your image analysis and tailor notes are being used to prepare the board.</p></div>;
  const inventory=analysis?.visionPieces||[];
  const garmentName=analysis?.visionGarment||'Garment not yet identified';
  const notes=analysis?.visionConstruction||[];
  return <div><div className="page-heading"><div><Link to="/studio" className="muted" style={{fontSize:12,display:'inline-flex',gap:6,alignItems:'center'}}><ArrowLeft size={14}/> Back to studio</Link><span className="eyebrow" style={{display:'block',marginTop:18}}>New study · 01</span><h1>Garment deconstruction</h1><p>Upload a reference, review the AI vision breakdown, then refine it with your tailoring knowledge.</p></div></div>
    <form onSubmit={submit}><div className="form-layout">
      <section className="panel"><h2>01 · Garment reference</h2><label className="upload-box" htmlFor="garment-reference-file"><input id="garment-reference-file" className="upload-file-input" type="file" accept="image/*" onChange={e=>onSelectImage(e.target.files?.[0]||null)}/>{preview?<img src={preview} alt="Garment preview"/>:<div><UploadCloud size={27} color="#a1844c"/><strong>Choose a garment photo</strong><span>Tap to use your camera or select an image from your gallery.</span></div>}</label>
        {imageUrl&&<section className="vision-card"><div className="vision-card-head"><span className="eyebrow">Tailorix · Vision AI</span><span className="badge">AI analysis</span></div><h3>AI Vision Garment Breakdown</h3>
          {analysisBusy?<div className="analysis-status" role="status"><span className="spinner"/> Groq Vision analyzing garment...</div>:analysisError?<div className="error-banner" role="alert">{analysisError}</div>:<>
            <h4>{garmentName}</h4><p className="vision-category">{analysis?.category||(analysis?.garment_type?.confidence?`Identification confidence: ${analysis.garment_type.confidence}`:'')}</p>
            <h5>Construction notes</h5>{notes.length?<ul>{notes.map((n,i)=><li key={i}>{typeof n==='string'?n:<><strong>{n.feature||n.title||'Observation'}:</strong> {n.observation||n.notes||n.detail||JSON.stringify(n)}</>}</li>)}</ul>:<p>{analysis?.constructionDetails||analysis?.silhouetteSummary||'No specific construction notes were returned.'}</p>}
            <h5>Initial pattern-piece list</h5>{inventory.length?<ul>{inventory.map((p,i)=>typeof p==='string'?<li key={i}>{p}</li>:<li key={i}><strong>{p.name||p.piece_name||p.piece||p.component||'Pattern piece'}</strong>{(p.qty??p.quantity??p.likely_quantity)!==undefined&&<span> · Qty {p.qty??p.quantity??p.likely_quantity}</span>}<small>{p.cuttingNotes||p.cutting_notes||p.evidence||p.reason||p.role||p.notes||''}</small></li>)}</ul>:<p>No preliminary pieces were identified.</p>}
          </>}
          <div className="field vision-notes"><label>Tailor’s Reference &amp; Correction Notes</label><textarea rows="4" value={tailorNotes} onChange={e=>setTailorNotes(e.target.value)} placeholder="Correct the garment type, point out hidden panels, specify construction methods, or add details Groq should consider…"/></div>
          <button className="secondary-button" type="button" onClick={reanalyze} disabled={analysisBusy||!tailorNotes.trim()}><RefreshCw size={15}/> Re-analyze with my notes</button>
        </section>}
        <div className="field" style={{marginTop:16}}><label>Optional garment name / style hint</label><input value={garmentType} onChange={e=>setGarmentType(e.target.value)} placeholder="e.g. fitted corset gown, agbada, cargo trousers…"/></div>
        <div className="field"><label>Tailoring rules</label><textarea value={rules} onChange={e=>setRules(e.target.value)}/></div>
      </section>
      <section className="panel"><h2>02 · Optional custom measurements</h2><p className="muted" style={{fontSize:12}}>Defaults to Standard Block. Add only the measurements needed for this garment; leaving every field empty is allowed.</p><details className="measurements-details"><summary>Optional Custom Measurements (Defaults to Standard Block)</summary><div className="measurement-grid">{BASE_MEASUREMENTS.map(([key,label])=><div className="field" key={key}><label>{label}</label><input type="number" min="0" step="0.1" inputMode="decimal" value={measurements[key]||''} onChange={e=>setMeasurements(v=>({...v,[key]:e.target.value}))} placeholder="Optional"/></div>)}{customFields.map(f=><div className="field" key={f.key}><label>{f.label}</label><input type="number" min="0" step="0.1" value={measurements[f.key]||''} onChange={e=>setMeasurements(v=>({...v,[f.key]:e.target.value}))} placeholder="Optional"/></div>)}</div><div className="add-measurement-row"><input value={newField} onChange={e=>setNewField(e.target.value)} placeholder="Add a custom field (e.g. agbada width)"/><button type="button" className="secondary-button" onClick={addCustomField} disabled={!newField.trim()}><Plus size={14}/> Add field</button></div></details></section>
    </div>{error&&<div className="error-banner">{error}</div>}<div className="form-actions"><button className="primary-button" type="submit" disabled={!imageUrl||analysisBusy}><Sparkles size={16}/> Generate deconstruction <ArrowRight size={16}/></button></div></form>
  </div>;
}

export function DeconstructionBoardPage(){
  const {id}=useParams();const {user}=useAuth();const navigate=useNavigate();const location=useLocation();
  const [record,setRecord]=useState(()=>location.state?.deconstruction?normalizeDeconstruction(location.state.deconstruction):null);const [busy,setBusy]=useState(()=>!location.state?.deconstruction);
  const [error,setError]=useState('');const [zoom,setZoom]=useState(null);const [feedback,setFeedback]=useState('');const [refining,setRefining]=useState(false);const [saveStatus,setSaveStatus]=useState('');
  const [editedPieces,setEditedPieces]=useState(()=>location.state?.deconstruction?normalizeDeconstruction(location.state.deconstruction).pieces:[]);
  useEffect(()=>{if(location.state?.deconstruction){const next=normalizeDeconstruction(location.state.deconstruction);setRecord(next);setEditedPieces(next.pieces);setBusy(false);return;}if(id==='result'){setBusy(false);setError('This temporary result is no longer available.');return;}let live=true;getDeconstruction(id,user.id).then(data=>{if(live){const next=normalizeDeconstruction(data);setRecord(next);setEditedPieces(next.pieces)}}).catch(e=>{if(live)setError(e.message||'Unable to load this deconstruction.')}).finally(()=>{if(live)setBusy(false)});return()=>{live=false}},[id,user.id,location.state]);
  const patchPiece=(index,field,value)=>setEditedPieces(current=>current.map((piece,i)=>i===index?{...piece,[field]:value}:piece));
  const persist=async(nextRecord=record,nextPieces=editedPieces)=>{if(!nextRecord?.id){setSaveStatus('This board is not saved yet.');return;}setSaveStatus('Saving changes…');try{await updateDeconstruction(nextRecord.id,user.id,{pieces:nextPieces,reconstruction_svg:nextRecord.reconstruction_svg,reconstruction_image_url:nextRecord.reconstruction_image_url,cutting_table_svg:nextRecord.cutting_table_svg,construction_guide:nextRecord.construction_guide,tailoring_rules:nextRecord.tailoring_rules});setRecord(v=>({...v,...nextRecord,pieces:nextPieces}));setSaveStatus('Saved to your studio.')}catch(e){setSaveStatus(e.message||'Unable to save changes.')}};
  const regenerate=async()=>{if(!feedback.trim()||!record)return;setRefining(true);setSaveStatus('');try{const improved=normalizeDeconstruction(await createDeconstruction({garmentType:record.garment_type,measurements:record.measurements||{},tailoringRules:record.tailoring_rules||DEFAULT_RULES,image:record.original_image_url,tailorFeedback:feedback,previousAnalysis:{...record,pieces:editedPieces}}));const merged={...record,...improved,garment_type:improved.garment_type||record.garment_type,original_image_url:record.original_image_url,tailor_feedback:feedback};setRecord(merged);setEditedPieces(merged.pieces);setFeedback('');if(merged.id)await persist(merged,merged.pieces);else setSaveStatus('Improved version ready. Save it from this board when available.');}catch(e){setSaveStatus(e.message||'Regeneration failed.')}finally{setRefining(false)}};
  const download=()=>{const clean=safeSvg(record?.cutting_table_svg);if(!clean)return;const url=URL.createObjectURL(new Blob([clean],{type:'image/svg+xml'}));const a=document.createElement('a');a.href=url;a.download='tailorix-cutting-table.svg';a.click();URL.revokeObjectURL(url)};
  if(busy)return <div className="panel loading-panel"><span className="spinner"/></div>;if(error||!record)return <div className="panel"><div className="error-banner">{error||'Deconstruction not found.'}</div><button className="secondary-button" onClick={()=>navigate('/studio')}>Back to studio</button></div>;
  const guide=record.construction_guide||[];
  return <div>
    {location.state?.saveError&&<div className="notice-banner">Board is visible, but the initial save failed: {location.state.saveError}</div>}
    <div className="board-top"><div><Link to="/studio" className="muted" style={{fontSize:12,display:'inline-flex',alignItems:'center',gap:6}}><ArrowLeft size={14}/> Studio</Link><span className="eyebrow" style={{display:'block',marginTop:12}}>Deconstruction board · {dateLabel(record.created_at)}</span><h1>{record.garment_type}</h1></div><button className="secondary-button" onClick={()=>navigate('/new')}><Plus size={15}/> New study</button></div>
    <div className="board-grid"><section className="blueprint-card"><div className="blueprint-head"><h3>Original garment reference</h3></div><div className="blueprint-stage">{record.original_image_url?<img src={record.original_image_url} alt={record.garment_type}/>:<span className="muted">No reference image</span>}</div></section>
      <ReconstructionIllustration imageUrl={record.reconstruction_image_url} svg={record.reconstruction_svg} onZoom={()=>setZoom({title:'Reconstruction illustration',imageUrl:record.reconstruction_image_url,svg:record.reconstruction_svg})}/><Blueprint title="Digital cutting table" svg={record.cutting_table_svg} onZoom={()=>setZoom({title:'Digital cutting table',svg:record.cutting_table_svg})} onDownload={download}/>
      {guide.length>0&&<section className="panel"><h2>Construction guide</h2><ol className="guide-list">{guide.map((step,i)=><li key={i}><span>{i+1}</span><div>{step}</div></li>)}</ol></section>}
    </div>
    <h2 className="section-title">Pattern pieces breakdown <span className="muted" style={{fontSize:11,fontWeight:500}}>· {editedPieces.length} pieces</span></h2>
    <div className="pieces-grid">{editedPieces.map((piece,i)=><article className="piece-card editable-piece" key={piece.id||i}><div className="field"><label>Pattern piece title</label><input value={piece.name||''} onChange={e=>patchPiece(i,'name',e.target.value)}/></div><div className="piece-meta"><span className="badge">Cut × {piece.qty??1}</span><span className="badge">{piece.dimensions?.width??'Auto'} × {piece.dimensions?.height??'Auto'} {piece.dimensions?.unit||'cm'}</span></div><div className="field"><label>Tailor’s notes</label><textarea rows="3" value={piece.notes||''} onChange={e=>patchPiece(i,'notes',e.target.value)} placeholder="Add cutting, grainline, interfacing, or construction notes…"/></div></article>)}</div>
    <div className="panel board-refinement"><div className="eyebrow">Tailorix · Iterative drafting</div><h2>Tailor Feedback / Refinement Box</h2><p className="muted">Describe what needs correcting. Tailorix will receive your feedback together with the current pattern-piece output.</p><textarea rows="5" value={feedback} onChange={e=>setFeedback(e.target.value)} placeholder="e.g. The sleeve should be two-piece; add a separate cuff; the front panel needs a deeper dart…"/><div className="refinement-actions"><button className="primary-button" onClick={regenerate} disabled={refining||!feedback.trim()}><RefreshCw size={16}/> {refining?'Regenerating…':'Regenerate Better Version'}</button><button className="secondary-button" onClick={()=>persist()} disabled={!record.id}><PencilLine size={15}/> Save piece edits</button></div>{saveStatus&&<p className="save-status" role="status">{saveStatus}</p>}</div>
    {zoom&&<div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={zoom.title} onClick={()=>setZoom(null)}><div className="modal-content" onClick={e=>e.stopPropagation()}><div className="blueprint-head"><h3>{zoom.title}</h3><button className="icon-button" onClick={()=>setZoom(null)} aria-label="Close"><X size={18}/></button></div><div className="blueprint-stage">{zoom.imageUrl?<img src={zoom.imageUrl} alt="1:1 Technical CAD Reconstruction" className="w-full h-auto object-contain bg-white"/>:safeSvg(zoom.svg)?<div style={{width:'100%',height:'100%'}} dangerouslySetInnerHTML={{__html:safeSvg(zoom.svg)}}/>:<span className="muted">No illustration returned.</span>}</div></div></div>}
  </div>;
}
