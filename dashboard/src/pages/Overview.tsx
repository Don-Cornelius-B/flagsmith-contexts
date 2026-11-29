import { useEffect, useState } from "react";
import { Activity, ArrowUpRight, Database, Flag, Gauge, RefreshCw } from "lucide-react";
import { EmptyState, ErrorState, Loading } from "../components/Feedback";
import { FlagTable } from "../components/EvaluationResults";
import { buildContexts, defaultContextDraft, evaluateContexts, getHealth } from "../services/api";
import type { EvaluateResponse, HealthResponse } from "../types/api";

export default function Overview() {
  const [evaluation, setEvaluation] = useState<EvaluateResponse | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    setError("");
    const [healthResult, evaluationResult] = await Promise.allSettled([
      getHealth(),
      evaluateContexts(buildContexts(defaultContextDraft()), "org"),
    ]);
    if (healthResult.status === "fulfilled") setHealth(healthResult.value);
    else setHealth(null);
    if (evaluationResult.status === "fulfilled") {
      setEvaluation(evaluationResult.value.response);
    } else {
      setEvaluation(null);
      setError(evaluationResult.reason instanceof Error ? evaluationResult.reason.message : "Evaluation failed.");
    }
    if (healthResult.status === "rejected" && !error) {
      setError((current) => current || "Backend health check failed. Verify the API is running.");
    }
    setLoading(false);
  }

  useEffect(() => { void refresh(); }, []);

  const stats = evaluation?.meta;
  const total = stats ? stats.cache_hits + stats.cache_misses : 0;
  const hitRate = total > 0 ? `${Math.round((stats!.cache_hits / total) * 100)}%` : "Not available";

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <span className="eyebrow">WORKSPACE / OVERVIEW</span>
          <h1>Control center</h1>
          <p>Live status and evaluation data from your ContextFlagsmith backend.</p>
        </div>
        <button className="button secondary" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw size={16} className={loading ? "spin" : ""} /> Refresh
        </button>
      </div>
      {error && <ErrorState message={error} />}
      {loading && !evaluation ? <Loading label="Loading live evaluation and system status" /> : (
        <>
          <div className="stat-grid">
            <article className="stat-card">
              <div className="stat-icon blue"><Flag size={17} /></div>
              <span>Flags returned</span>
              <strong>{evaluation ? Object.keys(evaluation.flags).length : "—"}</strong>
              <small>For the sample org/team/user context</small>
            </article>
            <article className="stat-card">
              <div className="stat-icon green"><Database size={17} /></div>
              <span title="Calculated from cache hits and misses reported by this single evaluation">Latest request hit rate</span>
              <strong>{hitRate}</strong>
              <small>{stats ? `${stats.cache_hits} hits · ${stats.cache_misses} misses in latest evaluation` : "Not available"}</small>
            </article>
            <article className="stat-card">
              <div className="stat-icon violet"><Gauge size={17} /></div>
              <span title="Backend-reported duration for the latest evaluation; no historical average is available">Latest evaluation latency</span>
              <strong>{stats ? stats.evaluation_ms.toFixed(2) : "—"}<em>{stats ? "ms" : ""}</em></strong>
              <small>{stats ? (stats.stale ? "Served using stale cached data" : "Backend-reported duration") : "Not available"}</small>
            </article>
            <article className="stat-card">
              <div className="stat-icon amber"><Activity size={17} /></div>
              <span>Cached snapshots</span>
              <strong>{health ? health.cache_entries : "—"}</strong>
              <small>Backend health endpoint · evaluation count not exposed</small>
            </article>
          </div>
          <div className="content-grid overview-grid">
            <section className="panel">
              <div className="panel-heading">
                <div><h2>Latest evaluation</h2><p>Real flags resolved for acme_corp</p></div>
                <span className="live-tag"><span /> {evaluation ? "LIVE RESPONSE" : "WAITING FOR API"}</span>
              </div>
              {evaluation ? <FlagTable flags={evaluation.flags} /> : (
                <EmptyState title="No live evaluation">Flags appear here after the backend returns a successful evaluation.</EmptyState>
              )}
            </section>
            <aside className="panel connection-panel">
              <div className="panel-heading"><div><h2>System status</h2><p>Reported by the backend</p></div></div>
              <div className="status-row"><span className={`status-dot ${health ? "healthy" : "down"}`} /><div><strong>Backend API</strong><small>{health ? "Healthy" : "Unavailable"}</small></div></div>
              <div className="status-row"><span className={`status-dot ${health?.flagsmith_connected ? "healthy" : "down"}`} /><div><strong>Flagsmith engine</strong><small>{health?.flagsmith_connected ? "Configured; /health does not verify upstream reachability" : "Not configured / unknown"}</small></div></div>
              <div className="status-note"><ArrowUpRight size={15} /> Flag catalog, conversion history, and aggregate counters are not exposed by the current API.</div>
            </aside>
          </div>
          <section className="panel note-panel">
            <div><span className="eyebrow">METRIC SCOPE</span><h2>Contextual data, not guessed totals</h2><p>The API returns evaluated flags and cache metadata per request. Total project flags and cross-request analytics require API capabilities that are not currently exposed.</p></div>
          </section>
          <div className="content-grid unavailable-grid">
            <section className="panel data-panel">
              <div className="panel-heading"><div><h2>Recent evaluations</h2><p>Request history across this workspace</p></div><span className="unavailable-label">NOT EXPOSED</span></div>
              <p className="unavailable-copy">The API returns metadata for the current evaluation only. It does not provide a historical evaluation feed.</p>
            </section>
            <section className="panel data-panel">
              <div className="panel-heading"><div><h2>Conversion activity</h2><p>Recent attributed events</p></div><span className="unavailable-label">NOT EXPOSED</span></div>
              <p className="unavailable-copy">Event submissions return an attribution response, but the backend does not expose event history.</p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
