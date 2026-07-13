import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { SharperxProvider, useData } from './context/SharperxContext';
import OverviewPage from './pages/OverviewPage';
import AppDetailPage from './pages/AppDetailPage';
import WeeklyPage from './pages/WeeklyPage';
import OCStatsPage from './pages/OCStatsPage';
import ModelsPage from './pages/ModelsPage';
import { APPS } from './constants';

function Loading() {
  return <div className="app"><div className="loading">Loading...</div></div>;
}

function ErrorMsg({ message }) {
  return <div className="app"><div className="error">Error: {message}</div></div>;
}

function Nav() {
  return (
    <nav className="nav-bar">
      <Link to="/" className="nav-logo">SharperX</Link>
      <div className="nav-links">
        <Link to="/weekly" className="nav-link">Weekly</Link>
        <Link to="/models" className="nav-link" style={{ color: '#4ECDC4' }}>Models</Link>
        <Link to="/oc-stats" className="nav-link" style={{ color: '#6C63FF' }}>AI Tokens</Link>
        {APPS.map(a => (
          <Link key={a.name} to={`/app/${a.name}`} className="nav-link" style={{ color: a.color }}>
            {a.display_name}
          </Link>
        ))}
      </div>
    </nav>
  );
}

function Layout() {
  const { loading, error } = useData();
  if (loading) return <Loading />;
  if (error) return <ErrorMsg message={error} />;
  return (
    <div className="app">
      <Nav />
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/app/:name" element={<AppDetailPage />} />
        <Route path="/weekly" element={<WeeklyPage />} />
        <Route path="/models" element={<ModelsPage />} />
        <Route path="/oc-stats" element={<OCStatsPage />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <SharperxProvider>
        <Layout />
      </SharperxProvider>
    </BrowserRouter>
  );
}
