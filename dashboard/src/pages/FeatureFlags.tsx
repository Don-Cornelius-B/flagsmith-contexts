import { useEffect, useMemo, useState } from "react";
import { Search, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { FlagTable, FlagTrace } from "../components/EvaluationResults";
import { EmptyState, ErrorState, Loading } from "../components/Feedback";
import { buildContexts, defaultContextDraft, evaluateContexts } from "../services/api";
import type { EvaluateResponse } from "../types/api";

export default function FeatureFlags() {
  const [evaluation, setEvaluation] = useState<EvaluateResponse | null>(null);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadFlags() {
    setLoading(true);
    setError("");
    try {
      const { response } = await evaluateContexts(buildContexts(defaultContextDraft()), "org");
      setEvaluation(response);
      setSelected((current) => current in response.flags ? current : Object.keys(response.flags)[0] || "");
    } catch (reason) {
      setEvaluation(null);
      setError(reason instanceof Error ? reason.message : "Flag evaluation failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadFlags(); }, []);

  const filteredFlags = useMemo(() => {
    if (!evaluation) return {};
    return Object.fromEntries(
      Object.entries(evaluation.flags).filter(([name, flag]) =>
        name.toLowerCase().includes(search.toLowerCase()) &&
        (stateFilter === "all" || (stateFilter === "enabled" ? flag.enabled : !flag.enabled)),
      ),
    );
  }, [evaluation, search, stateFilter]);
  const selectedFlag = filteredFlags[selected];

  return (
    <div className="page-content">
      <div className="page-heading">
        <div><span className="eyebrow">WORKSPACE / FLAGS</span><h1>Feature flags</h1><p>Inspect flags returned for a real context evaluation.</p></div>
        <span className="readonly-tag"><ShieldCheck size={15} /> Read-only evaluation</span>
      </div>
      <div className="callout"><SlidersHorizontal size={17} /><p><strong>No management API is available.</strong> This page evaluates the current context and lists only flags actually returned by Flagsmith. Changes must be made through your trusted Flagsmith admin interface.</p></div>
      <section className="panel">
        <div className="panel-heading flags-heading">
          <div><h2>Evaluated flags</h2><p>{evaluation ? `${Object.keys(evaluation.flags).length} returned from the backend` : "Waiting for a live evaluation"}</p></div>
          <div className="table-actions">
            <label className="search-field"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search returned flags" /></label>
            <label className="filter-field" aria-label="Filter by enabled state">
              <SlidersHorizontal size={14} />
              <select value={stateFilter} onChange={(event) => setStateFilter(event.target.value)}>
                <option value="all">All states</option>
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
            <button className="button secondary" onClick={() => void loadFlags()} disabled={loading}>Evaluate context</button>
          </div>
        </div>
        {error && <ErrorState message={error} />}
        {loading && !evaluation ? <Loading label="Fetching feature flags" /> : evaluation ? (
          <FlagTable flags={filteredFlags} selected={selected} onSelect={setSelected} />
        ) : (
          <EmptyState title="No flag catalog available">The current API has no catalog endpoint. Successfully evaluated flags will appear here.</EmptyState>
        )}
      </section>
      {selectedFlag && evaluation && (
        <section className="panel detail-panel">
          <div className="panel-heading"><div><h2>Flag detail</h2><p>Metadata returned by the evaluation API</p></div><span className="unavailable-label">DESCRIPTION · VARIANTS · ENVIRONMENT NOT EXPOSED</span></div>
          <FlagTrace name={selected} flag={selectedFlag} hierarchy={evaluation.meta.hierarchy} />
          <div className="metadata-strip detail-availability">
            <span><strong>Description</strong> Not exposed</span>
            <span><strong>Variant configuration</strong> Not exposed</span>
            <span><strong>Environment details</strong> Not exposed</span>
            <span><strong>Management</strong> Read-only</span>
          </div>
        </section>
      )}
      {evaluation && (
        <div className="metadata-strip">
          <span><strong>Cache</strong> {evaluation.meta.cache_hits} hits / {evaluation.meta.cache_misses} misses</span>
          <span><strong>Latency</strong> {evaluation.meta.evaluation_ms.toFixed(2)} ms</span>
          <span><strong>Stale fallback</strong> {evaluation.meta.stale ? "Used" : "Not used"}</span>
        </div>
      )}
    </div>
  );
}
