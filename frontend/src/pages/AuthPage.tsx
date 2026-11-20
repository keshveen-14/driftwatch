import { useState, type FormEvent } from "react";
import Logo from "../components/Logo";
import { useAuth } from "../lib/auth";

export default function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const { login, register } = useAuth();
  const signup = mode === "signup";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (signup && password.length < 8) { setError("Use a password of at least 8 characters."); return; }
    setBusy(true);
    try {
      if (signup) await register(name, email, password); else await login(email, password);
      window.location.hash = "#/monitor";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <aside className="auth-brand">
        <Logo href="#/" size={32} />
        <h1>{signup ? "See drift before your users do." : "Welcome back."}</h1>
        <ul>
          <li>Compare six retraining policies on identical data</li>
          <li>Find out which monitors catch which kind of drift</li>
          <li>Every result comes with confidence intervals</li>
        </ul>
        <p className="fine">Synthetic data only. Nothing you enter here is shared.</p>
      </aside>
      <main className="auth-main">
        <form className="auth-card" onSubmit={submit} noValidate>
          <h2>{signup ? "Create your account" : "Log in to DriftWatch"}</h2>
          <p className="sub">{signup ? "It takes less than a minute." : "Enter your details to open the dashboard."}</p>
          {error && <div className="form-error" role="alert">{error}</div>}
          {signup && (
            <label className="fld"><span>Full name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={60} placeholder="Ada Lovelace" />
            </label>
          )}
          <label className="fld"><span>Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required placeholder="you@example.com" />
          </label>
          <label className="fld"><span>Password</span>
            <div className="pw">
              <input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={signup ? "new-password" : "current-password"} required minLength={signup ? 8 : undefined}
                placeholder={signup ? "At least 8 characters" : "Your password"} />
              <button type="button" onClick={() => setShow(!show)} aria-pressed={show}>{show ? "Hide" : "Show"}</button>
            </div>
          </label>
          <button className="lp-btn solid lg block" type="submit" disabled={busy}>
            {busy ? "Please wait…" : signup ? "Create account" : "Log in"}
          </button>
          <p className="switch">
            {signup ? <>Already have an account? <a href="#/login">Log in</a></> : <>New to DriftWatch? <a href="#/signup">Create an account</a></>}
          </p>
        </form>
        <a className="back" href="#/">← Back to home</a>
      </main>
    </div>
  );
}
