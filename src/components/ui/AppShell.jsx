import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Scissors, Plus, LayoutDashboard, LogOut, UserRound, X, Crown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { initializePaystackCheckout } from '../../services/supabaseClient';
import FloatingTailorixAssistant from '../Assistant/FloatingTailorixAssistant';

export function AppShell({ children }) {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const [currency,setCurrency] = React.useState(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone==='Africa/Lagos'?'NGN':'USD'}catch{return 'NGN'}});
  const [checkoutBusy,setCheckoutBusy] = React.useState('');
  const [checkoutError,setCheckoutError] = React.useState('');
  const [upgradeOpen, setUpgradeOpen] = React.useState(false);
  React.useEffect(() => { const open = () => setUpgradeOpen(true); window.addEventListener('tailorix:upgrade', open); return () => window.removeEventListener('tailorix:upgrade', open); }, []);
  const tier = profile?.plan_tier || 'free';
  const tierLabel = tier === 'pro_max' ? 'PRO MAX' : tier.toUpperCase();
  const location = useLocation();
  const navigate = useNavigate();
  const active = location.pathname === '/studio' ? 'studio' : location.pathname === '/new' ? 'new' : location.pathname === '/history' ? 'history' : 'studio';
  const leave = async () => { await signOut(); navigate('/login', { replace: true }); };
  React.useEffect(()=>{if(location.search.includes('payment=success')){refreshProfile?.(user?.id);setUpgradeOpen(false);}},[location.search,user?.id]);
  const checkout = async planCode => { if(!user?.id||!user?.email){setCheckoutError('Please sign in with your account email before checkout.');return;}setCheckoutBusy(planCode);setCheckoutError('');try{const result=await initializePaystackCheckout({userId:user.id,email:user.email,planCode});window.location.href=result.authorizationUrl;}catch(error){setCheckoutError(error.message||'Unable to start Paystack checkout.');}finally{setCheckoutBusy('');} };
  return <div className="atelier-shell">
    <header className="topbar">
      <Link to="/studio" className="brand"><span className="brand-mark"><Scissors size={19} /></span><span>TAILORIX <small>AI</small></span></Link>
      <div className="topbar-right"><button className="plan-credit-pill" onClick={() => setUpgradeOpen(true)}><Crown size={14}/><strong>{tierLabel}</strong><span>· {profile?.credits_remaining ?? 10} Credits</span></button><span className="user-chip"><UserRound size={15} /> <span>{user?.email?.split('@')[0] || 'Tailor'}</span></span><button className="icon-button" onClick={leave} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div>
    </header>
    <main className="atelier-main">{children}</main>

    {upgradeOpen && <div className="upgrade-backdrop" role="dialog" aria-modal="true" aria-label="Upgrade plans" onClick={() => setUpgradeOpen(false)}>
      <section className="upgrade-modal" onClick={e => e.stopPropagation()}>
        <header><div><span className="eyebrow">Tailorix gateways</span><h2>Choose your atelier plan</h2><p>Included monthly credits, visual reconstruction and Tailor Doctor.</p></div><button className="icon-button" onClick={() => setUpgradeOpen(false)} aria-label="Close plans"><X size={18}/></button></header>
        <div className="currency-switch" role="group" aria-label="Display currency"><button className={currency==='NGN'?'active':''} onClick={()=>setCurrency('NGN')}>₦ NGN</button><button className={currency==='USD'?'active':''} onClick={()=>setCurrency('USD')}>$ USD</button></div>
        <div className="upgrade-plans">
          <article><span className="plan-name">FREE</span><h3>{currency==='NGN'?'₦0':'$0'} <small>/ forever</small></h3><ul><li>10 trial credits</li><li>2 free 2D garments</li><li>2D clean line-art reconstruction</li><li>Tailor Doctor (1 credit / zoom)</li></ul><b>{tier==='free'?'Your current plan':'Free entry plan'}</b></article>
          <article><span className="plan-name">PRO</span><h3>{currency==='NGN'?'₦3,500':'$5'} <small>/ month</small></h3><ul><li>60 credits / month</li><li>2D Line-Art Reconstructions</li><li>Parametric Cutting Table</li><li>Tailor Doctor visual guides</li></ul><button className="primary-button" disabled={!!checkoutBusy} onClick={()=>checkout('pro_ngn')}>{checkoutBusy==='pro_ngn'?'Opening Paystack…':'Upgrade to Pro'}</button></article>
          <article className="plan-featured"><span className="plan-name">PRO MAX</span><h3>{currency==='NGN'?'₦15,000':'$25'} <small>/ month</small></h3><ul><li>180 credits / month</li><li>3D Ghost Mannequin Renders</li><li>Parametric Cutting Table</li><li>Tailor Doctor visual guides</li></ul><button className="primary-button" disabled={!!checkoutBusy} onClick={()=>checkout('pro_max_ngn')}>{checkoutBusy==='pro_max_ngn'?'Opening Paystack…':'Upgrade to Pro Max'}</button></article>
        </div>
        <div className="topup-card"><div><strong>Quick Top-Up · +30 instant credits</strong><p>{currency==='NGN'?'₦2,000':'$3'} · Free plan only</p></div><button className="secondary-button" disabled={!!checkoutBusy||tier!=='free'} onClick={()=>checkout('topup_30_ngn')}>{checkoutBusy==='topup_30_ngn'?'Opening Paystack…':'Buy 30 Credits'}</button></div>
        {currency==='USD'&&<p className="upgrade-footnote">USD prices are displayed for international customers. Paystack checkout is available in NGN; USD checkout will be enabled through the international billing gateway.</p>}
        {checkoutError&&<div className="error-banner" role="alert">{checkoutError}</div>}
        <p className="upgrade-footnote">Credit costs: 5 for 2D deconstruction · 12 for 3D reconstruction · 1 per Tailor Doctor zoom.</p>
      </section>
    </div>}
    <FloatingTailorixAssistant />
    <nav className="mobile-nav">
      <Link className={active === 'studio' ? 'active' : ''} to="/studio"><LayoutDashboard size={19} /><span>Studio</span></Link>
      <Link className={active === 'new' ? 'active' : ''} to="/new"><Plus size={21} /><span>New</span></Link>
      <Link className={active === 'history' ? 'active' : ''} to="/history"><Scissors size={19} /><span>History</span></Link>
    </nav>
  </div>;
}
