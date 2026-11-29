import { useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EmptyState, ErrorState, Loading } from "../components/Feedback";
import { buildContexts, defaultContextDraft, evaluateContexts } from "../services/api";
import type { TimedEvaluation } from "../types/api";

export default function CacheAnalytics() {
  const [samples, setSamples] = useState<TimedEvaluation[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function compare() {
    setLoading(true);
    setError("");
    setSamples([]);
    try {
      const contexts = buildContexts(defaultContextDraft());
      const first = await evaluateContexts(contexts, "org");
      const second = await evaluateContexts(contexts, "org");
      setSamples([first, second]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Cache comparison failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void compare(); }, []);

  const chartData = samples.map(({ response, elapsedMs }, index) => ({
    request: index === 0 ? "First evaluation" : "Repeat evaluation",
    hits: response.meta.cache_hits,
    misses: response.meta.cache_misses,
    browserMs: Number(elapsedMs.toFixed(2)),
  }));
  const latest = samples[1]?.response ?? samples[0]?.response;

  return (
    <div className="page-content">
      <div className="page-heading">
        <div><span className="eyebrow">WORKSPACE / CACHE</span><h1>Cache analytics</h1><p>Compare two sequential requests using backend cache metadata.</p></div>
        <button className="button secondary" onClick={() => void compare()} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""} /> Run comparison</button>
      </div>
      <div className="callout"><Activity size={17} /><p>These are per-request cache counters, not a history or aggregate. Browser timings include HTTP/network overhead; backend evaluation latency is reported separately.</p></div>
      {error && <ErrorState message={error} />}
      {loading && !samples.length ? <Loading label="Measuring sequential evaluations" /> : samples.length ? (
        <>
          <div className="stat-grid cache-stats">
            {samples.map(({ response, elapsedMs }, index) => (
              <article className="stat-card" key={index}>
                <div className="stat-icon blue"><Activity size={17} /></div>
                <span>{index === 0 ? "First request" : "Repeat request"}</span>
                <strong>{response.meta.cache_hits}<em> hits</em></strong>
                <small>{response.meta.cache_misses} misses · backend {response.meta.evaluation_ms.toFixed(2)} ms · browser {elapsedMs.toFixed(2)} ms</small>
              </article>
            ))}
            <article className="stat-card">
              <div className="stat-icon amber"><Activity size={17} /></div>
              <span>Stale fallback</span>
              <strong>{latest?.meta.stale ? "Used" : "No"}</strong>
              <small>Latest evaluation response</small>
            </article>
          </div>
          <section className="panel chart-panel">
            <div className="panel-heading"><div><h2>Request cache counters</h2><p>Reported directly by each evaluation response</p></div></div>
            <div className="chart-area">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={10}>
                  <CartesianGrid stroke="#202a36" vertical={false} />
                  <XAxis dataKey="request" stroke="#788595" tickLine={false} axisLine={false} />
                  <YAxis stroke="#788595" tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip cursor={{ fill: "#17212d" }} contentStyle={{ background: "#111923", border: "1px solid #283342", borderRadius: 8 }} />
                  <Bar dataKey="hits" name="Cache hits" fill="#42c89a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="misses" name="Cache misses" fill="#7189fb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="legend-row"><span><i className="legend-dot green" /> Hits</span><span><i className="legend-dot blue" /> Misses</span></div>
          </section>
          <section className="panel">
            <div className="panel-heading"><div><h2>Namespaces returned</h2><p>Context hierarchy from the latest evaluation metadata</p></div></div>
            {latest?.meta.hierarchy.length ? <div className="namespace-list">{latest.meta.hierarchy.map((key) => <code key={key}>{key}</code>)}</div> : <EmptyState title="No hierarchy metadata">The latest evaluation response did not include context namespaces.</EmptyState>}
          </section>
        </>
      ) : <EmptyState title="No cache metrics yet">Run the comparison to request live per-evaluation cache metadata.</EmptyState>}
    </div>
  );
}
