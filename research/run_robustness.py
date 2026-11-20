"""Robustness checks for the main benchmark: does the finding survive other models, thresholds and drift sizes?

    python research/run_robustness.py 6        # 6 seeds per cell; about 15 minutes on two CPU cores

Writes research/results/robustness.json. Three questions:
  A. Model family: gradient boosting (main benchmark), logistic regression, random forest.
  B. Thresholds: one-at-a-time sweep of the PSI threshold, the AUC tolerance and the minimum drifted features.
  C. Drift size: how small a covariate shift can the monitors still see?
Detector quality is measured on the frozen model so the reference never changes.
"""
import json
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.ml.strategies import SimParams, run_simulation  # noqa: E402

N_SEEDS = int(sys.argv[1]) if len(sys.argv) > 1 else 6
DRIFT_START = 10
OUT = ROOT / "research" / "results" / "robustness.json"
POLICIES = ("frozen", "scheduled", "drift_triggered", "hybrid")
SCEN = ("mixed", "concept_only")


def work(task):
    group, key, kwargs, seed = task
    r = run_simulation(SimParams(seed=500 + seed, **kwargs), POLICIES)
    frozen = r["strategies"]["frozen"]["records"]

    def first(k):
        return next((x["week"] for x in frozen if x[k] and x["week"] >= DRIFT_START), None)

    def false_weeks(k):
        return sum(1 for x in frozen if x[k] and x["week"] < DRIFT_START)

    out = {"group": group, "key": key, "seed": seed,
           "feature_first": first("feature_alarm"), "perf_first": first("performance_alarm"),
           "feature_false": false_weeks("feature_alarm"), "perf_false": false_weeks("performance_alarm")}
    for s in POLICIES:
        sm = r["strategies"][s]["summary"]
        out[s] = {"post": sm["post_drift_auc"], "retrains": sm["retrains"]}
    return out


def tasks():
    t = []
    for sc in SCEN:
        for m in ("hgb", "logreg", "rf"):
            for seed in range(N_SEEDS):
                t.append(("model", f"{sc}|{m}", {"scenario": sc, "model": m}, seed))
        for name, vals in (("psi_threshold", (0.05, 0.25)), ("perf_tolerance", (0.02, 0.06)),
                           ("min_features", (1, 3))):
            for v in vals:
                for seed in range(N_SEEDS):
                    t.append(("threshold", f"{sc}|{name}={v}", {"scenario": sc, name: v}, seed))
        for seed in range(N_SEEDS):  # defaults, same seeds, so threshold rows compare like with like
            t.append(("threshold", f"{sc}|default", {"scenario": sc}, seed))
    for size in (0.5, 1.0, 1.5, 2.0):
        for seed in range(N_SEEDS):
            t.append(("size", f"mixed|{size}", {"scenario": "covariate_only", "drift_size": size}, seed))
    return t


def ci95(x):
    x = np.asarray(x, float)
    return float(1.96 * x.std(ddof=1) / np.sqrt(len(x))) if len(x) > 1 else 0.0


def aggregate(rows):
    n = len(rows)
    out = {"n": n}
    for s in POLICIES:
        post = [r[s]["post"] for r in rows]
        out[s] = {"post_drift_auc": round(float(np.mean(post)), 4), "ci95": round(ci95(post), 4),
                  "retrains": round(float(np.mean([r[s]["retrains"] for r in rows])), 1)}
    for name, fk, ff in (("feature", "feature_first", "feature_false"), ("performance", "perf_first", "perf_false")):
        hit = [r[fk] - DRIFT_START for r in rows if r[fk] is not None]
        out[f"{name}_detector"] = {
            "detection_rate": round(len(hit) / n, 3),
            "mean_weeks_to_detect": round(float(np.mean(hit)), 2) if hit else None,
            "false_alarm_weeks_per_run": round(float(np.mean([r[ff] for r in rows])), 3)}
    return out


def main():
    ts = tasks()
    print(len(ts), "runs", flush=True)
    with Pool(2) as pool:
        rows = []
        for i, r in enumerate(pool.imap_unordered(work, ts, chunksize=1)):
            rows.append(r)
            if i % 5 == 0:
                print(i, "/", len(ts), flush=True)
    res = {"n_seeds": N_SEEDS, "drift_start_week": DRIFT_START, "model": {}, "threshold": {}, "size": {}}
    keys = {}
    for r in rows:
        keys.setdefault((r["group"], r["key"]), []).append(r)
    for (g, k), v in sorted(keys.items()):
        res[g][k] = aggregate(v)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(res, indent=1))
    print("wrote", OUT)


if __name__ == "__main__":
    main()
