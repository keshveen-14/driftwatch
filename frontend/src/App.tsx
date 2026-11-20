import { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./lib/auth";
import AuthPage from "./pages/AuthPage";
import Dashboard, { APP_ROUTES } from "./pages/Dashboard";
import Landing from "./pages/Landing";

function readRoute(): string {
  return window.location.hash.replace(/^#\/?/, "").split("?")[0];
}

function Router() {
  const { user } = useAuth();
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const on = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  useEffect(() => {
    const names: Record<string, string> = { login: "Log in", signup: "Create account" };
    document.title = `${names[route] ?? (APP_ROUTES.includes(route) ? route[0].toUpperCase() + route.slice(1) : "Drift monitoring")} · DriftWatch`;
  }, [route]);

  if (user === undefined) return <div className="splash" role="status" aria-label="Loading"><i /></div>;

  const inApp = APP_ROUTES.includes(route);
  if (inApp && !user) { window.location.hash = "#/login"; return null; }
  if ((route === "login" || route === "signup") && user) { window.location.hash = "#/monitor"; return null; }
  if (inApp) return <Dashboard route={route} />;
  if (route === "login" || route === "signup") return <AuthPage mode={route} />;
  return <Landing />;
}

export default function App() {
  return <AuthProvider><Router /></AuthProvider>;
}
