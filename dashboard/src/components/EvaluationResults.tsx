import { Check, CircleHelp, X } from "lucide-react";
import type { EvaluateResponse, FlagEvaluation } from "../types/api";

export function FlagTable({
  flags,
  onSelect,
  selected,
}: {
  flags: EvaluateResponse["flags"];
  onSelect?: (name: string) => void;
  selected?: string;
}) {
  const entries = Object.entries(flags);
  if (!entries.length) {
    return (
      <div className="inline-empty">
        <CircleHelp size={17} />
        No flags were returned for this context or match the current filters.
      </div>
    );
  }
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Feature</th>
            <th>State</th>
            <th>Value</th>
            <th>Resolved by</th>
            {onSelect && <th aria-label="Details" />}
          </tr>
        </thead>
        <tbody>
          {entries.map(([name, flag]) => (
            <tr
              key={name}
              className={selected === name ? "selected-row" : ""}
              onClick={() => onSelect?.(name)}
            >
              <td className="feature-name">{name}</td>
              <td>
                <span className={`state-pill ${flag.enabled ? "on" : "off"}`}>
                  {flag.enabled ? <Check size={13} /> : <X size={13} />}
                  {flag.enabled ? "Enabled" : "Disabled"}
                </span>
              </td>
              <td className="mono">{formatValue(flag.value)}</td>
              <td className="mono muted">{flag.resolved_by}</td>
              {onSelect && (
                <td>
                  <button
                    className="text-button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelect(name);
                    }}
                  >
                    Details
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FlagTrace({
  name,
  flag,
  hierarchy,
}: {
  name: string;
  flag: FlagEvaluation;
  hierarchy: string[];
}) {
  const winner = flag.resolved_by;
  const layers = [
    { key: "global_baseline", label: "Global baseline" },
    ...hierarchy.map((key) => ({
      key: key.replace(/^ctx:/, ""),
      label: key.replace(/^ctx:/, ""),
    })),
  ];
  return (
    <div className="trace-card">
      <div className="trace-title">
        <div>
          <span className="eyebrow">INHERITANCE TRACE</span>
          <h3>{name}</h3>
        </div>
        <span className={`state-pill ${flag.enabled ? "on" : "off"}`}>
          {flag.enabled ? "Enabled" : "Disabled"}
        </span>
      </div>
      <div className="trace-list">
        {layers.map((layer, index) => {
          const resolved = layer.key === winner;
          return (
            <div className={`trace-step ${resolved ? "winner" : ""}`} key={layer.key}>
              <span className="trace-node">{resolved ? <Check size={13} /> : index + 1}</span>
              <span>{layer.label}</span>
              {resolved && <span className="trace-winner">Resolved here</span>}
            </div>
          );
        })}
      </div>
      <div className="trace-outcome">
        <span>Final value</span>
        <strong className="mono">{formatValue(flag.value)}</strong>
      </div>
      <dl className="detail-list">
        <div><dt>Resolved by</dt><dd className="mono">{flag.resolved_by}</dd></div>
        <div><dt>Reason</dt><dd>{flag.reason || "Not provided"}</dd></div>
        {flag.experiment_bucketed_by && (
          <div><dt>Experiment bucket</dt><dd className="mono">{flag.experiment_bucketed_by}</dd></div>
        )}
      </dl>
    </div>
  );
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}
