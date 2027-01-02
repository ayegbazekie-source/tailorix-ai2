import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Scissors, Plus, LayoutDashboard, LogOut, UserRound, X, Crown, BookOpen, ArrowRight, ArrowLeft, Bell, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { initializePaystackCheckout } from '../../services/supabaseClient';
import FloatingTailorixAssistant from '../Assistant/FloatingTailorixAssistant';

export function AppShell({ children }) {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const [currency,setCurrency] = React.useState(()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone==='Africa/Lagos'?'NGN':'USD'}catch{return 'NGN'}});
  const [checkoutBusy,setCheckoutBusy] = React.useState('');
  const [checkoutError,setCheckoutError] = React.useState('');
  const [upgradeOpen, setUpgradeOpen] = React.useState(false);
  const [creditsOpen, setCreditsOpen] = React.useState(false);
  const [tourOpen,setTourOpen]=React.useState(false);
  const [tourStep,setTourStep]=React.useState(0);
  const tourKey=user?.id ? 'tailorix:studio-tour:v1:'+user.id : '';
  const tour=[['Welcome to your atelier','Studio is your home for recent garment studies. Start a new deconstruction whenever you are ready.'],['Deconstruct a garment','Open New, add your garment photo and measurements, then submit once. Tailorix prepares the reconstruction and pattern information.'],['Revisit saved studies','History keeps your saved deconstructions. Open a study to return to its reconstruction, drafting details and Pattern Board.'],['Your tailoring companion','Use the Tailorix Assistant for guidance. Your plan and remaining credits are in the header; select them to view plan options.']];
  React.useEffect(()=>{if(!tourKey)return;try{if(!localStorage.getItem(tourKey)){setTourStep(0);setTourOpen(true)}}catch{setTourOpen(true)}},[tourKey]);
  const finishTour=()=>{try{if(tourKey)localStorage.setItem(tourKey,'completed')}catch{}setTourOpen(false)};
  const replayTour=()=>{setTourStep(0);setTourOpen(true)};
  React.useEffect(() => { const open = () => setUpgradeOpen(true); window.addEventListener('tailorix:upgrade', open); return () => window.removeEventListener('tailorix:upgrade', open); }, []);
  const tier = profile?.plan_tier || 'free';
  const tierLabel = tier === 'pro_max' ? 'PRO MAX' : tier.toUpperCase();
  const credits = Math.max(0, Number(profile?.credits_remaining ?? 10));
  const monthlyAllowance = tier === 'pro_max' ? 180 : tier === 'pro' ? 60 : 10;
  const lowCreditThreshold = Math.max(2, Math.ceil(monthlyAllowance * 0.2));
  const isLowCredits = credits <= lowCreditThreshold;
  const openUpgrade = () => { setCreditsOpen(false); setUpgradeOpen(true); };
  const location = useLocation();
  const navigate = useNavigate();
  const active = location.pathname === '/studio' ? 'studio' : location.pathname === '/new' ? 'new' : location.pathname === '/history' ? 'history' : 'studio';
  const leave = async () => { await signOut(); navigate('/login', { replace: true }); };
  React.useEffect(()=>{if(location.search.includes('payment=success')){refreshProfile?.(user?.id);setUpgradeOpen(false);}},[location.search,user?.id]);
  const checkout = async planCode => { if(!user?.id||!user?.email){setCheckoutError('Please sign in with your account email before checkout.');return;}setCheckoutBusy(planCode);setCheckoutError('');try{const result=await initializePaystackCheckout({userId:user.id,email:user.email,planCode});window.location.href=result.authorizationUrl;}catch(error){setCheckoutError(error.message||'Unable to start Paystack checkout.');}finally{setCheckoutBusy('');} };
  return <div className="atelier-shell">
    <header className="topbar">
      <Link to="/studio" className="brand"><span className="brand-mark"><Scissors size={19} /></span><span>TAILORIX <small>AI</small></span></Link>
      <div className="topbar-right"><button className={`plan-credit-pill${isLowCredits ? ' is-low' : ''}`} onClick={() => isLowCredits ? setCreditsOpen(true) : setUpgradeOpen(true)} aria-label={isLowCredits ? `Low credits: ${credits} remaining. Open credit options` : `View ${tierLabel} plan and ${credits} remaining credits`}><Crown size={14}/><strong>{tierLabel}</strong><span>· {credits} Credits</span>{isLowCredits&&<AlertTriangle size={13} aria-hidden="true"/>}</button><span className="user-chip"><UserRound size={15} /> <span>{user?.email?.split('@')[0] || 'Tailor'}</span></span><button className="icon-button" onClick={replayTour} aria-label="Replay Studio guide" title="Studio guide"><BookOpen size={16}/></button><button className="icon-button" onClick={leave} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div>
    </header>
    <main className="atelier-main">{children}</main>

    {creditsOpen && <div className="upgrade-backdrop credit-alert-backdrop" role="dialog" aria-modal="true" aria-label="Low credit notification" onClick={() => setCreditsOpen(false)}><section className="credit-alert-modal" onClick={e => e.stopPropagation()}><header><div><span className="eyebrow">CREDIT ALERT · {tierLabel}</span><h2>{credits === 0 ? 'You are out of credits' : 'Your credits are running low'}</h2><p>You have <strong>{credits}</strong> of your plan’s {monthlyAllowance} credits remaining.</p></div><button className="icon-button" onClick={() => setCreditsOpen(false)} aria-label="Close credit alert"><X size={18}/></button></header>{tier === 'free' ? <><p className="credit-alert-copy">Top up with 30 extra credits, or move to Pro for a monthly allocation of 60 credits.</p><div className="credit-alert-actions"><button className="secondary-button" disabled={!!checkoutBusy} onClick={() => {setCreditsOpen(false);checkout('topup_30_ngn')}}>{checkoutBusy==='topup_30_ngn'?'Opening Paystack…':'Quick top-up · +30 credits'}</button><button className="primary-button" onClick={openUpgrade}>Explore Pro</button></div></> : tier === 'pro' ? <><p className="credit-alert-copy">Upgrade to Pro Max for 180 credits per month and access to the Pro Max features.</p><div className="credit-alert-actions"><button className="primary-button" onClick={openUpgrade}>Upgrade to Pro Max</button></div></> : <><p className="credit-alert-copy">You are on Pro Max. Your remaining balance is shown above. Monthly credits renew with your subscription; your exact renewal date is managed by your billing cycle.</p><div className="credit-alert-actions"><button className="secondary-button" onClick={() => setCreditsOpen(false)}>Continue working</button></div></>}{checkoutError&&<div className="error-banner" role="alert">{checkoutError}</div>}</section></div>}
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
    {tourOpen && <div className="studio-tour-backdrop" role="dialog" aria-modal="true" aria-label="Tailorix Studio introduction"><section className="studio-tour-card"><div className="studio-tour-top"><span className="eyebrow">TAILORIX STUDIO · QUICK TOUR</span><button className="icon-button" onClick={finishTour} aria-label="Skip tutorial"><X size={17}/></button></div><div className="studio-tour-progress">{tour.map((item,i)=><span key={item[0]} className={i<=tourStep?"complete":""}/>)}</div><span className="eyebrow">STEP 0{tourStep+1} · {tourStep+1} OF {tour.length}</span><h2>{tour[tourStep][0]}</h2><p>{tour[tourStep][1]}</p><div className="studio-tour-footer"><button className="text-button" onClick={finishTour}>Skip tour</button><div>{tourStep>0&&<button className="secondary-button" onClick={()=>setTourStep(v=>v-1)}><ArrowLeft size={15}/> Back</button>}<button className="primary-button" onClick={()=>tourStep===tour.length-1?finishTour():setTourStep(v=>v+1)}>{tourStep===tour.length-1?"Finish":"Next"} <ArrowRight size={15}/></button></div></div></section></div>}
    <FloatingTailorixAssistant />
    <nav className="mobile-nav">
      <Link className={active === 'studio' ? 'active' : ''} to="/studio"><LayoutDashboard size={19} /><span>Studio</span></Link>
      <Link className={active === 'new' ? 'active' : ''} to="/new"><Plus size={21} /><span>New</span></Link>
      <Link className={active === 'history' ? 'active' : ''} to="/history"><Scissors size={19} /><span>History</span></Link>
    </nav>
  </div>;
}


/* Plan-aware low-credit notification */
.plan-credit-pill.is-low{border-color:#c87942;background:#fff1e8;color:#713516}
.plan-credit-pill.is-low svg:last-child{color:#b65b25}
.credit-alert-backdrop{z-index:105}
.credit-alert-modal{width:min(520px,100%);max-height:90vh;overflow:auto;background:#fff;border:1px solid #e8e1d4;border-radius:18px;padding:clamp(20px,4vw,28px);color:#111;box-shadow:0 24px 90px #0005}
.credit-alert-modal>header{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.credit-alert-modal h2{font:800 23px Manrope,sans-serif;color:#111;margin:8px 0}
.credit-alert-modal header p,.credit-alert-copy{font-size:12px;line-height:1.7;color:#4a4a4a;margin:0}
.credit-alert-modal header p strong{color:#111}
.credit-alert-copy{margin-top:16px}
.credit-alert-actions{display:flex;flex-wrap:wrap;gap:9px;margin-top:20px}
@media(max-width:520px){.credit-alert-actions{flex-direction:column}.credit-alert-actions button{width:100%}}
