import { useEffect, useState } from "react";
import { CheckCircle2, Send } from "lucide-react";
import ContextForm from "../components/ContextForm";
import { EmptyState, ErrorState, SuccessToast } from "../components/Feedback";
import { buildContexts, defaultContextDraft, trackEvent } from "../services/api";
import type { ContextDraft, TrackEventResponse } from "../types/api";

export default function Events() {
  const [draft, setDraft] = useState<ContextDraft>(defaultContextDraft);
  const [eventName, setEventName] = useState("onboarding_completed");
  const [response, setResponse] = useState<TrackEventResponse | null>(null);
  const [receivedAt, setReceivedAt] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResponse(null);
    setReceivedAt(null);
    try {
      setResponse(await trackEvent(eventName, buildContexts(draft), "org"));
      setReceivedAt(new Date().toLocaleString());
      setToast(`Event "${eventName}" was accepted.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Event tracking failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <div className="page-content">
      {toast && <SuccessToast message={toast} onDismiss={() => setToast("")} />}
      <div className="page-heading">
        <div><span className="eyebrow">WORKSPACE / ATTRIBUTION</span><h1>Event attribution</h1><p>Send a conversion event through the existing ContextFlagsmith event endpoint.</p></div>
        <span className="readonly-tag">POST /v1/events</span>
      </div>
      <form className="panel event-form" onSubmit={(event) => void submit(event)}>
        <div className="panel-heading"><div><h2>Track an event</h2><p>Attribution uses the selected organization context.</p></div></div>
        <label className="event-name-field">Event name
          <input value={eventName} onChange={(event) => setEventName(event.target.value)} required minLength={1} />
        </label>
        <h3 className="section-label">Context hierarchy</h3>
        <ContextForm value={draft} onChange={setDraft} />
        <div className="form-footer">
          <p className="hint-text">This action sends a real event to the configured Flagsmith SDK event processor.</p>
          <button className="button primary" type="submit" disabled={loading}><Send size={15} /> {loading ? "Sending…" : "Track event"}</button>
        </div>
      </form>
      {error && <ErrorState message={error} />}
      {response ? (
        <section className="panel event-result" aria-live="polite" role="status">
          <div className="panel-heading"><div><h2>Event accepted</h2><p>Attribution returned by the backend event endpoint</p></div><span className="state-pill on"><CheckCircle2 size={13} /> {response.status}</span></div>
          <dl className="detail-list">
            <div><dt>Event</dt><dd className="mono">{response.event_name}</dd></div>
            <div><dt>Attributed to</dt><dd className="mono">{response.attributed_to}</dd></div>
            <div><dt>Tracking status</dt><dd>{response.status}</dd></div>
            <div><dt>Dashboard received</dt><dd>{receivedAt}</dd></div>
            <div><dt>Context</dt><dd className="mono">{draft.orgId} / {draft.teamId} / {draft.userId}</dd></div>
          </dl>
          <p className="hint-text">This is the latest submission response, not an event-history record. The API does not expose a server event timestamp or conversion feed.</p>
        </section>
      ) : !error && <EmptyState title="No event sent">A response will appear here after the backend accepts the event.</EmptyState>}
    </div>
  );
}
