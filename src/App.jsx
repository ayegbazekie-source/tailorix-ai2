import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/ui/AppShell';
import { AuthPage, DashboardPage, NewDeconstructionPage, DeconstructionBoardPage } from './pages/StudioPages';
import './index.css';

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
    <Route path="/new" element={<Protected><AppShell><NewDeconstructionPage /></AppShell></Protected>} />
    <Route path="/deconstructions/:id" element={<Protected><AppShell><DeconstructionBoardPage /></AppShell></Protected>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>;
}

export default function App() {
  return <AuthProvider><BrowserRouter><AppRoutes /></BrowserRouter></AuthProvider>;
}
