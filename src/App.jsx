import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/ui/AppShell';
import { AuthPage, DashboardPage, HistoryPage } from './pages/StudioPages';
import { NewDeconstructionPage, DeconstructionBoardPage, PatternDraftingPage } from './pages/InteractiveWorkflow';
import './index.css';

class AppErrorBoundary extends React.Component {
  constructor(props){super(props);this.state={error:null};}
  static getDerivedStateFromError(error){return {error};}
  componentDidCatch(error,info){console.error('[TAILORIX RENDER ERROR]',error,info);}
  render(){if(this.state.error)return <main className="error-boundary-screen"><section className="error-boundary-card"><span className="eyebrow">Studio recovery</span><h1>Something went wrong.</h1><p>The page could not be rendered. Your work may still be available in saved deconstructions.</p><pre>{this.state.error?.message||String(this.state.error)}</pre><button className="primary-button" onClick={()=>{this.setState({error:null});window.location.assign('/studio');}}>Back to Studio</button></section></main>;return this.props.children;}
}
function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="app-loading"><span className="spinner" /> Preparing your atelier…</div>;
  return user ? children : <Navigate to="/login" replace />;
}

function PublicOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="app-loading"><span className="spinner" /> Preparing your atelier…</div>;
  return user ? <Navigate to="/studio" replace /> : children;
}

function AppRoutes() {
  return <Routes>
    <Route path="/login" element={<PublicOnly><AuthPage /></PublicOnly>} />
    <Route path="/" element={<Protected><Navigate to="/studio" replace /></Protected>} />
    <Route path="/studio" element={<Protected><AppShell><DashboardPage /></AppShell></Protected>} />
    <Route path="/history" element={<Protected><AppShell><HistoryPage /></AppShell></Protected>} />
    <Route path="/new" element={<Protected><AppShell><NewDeconstructionPage /></AppShell></Protected>} />
    <Route path="/deconstructions/:id/patterns" element={<Protected><AppShell><PatternDraftingPage /></AppShell></Protected>} />\n    <Route path="/deconstructions/:id" element={<Protected><AppShell><DeconstructionBoardPage /></AppShell></Protected>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}

export default function App() {
  return <AppErrorBoundary><AuthProvider><BrowserRouter><AppRoutes /></BrowserRouter></AuthProvider></AppErrorBoundary>;
}
