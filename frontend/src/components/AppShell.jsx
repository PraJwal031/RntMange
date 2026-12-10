import {
  ArrowUpRight,
  BellRing,
  Building2,
  ChevronDown,
  CircleHelp,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  WalletCards,
  X,
} from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { classNames, initials } from "../utils";

const NAV_ITEMS = [
  { to: "/", label: "Overview", mobileLabel: "Overview", icon: LayoutDashboard, end: true },
  { to: "/units", label: "Properties & units", mobileLabel: "Units", icon: Building2 },
  { to: "/expenses", label: "Expenses & transfers", mobileLabel: "Expenses", icon: WalletCards },
  { to: "/reminders", label: "Automation & logs", mobileLabel: "Logs", icon: BellRing },
  { to: "/past-tenants", label: "Past tenants", mobileLabel: "Archive", icon: ReceiptText },
];

function Logo({ inverse = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-500 text-white shadow-lg shadow-indigo-950/25">
        <Building2 size={18} strokeWidth={2.2} />
      </span>
      <span className={`font-display text-[15px] font-extrabold tracking-[-0.04em] ${inverse ? "text-white" : "text-slate-900"}`}>
        estateflow<span className={inverse ? "text-indigo-300" : "text-indigo-600"}>.</span>
      </span>
    </div>
  );
}

export default function AppShell({ user, onLogout }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const navClass = (active) =>
    classNames(
      "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition",
      active
        ? "bg-indigo-600 text-white shadow-lg shadow-indigo-950/20"
        : "text-slate-400 hover:bg-white/10 hover:text-white",
    );

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[252px] flex-col bg-ink px-4 pb-4 pt-6 lg:flex">
        <div className="px-2"><Logo inverse /></div>
        <div className="mb-3 mt-10 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Workspace</div>
        <nav className="space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => navClass(isActive)}>
              <Icon size={17} strokeWidth={1.9} />
              <span>{label}</span>
              {to === "/reminders" && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-400" />}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto">
          <div className="mb-3 rounded-2xl border border-white/10 bg-white/[0.045] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-400/15 text-indigo-300">
                <CircleHelp size={15} />
              </span>
              Your portfolio, in sync
            </div>
            <p className="mt-2 text-[11px] leading-5 text-slate-500">Rent, people, and property activity in one calm workspace.</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-white/10"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-slate-700 text-xs font-bold text-indigo-100">
              {initials(user.full_name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-white">{user.full_name}</span>
              <span className="mt-0.5 block truncate text-[10px] text-slate-500">{user.email}</span>
            </span>
            <LogOut size={15} className="text-slate-500" />
          </button>
        </div>
      </aside>

      <div className="lg:pl-[252px]">
        <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
          <div className="mx-auto flex h-[68px] max-w-[1600px] items-center justify-between px-4 sm:px-7 xl:px-10">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
                onClick={() => setMobileOpen(!mobileOpen)}
                className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              >
                {mobileOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
              <div className="lg:hidden"><Logo /></div>
              <div className="hidden items-center gap-2 text-[11px] font-medium text-slate-400 sm:flex lg:ml-0">
                <span>Workspace</span><span className="text-slate-300">/</span>
                <span className="text-slate-600">{NAV_ITEMS.find((item) => item.to === location.pathname)?.label || "Property operations"}</span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="hidden rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 sm:inline-flex">
                {user.currency_code} workspace
              </span>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign out"
                className="flex h-9 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 shadow-sm transition hover:border-slate-300 hover:text-slate-900 lg:hidden"
              >
                <LogOut size={15} /><span className="hidden sm:inline">Sign out</span>
              </button>
              <div className="hidden h-8 w-px bg-slate-200 lg:block" />
              <button
                type="button"
                onClick={() => navigate("/settings")}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Workspace settings"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-indigo-50 text-[11px] font-bold text-indigo-700">
                  {initials(user.full_name)}
                </span>
                <ChevronDown size={14} className="hidden sm:block" />
              </button>
              <a href="mailto:support@estateflow.app" className="hidden rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 lg:block" aria-label="Contact support">
                <CircleHelp size={18} />
              </a>
            </div>
          </div>
        </header>

        {mobileOpen && (
          <div className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" onClick={() => setMobileOpen(false)}>
            <aside className="h-full w-[min(84vw,310px)] bg-ink p-5 shadow-float" onClick={(event) => event.stopPropagation()}>
              <div className="mb-8 flex items-center justify-between"><Logo inverse /><button aria-label="Close menu" onClick={() => setMobileOpen(false)} className="rounded-lg p-2 text-slate-400"><X size={18} /></button></div>
              <div className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Workspace</div>
              <nav className="space-y-1">
                {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                  <NavLink key={to} to={to} end={end} onClick={() => setMobileOpen(false)} className={({ isActive }) => navClass(isActive)}>
                    <Icon size={17} /><span>{label}</span><ArrowUpRight size={14} className="ml-auto opacity-0 group-hover:opacity-70" />
                  </NavLink>
                ))}
              </nav>
            </aside>
          </div>
        )}

        <main className="mx-auto max-w-[1600px] px-4 pb-28 pt-6 sm:px-7 sm:pt-8 lg:px-10 lg:pb-12">
          <Outlet />
        </main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 px-1 pt-2 shadow-[0_-8px_24px_rgba(15,23,42,0.05)] backdrop-blur-md lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {NAV_ITEMS.map(({ to, mobileLabel, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                classNames(
                  "flex min-w-0 flex-col items-center gap-1 rounded-xl py-1.5 text-[9px] font-semibold transition",
                  isActive ? "text-indigo-600" : "text-slate-400",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span className={classNames("grid h-7 w-9 place-items-center rounded-xl transition", isActive && "bg-indigo-50")}>
                    <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} />
                  </span>
                  <span className="truncate">{mobileLabel}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
