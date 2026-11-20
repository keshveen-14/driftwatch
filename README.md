# DriftWatch

**Monitor a deployed fraud classifier for drift, and find out when retraining is actually worth it.**

DriftWatch simulates a card-transaction model going stale, watches it with two kinds of monitors, and compares six retraining policies on accuracy and cost. A FastAPI service runs the experiments and exposes the monitors; a React dashboard lets you replay the drift week by week.

![Monitor view: replaying drift week by week](docs/monitor.png)

## What it found

12 random seeds per scenario, 95% confidence intervals in the app. Full tables on the Benchmark tab.

| | Frozen | Scheduled (every 4 wk) | Drift-triggered | **Hybrid** |
|---|---|---|---|---|
| Mixed drift, AUC after drift (retrains) | 0.690 (0) | 0.841 (6) | 0.842 (3) | 0.842 (3) |
| Concept drift only (retrains) | 0.677 (0) | 0.808 (6) | 0.677 (0) | **0.814 (2.1)** |

- **Feature monitors are blind to concept drift.** PSI and KS caught drift in 12 of 12 mixed runs, immediately and with zero false alarms, and in 0 of 12 concept-drift runs. A drift-triggered policy then never retrains and behaves like a frozen model.
- **A labelled-AUC monitor closes that gap.** It caught concept drift in 12 of 12 runs, about one week after onset, with no false alarms on stable weeks. The Hybrid policy (retrain on either signal) matched scheduled retraining on accuracy with about a third of the retrains.
- **It is not a free win.** On mixed drift the AUC monitor adds nothing, because the input monitor already fires. And labels arrive late in fraud: as delay grows from 0 to 3 weeks, every policy loses accuracy, and Hybrid's edge over a schedule disappears (0.766 against 0.770 at 3 weeks).
- **Drift is not always harmful.** With input drift only, a frozen model lost about 0.6 AUC points.

![Concept drift: inputs stay silent, AUC alarm fires](docs/monitor-concept.png)

## The app

| Monitor | Features |
|---|---|
| Replayable AUC timeline for every policy, with retrain markers, alarm lanes and a week inspector | PSI heatmap by feature and week, with per-feature distribution and trend |
| ![](docs/monitor-concept.png) | ![](docs/features.png) |

| Benchmark | Playground |
|---|---|
| Cost against accuracy, detector quality, effect of label delay | Live calls to `/api/drift/simulate` and `/api/predict` |
| ![](docs/benchmark.png) | ![](docs/playground.png) |

## Accounts and the website

The app now opens on a landing page with sign-up and log-in. Everything under `/api` except `health`, `meta`
and `benchmark` needs a session.

- **Passwords:** scrypt with a random salt per user (`backend/app/auth.py`). Minimum 8 characters.
- **Sessions:** a random token in an `HttpOnly`, `SameSite=Lax` cookie (`dw_session`). Only its SHA-256 is stored, so a leaked database cannot be replayed. Sessions last 14 days (`DRIFTWATCH_SESSION_DAYS`).
- **Brute force:** 5 failed logins per email and IP in 10 minutes locks that pair out for the rest of the window.
- **Behind https** set `DRIFTWATCH_SECURE_COOKIES=true` (the cookie is also marked `Secure` when `X-Forwarded-Proto` is `https`).
- **Not included yet:** password reset and email verification (they need an email service), and per-user ownership of runs (runs are cached by configuration and shared between accounts).
- **Front end:** `frontend/src/pages/Landing.tsx`, `AuthPage.tsx`, `Dashboard.tsx`; logo in `components/Logo.tsx` and `public/logo.svg`; auth state in `lib/auth.tsx`.

## Robustness checks

`python research/run_robustness.py 6` (about 12 minutes, 6 seeds per cell, results in `research/results/robustness.json`). These test whether the main finding depends on the one model, the hand-picked thresholds or the drift size. Mean AUC after drift:

| Scenario | Model | Frozen | Scheduled | Drift-triggered | Hybrid (retrains) |
|---|---|---|---|---|---|
| Concept drift only | Gradient boosting | 0.677 | 0.805 | 0.677 | 0.812 (2.0) |
| | Logistic regression | 0.674 | 0.816 | 0.674 | 0.827 (2.2) |
| | Random forest | 0.704 | 0.813 | 0.704 | 0.816 (2.2) |
| Mixed drift | Gradient boosting | 0.689 | 0.841 | 0.843 | 0.843 (3.0) |
| | Logistic regression | 0.680 | 0.839 | 0.849 | 0.849 (3.0) |
| | Random forest | 0.708 | 0.844 | 0.845 | 0.845 (3.0) |

- **The finding holds for all three model families.** Feature monitors detected 0 of 6 concept-drift runs and 6 of 6 mixed runs for every model; the AUC monitor detected 6 of 6 concept-drift runs, 0.7 to 1.2 weeks after onset. Hybrid matched or beat scheduled retraining with a third to a half of the retrains each time.
- **The feature-monitor thresholds barely matter.** PSI 0.05, 0.10 and 0.25 and a minimum of 1, 2 or 3 drifted features gave the same detection rate and zero false alarms; PSI 0.25 delayed detection by one week and saved one retrain.
- **The AUC tolerance is a real trade-off.** At 0.02 the AUC monitor fires sooner (0.7 weeks) but raised false alarms in 1 of 6 runs (0.17 per run) and added retrains; at 0.06 it fired later (1.3 to 1.5 weeks) and Hybrid lost 0.006 AUC on concept drift. The default 0.04 had no false alarms in these runs.
- **Alarm does not mean harm.** With input drift only, a 0.5 sigma shift was detected in every run by the feature monitor, yet a frozen model's post-drift AUC was 0.844, about its pre-drift level, versus 0.825 at 2.0 sigma. The AUC monitor mostly stayed silent, which is correct, because nothing was hurting accuracy.

Not covered: more than 6 seeds per cell here (the main benchmark uses 12), real data, and thresholds swept jointly rather than one at a time.

## Architecture

```mermaid
flowchart LR
  UI["React + TypeScript<br/>Vite, hand-built SVG charts"] -->|REST /api| API
  subgraph Backend["FastAPI service"]
    API["routes<br/>validation (pydantic)"] --> SVC["services<br/>job queue, cache"]
    SVC --> ML["ml core<br/>data, detect, strategies"]
    SVC --> DB[("SQLite<br/>run history")]
    API --> MON["monitoring service<br/>/predict, /drift"]
  end
  BENCH["research/run_benchmark.py<br/>multi-seed experiments"] --> JSON["benchmark.json"] --> API
```

- Simulations take several seconds, so `POST /api/simulations` queues a background job and returns `202`; the UI polls for progress. Identical configurations are hashed and served from the database instead of recomputed.
- The built frontend is served by the same FastAPI process, so one container runs everything.

```
backend/app/
  ml/          data.py  detect.py  strategies.py      # the science, no web code
  services/    simulations.py  monitoring.py          # job queue, caching, live scoring
  api/         routes.py                              # HTTP layer
  schemas.py   db.py   config.py   main.py
backend/tests/ # 35 tests: detectors, data, policies, API lifecycle
frontend/src/  # pages/, components/, lib/
research/      # run_benchmark.py, run_robustness.py and results/
```

## Run it

```bash
make install          # backend and frontend dependencies
make dev              # API on :8000, UI on :5173
# or one container:
docker compose up --build        # http://localhost:8000
make test             # 28 backend tests and the frontend type check
make benchmark        # regenerate research/results/benchmark.json (about 10 minutes)
```

Interactive API docs are at `/docs`.

### Deploy on Render

1. Push this folder to a GitHub repo (the `Dockerfile` must be at the repo root).
2. On render.com choose **New + > Web Service**, connect the repo, set **Runtime** to **Docker** and the instance type to **Free**.
   Set **Health Check Path** to `/api/health`. No environment variables are needed. (Or use **New + > Blueprint**, which reads `render.yaml`.)
3. Deploy. The first build takes a few minutes (it builds the React app and installs the Python packages).

Notes for the free plan: the service sleeps after about 15 minutes without traffic and takes roughly 30 to 60 seconds to wake;
the run history lives in a SQLite file that is wiped on each restart or deploy (the three headline scenarios are recomputed at
startup, so the dashboard is never empty); and the shared CPU makes a new simulation slower than on a laptop.

| Endpoint | Purpose |
|---|---|
| `POST /api/simulations` | Queue a simulation (scenario, label delay, thresholds, policies). Returns `202`. |
| `GET /api/simulations/{id}` | Status, progress and the full week-by-week result |
| `GET /api/simulations` | Run history |
| `GET /api/benchmark` | Multi-seed results with confidence intervals |
| `POST /api/drift/check` | PSI and KS report for a batch you send (200 rows or more) |
| `POST /api/drift/simulate` | Same, on a generated batch with chosen features shifted |
| `POST /api/predict` | Risk scores from the launch model |

## Method

- **Data.** A synthetic weekly stream: 24 weeks, 2,000 transactions a week, 10 standardised features, about 17% positive rate before drift. Synthetic on purpose, so the drift start and size are known and detection can be scored exactly. Drift ramps in over 4 weeks from week 10.
- **Scenarios.** Mixed (three features shift by up to 1.5 σ and the label rule flips for three others), input drift only, concept drift only.
- **Model.** scikit-learn `HistGradientBoostingClassifier` by default (`model` can also be `logreg` or `rf`), trained on the first three weeks and retrained on a three-week window.
- **Monitors.** Input: a feature is drifted when PSI ≥ 0.1 and a KS test gives p < 0.01; an alarm needs two features. Performance: labelled AUC of the deployed model falls 0.04 below a launch baseline measured on a true hold-out week. The baseline stays fixed after retraining, because re-deriving it from a window that is mid-drift would lower the bar and silence the monitor.
- **Label delay.** Labels for week *t* arrive at the end of week *t* + delay. Retraining and the performance monitor use only labelled weeks.
- **Metric.** AUC on each week, scored before any retraining that week.

## Limitations

- The data is synthetic, so absolute numbers will not transfer. The ranking of policies is the finding. Testing on a real drifting dataset is the main missing check.
- Thresholds were swept one at a time on 6 seeds (see Robustness checks), not jointly. Drift size and window length were chosen by hand.
- The first alarm fires in the first week of drift, so the first retrain uses a window that is mostly pre-drift and accuracy dips before a later retrain fixes it. A drift-aware window would help and is not implemented.
- Policies are compared on one drift event per run. Three model families were tested, all on tabular features with 10 standardised inputs.
- The pre-drift positive rate is about 17%. An earlier version of this project said 11%; that figure was wrong.
