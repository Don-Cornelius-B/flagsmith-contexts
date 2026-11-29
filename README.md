# flagsmith-contexts

**Hierarchical Multi-Context Evaluation, Tiered Caching & Account-Level Experimentation for Open-Source Flagsmith.**

`flagsmith-contexts` adds LaunchDarkly-style multi-context evaluation (`Global → Org → Team → User`) to Flagsmith OSS. It evaluates each layer as its own namespaced identity, merges them with reason-aware precedence, and serves them through a `stale-if-error` tiered cache. It also pins A/B/n assignments to the account across both control and treatment arms, and attributes conversions 1-to-1 to the bucketing context. It runs on stock Flagsmith OSS through the public Python SDK (v6.6.0) and REST API, with **zero forks or patches to Flagsmith core**.

Built for the WeMakeDevs **ToggleWars** hackathon (Nov 26–29, 2026).

---

## Problem vs. Solution

| Dimension | Stock Flagsmith (single identity) | `flagsmith-contexts` |
|---|---|---|
| **Multi-layer hierarchy inheritance** | One identity per evaluation. An org-level segment override is invisible to a user unless every org trait is copied onto every user. | Each layer (`org`, `team`, `user`, …) is evaluated as `ctx:{kind}:{id}`. A narrower layer overrides only on an explicit match (`TARGETING_MATCH`, `IDENTITY_OVERRIDE`, `SPLIT`) or a divergence from the baseline. Otherwise it inherits, and `resolved_by` names the winning layer. |
| **Cache efficiency across shared orgs** | Every user request re-fetches identical org state. | `TieredContextCache` stores `global_baseline` and each `ctx:{kind}:{id}` with per-tier TTLs (300s / 180s / 120s / 60s). Users in the same org reuse the baseline and org snapshots (measured: 596 ms cold → 0.3 ms warm). It serves expired snapshots when Flagsmith is unreachable. |
| **Account-level (B2B) experiment bucketing** | Users are hashed individually, so teammates in one account land in different variants. | With `bucketing_context="org"`, every experiment flag resolves to the org's assignment (`experiment_bucketed_by="org:<id>"`). Control-arm orgs (`STATIC`, no variant) are pinned too. |
| **Conversion event attribution** | Events attach to whichever identity happened to fire them. | `track_context_event` sends events to the bucketing identity (`ctx:org:acme_corp`) and attaches the full context trace in `metadata`. |

---

## Architecture

```mermaid
flowchart LR
    subgraph Callers
        A[Python app<br/>ContextFlagsmith]
        B[Any language<br/>HTTP Sidecar · FastAPI]
    end

    B -->|POST /v1/evaluate<br/>POST /v1/events| C
    A --> C[ContextFlagsmith<br/>client.py]

    C -->|get / set / get_stale| D[(TieredContextCache<br/>global_baseline · 300s<br/>ctx:org:* · 180s<br/>ctx:team:* · 120s<br/>ctx:* · 60s)]
    C -->|cache miss| E[Flagsmith OSS API<br/>get_environment_flags<br/>get_identity_flags transient=True<br/>track_event]
    E -. error: stale-if-error .-> D
    C -->|LayerSnapshots| F[HierarchicalMerger<br/>merger.py]
    F -->|resolved_by · reason ·<br/>experiment_bucketed_by| C

    G[Flagsmith webhook] -->|POST /v1/webhooks/flagsmith<br/>X-Flagsmith-Signature HMAC-SHA256| B
    B -->|cache.clear · purged_keys| D
```

**Resolution rule (Dual-Check Override).** Layers are walked from broadest to narrowest, starting from the environment baseline. A layer replaces the current winner only if one of these holds:
1. Its `reason` is non-null and not `DEFAULT`/`STATIC`.
2. Its `(enabled, value)` differs from the baseline.

If neither holds, the layer inherits the ancestor's decision.

**Experiment bucketing.** When `bucketing_context` is set, a feature counts as an experiment if any evaluated layer reports a `variant` or a `SPLIT` reason. Each such feature is then pinned to the bucketing layer's snapshot.

---

## 5-Minute Quickstart

### 1. Boot Flagsmith OSS

```powershell
# Windows (starts a WSL keep-alive + Compose, waits for HTTP 200)
.\infra\start-flagsmith.ps1
```

```bash
# Any OS
docker compose -f infra/docker-compose.yml up -d
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/health   # → 200
```

Open `http://localhost:8000` and register (no invite needed). Create a project named **`ToggleWars`**, then copy three credentials:
- the environment's client-side key and server-side key (Environment → Settings → Keys);
- an Admin API token (Organisation → API Keys).

### 2. Install, configure, and run the demo

```bash
python -m venv .venv
source .venv/bin/activate            # PowerShell: .\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
```

Create `.env` in the repo root (`cp .env.example .env`, then fill in the keys):

```dotenv
FLAGSMITH_API_URL=http://localhost:8000/api/v1/
FLAGSMITH_ENVIRONMENT_KEY=<client-side environment key>   # seed_demo.py provisioning
FLAGSMITH_ADMIN_TOKEN=<admin API token>                   # seed_demo.py provisioning
FLAGSMITH_SERVER_KEY=ser.<server-side key>                # seed_demo.py simulation
FLAGSMITH_ENV_KEY=ser.<server-side key>                   # sidecar + live tests
FLAGSMITH_WEBHOOK_SECRET=demo_secret                      # sidecar webhook HMAC
```

Run the one-command walkthrough:

```bash
python demo/seed_demo.py              # provision + simulate (first run)
python demo/seed_demo.py --simulate   # simulate only (re-runs; skips provisioning)
```

Provisioning is idempotent and goes through the Flagsmith Admin API, so manual UI setup is optional. It creates or reuses:
- `sso_login` (Standard, off by default);
- the `enterprise_plan` segment (`plan == "enterprise"`) and its override turning `sso_login` on;
- `onboarding_flow` (Multivariate, variants `classic` / `guided_ai` at 50/50) and its experiment.

The simulation evaluates `org:acme_corp → team:engineering → user:don` twice, then shows the account-level experiment assignment and an attributed conversion. Captured live:

```
FIRST EVALUATION
│ onboarding_flow │ True │ classic │ org:acme_corp │ STATIC                                   │
│ sso_login       │ True │ None    │ org:acme_corp │ TARGETING_MATCH; segment=enterprise_plan │
Cache hits: 0  Cache misses: 4  Evaluation: 194.25 ms

SECOND EVALUATION (CACHE)
Cache hits: 4  Cache misses: 0  Evaluation: 0.12 ms

CONVERSION EVENT TRACKING
│ Attributed To │ org:acme_corp │
```

### 3. Run the tests

```bash
pytest -v                    # full suite (live tests skip cleanly if Flagsmith is down)
pytest -m integration -v     # 5 live tests against http://localhost:8000/api/v1/
```

---

## Python SDK

```python
from flagsmith_contexts import ContextFlagsmith, ContextLayer

client = ContextFlagsmith(
    environment_key="<FLAGSMITH_ENV_KEY>",
    api_url="http://localhost:8000/api/v1/",
)  # optional: cache=..., sdk_client=..., **Flagsmith kwargs

contexts = [
    ContextLayer(kind="org", id="acme_corp", traits={"plan": "enterprise"}),
    ContextLayer(kind="user", id="don", traits={"role": "member"}),
]

resp = client.get_context_flags(contexts=contexts, bucketing_context="org")

sso = resp.flags["sso_login"]
print(sso.enabled, sso.resolved_by, sso.reason)
# True org:acme_corp TARGETING_MATCH; segment=enterprise_plan

flow = resp.flags["onboarding_flow"]
print(flow.value, flow.experiment_bucketed_by)
# classic org:acme_corp   ← every acme_corp user gets the same arm

print(resp.meta)
# hierarchy=['ctx:org:acme_corp', 'ctx:user:don'] cache_hits=0 cache_misses=3 stale=False evaluation_ms=...

event = client.track_context_event(
    event_name="onboarding_completed",
    contexts=contexts,
    bucketing_context="org",
    value=1,
    metadata={"plan": "enterprise"},
)
print(event.attributed_to)   # org:acme_corp

client.ping()                # True if Flagsmith is reachable
```

`get_context_flags` also accepts a prebuilt `EvaluateRequest`, and `track_context_event` a `TrackEventRequest`. `include_baseline=False` skips the environment baseline. Each context is evaluated with `transient=True` by default (`ContextLayer.transient`), so synthetic `ctx:*` identities don't pollute the Identities table.

---

## HTTP Sidecar (FastAPI)

```bash
uvicorn --factory flagsmith_contexts.server:create_app_from_env --port 8080
```

`create_app_from_env()` reads `.env` / environment (`FLAGSMITH_ENV_KEY` or `FLAGSMITH_SERVER_KEY`, `FLAGSMITH_API_URL`, `FLAGSMITH_WEBHOOK_SECRET`) and wires a `ContextFlagsmith` engine plus its cache. `FLAGSMITH_ENV_KEY` takes precedence when both server-key names are set. To embed it in your own process, use `create_app(engine=client, cache=client.cache, webhook_secret=...)`.

The responses below were captured from a live run against local Flagsmith OSS.

**`POST /v1/evaluate`**

```bash
curl -s -X POST localhost:8080/v1/evaluate -H 'Content-Type: application/json' -d '{
  "contexts": [
    {"kind": "org",  "id": "acme_corp", "traits": {"plan": "enterprise"}},
    {"kind": "user", "id": "don",       "traits": {"role": "member"}}
  ],
  "bucketing_context": "org"
}'
```

```json
{
  "flags": {
    "onboarding_flow": {"enabled": true, "value": "classic", "resolved_by": "org:acme_corp",
                        "reason": "STATIC", "experiment_bucketed_by": "org:acme_corp"},
    "sso_login":       {"enabled": true, "value": null, "resolved_by": "org:acme_corp",
                        "reason": "TARGETING_MATCH; segment=enterprise_plan", "experiment_bucketed_by": null}
  },
  "meta": {"hierarchy": ["ctx:org:acme_corp", "ctx:user:don"],
           "cache_hits": 0, "cache_misses": 3, "stale": false, "evaluation_ms": 595.55}
}
```

The same request again is served from cache: `cache_hits: 3, cache_misses: 0, evaluation_ms: 0.31`.

**`POST /v1/events`** (returns `202`)

```bash
curl -s -X POST localhost:8080/v1/events -H 'Content-Type: application/json' -d '{
  "event_name": "onboarding_completed",
  "contexts": [{"kind": "org", "id": "acme_corp"}, {"kind": "user", "id": "don"}],
  "bucketing_context": "org",
  "value": 1
}'
# {"status":"tracked","attributed_to":"org:acme_corp","event_name":"onboarding_completed"}
```

> The sidecar returns the engine's own `TrackEventResponse`; the event is routed to identity `ctx:org:acme_corp`.
>
> **Self-hosted event delivery:** SDK 6.6.0 sends events to `EventProcessorConfig.events_api_url`, which defaults to Flagsmith's hosted events API rather than your `api_url`. A self-hosted environment key is refused there (`403`). For local OSS, pass `event_processor_config=EventProcessorConfig(events_api_url=...)` pointing at an events endpoint that accepts your key.

**`POST /v1/webhooks/flagsmith`** (HMAC-SHA256 over the raw body; accepts `<hex>` or `sha256=<hex>`)

```bash
BODY='{"event_type":"FLAG_UPDATED"}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$FLAGSMITH_WEBHOOK_SECRET" | sed 's/^.* //')
curl -s -X POST localhost:8080/v1/webhooks/flagsmith \
  -H 'Content-Type: application/json' -H "X-Flagsmith-Signature: sha256=$SIG" -d "$BODY"
# {"status":"invalidated","purged_keys":3}
# A bad signature returns 401 {"detail":"Invalid webhook signature"}
```

**`GET /health`**

```bash
curl -s localhost:8080/health
# {"status":"ok","flagsmith_connected":true,"cache_entries":0}
```

Status codes: `422` for an invalid context chain (empty chain, duplicate `(kind, id)`, or a `bucketing_context` not present in the chain). `502` when Flagsmith fails and no stale snapshot exists. `503` when no engine is configured.

---

## Project Layout

```
flagsmith-contexts/
├── pyproject.toml                 # setuptools, Python >=3.11, [dev] extra, `integration` marker
├── .env.example
├── infra/
│   ├── docker-compose.yml         # flagsmith/flagsmith:latest + postgres:15.5-alpine
│   ├── start-flagsmith.ps1
│   └── stop-flagsmith.ps1
├── scripts/
│   └── verify_flagsmith_contract.py   # captures live REST fixtures
├── demo/
│   └── seed_demo.py               # Admin-API provisioning + Rich simulation (--simulate)
├── src/flagsmith_contexts/
│   ├── schemas.py                 # frozen Pydantic v2 contracts + CacheBackend protocol
│   ├── cache.py                   # TieredContextCache, verify_webhook_signature
│   ├── merger.py                  # parse_sdk_flags, HierarchicalMerger
│   ├── client.py                  # ContextFlagsmith
│   └── server.py                  # FastAPI sidecar: create_app, create_app_from_env
└── tests/
    ├── fixtures/                  # real Flagsmith responses (env, org, user)
    ├── test_schemas.py   (26)
    ├── test_cache.py     (16)
    ├── test_merger.py    (22)
    ├── test_server.py    (13)
    ├── test_client.py    (11)
    └── test_live_integration.py (5, @pytest.mark.integration)
```

## Verification

**94 tests: 89 unit + 5 live integration, all passing.** The live suite runs against Flagsmith OSS v2.294.0 at `http://localhost:8000/api/v1/` and verifies:

- `sso_login` is inherited by `user:don` from `org:acme_corp` (`TARGETING_MATCH`) even though the user layer alone evaluates to `DEFAULT`/off.
- `user:alice` reuses the cached `global_baseline` + `ctx:org:acme_corp` (`cache_hits >= 2`).
- `onboarding_flow` resolves identically for teammates under `bucketing_context="org"`, with `experiment_bucketed_by="org:acme_corp"`.
- A signed webhook through the real sidecar purges the cache (`purged_keys >= 2`).
- `onboarding_completed` is attributed to `org:acme_corp` (routing and the SDK call; delivery depends on the events endpoint, see the note under `POST /v1/events`).

Unit tests replay captured Flagsmith fixtures and cover precedence across a 5-layer chain (`region → org → team → user → session`), the dual-check edge cases, control-arm pinning, stale-if-error fallback, and SDK/REST parsing.

---

## ContextFlagsmith Dashboard

The optional React dashboard in `dashboard/` is a separate Vite application. It uses the existing FastAPI sidecar; no Python evaluation, cache, merger, or provisioning behavior is replaced.

### Start the backend

From the repository root, create a local `.env` and set `FLAGSMITH_ENV_KEY` or `FLAGSMITH_SERVER_KEY` to the server-side Flagsmith environment key and, optionally, `FLAGSMITH_API_URL` (defaults to `http://localhost:8000/api/v1/`). Keep this file local; it is ignored by Git.

```powershell
.\.venv\Scripts\Activate.ps1
uvicorn --factory flagsmith_contexts.server:create_app_from_env --host 127.0.0.1 --port 8080
```

The backend requires Flagsmith OSS to be running. Its API health endpoint is available at `http://localhost:8080/health`.

### Start the frontend

In another terminal:

```powershell
cd dashboard
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). The dashboard defaults to `http://127.0.0.1:8001`; override this with `VITE_API_BASE_URL` when using a different API origin. The Vite `/api` proxy is also available for same-origin development requests and targets port `8001`. The FastAPI sidecar allows only the local Vite origins `http://localhost:5173` and `http://127.0.0.1:5173` by default; configure a comma-separated `CORS_ALLOWED_ORIGINS` value for other trusted frontend origins. Do not put Flagsmith environment keys, admin tokens, or other backend credentials in `VITE_*` variables.

### Dashboard capabilities and API integration

- **Overview:** live `/health` state and a real default-context evaluation; reports per-response cache counters and latency rather than claiming aggregate project statistics.
- **Feature Flags:** read-only list of flags returned by evaluating the selected default context; individual results include the server's `resolved_by`, reason, and experiment bucketing metadata.
- **Context Explorer:** edits organization, team, and user IDs/traits and submits the actual context chain to `POST /v1/evaluate`.
- **Experiments:** evaluates `onboarding_flow` for multiple users with organization-level bucketing through `POST /v1/evaluate`; assignments are never generated in the browser.
- **Cache Analytics:** makes two sequential real evaluations and compares their returned cache counters. Browser timing is shown separately from backend evaluation latency.
- **Event Attribution:** submits `onboarding_completed` and the selected context to `POST /v1/events`, displaying the actual response.

The current sidecar does not expose a feature catalog or toggle operations, experiment weights/configuration, conversion-event history, or aggregate evaluation metrics. Accordingly, the dashboard is read-only for flags, reports unavailable data as such, and makes no synthetic evaluation or event-success claims. `/health` indicates whether the engine is configured; upstream Flagsmith reachability is only established when an evaluation succeeds. A backward-compatible server-side environment fallback accepts `FLAGSMITH_SERVER_KEY` as well as `FLAGSMITH_ENV_KEY`; no evaluation routes or behavior changed.

### Screenshots

_Screenshots can be added here._
