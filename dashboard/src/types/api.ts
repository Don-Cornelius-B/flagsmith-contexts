export type TraitValue = string | number | boolean | null;

export interface ContextLayer {
  kind: string;
  id: string;
  traits: Record<string, TraitValue>;
  transient: boolean;
}

export interface ContextDraft {
  orgId: string;
  orgTraitKey: string;
  orgTraitValue: string;
  teamId: string;
  teamTraitKey: string;
  teamTraitValue: string;
  userId: string;
  userTraitKey: string;
  userTraitValue: string;
}

export interface FlagEvaluation {
  enabled: boolean;
  value: TraitValue;
  resolved_by: string;
  reason: string;
  experiment_bucketed_by: string | null;
}

export interface EvaluateResponse {
  flags: Record<string, FlagEvaluation>;
  meta: {
    hierarchy: string[];
    cache_hits: number;
    cache_misses: number;
    stale: boolean;
    evaluation_ms: number;
  };
}

export interface HealthResponse {
  status: string;
  flagsmith_connected: boolean;
  cache_entries: number;
}

export interface TrackEventResponse {
  status: string;
  attributed_to: string;
  event_name: string;
}

export interface TimedEvaluation {
  response: EvaluateResponse;
  elapsedMs: number;
}
