import { ArrowLeft, ArrowRight, Check, ShieldCheck, Sparkles } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { api, setToken } from "../api";
import { CURRENCY_OPTIONS } from "../utils";

function BrandMark() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-indigo-600 text-white shadow-lg shadow-indigo-900/20">
        <span className="font-display text-lg font-extrabold">e</span>
      </span>
      <span className="font-display text-lg font-extrabold tracking-[-0.055em] text-slate-950">estateflow<span className="text-indigo-600">.</span></span>
    </div>
  );
}

export default function AuthPage({ mode, user, onAuthenticated }) {
  const isRegister = mode === "register";
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: "", email: "", password: "", currency_code: "INR" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (user) return <Navigate to="/" replace />;

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (isRegister) {
        await api.auth.register({
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          currency_code: form.currency_code,
        });
      }
      const token = await api.auth.login({ email: form.email.trim(), password: form.password });
      setToken(token.access_token);
      const profile = await api.auth.me();
      onAuthenticated(profile);
      navigate("/", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-[100svh] bg-white lg:grid lg:grid-cols-[minmax(430px,0.92fr)_1.08fr]">
      <section className="relative hidden min-h-[100svh] overflow-hidden bg-ink px-12 py-10 text-white lg:flex lg:flex-col xl:px-[8.5vw]">
        <div className="absolute -right-36 -top-32 h-[440px] w-[440px] rounded-full border border-indigo-300/10" />
        <div className="absolute -right-20 -top-16 h-[310px] w-[310px] rounded-full border border-indigo-300/10" />
        <div className="absolute -bottom-48 -left-36 h-[480px] w-[480px] rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="relative"><BrandMark /></div>
        <div className="relative my-auto max-w-xl pb-16">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-300/20 bg-indigo-300/[0.08] px-3 py-1.5 text-[11px] font-semibold tracking-wide text-indigo-100">
            <Sparkles size={13} className="text-indigo-300" /> PROPERTY OPERATIONS, IN FLOW
          </div>
          <h1 className="font-display text-[clamp(2.6rem,5vw,4.2rem)] font-bold leading-[1.08] tracking-[-0.065em]">
            More clarity.<br /><span className="text-indigo-300">Less chasing.</span>
          </h1>
          <p className="mt-6 max-w-md text-[15px] leading-7 text-slate-400">
            The calm command center for your rental portfolio — from the first lease to the last receipt.
          </p>
          <div className="mt-10 grid max-w-lg grid-cols-2 gap-3">
            {[
              ["01", "Rent, made visible"],
              ["02", "Reminders, on rhythm"],
              ["03", "Every unit, in sync"],
              ["04", "Settlements, settled"],
            ].map(([number, label]) => (
              <div key={number} className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.035] p-3.5">
                <span className="font-display text-[10px] font-bold tracking-widest text-indigo-300">{number}</span>
                <span className="text-xs font-medium text-slate-300">{label}</span>
              </div>
            ))}
          </div>
          <div className="mt-9 flex items-center gap-2 text-xs text-slate-500"><ShieldCheck size={15} className="text-emerald-400" /> Your portfolio stays private to your workspace.</div>
        </div>
        <div className="relative flex items-center justify-between text-[10px] text-slate-600">
          <span>ESTATEFLOW · PROPERTY FINANCE, REFINED</span><span>© {new Date().getFullYear()}</span>
        </div>
      </section>

      <section className="flex min-h-[100svh] flex-col px-5 py-6 sm:px-10 lg:px-14 xl:px-[8vw]">
        <header className="flex items-center justify-between lg:hidden">
          <BrandMark />
          <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-[10px] font-bold tracking-wide text-indigo-700">PROPERTY OS</span>
        </header>
        <div className="mx-auto my-auto w-full max-w-[430px] py-10">
          <Link to={isRegister ? "/login" : "/register"} className="mb-8 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-indigo-600">
            <ArrowLeft size={14} /> {isRegister ? "Back to sign in" : "Create an account"}
          </Link>
          <div className="mb-8">
            <div className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Sparkles size={19} />
            </div>
            <h2 className="font-display text-[30px] font-bold tracking-[-0.055em] text-slate-950">
              {isRegister ? "Build your workspace" : "Welcome back"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {isRegister ? "A clearer view of every property starts here." : "Your properties are right where you left them."}
            </p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {isRegister && (
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-600">Full name</span>
                <input
                  required
                  autoComplete="name"
                  value={form.full_name}
                  onChange={update("full_name")}
                  placeholder="Your name"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                />
              </label>
            )}
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">Work email</span>
              <input
                required
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={update("email")}
                placeholder="name@company.com"
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">Password</span>
              <input
                required
                type="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                minLength={isRegister ? 12 : 1}
                maxLength={72}
                value={form.password}
                onChange={update("password")}
                placeholder={isRegister ? "At least 12 characters" : "Enter your password"}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
              />
            </label>
            {isRegister && (
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-600">Portfolio currency</span>
                <select
                  value={form.currency_code}
                  onChange={update("currency_code")}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm outline-none focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100"
                >
                  {CURRENCY_OPTIONS.map((currency) => (
                    <option key={currency.code} value={currency.code}>{currency.symbol} {currency.code} — {currency.label}</option>
                  ))}
                </select>
                <span className="mt-1.5 block text-xs text-slate-400">You can see all rent and expense totals in this currency.</span>
              </label>
            )}

            {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">{error}</div>}
            <button
              type="submit"
              disabled={busy}
              className="group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "One moment…" : isRegister ? "Create workspace" : "Sign in"}
              {!busy && <ArrowRight size={16} className="transition group-hover:translate-x-0.5" />}
            </button>
          </form>

          <div className="my-7 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-300">
            <span className="h-px flex-1 bg-slate-100" /> A quieter way to manage <span className="h-px flex-1 bg-slate-100" />
          </div>
          <div className="flex items-center justify-center gap-2 text-center text-sm text-slate-500">
            {isRegister ? "Already have a workspace?" : "New to Estateflow?"}
            <Link to={isRegister ? "/login" : "/register"} className="font-bold text-indigo-600 hover:text-indigo-700">
              {isRegister ? "Sign in" : "Create one"}
            </Link>
          </div>
          <p className="mt-8 text-center text-[11px] leading-5 text-slate-400">
            By continuing, you agree to keep your tenant and payment records private and accurate.
          </p>
        </div>
        <footer className="flex justify-center gap-5 pb-2 text-[10px] font-medium text-slate-400 lg:justify-end">
          <span>© Estateflow</span><span>Secure workspace</span><span>Built for property teams</span>
        </footer>
      </section>
    </main>
  );
}
