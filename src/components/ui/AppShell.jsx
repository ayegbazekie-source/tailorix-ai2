import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Scissors, Plus, LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function AppShell({ children }) {
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const active = location.pathname === '/studio' ? 'studio' : location.pathname === '/new' ? 'new' : 'history';
  const leave = async () => { await signOut(); navigate('/login', { replace: true }); };
  return <div className="atelier-shell">
    <header className="topbar">
      <Link to="/studio" className="brand"><span className="brand-mark"><Scissors size={19} /></span><span>TAILORIX <small>AI</small></span></Link>
      <div className="topbar-right"><span className="user-chip"><UserRound size={15} /> <span>{user?.email?.split('@')[0] || 'Tailor'}</span></span><button className="icon-button" onClick={leave} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div>
    </header>
    <main className="atelier-main">{children}</main>
    <nav className="mobile-nav">
      <Link className={active === 'studio' ? 'active' : ''} to="/studio"><LayoutDashboard size={19} /><span>Studio</span></Link>
      <Link className={active === 'new' ? 'active' : ''} to="/new"><Plus size={21} /><span>New</span></Link>
      <Link className={active === 'history' ? 'active' : ''} to="/studio"><Scissors size={19} /><span>History</span></Link>
    </nav>
  </div>;
}
