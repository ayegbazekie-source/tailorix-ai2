import React, { useState } from 'react';
import { Bot, MessageCircle, Mic, Send, X, Scissors, Globe2 } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Studio-wide Assistant entry point.
 * The current Worker exposes /api/v1/consult for image-grounded Tailor Doctor only.
 * General chat/research and Whisper transcription are intentionally not simulated here.
 */
export default function FloatingTailorixAssistant() {
  const [open,setOpen]=useState(false);
  const [draft,setDraft]=useState('');
  const [messages,setMessages]=useState([]);
  const [notice,setNotice]=useState('General tailoring chat, live research and voice transcription are not yet exposed by the connected Worker. Your deconstruction-linked Tailor Doctor remains available on each result board.');
  const send=()=>{
    const value=draft.trim(); if(!value)return;
    setMessages(current=>[...current,{role:'user',text:value}]);
    setDraft('');
    setNotice('This message has not been sent: the Worker currently has no general assistant endpoint. No simulated answer or fabricated research was generated.');
  };
  return <>
    <button type="button" className="tailorix-assistant-fab" onClick={()=>setOpen(v=>!v)} aria-label={open?'Close Tailorix AI Assistant':'Open Tailorix AI Assistant'} aria-expanded={open}>
      {open?<X size={21}/>:<><Bot size={20}/><span>AI Assistant</span></>}
    </button>
    {open&&<section className="tailorix-assistant-panel" role="dialog" aria-modal="false" aria-label="Tailorix AI Assistant">
      <header className="tailorix-assistant-head"><div className="tailorix-assistant-avatar"><Bot size={19}/></div><div><strong>Tailorix AI Assistant</strong><small>Professional tailoring companion</small></div><button type="button" className="icon-button" onClick={()=>setOpen(false)} aria-label="Close assistant"><X size={17}/></button></header>
      <div className="tailorix-assistant-messages">
        <div className="tailorix-assistant-welcome"><span className="eyebrow">TAILORIX INTELLIGENCE</span><h3>How can I help with your tailoring work?</h3><p>Ask about pattern drafting, construction, sewing methods and garment finishing. For photo-based analysis, use Deconstruct.</p></div>
        {messages.map((message,index)=><div className="tailorix-assistant-user-message" key={index}>{message.text}</div>)}
        <div className="tailorix-assistant-status" role="status"><Globe2 size={16}/><p>{notice}</p></div>
        <Link className="tailorix-assistant-deconstruct-link" to="/new" onClick={()=>setOpen(false)}><Scissors size={15}/> Open Deconstruct to analyse a garment</Link>
      </div>
      <form className="tailorix-assistant-compose" onSubmit={e=>{e.preventDefault();send();}}>
        <textarea rows="2" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Write a tailoring question…" aria-label="Tailoring question"/>
        <div><button type="button" className="tailorix-assistant-voice" disabled title="Groq Whisper transcription is not yet exposed by the Worker"><Mic size={17}/> Voice unavailable</button><button type="submit" className="primary-button" disabled={!draft.trim()}><Send size={15}/> Send</button></div>
        <small>No garment photo uploads in the independent Assistant.</small>
      </form>
    </section>}
  </>;
}
