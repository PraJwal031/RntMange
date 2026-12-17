import { useEffect, useState } from "react";
import { Navigate, Outlet, Route, Routes, useNavigate } from "react-router-dom";
import { api, clearToken, getToken } from "./api";
import AppShell from "./components/AppShell";
import { ToastProvider, useToast } from "./components/Toast";
import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import ExpensesPage from "./pages/ExpensesPage";
import PastTenantsPage from "./pages/PastTenantsPage";
import RemindersPage from "./pages/RemindersPage";
import SettingsPage from "./pages/SettingsPage";
import UnitsPage from "./pages/UnitsPage";

function AuthGate({ user, loading, bootstrapError, onRetry, onLogout }) {
  if (loading) {
    return <div className="grid min-h-screen place-items-center bg-canvas"><div className="h-9 w-9 animate-spin rounded-full border-[3px] border-indigo-100 border-t-indigo-600" /></div>;
  }
  if (bootstrapError) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas px-4">
        <section role="alert" className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-card">
          <h1 className="font-display text-lg font-bold text-slate-900">Unable to verify your session</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">{bootstrapError}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={onRetry} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700">Try again</button>
            <button type="button" onClick={onLogout} className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50">Sign in instead</button>
          </div>
        </section>
      </div>
    );
  }
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

function AuthenticatedLayout({ user, onLogout }) {
  return <AppShell user={user} onLogout={onLogout} />;
}

function AppRoutes() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const [bootstrapError, setBootstrapError] = useState("");
  const [authCheck, setAuthCheck] = useState(0);
  const showToast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    function handleAuthExpired() {
      clearToken();
      setUser(null);
      setLoading(false);
      setBootstrapError("");
      showToast("Session expired, please log in again", "error");
      navigate("/login", { replace: true });
    }

    window.addEventListener("auth:expired", handleAuthExpired);
    return () => window.removeEventListener("auth:expired", handleAuthExpired);
  }, [navigate, showToast]);

  useEffect(() => {
    let active = true;
    if (!getToken()) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    setBootstrapError("");
    api.auth.me()
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401) {
          clearToken();
          setUser(null);
        } else {
          setBootstrapError(error.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [authCheck]);

  function retryAuthBootstrap() {
    setBootstrapError("");
    setLoading(true);
    setAuthCheck((check) => check + 1);
  }

  function logout() {
    clearToken();
    setUser(null);
    setBootstrapError("");
  }

  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" user={user} onAuthenticated={setUser} />} />
      <Route path="/register" element={<AuthPage mode="register" user={user} onAuthenticated={setUser} />} />
      <Route element={<AuthGate
        user={user}
        loading={loading}
        bootstrapError={bootstrapError}
        onRetry={retryAuthBootstrap}
        onLogout={logout}
      />}>
        <Route element={<AuthenticatedLayout user={user} onLogout={logout} />}>
          <Route index element={<DashboardPage user={user} />} />
          <Route path="units" element={<UnitsPage user={user} />} />
          <Route path="expenses" element={<ExpensesPage user={user} />} />
          <Route path="reminders" element={<RemindersPage user={user} />} />
          <Route path="past-tenants" element={<PastTenantsPage user={user} />} />
          <Route path="settings" element={<SettingsPage user={user} onUserUpdated={setUser} />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return <ToastProvider><AppRoutes /></ToastProvider>;
}
