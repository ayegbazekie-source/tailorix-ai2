import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../services/supabaseClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState({ plan_tier: 'free', credits_remaining: 10 });
  const refreshProfile = async (userId = user?.id) => { if (!userId) return; const { data, error } = await supabase.from('user_profiles').select('plan_tier,credits_remaining').eq('id', userId).single(); if (!error && data) setProfile(data); };
  const updateCredits = (remainingCredits, planTier) => setProfile(current => ({ ...current, ...(Number.isFinite(Number(remainingCredits)) ? { credits_remaining: Number(remainingCredits) } : {}), ...(planTier ? { plan_tier: planTier } : {}) }));

  useEffect(() => {
    if (!isSupabaseConfigured) { setLoading(false); return undefined; }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) { const nextUser = data.session?.user ?? null; setUser(nextUser); if (nextUser) refreshProfile(nextUser.id); setLoading(false); }
    }).catch(() => { if (active) setLoading(false); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null; setUser(nextUser);
      if (nextUser) refreshProfile(nextUser.id); else setProfile({ plan_tier: 'free', credits_remaining: 20 });
      setLoading(false);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password });
  // Use the active site origin so confirmation links follow the current deployment
  // (Pages preview/production today, official custom domain after it is connected).
  const signUp = (email, password) => supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: new URL('/studio', window.location.origin).toString()
    }
  });
  const signOut = () => supabase.auth.signOut();

  return <AuthContext.Provider value={{ user, loading, profile, refreshProfile, updateCredits, signIn, signUp, signOut }}>
    {children}
  </AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
