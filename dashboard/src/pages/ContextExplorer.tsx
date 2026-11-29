import { useState } from "react";
import { ArrowDown, Check, Play } from "lucide-react";
import ContextForm from "../components/ContextForm";
import { FlagTrace } from "../components/EvaluationResults";
import { EmptyState, ErrorState } from "../components/Feedback";
import { buildContexts, defaultContextDraft, evaluateContexts } from "../services/api";
import type { ContextDraft, EvaluateResponse } from "../types/api";

export default function ContextExplorer() {
  const [draft, setDraft] = useState<ContextDraft>(defaultContextDraft);
  const [evaluation, setEvaluation] = useState<EvaluateResponse | null>(null);
  const [flagName, setFlagName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function evaluate() {
    setLoading(true);
    setError("");
    try {
      const result = await evaluateContexts(buildContexts(draft), "org");
      setEvaluation(result.response);
      setFlagName((current) => current in result.response.flags ? current : Object.keys(result.response.flags)[0] || "");
    } catch (reason) {
      setEvaluation(null);
      setError(reason instanceof Error ? reason.message : "Context evaluation failed.");
    } finally {
      setLoading(false);
    }
  }

  const flag = evaluation?.flags[flagName];
  const steps = evaluation?.meta.hierarchy ?? [];
  const resolvedBy = flag?.resolved_by;
  const hierarchyNodes = [
    { key: "global_baseline", label: "Global", id: "Environment baseline", marker: "global" },
    { key: `org:${draft.orgId}`, label: "Organization", id: draft.orgId || "Not set", marker: "org" },
    { key: `team:${draft.teamId}`, label: "Team", id: draft.teamId || "Not set", marker: "team" },
    { key: `user:${draft.userId}`, label: "User", id: draft.userId || "Not set", marker: "user" },
  ];

  return (
    <div className="page-content">
      <div className="page-heading">
        <div><span className="eyebrow">WORKSPACE / CONTEXT EXPLORER</span><h1>Context explorer</h1><p>Evaluate an organization, team, and user chain against the live backend.</p></div>
        <span className="readonly-tag">Transient identities</span>
      </div>
      <div className="explorer-layout">
        <section className="panel">
          <div className="panel-heading"><div><h2>Evaluation context</h2><p>Traits are sent as scalar values; IDs are required by the API.</p></div></div>
          <ContextForm value={draft} onChange={setDraft} />
          <div className="form-footer">
            <label className="select-field">Feature to inspect
              <select value={flagName} onChange={(event) => setFlagName(event.target.value)} disabled={!evaluation}>
                {evaluation && Object.keys(evaluation.flags).length === 0 && <option value="">No flags returned</option>}
                {Object.keys(evaluation?.flags ?? {}).map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
            <button className="button primary" onClick={() => void evaluate()} disabled={loading}>
              <Play size={15} fill="currentColor" /> {loading ? "Evaluating…" : "Evaluate contexts"}
            </button>
          </div>
        </section>
        <section className="panel hierarchy-panel">
          <div className="panel-heading"><div><h2>Resolution path</h2><p>Winning context is taken from the backend response.</p></div></div>
          <div className="hierarchy-diagram">
            {hierarchyNodes.map((node, index) => (
              <div className="hierarchy-tree-item" key={node.key}>
                <div className={`hierarchy-node ${resolvedBy === node.key ? "resolved" : ""}`}>
                  <span className={`layer-marker ${node.marker}`} />
                  <div><strong>{node.label}</strong><small>{node.id}</small></div>
                  {resolvedBy === node.key && <span className="resolved-chip"><Check size={11} /> Source</span>}
                  {resolvedBy && resolvedBy !== node.key && (
                    <span className="not-resolved-chip">{index === 0 ? "Baseline" : "Not resolved here"}</span>
                  )}
                </div>
                {index < hierarchyNodes.length - 1 && <ArrowDown size={14} className="tree-connector" />}
              </div>
            ))}
          </div>
          {flag && <p className="tree-result"><strong>{flagName}</strong> resolves to <span className="mono">{flag.resolved_by}</span> with value <span className="mono">{flag.value === null ? "null" : String(flag.value)}</span>.</p>}
          <p className="hint-text">Flagsmith identities are marked transient and are not intended to populate the Identities table.</p>
        </section>
      </div>
      {error && <ErrorState message={error} />}
      {evaluation && (
        <section className="panel result-panel">
          <div className="panel-heading result-heading">
            <div><h2>Evaluation result</h2><p>Actual response from <code>POST /v1/evaluate</code></p></div>
            <label className="select-field compact">Selected feature
              <select value={flagName} onChange={(event) => setFlagName(event.target.value)}>
                {Object.keys(evaluation.flags).map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
          </div>
          {flag ? <FlagTrace name={flagName} flag={flag} hierarchy={steps} /> : (
            <EmptyState title="Flag not returned">The API returned no flag for this context. No evaluation result has been inferred.</EmptyState>
          )}
          <div className="metadata-strip">
            <span><strong>Cache hits</strong> {evaluation.meta.cache_hits}</span>
            <span><strong>Cache misses</strong> {evaluation.meta.cache_misses}</span>
            <span><strong>Latency</strong> {evaluation.meta.evaluation_ms.toFixed(2)} ms</span>
            <span><strong>Stale fallback</strong> {evaluation.meta.stale ? "Yes" : "No"}</span>
          </div>
        </section>
      )}
    </div>
  );
}
