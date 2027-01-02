import { createClient } from '@supabase/supabase-js';

const getEnvVar = (key) => {
  if (typeof import.meta !== 'undefined' && import.meta?.env && import.meta.env[key] !== undefined) return import.meta.env[key];
  if (typeof process !== 'undefined' && process?.env && process.env[key] !== undefined) return process.env[key];
  return '';
};
const supabaseUrl = getEnvVar('VITE_SUPABASE_URL');
const supabaseAnonKey = getEnvVar('VITE_SUPABASE_ANON_KEY');
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith('https://') && !supabaseUrl.includes('placeholder'));
const isConfigured = isSupabaseConfigured;

export const invokeDeconstructGateway = async (options) => {
  try {
    let endpoint = '/api/deconstruct-garment';
    if (typeof window === 'undefined') endpoint = `http://127.0.0.1:${process.env.PORT || 3000}/api/deconstruct-garment`;
    const res = await fetch(endpoint, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(options?.body || {})});
    const data = await res.json();
    if (!res.ok || data.success === false) return {data,error:new Error(data?.message || (typeof data?.error === 'string' ? data.error : data?.error?.message) || `HTTP ${res.status} from /api/deconstruct-garment`)};
    return {data,error:null};
  } catch (err) {
    if (typeof window === 'undefined') {
      try {
        const {handleDeconstructRequest}=await import('../../server/deconstructGateway.ts');
        const result=await handleDeconstructRequest(options?.body || {});
        if(!result.success)return {data:result,error:new Error(result.message || (typeof result.error === 'string' ? result.error : result.error?.message) || 'Gateway error')};
        return {data:result,error:null};
      } catch (importErr) { /* Fall through to the original request error. */ }
    }
    return {data:null,error:err};
  }
};
const createFunctionsInterceptor = (originalFunctions) => ({
  invoke: async (functionName,options) => {
    if(functionName==='deconstruct-garment')return invokeDeconstructGateway(options);
    if(originalFunctions && typeof originalFunctions.invoke==='function')return originalFunctions.invoke(functionName,options);
    return {data:null,error:new Error(`Edge function ${functionName} not available`)};
  }
});
let client=null;
if(isConfigured){
  try{
    client=createClient(supabaseUrl,supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    const interceptor=createFunctionsInterceptor(client.functions);
    Object.defineProperty(client,'functions',{get:()=>interceptor,configurable:true,enumerable:true});
  }catch(err){console.warn('[Tailorix AI] Supabase initialization failed, activating in-memory client:',err);}
}
if(!client){
  const dummyInterceptor=createFunctionsInterceptor(null);
  client={
    auth:{
      getSession:async()=>({data:{session:null},error:null}),
      onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>{}}}}),
      signInWithPassword:async()=>({data:null,error:new Error('Supabase credentials not configured')}),
      signUp:async()=>({data:null,error:new Error('Supabase credentials not configured')}),
      signOut:async()=>({error:null})
    },
    from:()=>({
      select:()=>({eq:()=>({order:async()=>({data:[],error:null}),single:async()=>({data:null,error:null})}),order:async()=>({data:[],error:null}),single:async()=>({data:null,error:null})}),
      insert:async()=>({data:null,error:new Error('Supabase credentials not configured')}),
      update:()=>({eq:async()=>({error:null})}),
      delete:async()=>({data:null,error:null})
    }),
    storage: {
      from: () => ({
        upload: async () => ({ data: null, error: new Error('Supabase credentials not configured') }),
        getPublicUrl: () => ({ data: { publicUrl: '' } })
      })
    },
    functions:dummyInterceptor
  };
}
export const supabase=client;
const configuredApiUrl=(getEnvVar('VITE_API_URL')||'').replace(/\/$/,'');
export const API_BASE_URL=!configuredApiUrl||configuredApiUrl==='https://workers.dev'?'https://tailorix-intelligence.dkadristailoringservice.workers.dev':configuredApiUrl;

async function readApiResponse(response,label){
  const payload=await response.json().catch(()=>({}));
  const apiError=payload?.message||(typeof payload?.error==='string'?payload.error:payload?.error?.message);
  if(!response.ok||payload?.success===false||payload?.error)throw new Error(apiError||`${label} failed (HTTP ${response.status}).`);
  return payload;
}
export async function analyzeGarment(image,tailorNotes=''){
  const response=await fetch(`${API_BASE_URL}/api/v1/analyze`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image,tailorNotes})});
  return readApiResponse(response,'Garment analysis');
}
async function readSubscriptionApi(response,label){
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||payload?.success===false||payload?.error){
    const error=new Error(payload?.message||(typeof payload?.error==='string'?payload.error:payload?.error?.message)||`${label} failed (HTTP ${response.status}).`);
    error.status=response.status;error.code=typeof payload?.error==='string'?payload.error:payload?.error?.code||payload?.code;error.payload=payload;throw error;
  }
  return payload;
}
async function getSubscriptionAuthHeaders({forceRefresh=false}={}){
  let {data,error}=await supabase.auth.getSession();
  if(error)throw error;
  let session=data?.session;
  if(!session?.access_token)throw new Error('Your Tailorix session has expired. Please sign in again.');
  const expiresSoon=!session.expires_at||session.expires_at*1000<Date.now()+90_000;
  if(forceRefresh||expiresSoon){
    const refreshed=await supabase.auth.refreshSession();
    if(refreshed.error)throw refreshed.error;
    session=refreshed.data?.session||session;
  }
  return {'Content-Type':'application/json','Authorization':`Bearer ${session.access_token}`};
}
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
const pendingJobKey=userId=>`tailorix:pending-deconstruction-job:${userId}`;
export async function createDeconstruction({userId,garmentType,measurements,tailoringRules,image,tailorFeedback,previousAnalysis,renderMode,zoomImages,onJobUpdate}){
  const storageKey=pendingJobKey(userId);
  let jobId=null;
  try{jobId=window.localStorage.getItem(storageKey)}catch{}
  if(!jobId){
    const headers=await getSubscriptionAuthHeaders();
    const response=await fetch(`${API_BASE_URL}/api/v1/deconstruct/jobs`,{method:'POST',headers,body:JSON.stringify({userId,garmentType,measurements,tailoringRules,image,tailorFeedback,previousAnalysis,renderMode,zoomImages})});
    const job=await readSubscriptionApi(response,'Deconstruction');
    if(!job.jobId)throw new Error('The deconstruction service did not return a job ID. Please try again.');
    jobId=job.jobId;
    try{window.localStorage.setItem(storageKey,jobId)}catch{}
  }
  const startedAt=Date.now();
  let consecutiveNetworkErrors=0;
  let authRefreshAttempted=false;
  while(Date.now()-startedAt<15*60*1000){
    await wait(2500);
    try{
      let headers=await getSubscriptionAuthHeaders();
      let statusResponse=await fetch(`${API_BASE_URL}/api/v1/deconstruct/jobs/${encodeURIComponent(jobId)}`,{method:'GET',headers});
      if(statusResponse.status===401){
        headers=await getSubscriptionAuthHeaders({forceRefresh:true});
        statusResponse=await fetch(`${API_BASE_URL}/api/v1/deconstruct/jobs/${encodeURIComponent(jobId)}`,{method:'GET',headers});
        authRefreshAttempted=true;
      }
      if(statusResponse.status===401){
        const authError=new Error('Tailorix could not re-authenticate this session to retrieve the running job. The job ID has been preserved; sign in again and retry to resume checking it without submitting another job.');
        authError.code='authentication_failed';
        authError.status=401;
        throw authError;
      }
      const status=await readSubscriptionApi(statusResponse,'Deconstruction status');
      consecutiveNetworkErrors=0;
      authRefreshAttempted=false;
      if(typeof onJobUpdate==='function')onJobUpdate(status);
      if(status.status==='completed'){
        const result=status.result;
        if(!result||!Array.isArray(result.pieces))throw new Error('The completed deconstruction did not include pattern pieces. The job has completed; contact support before submitting another request.');
        try{window.localStorage.removeItem(storageKey)}catch{}
        return result;
      }
      if(status.status==='failed'){
        try{window.localStorage.removeItem(storageKey)}catch{}
        const error=new Error(status.error_message||status.message||'Deconstruction could not be completed. Please try again.');
        error.code=status.error_code||'deconstruction_failed';
        error.payload=status;
        throw error;
      }
      if(status.status!=='queued'&&status.status!=='processing')throw new Error('The deconstruction job returned an unknown status.');
    }catch(error){
      if(error?.code||error?.status)throw error;
      consecutiveNetworkErrors++;
      if(consecutiveNetworkErrors>=8)throw new Error('Connection to Tailorix was interrupted while checking your deconstruction. The job ID has been preserved; retry after reconnecting to resume checking without submitting another job.');
    }
  }
  throw new Error('Your deconstruction is still processing. Its job ID has been preserved; retry to resume checking before submitting another request.');
}
export async function consultTailorDoctor({userId,image,renderedReconstructionImage,renderMode,pieces,question,focusPiece,tapCoordinates,selectionRect,selectedCropImage}){
  const headers=await getSubscriptionAuthHeaders();
  const response=await fetch(`${API_BASE_URL}/api/v1/consult`,{method:'POST',headers,body:JSON.stringify({userId,image,renderedReconstructionImage,renderMode,pieces,question,focusPiece,tapCoordinates,selectionRect,selectedCropImage})});
  return readSubscriptionApi(response,'Tailor Doctor consultation');
}
export async function getUserProfile(userId){
  const {data,error}=await supabase.from('user_profiles').select('plan_tier,credits_remaining').eq('id',userId).single();
  if(error)throw error;return data;
}
export async function uploadGarmentPhoto(file,userId){
  const extension=file.name.split('.').pop()?.toLowerCase()||'jpg';
  const path=`${userId}/${crypto.randomUUID()}.${extension}`;
  const {error}=await supabase.storage.from('garment-uploads').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type||'image/jpeg'});
  if(error)throw error;
  const {data}=supabase.storage.from('garment-uploads').getPublicUrl(path);
  if(!data?.publicUrl)throw new Error('Photo uploaded, but its public URL could not be created.');
  return data.publicUrl;
}
export async function getDeconstructionAdditionalViews(deconstructionId){
  const headers=await getSubscriptionAuthHeaders();
  const response=await fetch(`${API_BASE_URL}/api/v1/deconstruct/${encodeURIComponent(deconstructionId)}/views`,{method:'GET',headers});
  const payload=await readSubscriptionApi(response,'Additional garment views');
  return Array.isArray(payload.views)?payload.views:[];
}
export async function saveDeconstructionAdditionalView({deconstructionId,viewLabel,imageUrl}){
  const headers=await getSubscriptionAuthHeaders();
  const response=await fetch(`${API_BASE_URL}/api/v1/deconstruct/${encodeURIComponent(deconstructionId)}/views`,{method:'POST',headers,body:JSON.stringify({viewLabel,imageUrl})});
  const payload=await readSubscriptionApi(response,'Save additional garment view');
  return payload.view;
}
export async function deleteDeconstructionAdditionalView({deconstructionId,viewLabel}){
  const headers=await getSubscriptionAuthHeaders();
  const response=await fetch(`${API_BASE_URL}/api/v1/deconstruct/${encodeURIComponent(deconstructionId)}/views/${encodeURIComponent(viewLabel)}`,{method:'DELETE',headers});
  return readSubscriptionApi(response,'Remove additional garment view');
}
export async function saveDeconstruction(record){
  const {data,error}=await supabase.from('deconstructions').insert(record).select('*').single();
  if(error)throw error;return data;
}
export async function updateDeconstruction(id,userId,changes){
  const {data,error}=await supabase.from('deconstructions').update(changes).eq('id',id).eq('user_id',userId).select('*').single();
  if(error)throw error;return data;
}
export async function getDeconstructions(userId){
  const {data,error}=await supabase.from('deconstructions').select('id,user_id,garment_type,measurements,tailoring_rules,original_image_url,pieces,reconstruction_svg,reconstruction_image_url,cutting_table_svg,construction_guide,created_at').eq('user_id',userId).order('created_at',{ascending:false});
  if(error)throw error;return data||[];
}
function ownedGarmentStoragePath(publicUrl,userId){
  if(typeof publicUrl!=='string'||!publicUrl)return null;
  try{
    const url=new URL(publicUrl);
    const project=new URL(supabaseUrl);
    const prefix='/storage/v1/object/public/garment-uploads/';
    if(url.protocol!=='https:'||url.origin!==project.origin||!url.pathname.startsWith(prefix))return null;
    const path=decodeURIComponent(url.pathname.slice(prefix.length));
    const segments=path.split('/');
    if(!path.startsWith(userId+'/')||segments.some(part=>!part||part==='.'||part==='..'||part.includes('\\')))return null;
    return path;
  }catch{return null;}
}
async function deleteOwnedGarmentFiles(urls,userId){
  const paths=[...new Set(urls.map(url=>ownedGarmentStoragePath(url,userId)).filter(Boolean))];
  if(!paths.length)return;
  const {error}=await supabase.storage.from('garment-uploads').remove(paths);
  if(error)throw error;
}
async function collectDeconstructionImageUrls(ids){
  if(!ids.length)return [];
  const {data,error}=await supabase.from('deconstructions').select('id,original_image_url').in('id',ids);
  if(error)throw error;
  const urls=(data||[]).map(row=>row.original_image_url).filter(Boolean);
  for(const id of ids){
    try{
      const views=await getDeconstructionAdditionalViews(id);
      urls.push(...views.map(view=>view.image_url).filter(Boolean));
    }catch(error){
      // Do not delete the parent record if its child image references could not be collected.
      throw new Error('Could not safely collect supporting images before deletion: '+(error.message||'request failed'));
    }
  }
  return urls;
}
export async function deleteDeconstruction(id,userId){
  const urls=await collectDeconstructionImageUrls([id]);
  const {data,error}=await supabase.from('deconstructions').delete().eq('id',id).eq('user_id',userId).select('id').single();
  if(error)throw error;
  if(!data?.id)throw new Error('The deconstruction was not found or could not be deleted.');
  await deleteOwnedGarmentFiles(urls,userId);
  return data;
}
export async function deleteAllDeconstructions(userId){
  const {data:records,error:readError}=await supabase.from('deconstructions').select('id,original_image_url').eq('user_id',userId);
  if(readError)throw readError;
  const ids=(records||[]).map(row=>row.id);
  const urls=(records||[]).map(row=>row.original_image_url).filter(Boolean);
  for(const id of ids){
    const views=await getDeconstructionAdditionalViews(id);
    urls.push(...views.map(view=>view.image_url).filter(Boolean));
  }
  const {data,error}=await supabase.from('deconstructions').delete().eq('user_id',userId).select('id');
  if(error)throw error;
  await deleteOwnedGarmentFiles(urls,userId);
  return data||[];
}
export async function getDeconstruction(id,userId){
  const {data,error}=await supabase.from('deconstructions').select('*').eq('id',id).eq('user_id',userId).single();
  if(error)throw error;return data;
}
export async function initializePaystackCheckout({userId,email,planCode}){
  const headers=await getSubscriptionAuthHeaders();
  const response=await fetch(`${API_BASE_URL}/api/v1/payments/paystack/initialize`,{method:'POST',headers,body:JSON.stringify({userId,email,planCode})});
  const payload=await readSubscriptionApi(response,'Paystack checkout');
  if(!payload.authorizationUrl)throw new Error('Paystack did not return an authorization URL.');
  return payload;
}

export async function chatWithTailorixAssistant({messages,research=false}){
  const headers=await getSubscriptionAuthHeaders();
  const response=await fetch(`${API_BASE_URL}/api/v1/assistant/chat`,{method:'POST',headers,body:JSON.stringify({messages,research})});
  return readSubscriptionApi(response,'Tailorix AI Assistant');
}
export async function transcribeTailorixAssistantAudio(audio){
  const headers=await getSubscriptionAuthHeaders();
  const response=await fetch(`${API_BASE_URL}/api/v1/assistant/transcribe`,{method:'POST',headers,body:JSON.stringify({audio})});
  return readSubscriptionApi(response,'Voice transcription');
}
