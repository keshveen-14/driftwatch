import { useCallback, useEffect, useState } from "react";
import Logo from "../components/Logo";
import { useAuth } from "../lib/auth";
import { api } from "../api";
import ControlBar from "../components/ControlBar";
import { useRunner } from "../lib/hooks";
import Benchmark from "./Benchmark";
import Features from "./Features";
import Monitor from "./Monitor";
import Playground from "./Playground";
import type { Meta, Run, SimConfig } from "../types";

const ROUTES = ["monitor", "features", "benchmark", "playground"];
const LABELS: Record<string, string> = {
  monitor: "Monitor", features: "Features", benchmark: "Benchmark", playground: "Playground",
};

const DEFAULTS: SimConfig = {
  scenario: "mixed", strategies: ["frozen", "scheduled", "drift_triggered", "performance_triggered", "hybrid", "weekly_oracle"],
  seed: 0, n_weeks: 24, n_per_week: 2000, drift_start: 10, drift_len: 4, drift_size: 1.5, label_delay: 0,
  psi_threshold: 0.1, min_features: 2, perf_tolerance: 0.04, schedule_every: 4, cooldown: 2,
};

export const APP_ROUTES = ROUTES;

export default function Dashboard({ route }: { route: string }) {
  const { user, logout } = useAuth();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [config, setConfig] = useState<SimConfig>(DEFAULTS);
  const [runs, setRuns] = useState<Run[]>([]);
  const { run, busy, error, launch, show } = useRunner();

  const refreshRuns = useCallback(() => api.listRuns().then(setRuns).catch(() => undefined), []);

  useEffect(() => {
    api.meta().then(setMeta).catch((e) => setMetaError(e.message));
    launch(DEFAULTS).then(refreshRuns);
  }, [launch, refreshRuns]);

  const onRun = useCallback((c: SimConfig) => { launch(c).then(refreshRuns); }, [launch, refreshRuns]);
  const onPickRun = useCallback((id: string) => {
    const r = runs.find((x) => x.id === id);
    if (r) setConfig(r.config);
    show(id);
  }, [runs, show]);

  const needsControls = route === "monitor" || route === "features";

  return (
    <>
      <header className="topbar">
        <Logo href="#/" />
        <nav className="nav" aria-label="Sections">
          {ROUTES.map((r) => (
            <a key={r} href={`#/${r}`} aria-current={route === r ? "page" : undefined}>{LABELS[r]}</a>
          ))}
        </nav>
        <div className="spacer" />
        <a className="ext" href="/docs" target="_blank" rel="noreferrer">API docs</a>
        <details className="usermenu">
          <summary aria-label="Account menu">
            <span className="avatar" aria-hidden="true">{(user?.name ?? "?").trim().slice(0, 1).toUpperCase()}</span>
            <span className="uname">{user?.name}</span>
          </summary>
          <div className="menu" role="menu">
            <div className="who"><b>{user?.name}</b><small>{user?.email}</small></div>
            <a role="menuitem" href="#/">Home page</a>
            <button role="menuitem" onClick={() => { window.location.hash = "#/"; void logout(); }}>Sign out</button>
          </div>
        </details>
      </header>
      {busy && <div className="progress" role="progressbar" aria-label="Simulation progress"><i style={{ width: `${Math.max(6, (run?.progress ?? 0) * 100)}%` }} /></div>}

      {metaError && <div className="page"><div className="error">Cannot reach the API: {metaError}. Start the backend with <code>make dev</code>.</div></div>}
      {meta && needsControls && (
        <ControlBar meta={meta} config={config} onChange={setConfig} onRun={onRun} busy={busy}
          runs={runs} currentId={run?.id} onPickRun={onPickRun} />
      )}
      {error && <div className="page" style={{ paddingBottom: 0 }}><div className="error">{error}</div></div>}

      {meta && route === "monitor" && <Monitor meta={meta} run={run} />}
      {meta && route === "features" && <Features meta={meta} run={run} />}
      {meta && route === "benchmark" && <Benchmark meta={meta} />}
      {meta && route === "playground" && <Playground meta={meta} />}
    </>
  );
}
