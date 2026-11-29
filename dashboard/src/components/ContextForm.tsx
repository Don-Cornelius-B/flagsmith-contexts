import type { ChangeEvent } from "react";
import type { ContextDraft } from "../types/api";

interface ContextFormProps {
  value: ContextDraft;
  onChange: (value: ContextDraft) => void;
}

const layers = [
  { kind: "Organization", prefix: "org", idLabel: "Organization ID" },
  { kind: "Team", prefix: "team", idLabel: "Team ID" },
  { kind: "User", prefix: "user", idLabel: "User ID" },
] as const;

export default function ContextForm({ value, onChange }: ContextFormProps) {
  function update(event: ChangeEvent<HTMLInputElement>) {
    const { name, value: input } = event.target;
    onChange({ ...value, [name]: input });
  }

  return (
    <div className="context-form">
      {layers.map(({ kind, prefix, idLabel }) => (
        <section className="context-layer-form" key={prefix}>
          <div className="layer-heading">
            <span className={`layer-marker ${prefix}`} />
            <div>
              <h3>{kind}</h3>
              <p>Hierarchy layer</p>
            </div>
          </div>
          <label>
            {idLabel}
            <input
              name={`${prefix}Id`}
              value={value[`${prefix}Id`]}
              onChange={update}
              required
            />
          </label>
          <div className="trait-inputs">
            <label>
              Trait key
              <input
                name={`${prefix}TraitKey`}
                value={value[`${prefix}TraitKey`]}
                onChange={update}
                placeholder="Optional"
              />
            </label>
            <label>
              Trait value
              <input
                name={`${prefix}TraitValue`}
                value={value[`${prefix}TraitValue`]}
                onChange={update}
                placeholder="Optional"
              />
            </label>
          </div>
        </section>
      ))}
    </div>
  );
}
