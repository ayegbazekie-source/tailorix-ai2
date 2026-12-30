import React, { useMemo, useRef, useState } from 'react';
import { Download, Expand, MessageCircle, Send, X, Target, Crown } from 'lucide-react';
import { consultTailorDoctor } from '../../services/supabaseClient';

function safeSvg(markup) {
  if (!markup || typeof markup !== 'string') return '';
  try {
    const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
    const root = doc.documentElement;
    if (root.tagName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return '';
    root.querySelectorAll('script,foreignObject,iframe,object,embed').forEach(node => node.remove());
    root.querySelectorAll('*').forEach(node => [...node.attributes].forEach(attr => {
      const value = attr.value.trim().toLowerCase(), name = attr.name.toLowerCase();
      if (name.startsWith('on') || ((name === 'href' || name === 'xlink:href') && /^(javascript:|data:text\/html)/.test(value))) node.removeAttribute(attr.name);
    }));
    return new XMLSerializer().serializeToString(root);
  } catch { return ''; }
}

export default function WorkerReconstructionPanel({ record, pieces, user, profile, updateCredits, doctorOnly = false }) {
  const [tap, setTap] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectionRect, setSelectionRect] = useState(null);
  const [draftRect, setDraftRect] = useState(null);
  const [selectedCropImage, setSelectedCropImage] = useState('');
  const [selectionBusy, setSelectionBusy] = useState(false);
  const selectionStart = useRef(null);
  const [doctorActive, setDoctorActive] = useState(false);
  const [focusPiece, setFocusPiece] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [zoomImage, setZoomImage] = useState('');
  const [svgZoom, setSvgZoom] = useState(false);
  
  const svg = useMemo(() => safeSvg(record?.cuttingTableSvg || record?.cutting_table_svg), [record]);
  const image = record?.reconstructionImageUrl || record?.reconstruction_image_url || '';
  const renderMode = record?.renderMode || (profile?.plan_tier === 'pro_max' ? 'ghost_3d' : 'cad_flat');
  const pending = record?.pendingOpenAiKey === true || !image;
  const inspections = Array.isArray(record?.zoomInspections) ? record.zoomInspections : [];
  const audit = record?.assemblyVerification || record?.assembly_verification || null;

  const imageContentBounds = img => {
    const bounds = img.getBoundingClientRect();
    const scale = Math.min(bounds.width / img.naturalWidth, bounds.height / img.naturalHeight);
    const width = img.naturalWidth * scale, height = img.naturalHeight * scale;
    return { left: bounds.left + (bounds.width - width) / 2, top: bounds.top + (bounds.height - height) / 2, width, height };
  };
  const normalizedPoint = (clientX, clientY, stage) => {
    const img = stage.querySelector('img');
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;
    const b = imageContentBounds(img);
    if (clientX < b.left || clientX > b.left + b.width || clientY < b.top || clientY > b.top + b.height) return null;
    return { x: (clientX - b.left) / b.width, y: (clientY - b.top) / b.height };
  };
  const cropSelectedRegion = async rect => {
    const bitmap = new Image(); bitmap.crossOrigin = 'anonymous'; bitmap.src = image;
    await new Promise((resolve, reject) => { bitmap.onload = resolve; bitmap.onerror = () => reject(new Error('Could not load the original garment image for cropping.')); });
    const sx = Math.floor(rect.x * bitmap.naturalWidth), sy = Math.floor(rect.y * bitmap.naturalHeight);
    const sw = Math.max(1, Math.min(bitmap.naturalWidth - sx, Math.ceil(rect.width * bitmap.naturalWidth)));
    const sh = Math.max(1, Math.min(bitmap.naturalHeight - sy, Math.ceil(rect.height * bitmap.naturalHeight)));
    const scale = Math.min(1, 1024 / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale)); canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image cropping is not supported in this browser.');
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.84);
  };
  const beginRegionSelection = event => {
    if (!selectionMode || !doctorActive || pending) return;
    const point = normalizedPoint(event.clientX, event.clientY, event.currentTarget);
    if (!point) return;
    event.preventDefault(); event.currentTarget.setPointerCapture?.(event.pointerId);
    selectionStart.current = point; setDraftRect({ x: point.x, y: point.y, width: 0, height: 0 });
  };
  const moveRegionSelection = event => {
    if (!selectionStart.current) return;
    const point = normalizedPoint(event.clientX, event.clientY, event.currentTarget);
    if (!point) return;
    const start = selectionStart.current;
    setDraftRect({ x: Math.min(start.x, point.x), y: Math.min(start.y, point.y), width: Math.abs(point.x-start.x), height: Math.abs(point.y-start.y) });
  };
  const finishRegionSelection = async event => {
    if (!selectionStart.current) return;
    const point = normalizedPoint(event.clientX, event.clientY, event.currentTarget);
    const start = selectionStart.current; selectionStart.current = null;
    if (!point) { setDraftRect(null); return; }
    const rect = { x: Math.min(start.x, point.x), y: Math.min(start.y, point.y), width: Math.abs(start.x-point.x), height: Math.abs(start.y-point.y) };
    rect.width = Math.abs(start.x-point.x);
    if (rect.width < 0.012 || rect.height < 0.012) { setDraftRect(null); return; }
    setSelectionBusy(true); setError('');
    try { const crop = await cropSelectedRegion(rect); setSelectionRect(rect); setSelectedCropImage(crop); setTap(null); setAnswer(null); }
    catch (err) { setError(err.message || 'Could not crop the selected garment region.'); }
    finally { setDraftRect(null); setSelectionBusy(false); }
  };

  const handleTap = event => {
    if (!doctorActive || selectionMode || pending || !image) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const coords = { x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)), y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)) };
    setTap(coords); setAnswer(null); setError('');
  };
  const selectedPiece = pieces.find(piece => piece.name === focusPiece) || null;
  const ask = async (preset = question) => {
    const prompt = preset.trim();
    if (!prompt || !record?.original_image_url) return;
    setBusy(true); setError(''); setAnswer(null);
    try {
      const result = await consultTailorDoctor({
        userId: user.id, image: record.original_image_url,
        renderedReconstructionImage: image || undefined, renderMode,
        pieces: { garmentType: record.garment_type || record.garmentType || 'Garment deconstruction', patternPieces: pieces, selectedPatternPiece: selectedPiece, constructionGuide: record.construction_guide || record.constructionGuide || [], seamInformation: selectedPiece?.seamInformation || selectedPiece?.seam_information || selectedPiece?.seams || [], assemblyRelationships: record.assemblyRelationships || record.assembly_relationships || record.assemblyGraph || null, reconstructionReferences: { reconstructionImageUrl: image || null, reconstructionSvg: record.reconstruction_svg || record.reconstructionSvg || null, cuttingTableSvg: record.cuttingTableSvg || record.cutting_table_svg || null }, touchedPart: { focusPiece: focusPiece || selectedPiece?.name || null, tapCoordinates: tap || null } }, question: prompt,
        focusPiece: focusPiece || undefined, tapCoordinates: tap || undefined, selectionRect: selectionRect || undefined, selectedCropImage: selectedCropImage || undefined
      });
      setAnswer(result); updateCredits(result.remainingCredits, result.planTier);
      if (result.pendingOpenAiKey) setError('Visual sewing illustration will appear once OpenAI billing is active. The written guidance is still available when returned.');
    } catch (err) {
      if (err.status === 402 || err.status === 403) window.dispatchEvent(new Event('tailorix:upgrade'));
      setError(err.message || 'Tailor Doctor could not respond.');
    } finally { setBusy(false); }
  };
  // Debounce completed region selections before starting the visual consultation.
  React.useEffect(() => {
    if (!doctorActive || !selectionRect || !selectedCropImage || selectionBusy || busy || pending) return;
    const prompt = focusPiece
      ? `Examine the selected region of the ${focusPiece}. Explain the visible construction, relevant seams and how this area should be assembled. Separate visible evidence from anything that cannot be confirmed.`
      : "Examine the selected garment region. Identify the visible pattern piece or construction area, explain its seams and attachment method, and give practical tailoring guidance. Separate visible evidence from anything that cannot be confirmed.";
    const timer = window.setTimeout(() => { setQuestion(prompt); ask(prompt); }, 700);
    return () => window.clearTimeout(timer);
  }, [doctorActive, selectionRect, selectedCropImage, selectionBusy, busy, pending, focusPiece]);
  if (doctorOnly) return <aside className="worker-doctor-card pattern-doctor-only">
    <div className="worker-card-head"><strong><MessageCircle size={16}/> Tailor Doctor · Pattern refinement</strong><span className="worker-credit-cost">1 credit / visual guide</span></div>
    <p className="muted">Discuss a drafted piece, seam, fit concern or construction question using this deconstruction’s existing garment and pattern context.</p>
    <label>Focus pattern piece</label>
    <select value={focusPiece} onChange={e=>setFocusPiece(e.target.value)}><option value="">General pattern consultation</option>{pieces.map((piece,i)=><option key={piece.id||i} value={piece.name}>{piece.name}</option>)}</select>
    <div className="worker-presets">{['Review this pattern piece for construction issues.','Explain how to join the selected seams.','What should I check before cutting this piece?'].map(item=><button type="button" key={item} onClick={()=>{setQuestion(item);ask(item)}}>{item}</button>)}</div>
    <textarea rows="4" value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Describe the pattern issue or ask for refinement guidance…"/>
    <button className="primary-button" disabled={busy||!question.trim()} onClick={()=>ask()}><Send size={14}/>{busy?'Consulting…':'Ask Tailor Doctor'}</button>
    {error&&<p className="worker-inline-note">{error}</p>}
    {answer&&<div className="worker-answer"><h3>{answer.answerSummary}</h3><p className="worker-answer-tier">{answer.planTier==='pro_max'?'Pro Max · 3D ghost-mannequin repair visual':'2D technical line-art repair visual'} · 3 ordered construction steps</p>
      {answer.researchUsed&&<div className="worker-research-sources"><strong>Live research used</strong>{(answer.researchSources||[]).map((source,i)=>{let href='';try{const parsed=new URL(source.url);if(parsed.protocol==='https:'||parsed.protocol==='http:')href=parsed.href}catch{}return href?<a key={href+i} href={href} target="_blank" rel="noopener noreferrer">{source.title||href} ↗</a>:null})}</div>}
      <ol>{(answer.steps||[]).slice(0,3).map((step,i)=><li key={step.stepNumber||i}><b>Step {i+1}: {step.title}</b><p>{step.instruction}</p></li>)}</ol>
      {answer.stepDiagramImageUrl?<button className="worker-diagram-button" onClick={()=>setZoomImage(answer.stepDiagramImageUrl)}><img src={answer.stepDiagramImageUrl} alt="Tailor Doctor three-step sewing illustration"/><span><Expand size={13}/> Tap to zoom illustration</span></button>:<p className="worker-inline-note">Three-step visual illustration is unavailable for this response.</p>}
    </div>}
    {zoomImage&&<div className="modal-backdrop" role="dialog" aria-modal="true" onClick={()=>setZoomImage('')}><div className="modal-content" onClick={e=>e.stopPropagation()}><div className="blueprint-head"><h3>Tailor Doctor visual guide</h3><button className="icon-button" onClick={()=>setZoomImage('')}><X size={18}/></button></div><div className="worker-zoom-stage"><img src={zoomImage} alt="Expanded Tailor Doctor visual guide"/></div></div></div>}
  </aside>;

  const downloadSvg = () => {
    if (!svg) return;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'tailorix-digital-cutting-table.svg'; anchor.click(); URL.revokeObjectURL(url);
  };
  return <section className="worker-workspace">
    <div className="worker-stage-heading"><span>STAGE 2</span><div><h2>Tier-aware visual reconstruction</h2><p>Enable touch inspection, then tap a seam, collar, joint or panel to focus Tailor Doctor on that location. Touch-to-zoom stays inactive outside Tailor Doctor.</p></div></div>
    <div className="worker-visual-grid worker-compare-grid">
      <section className="worker-source-reference"><div className="worker-card-head"><strong>Uploaded garment · reference</strong><button className="text-button" onClick={()=>record?.original_image_url&&setZoomImage(record.original_image_url)} disabled={!record?.original_image_url}><Expand size={13}/> Expand</button></div><div className="worker-source-image">{record?.original_image_url?<img src={record.original_image_url} alt="Original uploaded garment for comparison"/>:<span>Original reference unavailable</span>}</div></section>
      <div className="worker-visual-card">
        <div className="worker-card-head"><strong>{renderMode === 'ghost_3d' ? '3D Ghost Mannequin Studio' : '2D Clean Line-Art Reconstruction'}</strong><span className="worker-tier-badge">{renderMode === 'ghost_3d' ? 'PRO MAX · 3D' : '2D RECONSTRUCTION'}</span></div>
        {pending ? <div className="worker-render-placeholder"><Target size={28}/><strong>Visual rendering is preparing</strong><p>Visual rendering will appear once OpenAI billing is active — pattern pieces and seam audit below are live.</p></div> :
          <div className={`worker-image-stage${doctorActive ? " doctor-inspection-active" : ""}${selectionMode ? " worker-region-mode" : ""}`} onClick={handleTap} onPointerDown={beginRegionSelection} onPointerMove={moveRegionSelection} onPointerUp={finishRegionSelection} onPointerCancel={()=>{selectionStart.current=null;setDraftRect(null)}} role="button" tabIndex={0} aria-label="Tap a point or draw a rectangle around a garment detail" onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') handleTap(e); }}>
            <img src={image} alt={renderMode === 'ghost_3d' ? '3D Ghost Mannequin reconstruction' : '2D clean line-art reconstruction'}/><button type="button" className="worker-image-expand" onClick={e=>{e.stopPropagation();setZoomImage(image)}} aria-label="Expand reconstruction image"><Expand size={16}/></button>
            {tap && <span className="worker-tap-pin" style={{left:(tap.x*100)+'%',top:(tap.y*100)+'%'}}><Target size={22}/></span>}
            {(selectionRect || draftRect) && <span className="worker-region-selection" style={{left:((selectionRect||draftRect).x*100)+'%',top:((selectionRect||draftRect).y*100)+'%',width:((selectionRect||draftRect).width*100)+'%',height:((selectionRect||draftRect).height*100)+'%'}}/>}
            {doctorActive&&<span className="worker-tap-hint">{selectionMode?'Drag to outline a garment detail':'Tap a seam or panel to inspect'}</span>}
          </div>}
        {profile?.plan_tier !== 'pro_max' && <button className="worker-upgrade-prompt" onClick={() => window.dispatchEvent(new Event('tailorix:upgrade'))}><Crown size={14}/> 3D Ghost Mannequin available on Pro Max</button>}
        {tap && <p className="worker-coordinates">Selected point · X {tap.x.toFixed(3)} · Y {tap.y.toFixed(3)}</p>}
        {selectionRect && <div className="worker-region-summary">Selected region · X {selectionRect.x.toFixed(3)} · Y {selectionRect.y.toFixed(3)} · W {selectionRect.width.toFixed(3)} · H {selectionRect.height.toFixed(3)} <button type="button" onClick={()=>{setSelectionRect(null);setSelectedCropImage('');setAnswer(null)}}>Clear</button></div>}
        {selectionBusy && <p className="worker-inline-note" role="status">Preparing your selected region…</p>}{busy && <p className="worker-inline-note" role="status">Please wait — Tailor Doctor is examining this garment detail. This may take a little while.</p>}
      </div>
      <aside className="worker-doctor-card">
        <div className="worker-card-head"><strong><MessageCircle size={16}/> Tailor Doctor</strong><span className="worker-credit-cost">1 credit / visual guide</span></div><button type="button" className={`doctor-inspection-toggle${doctorActive ? " active" : ""}`} onClick={()=>{setDoctorActive(v=>!v);setSelectionMode(false);setDraftRect(null);setTap(null);setSelectionRect(null);setSelectedCropImage('');setAnswer(null)}}><Target size={15}/>{doctorActive?"Inspection active · tap to pause":"Enable garment inspection"}</button>
        {doctorActive && <div className="worker-selection-tools"><button type="button" className={!selectionMode?'active':''} onClick={()=>setSelectionMode(false)}>Tap a point</button><button type="button" className={selectionMode?'active':''} onClick={()=>{setSelectionMode(true);setTap(null)}}>Draw a region</button></div>}
        <label>Focus pattern piece</label><select value={focusPiece} onChange={e=>setFocusPiece(e.target.value)}><option value="">Auto-detect from tap</option>{pieces.map((piece,i)=><option key={piece.id||i} value={piece.name}>{piece.name}</option>)}</select>
        <div className="worker-presets">{['How do I join this seam?','How is this collar/facing attached?','Show dart/pleat folding order'].map(item=><button type="button" key={item} onClick={()=>{setQuestion(item);ask(item)}}>{item}</button>)}</div>
        <textarea rows="3" value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about the selected seam, joint, collar or panel…"/>
        <button className="primary-button" disabled={busy||!question.trim()} onClick={()=>ask()}><Send size={14}/>{busy?'Consulting…':'Ask Tailor Doctor'}</button>
        {error && <p className="worker-inline-note">{error}</p>}
        {answer && <div className="worker-answer"><h3>{answer.answerSummary}</h3><p className="worker-answer-tier">{answer.planTier === 'pro_max' ? 'Pro Max · 3D ghost-mannequin repair visual' : '2D technical line-art repair visual'} · 3 ordered construction steps</p>
          {answer.researchUsed && <div className="worker-research-sources"><strong>Live research used</strong>{(answer.researchSources||[]).map((source,i)=>{let href='';try{const parsed=new URL(source.url);if(parsed.protocol==='https:'||parsed.protocol==='http:')href=parsed.href;}catch{}return href?<a key={href+i} href={href} target="_blank" rel="noopener noreferrer">{source.title||href} ↗</a>:null;})}</div>}
          {answer.researchNotice && <p className="worker-inline-note">{answer.researchNotice}</p>}
          <ol>{(answer.steps||[]).slice(0,3).map((step,i)=><li key={step.stepNumber||i}><b>Step {i+1}: {step.title}</b><p>{step.instruction}</p></li>)}</ol>
          {answer.stepDiagramImageUrl ? <button className="worker-diagram-button" onClick={()=>setZoomImage(answer.stepDiagramImageUrl)}><img src={answer.stepDiagramImageUrl} alt="Tailor Doctor three-step sewing illustration"/><span><Expand size={13}/> Tap to zoom illustration</span></button> : <p className="worker-inline-note">Three-step visual illustration will appear when OpenAI image generation is active.</p>}
        </div>}
      </aside>
    </div>
    <div className="worker-stage-heading"><span>STAGE 1</span><div><h2>Micro-zoom seam inspection</h2><p>Groq global and close-up structural observations returned by the Worker.</p></div></div>
    {inspections.length ? <div className="worker-inspection-grid">{inspections.map((item,i)=><article key={i}><b>{item.zone || 'Inspection zone'}</b><span>{item.seamType || 'Seam detail'}</span><p>{item.closeUpObservation}</p><small>{item.constructionNotes}</small></article>)}</div> : <p className="worker-empty-note">No zoomInspections were returned for this deconstruction.</p>}
    <div className="worker-stage-heading"><span>STAGE 3</span><div><h2>Pattern drafting &amp; reverse-assembly seam audit</h2><p>Deterministic cutting-table output and Worker assembly checks.</p></div></div>
    <div className="worker-stage-three">
      <section className="worker-visual-card"><div className="worker-card-head"><strong>Digital Cutting Table</strong><div><button className="text-button" onClick={()=>setSvgZoom(true)} disabled={!svg}><Expand size={13}/> Tap to zoom</button><button className="text-button" onClick={downloadSvg} disabled={!svg}><Download size={13}/> Download SVG</button></div></div>
        <div className="worker-svg-stage">{svg ? <div dangerouslySetInnerHTML={{__html:svg}}/> : <span>Cutting-table SVG has not been returned.</span>}</div>
      </section>
      <section className="worker-audit-card"><div className="worker-card-head"><strong>Reverse-Assembly Seam Audit</strong><span className={audit?.verified ? 'worker-audit-pass' : 'worker-audit-review'}>{audit?.verified ? 'VERIFIED' : 'REVIEW'}</span></div>
        {audit ? <><strong className="worker-match-score">Match score: {audit.matchScore ?? 'Not supplied'}</strong><h4>Seam checks</h4><ul>{(audit.seamChecks||[]).map((check,i)=><li key={i}>{check}</li>)}</ul><h4>Assembly order</h4><ol>{(audit.assemblyOrder||[]).map((step,i)=><li key={i}>{step}</li>)}</ol></> : <p>Seam audit details were not included in this API response. No 1:1 verification is claimed.</p>}
      </section>
    </div>
    {zoomImage && <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={()=>setZoomImage('')}><div className="modal-content" onClick={e=>e.stopPropagation()}><div className="blueprint-head"><h3>Expanded image view</h3><button className="icon-button" onClick={()=>setZoomImage('')}><X size={18}/></button></div><div className="worker-zoom-stage"><img src={zoomImage} alt="Zoomed three-step sewing illustration"/></div></div></div>}
    {svgZoom && <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={()=>setSvgZoom(false)}><div className="modal-content" onClick={e=>e.stopPropagation()}><div className="blueprint-head"><h3>Digital Cutting Table</h3><button className="icon-button" onClick={()=>setSvgZoom(false)}><X size={18}/></button></div><div className="worker-zoom-stage" dangerouslySetInnerHTML={{__html:svg}}/></div></div>}
  </section>;
}
