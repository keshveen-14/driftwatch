import Logo from "../components/Logo";
import { useAuth } from "../lib/auth";

const ICONS: Record<string, string> = {
  pulse: "M3 12h4l3-8 4 16 3-8h4",
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  scale: "M12 3v18M5 7h14M5 7l-3 7a4 4 0 0 0 6 0L5 7zM19 7l-3 7a4 4 0 0 0 6 0l-3-7z",
  flask: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  coin: "M12 6v12M9 9.5c0-1 1.3-1.5 3-1.5s3 .6 3 1.7-1.3 1.5-3 1.8-3 .8-3 1.8 1.3 1.7 3 1.7 3-.5 3-1.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
};
function Icon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}

const FEATURES = [
  { icon: "pulse", title: "Live drift monitor", text: "PSI and Kolmogorov-Smirnov tests on every input, week by week, with the alarm week marked on the timeline." },
  { icon: "grid", title: "Feature heatmap", text: "See which inputs moved, how far, and when. Click any cell to compare the training and live distributions." },
  { icon: "scale", title: "Six retraining policies", text: "Frozen, scheduled, drift-triggered, performance-triggered, hybrid and a weekly oracle, scored on the same data." },
  { icon: "clock", title: "Label delay built in", text: "Real labels arrive late. Delay them up to four weeks and watch performance monitors fall behind." },
  { icon: "coin", title: "Retraining cost", text: "Every policy reports how many retrains it spent, so accuracy is never compared without its price." },
  { icon: "flask", title: "Playground", text: "Shift features by hand, score rows with the model and see exactly when the monitors would fire." },
];

const STEPS = [
  { n: "1", title: "Simulate a deployed model", text: "Pick a drift scenario: inputs shift, the label rule changes, or both. Choose how late labels arrive." },
  { n: "2", title: "Watch the monitors", text: "Input monitors and an AUC monitor run side by side. See which one notices, and how many weeks it takes." },
  { n: "3", title: "Compare what to do about it", text: "Replay six retraining policies on identical data and read the accuracy, the cost and the confidence intervals." },
];

const FINDINGS = [
  { k: "0 of 12", t: "Concept drift is invisible to input monitors", d: "When the label rule changes but inputs look the same, PSI and KS never fired. A labelled-AUC monitor caught every run." },
  { k: "⅓ to ½", t: "Hybrid matches a calendar with far fewer retrains", d: "Retraining on either signal matched or beat fixed-schedule retraining while spending a third to a half as many retrains." },
  { k: "Alarm ≠ harm", t: "Not every shift hurts", d: "A 0.5 sigma input shift was flagged in every run, yet a frozen model stayed close to its launch accuracy." },
];

function HeroChart() {
  return (
    <figure className="hero-chart" aria-label="Illustration: model accuracy over time for three policies after drift begins">
      <svg viewBox="0 0 600 300" role="img" aria-hidden="true">
        <g className="grid">{[60, 120, 180, 240].map((y) => <line key={y} x1="20" x2="580" y1={y} y2={y} />)}</g>
        <line className="driftline" x1="290" x2="290" y1="24" y2="270" />
        <text className="lbl" x="298" y="40">Drift begins</text>
        <path className="ln frozen" pathLength={1} d="M20 80 L290 82 C330 84 350 140 400 165 S520 185 580 188" />
        <path className="ln sched" pathLength={1} d="M20 80 L290 82 C330 92 350 130 410 162 L432 100 L580 98" />
        <path className="ln hybrid" pathLength={1} d="M20 80 L290 82 C315 86 335 125 372 150 L384 96 L580 90" />
        <circle className="pulse" cx="340" cy="118" r="7" /><circle className="alarm" cx="340" cy="118" r="5" />
        <text className="lbl alarm-t" x="318" y="100">Alarm</text>
      </svg>
      <figcaption>
        <span><i className="sw hybrid" />Hybrid</span><span><i className="sw sched" />Scheduled</span><span><i className="sw frozen" />Frozen</span>
        <em>Illustrative shape of a mixed-drift run</em>
      </figcaption>
    </figure>
  );
}

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="lp">
      <header className="lp-nav">
        <Logo href="#/" />
        <nav aria-label="Page sections">
          <a href="#/" onClick={(e) => { e.preventDefault(); document.getElementById("features")?.scrollIntoView({ behavior: "smooth" }); }}>Features</a>
          <a href="#/" onClick={(e) => { e.preventDefault(); document.getElementById("how")?.scrollIntoView({ behavior: "smooth" }); }}>How it works</a>
          <a href="#/" onClick={(e) => { e.preventDefault(); document.getElementById("results")?.scrollIntoView({ behavior: "smooth" }); }}>Results</a>
        </nav>
        <div className="lp-cta">
          {user ? <a className="lp-btn solid" href="#/monitor">Open dashboard</a> : (<>
            <a className="lp-btn ghost" href="#/login">Log in</a>
            <a className="lp-btn solid" href="#/signup">Get started</a>
          </>)}
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">ML monitoring, explained</p>
          <h1>Know when your model drifts, and when retraining is worth it.</h1>
          <p className="lead">DriftWatch replays a deployed classifier through changing data, shows which monitors notice and compares six retraining policies on accuracy and cost, with confidence intervals.</p>
          <div className="hero-actions">
            <a className="lp-btn solid lg" href={user ? "#/monitor" : "#/signup"}>{user ? "Open dashboard" : "Create a free account"}</a>
            <a className="lp-btn ghost lg" href={user ? "#/benchmark" : "#/login"}>{user ? "See the benchmark" : "Log in"}</a>
          </div>
          <p className="fine">No credit card. Runs on synthetic data, so nothing sensitive is uploaded.</p>
        </div>
        <HeroChart />
      </section>

      <section className="stats" aria-label="Benchmark at a glance">
        {[["6", "retraining policies compared"], ["12 seeds", "with 95% confidence intervals"], ["3", "model families checked"], ["0 of 12", "concept-drift runs seen by input monitors"]].map(([v, l]) => (
          <div key={l}><b>{v}</b><span>{l}</span></div>
        ))}
      </section>

      <section id="features" className="lp-section">
        <h2>Everything you need to reason about drift</h2>
        <p className="sub">One workspace for detection, diagnosis and the decision to retrain.</p>
        <div className="cards">
          {FEATURES.map((f) => (
            <article key={f.title} className="card"><span className="ico"><Icon name={f.icon} /></span><h3>{f.title}</h3><p>{f.text}</p></article>
          ))}
        </div>
      </section>

      <section id="how" className="lp-section alt">
        <h2>How it works</h2>
        <p className="sub">From a drifting dataset to a defensible retraining decision in three steps.</p>
        <ol className="steps">
          {STEPS.map((s) => (<li key={s.n}><span className="num">{s.n}</span><h3>{s.title}</h3><p>{s.text}</p></li>))}
        </ol>
      </section>

      <section id="results" className="lp-section">
        <h2>What the benchmark found</h2>
        <p className="sub">Measured over repeated runs, not claimed. Limits are stated in the project README.</p>
        <div className="findings">
          {FINDINGS.map((f) => (<article key={f.t}><b>{f.k}</b><h3>{f.t}</h3><p>{f.d}</p></article>))}
        </div>
      </section>

      <section className="band">
        <h2>Try it on a drifting model in under a minute</h2>
        <p>Create an account and the dashboard opens with a mixed-drift scenario already computed.</p>
        <a className="lp-btn solid lg light" href={user ? "#/monitor" : "#/signup"}>{user ? "Open dashboard" : "Get started free"}</a>
      </section>

      <footer className="lp-foot">
        <Logo href="#/" size={24} />
        <p>Open-source portfolio project by Keshveen Sonal Kaur. Synthetic data only.</p>
        <p><a href="/docs" target="_blank" rel="noreferrer">API docs</a> · <a href="https://github.com/keshveen-14/driftwatch" target="_blank" rel="noreferrer">GitHub</a></p>
      </footer>
    </div>
  );
}
