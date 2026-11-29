import type {
  ContextDraft,
  ContextLayer,
  EvaluateResponse,
  HealthResponse,
  TimedEvaluation,
  TrackEventResponse,
  TraitValue,
} from "../types/api";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8001"
).replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        typeof payload === "object" &&
        payload !== null &&
        "detail" in payload &&
        typeof payload.detail === "string"
          ? payload.detail
          : `Request failed with status ${response.status}`;
      throw new ApiError(detail, response.status);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError("The backend request timed out. Check that the API is running.");
    }
    throw new ApiError("Unable to reach the backend. Check the API URL and server status.");
  } finally {
    window.clearTimeout(timeout);
  }
}

function trait(key: string, value: string): Record<string, TraitValue> {
  return key.trim() ? { [key.trim()]: value } : {};
}

export function defaultContextDraft(): ContextDraft {
  return {
    orgId: "acme_corp",
    orgTraitKey: "plan",
    orgTraitValue: "enterprise",
    teamId: "engineering",
    teamTraitKey: "department",
    teamTraitValue: "engineering",
    userId: "don",
    userTraitKey: "role",
    userTraitValue: "member",
  };
}

export function buildContexts(draft: ContextDraft): ContextLayer[] {
  return [
    {
      kind: "org",
      id: draft.orgId.trim(),
      traits: trait(draft.orgTraitKey, draft.orgTraitValue),
      transient: true,
    },
    {
      kind: "team",
      id: draft.teamId.trim(),
      traits: trait(draft.teamTraitKey, draft.teamTraitValue),
      transient: true,
    },
    {
      kind: "user",
      id: draft.userId.trim(),
      traits: trait(draft.userTraitKey, draft.userTraitValue),
      transient: true,
    },
  ];
}

export async function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health");
}

export async function evaluateContexts(
  contexts: ContextLayer[],
  bucketingContext?: string,
): Promise<TimedEvaluation> {
  const started = performance.now();
  const response = await request<EvaluateResponse>("/v1/evaluate", {
    method: "POST",
    body: JSON.stringify({
      contexts,
      ...(bucketingContext ? { bucketing_context: bucketingContext } : {}),
      include_baseline: true,
    }),
  });
  return { response, elapsedMs: performance.now() - started };
}

export async function trackEvent(
  eventName: string,
  contexts: ContextLayer[],
  bucketingContext: string,
): Promise<TrackEventResponse> {
  return request<TrackEventResponse>("/v1/events", {
    method: "POST",
    body: JSON.stringify({
      event_name: eventName,
      contexts,
      bucketing_context: bucketingContext,
      value: 1,
      metadata: { source: "contextflagsmith-dashboard" },
    }),
  });
}
