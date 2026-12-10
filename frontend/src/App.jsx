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

function AuthGate({ user, loading }) {
  if (loading) {
    return <div className="grid min-h-screen place-items-center bg-canvas"><div className="h-9 w-9 animate-spin rounded-full border-[3px] border-indigo-100 border-t-indigo-600" /></div>;
  }
  return user ? <Outlet /> : <Navigate to="/login" replace />;
}

function AuthenticatedLayout({ user, onLogout }) {
  return <AppShell user={user} onLogout={onLogout} />;
}

function AppRoutes() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const showToast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    function handleAuthExpired() {
      clearToken();
      setUser(null);
      setLoading(false);
      showToast("Session expired, please log in again", "error");
      navigate("/login", { replace: true });
    }

    window.addEventListener("auth:expired", handleAuthExpired);
    return () => window.removeEventListener("auth:expired", handleAuthExpired);
  }, [navigate, showToast]);

  useEffect(() => {
    let active = true;
    if (!getToken()) return undefined;
    api.auth.me()
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch((error) => {
        clearToken();
        if (active && error.status !== 401) {
          showToast(error.message, "error");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [showToast]);

  function logout() {
    clearToken();
    setUser(null);
  }

  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" user={user} onAuthenticated={setUser} />} />
      <Route path="/register" element={<AuthPage mode="register" user={user} onAuthenticated={setUser} />} />
      <Route element={<AuthGate user={user} loading={loading} />}>
        <Route element={<AuthenticatedLayout user={user} onLogout={logout} />}>
          <Route index element={<DashboardPage user={user} />} />
          <Route path="units" element={<UnitsPage user={user} />} />
          <Route path="expenses" element={<ExpensesPage user={user} />} />
          <Route path="reminders" element={<RemindersPage />} />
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
