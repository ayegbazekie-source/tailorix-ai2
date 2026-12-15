import React, { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowLeft, CheckCircle2, CircleAlert, Clock3, ExternalLink, Loader2, RefreshCw, Wifi, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { checkSupabaseConnection, isSupabaseConfigured } from '../services/supabaseClient';

const WORKER_URL = 'https://tailorix-intelligence.dkadristailoringservice.workers.dev';
const DECONSTRUCT_URL = `${WORKER_URL}/api/v1/deconstruct`;

const initialChecks = [
  { id: 'worker', label: 'Tailorix Intelligence', detail: 'Checking the API preflight response…', status: 'pending' },
  { id: 'cors', label: 'Browser CORS permissions', detail: 'Checking allowed origin, methods and headers…', status: 'pending' },
  { id: 'supabase-config', label: 'Supabase configuration', detail: 'Checking the frontend project settings…', status: 'pending' },
  { id: 'supabase', label: 'Supabase service connection', detail: 'Checking whether the authentication service responds…', status: 'pending' },
];

function StatusIcon({ status }) {
  if (status === 'pass') return <CheckCircle2 className="h-5 w-5 text-emerald-600" />;
  if (status === 'fail') return <XCircle className="h-5 w-5 text-rose-600" />;
  if (status === 'running') return <Loader2 className="h-5 w-5 animate-spin text-amber-600" />;
  return <Clock3 className="h-5 w-5 text-stone-400" />;
}

function CheckCard({ item }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="mt-0.5"><StatusIcon status={item.status} /></div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-stone-900">{item.label}</div>
        <p className="mt-1 break-words text-sm leading-5 text-stone-600">{item.detail}</p>
      </div>
      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
        item.status === 'pass' ? 'bg-emerald-50 text-emerald-700' :
        item.status === 'fail' ? 'bg-rose-50 text-rose-700' :
        item.status === 'running' ? 'bg-amber-50 text-amber-700' : 'bg-stone-100 text-stone-500'
      }`}>{item.status === 'pending' ? 'Waiting' : item.status}</span>
    </div>
  );
}

async function withTimeout(promise, ms = 12000) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Request timed out. Check your internet connection and try again.')), ms); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export default function ConnectionDiagnosticsPage() {
  const [checks, setChecks] = useState(initialChecks);
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState(null);

  const update = (id, patch) => setChecks(current => current.map(item => item.id === id ? { ...item, ...patch } : item));

  const runChecks = useCallback(async () => {
    if (running) return;
    setRunning(true);
    setChecks(initialChecks.map(item => ({ ...item, status: 'running' })));
    setLastRun(null);

    try {
      let workerResponse;
      try {
        workerResponse = await withTimeout(fetch(DECONSTRUCT_URL, {
          method: 'OPTIONS',
          headers: {
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'content-type, authorization',
          },
          cache: 'no-store',
        }));
        if (!workerResponse.ok && workerResponse.status !== 204) {
          throw new Error(`Worker returned HTTP ${workerResponse.status} to OPTIONS.`);
        }
        update('worker', { status: 'pass', detail: `Worker responded to OPTIONS with HTTP ${workerResponse.status}.` });

        const headers = workerResponse.headers;
        const origin = headers.get('access-control-allow-origin');
        const methods = headers.get('access-control-allow-methods') || '';
        const allowedHeaders = (headers.get('access-control-allow-headers') || '').toLowerCase();
        const missing = [];
        if (origin !== '*') missing.push('Access-Control-Allow-Origin: *');
        if (!methods.split(',').map(v => v.trim().toUpperCase()).includes('POST')) missing.push('POST in Access-Control-Allow-Methods');
        if (!methods.split(',').map(v => v.trim().toUpperCase()).includes('OPTIONS')) missing.push('OPTIONS in Access-Control-Allow-Methods');
        if (!allowedHeaders.includes('content-type')) missing.push('Content-Type in Access-Control-Allow-Headers');
        if (!allowedHeaders.includes('authorization')) missing.push('Authorization in Access-Control-Allow-Headers');
        if (missing.length) {
          update('cors', { status: 'fail', detail: `Missing or incorrect: ${missing.join(', ')}.` });
        } else {
          update('cors', { status: 'pass', detail: 'All required CORS headers are present: wildcard origin, GET/POST/OPTIONS methods, Content-Type and Authorization.' });
        }
      } catch (error) {
        update('worker', { status: 'fail', detail: error.message || 'Could not reach the Worker endpoint.' });
        update('cors', { status: 'fail', detail: 'CORS could not be verified because the browser could not complete the preflight request.' });
      }

      if (!isSupabaseConfigured()) {
        update('supabase-config', { status: 'fail', detail: 'VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is missing or invalid in this deployed build.' });
        update('supabase', { status: 'fail', detail: 'Skipped because Supabase is not configured.' });
      } else {
        update('supabase-config', { status: 'pass', detail: 'Supabase URL and publishable/anon key are present in this frontend build.' });
        try {
          const result = await withTimeout(checkSupabaseConnection());
          if (result.ok) {
            update('supabase', { status: 'pass', detail: `Supabase Auth health endpoint responded with HTTP ${result.status}.` });
          } else {
            update('supabase', { status: 'fail', detail: result.message || `Supabase Auth returned HTTP ${result.status}.` });
          }
        } catch (error) {
          update('supabase', { status: 'fail', detail: error.message || 'Could not reach the Supabase Auth service.' });
        }
      }
    } finally {
      setLastRun(new Date());
      setRunning(false);
    }
  }, [running]);

  useEffect(() => { runChecks(); }, []); // Run automatically when the page opens.

  const passed = checks.filter(item => item.status === 'pass').length;
  const failed = checks.filter(item => item.status === 'fail').length;

  return (
    <div className="min-h-full bg-[#f6f4ef] px-4 py-6 text-stone-900 sm:px-6">
      <div className="mx-auto max-w-2xl">
        <Link to="/cad" className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-stone-600 hover:text-stone-950">
          <ArrowLeft className="h-4 w-4" /> Back to Tailorix
        </Link>

        <div className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
          <div className="bg-[#171817] px-5 py-6 text-white sm:px-7">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10">
              <Activity className="h-5 w-5 text-amber-300" />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-amber-300">Tailorix AI · System check</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Connection diagnostics</h1>
            <p className="mt-2 max-w-lg text-sm leading-6 text-stone-300">A quick check of the live API and Supabase connection. No garment is submitted and no AI generation is triggered.</p>
          </div>

          <div className="grid grid-cols-3 gap-2 border-b border-stone-200 bg-stone-50 p-4 sm:p-5">
            <div className="rounded-xl bg-white p-3 text-center"><div className="text-2xl font-bold text-stone-900">{passed}/4</div><div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-stone-500">Passed</div></div>
            <div className="rounded-xl bg-white p-3 text-center"><div className="text-2xl font-bold text-rose-600">{failed}</div><div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-stone-500">Failed</div></div>
            <div className="rounded-xl bg-white p-3 text-center"><div className="text-2xl font-bold text-stone-900">{running ? '…' : '4'}</div><div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-stone-500">Checks</div></div>
          </div>

          <div className="space-y-3 p-4 sm:p-6">
            {checks.map(item => <CheckCard key={item.id} item={item} />)}
            <button onClick={runChecks} disabled={running} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-stone-700 disabled:cursor-wait disabled:opacity-60">
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {running ? 'Running checks…' : 'Run checks again'}
            </button>
            {lastRun && <p className="text-center text-xs text-stone-500">Last checked: {lastRun.toLocaleString()}</p>}
          </div>
        </div>

        <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-4 text-sm leading-6 text-stone-600">
          <div className="flex items-center gap-2 font-semibold text-stone-900"><Wifi className="h-4 w-4" /> What this test does</div>
          <p className="mt-2">It sends an OPTIONS preflight request to the deconstruction API and checks the CORS response headers. It also checks the Supabase Auth health endpoint. It does not create an account, access private records, upload photos, or start a deconstruction.</p>
          <div className="mt-3 space-y-1 text-xs">
            <div className="break-all">API: {DECONSTRUCT_URL}</div>
            <div>Supabase project settings are checked without displaying your key.</div>
          </div>
        </div>
        <a href="https://tailorix-intelligence.dkadristailoringservice.workers.dev" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-stone-500 hover:text-stone-900">
          Open API address <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
