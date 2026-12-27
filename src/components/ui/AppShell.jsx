import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Scissors, Plus, LayoutDashboard, LogOut, UserRound, X, Crown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function AppShell({ children }) {
  const { user, profile, signOut } = useAuth();
  const [upgradeOpen, setUpgradeOpen] = React.useState(false);
  React.useEffect(() => { const open = () => setUpgradeOpen(true); window.addEventListener('tailorix:upgrade', open); return () => window.removeEventListener('tailorix:upgrade', open); }, []);
  const tier = profile?.plan_tier || 'free';
  const tierLabel = tier === 'pro_max' ? 'PRO MAX' : tier.toUpperCase();
  const location = useLocation();
  const navigate = useNavigate();
  const active = location.pathname === '/studio' ? 'studio' : location.pathname === '/new' ? 'new' : 'history';
  const leave = async () => { await signOut(); navigate('/login', { replace: true }); };
  return <div className="atelier-shell">
    <header className="topbar">
      <Link to="/studio" className="brand"><span className="brand-mark"><Scissors size={19} /></span><span>TAILORIX <small>AI</small></span></Link>
      <div className="topbar-right"><button className="plan-credit-pill" onClick={() => setUpgradeOpen(true)}><Crown size={14}/><strong>{tierLabel}</strong>{tier === "free" && <span>· {profile?.credits_remaining ?? 20} Credits</span>}</button><span className="user-chip"><UserRound size={15} /> <span>{user?.email?.split('@')[0] || 'Tailor'}</span></span><button className="icon-button" onClick={leave} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div>
    </header>
    <main className="atelier-main">{children}</main>

    {upgradeOpen && <div className="upgrade-backdrop" role="dialog" aria-modal="true" aria-label="Upgrade plans" onClick={() => setUpgradeOpen(false)}>
      <section className="upgrade-modal" onClick={e => e.stopPropagation()}>
        <header><div><span className="eyebrow">Tailorix gateways</span><h2>Choose your atelier plan</h2><p>Unlock more deconstructions and visual tailoring guidance.</p></div><button className="icon-button" onClick={() => setUpgradeOpen(false)} aria-label="Close plans"><X size={18}/></button></header>
        <div className="upgrade-plans">
          <article><span className="plan-name">FREE</span><h3>$0 <small>/ forever</small></h3><ul><li>2 Deconstruction trials (20 credits)</li><li>1:1 Clean CAD Line Art</li><li>Tailor Doctor Q&amp;A (uses trial credits)</li></ul><b>Current entry plan</b></article>
          <article><span className="plan-name">PRO</span><h3>$18 <small>/ month</small></h3><ul><li>30 Deconstructions / month</li><li>1:1 Front &amp; Back CAD Line Art</li><li>Parametric Cutting Table</li><li>Tailor Doctor Visual Q&amp;A</li></ul><b>For working tailors</b></article>
          <article className="plan-featured"><span className="plan-name">PRO MAX</span><h3>$45 <small>/ month</small></h3><ul><li>1:1 3D Ghost Mannequin Renders</li><li>Unlimited Priority Tailor Doctor Visual Guides</li><li>Parametric Cutting Table</li></ul><b>Maximum visual power</b></article>
        </div>
        <p className="upgrade-footnote">Subscription checkout will be available when billing is connected to your account.</p>
      </section>
    </div>}
    <nav className="mobile-nav">
      <Link className={active === 'studio' ? 'active' : ''} to="/studio"><LayoutDashboard size={19} /><span>Studio</span></Link>
      <Link className={active === 'new' ? 'active' : ''} to="/new"><Plus size={21} /><span>New</span></Link>
      <Link className={active === 'history' ? 'active' : ''} to="/studio"><Scissors size={19} /><span>History</span></Link>
    </nav>
  </div>;
}
