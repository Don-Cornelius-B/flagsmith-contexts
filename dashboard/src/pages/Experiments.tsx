import { useEffect, useState } from "react";
import { FlaskConical, RefreshCw } from "lucide-react";
import { formatValue } from "../components/EvaluationResults";
import { EmptyState, ErrorState, Loading } from "../components/Feedback";
import { evaluateContexts } from "../services/api";
import type { ContextLayer, TimedEvaluation } from "../types/api";

const users = ["don", "alice", "sam"];
const experimentContext = (userId: string): ContextLayer[] => [
  { kind: "org", id: "acme_corp", traits: { plan: "enterprise" }, transient: true },
  { kind: "team", id: "engineering", traits: { department: "engineering" }, transient: true },
  { kind: "user", id: userId, traits: { role: "member" }, transient: true },
];

export default function Experiments() {
  const [results, setResults] = useState<Record<string, TimedEvaluation>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function evaluateUsers() {
    setLoading(true);
    setError("");
    try {
      const values = await Promise.all(users.map(async (user) => [
        user,
        await evaluateContexts(experimentContext(user), "org"),
      ] as const));
      setResults(Object.fromEntries(values));
    } catch (reason) {
      setResults({});
      setError(reason instanceof Error ? reason.message : "Experiment evaluation failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void evaluateUsers(); }, []);

  return (
    <div className="page-content">
      <div className="page-heading">
        <div><span className="eyebrow">WORKSPACE / EXPERIMENTS</span><h1>Experiment monitor</h1><p>Compare real assignments for users in the same organization.</p></div>
        <button className="button secondary" onClick={() => void evaluateUsers()} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""} /> Evaluate users</button>
      </div>
      <section className="experiment-banner">
        <div className="experiment-icon"><FlaskConical size={20} /></div>
        <div><span className="eyebrow">FLAGS / ONBOARDING_FLOW</span><h2>Organization-level onboarding assignment</h2><p>Each row is evaluated by ContextFlagsmith with <code>bucketing_context="org"</code>. The frontend does not choose or randomize variants.</p></div>
      </section>
      <div className="callout"><FlaskConical size={17} /><p>The API returns the selected value and bucketing context, but does not expose experiment configuration or weights. Control/variant percentages are therefore shown as <strong>Not available</strong>.</p></div>
      {error && <ErrorState message={error} />}
      {loading && !Object.keys(results).length ? <Loading label="Evaluating organization assignments" /> : (
        <section className="panel">
          <div className="panel-heading"><div><h2>User assignments</h2><p>All users evaluated against organization <span className="mono">acme_corp</span></p></div><span className="status-tag">Weights: Not exposed</span></div>
          {Object.keys(results).length ? (
            <div className="table-scroll">
              <table>
                <thead><tr><th>User</th><th>Selected variant/value</th><th>Enabled</th><th>Bucketed by</th><th>Reason</th></tr></thead>
                <tbody>
                  {users.map((user) => {
                    const flag = results[user]?.response.flags.onboarding_flow;
                    return <tr key={user}>
                      <td className="feature-name">{user}</td>
                      <td className="mono">{flag ? formatValue(flag.value) : "Not returned"}</td>
                      <td>{flag ? flag.enabled ? "Enabled" : "Disabled" : "—"}</td>
                      <td className="mono muted">{flag?.experiment_bucketed_by ?? "Not returned"}</td>
                      <td className="muted">{flag?.reason ?? "No assignment in response"}</td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title="No assignment data">Run the live evaluation to see the onboarding_flow value returned for each user.</EmptyState>}
        </section>
      )}
      <section className="panel experiment-config">
        <div className="panel-heading"><div><h2>Experiment configuration</h2><p>Details are shown only when provided by a trusted configuration API.</p></div><span className="unavailable-label">CONFIGURATION API NOT CONNECTED</span></div>
        <div className="config-table">
          <div className="config-row config-header"><span>Property</span><span>Value</span><span>Source</span></div>
          <div className="config-row"><span>Variant definitions</span><strong>Not exposed</strong><small>Management API</small></div>
          <div className="config-row"><span>Allocation and rollout</span><strong>Not exposed</strong><small>Management API</small></div>
          <div className="config-row"><span>Conversion event history</span><strong>Not exposed</strong><small>Events API</small></div>
          <div className="config-row"><span>Observed assignment</span><strong>{Object.values(results).map((item) => item.response.flags.onboarding_flow?.value).find((value) => value !== undefined) ?? "Not returned"}</strong><small>Live evaluation response</small></div>
        </div>
      </section>
    </div>
  );
}
