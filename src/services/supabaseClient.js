import { createClient } from '@supabase/supabase-js';
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
export const isSupabaseConfigured = Boolean(supabaseUrl.startsWith('https://') && supabaseAnonKey && !supabaseUrl.includes('placeholder'));
export const supabase = isSupabaseConfigured ? createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
const configuredApiUrl = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const API_BASE_URL = !configuredApiUrl || configuredApiUrl === 'https://workers.dev' ? 'https://tailorix-intelligence.dkadristailoringservice.workers.dev' : configuredApiUrl;
export async function createDeconstruction({ garmentType, measurements, tailoringRules, image }) {
  const response = await fetch(`${API_BASE_URL}/api/v1/deconstruct`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ garmentType, measurements, tailoringRules, image }) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error?.message || payload?.message || `Deconstruction failed (HTTP ${response.status}).`);
  if (!Array.isArray(payload.pieces)) throw new Error('The API response did not include pattern pieces. Please try again.');
  return payload;
}
export async function uploadGarmentPhoto(file, userId) {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from('garment-uploads').upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type || 'image/jpeg' });
  if (error) throw error;
  const { data } = supabase.storage.from('garment-uploads').getPublicUrl(path);
  if (!data?.publicUrl) throw new Error('Photo uploaded, but its public URL could not be created.');
  return data.publicUrl;
}
export async function saveDeconstruction(record) {
  const { data, error } = await supabase.from('deconstructions').insert(record).select('*').single();
  if (error) throw error;
  return data;
}
export async function getDeconstructions(userId) {
  const { data, error } = await supabase.from('deconstructions').select('id,user_id,garment_type,measurements,tailoring_rules,original_image_url,pieces,reconstruction_svg,cutting_table_svg,construction_guide,created_at').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}
export async function getDeconstruction(id, userId) {
  const { data, error } = await supabase.from('deconstructions').select('*').eq('id', id).eq('user_id', userId).single();
  if (error) throw error;
  return data;
}
