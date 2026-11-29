import { lazy, Suspense, useEffect, useState } from "react";
import {
  Activity,
  Beaker,
  ChevronRight,
  CircleHelp,
  Command,
  Gauge,
  GitBranch,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  Radio,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import type { HealthResponse } from "./types/api";
import { getHealth } from "./services/api";
import { Loading } from "./components/Feedback";

const Overview = lazy(() => import("./pages/Overview"));
const FeatureFlags = lazy(() => import("./pages/FeatureFlags"));
const ContextExplorer = lazy(() => import("./pages/ContextExplorer"));
const Experiments = lazy(() => import("./pages/Experiments"));
const CacheAnalytics = lazy(() => import("./pages/CacheAnalytics"));
const Events = lazy(() => import("./pages/Events"));

const navigation = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/flags", label: "Feature flags", icon: SlidersHorizontal },
  { to: "/contexts", label: "Context explorer", icon: GitBranch },
  { to: "/experiments", label: "Experiments", icon: Beaker },
  { to: "/cache", label: "Cache analytics", icon: Gauge },
  { to: "/events", label: "Event attribution", icon: Radio },
];

const pageTitles: Record<string, string> = {
  "/": "Overview",
  "/flags": "Feature Flags",
  "/contexts": "Context Explorer",
  "/experiments": "Experiments",
  "/cache": "Cache Analytics",
  "/events": "Event Attribution",
};

export default function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthChecked, setHealthChecked] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileNavOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
        setProfileOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function refreshHealth() {
    setRefreshing(true);
    try {
      setHealth(await getHealth());
    } catch {
      setHealth(null);
    } finally {
      setHealthChecked(true);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void refreshHealth();
    const timer = window.setInterval(() => void refreshHealth(), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className={`app-shell ${sidebarExpanded ? "sidebar-expanded" : ""} ${mobileNavOpen ? "mobile-nav-open" : ""}`}>
      {mobileNavOpen && <button className="drawer-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`sidebar ${mobileNavOpen ? "mobile-open" : ""}`} id="main-navigation">
        <div className="brand">
          <div className="brand-mark"><Command size={19} strokeWidth={2.2} /></div>
          <div><strong>Context<span>Flagsmith</span></strong><small>CONTROL CENTER</small></div>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace-switcher">
          <div className="workspace-avatar">A</div>
          <div><strong>Acme Corporation</strong><small>ToggleWars project</small></div>
          <ChevronRight size={15} />
        </div>
        <nav className="nav-list" aria-label="Main navigation">
          <span className="nav-section">PRODUCT</span>
          {navigation.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} aria-label={label} title={label} className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
              {location.pathname === to && <span className="active-indicator" />}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="api-card">
            <div className="api-card-icon"><Activity size={15} /></div>
            <div><strong>API connection</strong><small>{health ? "Health check passed" : healthChecked ? "API unavailable" : "Checking…"}</small></div>
            <span className={`status-dot ${health ? "healthy" : healthChecked ? "down" : "pending"}`} />
          </div>
          <div className="sidebar-foot"><Shield size={14} /> Server credentials stay on the backend</div>
          <div className="version-line"><span>ContextFlagsmith</span><span>v0.1.0</span></div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-leading">
            <button
              className="nav-toggle"
              aria-label={sidebarExpanded ? "Collapse navigation" : mobileNavOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={mobileNavOpen || sidebarExpanded}
              aria-controls="main-navigation"
              onClick={() => {
                if (window.matchMedia("(max-width: 767px)").matches) {
                  setMobileNavOpen((open) => !open);
                } else {
                  setSidebarExpanded((expanded) => !expanded);
                }
              }}
            >
              {mobileNavOpen || sidebarExpanded ? <PanelLeftClose size={18} /> : <Menu size={18} />}
            </button>
            <div className="mobile-brand">
              <div className="brand-mark"><Command size={17} strokeWidth={2.2} /></div>
              <strong>Context<span>Flagsmith</span></strong>
            </div>
            <div className="breadcrumbs"><span>Control center</span><ChevronRight size={14} /><strong>{pageTitles[location.pathname] ?? "Overview"}</strong></div>
          </div>
          <div className="topbar-actions">
            <span className={`connection-chip ${health ? "connected" : healthChecked ? "disconnected" : ""}`}>
              <span className="status-dot" /> {health ? "Backend online" : healthChecked ? "Backend offline" : "Checking backend"}
            </span>
            <button className="icon-button" aria-label="Refresh backend status" title="Refresh backend status" onClick={() => void refreshHealth()} disabled={refreshing}>
              <RefreshCw size={16} className={refreshing ? "spin" : ""} />
            </button>
            <div className="profile-menu-wrap">
              <button
                className="profile-avatar"
                aria-label="Open dashboard menu"
                aria-expanded={profileOpen}
                onClick={() => setProfileOpen((open) => !open)}
              >
                <UserRound size={15} />
              </button>
              {profileOpen && (
                <div className="profile-menu" role="menu">
                  <strong>Local dashboard</strong>
                  <span>No user account is connected</span>
                  <div className="profile-menu-divider" />
                  <span className="profile-menu-note"><Shield size={13} /> Credentials remain server-side</span>
                </div>
              )}
            </div>
          </div>
        </header>
        <Suspense fallback={<div className="page-content"><Loading label="Loading page" /></div>}>
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/flags" element={<FeatureFlags />} />
            <Route path="/contexts" element={<ContextExplorer />} />
            <Route path="/experiments" element={<Experiments />} />
            <Route path="/cache" element={<CacheAnalytics />} />
            <Route path="/events" element={<Events />} />
            <Route path="*" element={<Overview />} />
          </Routes>
        </Suspense>
        <footer className="app-footer"><span>ContextFlagsmith Control Center</span><span><CircleHelp size={13} /> Live data from your configured FastAPI sidecar</span></footer>
      </main>
    </div>
  );
}
