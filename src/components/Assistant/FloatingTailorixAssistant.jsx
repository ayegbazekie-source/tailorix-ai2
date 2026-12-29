import React, { useEffect, useRef, useState } from 'react';
import { Bot, MessageCircle, Mic, MicOff, Send, X, Scissors, Globe2, Loader2, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { chatWithTailorixAssistant, transcribeTailorixAssistantAudio } from '../../services/supabaseClient';

const toDataUrl = blob => new Promise((resolve,reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error('The recorded audio could not be read.'));
  reader.readAsDataURL(blob);
});

function renderInlineMarkdown(text,keyPrefix='inline') {
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|\x60[^\x60]+\x60|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g;
  return text.split(pattern).filter(Boolean).map((part,index)=>{
    const key=keyPrefix+'-'+index;
    if(part.startsWith('**')&&part.endsWith('**')) return <strong key={key}>{part.slice(2,-2)}</strong>;
    if(part.startsWith('__')&&part.endsWith('__')) return <strong key={key}>{part.slice(2,-2)}</strong>;
    if(part.startsWith('*')&&part.endsWith('*')) return <em key={key}>{part.slice(1,-1)}</em>;
    if(part.startsWith('_')&&part.endsWith('_')) return <em key={key}>{part.slice(1,-1)}</em>;
    if(part.startsWith('`')&&part.endsWith('`')) return <code key={key}>{part.slice(1,-1)}</code>;
    const link=part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if(link){const href=safeSourceUrl(link[2]);return href?<a key={key} href={href} target="_blank" rel="noopener noreferrer">{link[1]}</a>:link[1];}
    return part;
  });
}

function renderFormattedAnswer(content='') {
  const lines=String(content).replace(/\r/g,'').split('\n');
  const blocks=[];
  let paragraph=[];
  let list=[];
  let listType='';
  const flushParagraph=()=>{if(paragraph.length){blocks.push({type:'p',text:paragraph.join(' ')});paragraph=[];}};
  const flushList=()=>{if(list.length){blocks.push({type:listType,items:list});list=[];listType='';}};
  lines.forEach((raw)=>{
    const line=raw.trim();
    if(!line){flushParagraph();flushList();return;}
    const heading=line.match(/^(#{1,3})\s+(.+)$/);
    if(heading){flushParagraph();flushList();blocks.push({type:'h'+heading[1].length,text:heading[2]});return;}
    const bullet=line.match(/^[-*+]\s+(.+)$/);
    const numbered=line.match(/^\d+[.)]\s+(.+)$/);
    if(bullet||numbered){
      flushParagraph();
      const type=bullet?'ul':'ol';
      if(listType&&listType!==type)flushList();
      listType=type;list.push((bullet||numbered)[1]);return;
    }
    flushList();
    const sectionTitle=line.match(/^\*\*(\d+[.)]?\s+[^*]+)\*\*$/);
    if(sectionTitle){flushParagraph();blocks.push({type:'h3',text:sectionTitle[1]});return;}
    if(/^---+$/.test(line)){flushParagraph();blocks.push({type:'hr'});return;}
    paragraph.push(line);
  });
  flushParagraph();flushList();
  return blocks.map((block,index)=>{
    const key='answer-block-'+index;
    if(block.type==='hr')return <hr key={key}/>;
    if(block.type==='h1')return <h2 key={key}>{renderInlineMarkdown(block.text,key)}</h2>;
    if(block.type==='h2')return <h3 key={key}>{renderInlineMarkdown(block.text,key)}</h3>;
    if(block.type==='h3')return <h4 key={key}>{renderInlineMarkdown(block.text,key)}</h4>;
    if(block.type==='ul'||block.type==='ol'){
      const List=block.type==='ul'?'ul':'ol';
      return <List key={key}>{block.items.map((item,itemIndex)=><li key={itemIndex}>{renderInlineMarkdown(item,key+'-'+itemIndex)}</li>)}</List>;
    }
    return <p key={key}>{renderInlineMarkdown(block.text,key)}</p>;
  });
}

function safeSourceUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''; }
  catch { return ''; }
}

/** Studio-wide professional tailoring assistant. Photo analysis stays in Deconstruct. */
export default function FloatingTailorixAssistant() {
  const [open,setOpen] = useState(false);
  const [expanded,setExpanded] = useState(false);
  const [draft,setDraft] = useState('');
  const [messages,setMessages] = useState([]);
  const [research,setResearch] = useState(false);
  const [busy,setBusy] = useState(false);
  const [recording,setRecording] = useState(false);
  const [transcribing,setTranscribing] = useState(false);
  const [error,setError] = useState('');
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({behavior:'smooth'}); },[messages,busy,error,open]);
  useEffect(() => () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
    streamRef.current?.getTracks().forEach(track=>track.stop());
  },[]);

  const send = async event => {
    event?.preventDefault();
    const value = draft.trim();
    if (!value || busy || transcribing) return;
    const next = [...messages,{role:'user',content:value}];
    setMessages(next); setDraft(''); setError(''); setBusy(true);
    try {
      const result = await chatWithTailorixAssistant({messages:next.slice(-12).map(({role,content})=>({role,content})),research});
      if (!result?.answer) throw new Error('The Assistant returned an empty response. Please try again.');
      setMessages(current=>[...current,{role:'assistant',content:result.answer,sources:Array.isArray(result.sources)?result.sources:[],researchUsed:result.researchUsed===true}]);
    } catch (err) {
      setError(err.message || 'The Assistant could not respond. Please try again.');
    } finally { setBusy(false); }
  };

  const startRecording = async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is not supported by this browser. You can type your question instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:true});
      streamRef.current = stream;
      const preferred = ['audio/webm;codecs=opus','audio/webm','audio/mp4'];
      const mimeType = preferred.find(type=>MediaRecorder.isTypeSupported?.(type));
      const recorder = new MediaRecorder(stream,mimeType?{mimeType}:undefined);
      recorderRef.current = recorder; chunksRef.current = [];
      recorder.ondataavailable = event => { if(event.data?.size) chunksRef.current.push(event.data); };
      recorder.onerror = () => setError('Recording failed. Please try again or type your question.');
      recorder.onstop = async () => {
        stream.getTracks().forEach(track=>track.stop()); streamRef.current = null;
        const audioMimeType = (recorder.mimeType || 'audio/webm').split(';')[0].trim();
        const blob = new Blob(chunksRef.current,{type:audioMimeType});
        chunksRef.current = [];
        if (!blob.size) { setError('No audio was captured. Please try again.'); return; }
        if (blob.size > 20*1024*1024) { setError('This recording is over the 20 MB limit. Please record a shorter question.'); return; }
        setTranscribing(true);
        try {
          const audio = await toDataUrl(blob);
          const result = await transcribeTailorixAssistantAudio(audio);
          if (result?.text?.trim()) setDraft(current=>current ? current+' '+result.text.trim() : result.text.trim());
          else setError('No speech was detected. Please try again.');
        } catch(err) { setError(err.message || 'Voice transcription failed.'); }
        finally { setTranscribing(false); }
      };
      recorder.start(); setRecording(true);
    } catch(err) {
      setError(err.name==='NotAllowedError'?'Microphone access was denied. Allow microphone access or type your question.':(err.message||'Could not access the microphone.'));
    }
  };

  const stopRecording = () => {
    const recorder=recorderRef.current;
    if(recorder && recorder.state!=='inactive'){recorder.stop();setRecording(false);}
  };

  return <>
    <button type="button" className="tailorix-assistant-fab" onClick={()=>setOpen(v=>!v)} aria-label={open?'Close Tailorix AI Assistant':'Open Tailorix AI Assistant'} aria-expanded={open}>
      {open?<X size={21}/>:<><Bot size={20}/><span>AI Assistant</span></>}
    </button>
    {open&&<section className={`tailorix-assistant-panel${expanded ? " is-expanded" : ""}`} role="dialog" aria-modal="false" aria-label="Tailorix AI Assistant">
      <header className="tailorix-assistant-head">
        <div className="tailorix-assistant-avatar"><Bot size={19}/></div>
        <div><strong>Tailorix AI Assistant</strong><small>Professional tailoring companion</small></div>
        <div className="tailorix-assistant-head-actions"><button type="button" className="icon-button" onClick={()=>setExpanded(v=>!v)} aria-label="Expand or minimize assistant">{expanded ? "↙" : "↗"}</button><button type="button" className="icon-button" onClick={()=>{setOpen(false);setExpanded(false)}} aria-label="Close assistant"><X size={17}/></button></div>
      </header>
      <div className="tailorix-assistant-messages" aria-live="polite">
        {!messages.length&&<div className="tailorix-assistant-welcome"><span className="eyebrow">TAILORIX INTELLIGENCE</span><h3>How can I help with your tailoring work?</h3><p>Ask about pattern drafting, garment construction, sewing methods, fitting and finishing. Turn on Live Research when you need current information from the wider web.</p></div>}
        {messages.map((message,index)=><article className={message.role==='user'?'tailorix-assistant-user-turn':'tailorix-assistant-answer-turn'} key={index}>
          {message.role==='assistant'&&<span className="tailorix-assistant-answer-label"><Sparkles size={12}/> TAILORIX ASSISTANT</span>}
          <div className={message.role==='user'?'tailorix-assistant-user-message':'tailorix-assistant-answer'}>{message.role==='assistant'?renderFormattedAnswer(message.content):message.content}</div>
          {message.sources?.length>0&&<div className="tailorix-assistant-sources"><strong><Globe2 size={13}/> Research sources</strong>{message.sources.map((source,i)=>{const href=safeSourceUrl(source.url);return href?<a key={href+i} href={href} target="_blank" rel="noopener noreferrer"><span className="assistant-source-copy"><b>{source.title||new URL(href).hostname}</b><small>{new URL(href).hostname}</small></span><span>↗</span></a>:null;})}</div>}
        </article>)}
        {busy&&<div className="tailorix-assistant-loading"><Loader2 size={16}/> {research?'Researching and preparing an answer…':'Preparing your answer…'}</div>}
        {error&&<div className="tailorix-assistant-error" role="alert">{error}</div>}
        <Link className="tailorix-assistant-deconstruct-link" to="/new" onClick={()=>setOpen(false)}><Scissors size={15}/> Open Deconstruct to analyse a garment</Link>
        <div ref={bottomRef}/>
      </div>
      <form className="tailorix-assistant-compose" onSubmit={send}>
        <label className="tailorix-assistant-research-toggle"><input type="checkbox" checked={research} onChange={e=>setResearch(e.target.checked)} disabled={busy}/><Globe2 size={14}/><span>Live Research</span><small>{research?'Web sources enabled':'Use web sources for current questions'}</small></label>
        <textarea rows="2" value={draft} onFocus={()=>setExpanded(true)} onChange={e=>setDraft(e.target.value)} placeholder="Write a tailoring question…" aria-label="Tailoring question" disabled={busy||transcribing}/>
        <div>
          <button type="button" className={recording?'tailorix-assistant-recording':'tailorix-assistant-voice'} onClick={recording?stopRecording:startRecording} disabled={busy||transcribing} aria-label={recording?'Stop recording':'Record a voice question'}>
            {transcribing?<><Loader2 size={16} className="tailorix-spin"/> Transcribing…</>:recording?<><MicOff size={16}/> Stop recording</>:<><Mic size={16}/> Voice</>}
          </button>
          <button type="submit" className="primary-button" disabled={!draft.trim()||busy||transcribing}><Send size={15}/>{busy?'Sending…':'Send'}</button>
        </div>
        <small>For photo-based garment analysis, use Deconstruct. Independent chat does not accept image uploads.</small>
      </form>
    </section>}
  </>;
}
