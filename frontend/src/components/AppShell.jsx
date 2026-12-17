import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Building2,
  ChevronRight,
  Command,
  CreditCard,
  FileClock,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Settings,
  Wallet,
  X,
} from "lucide-react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { classNames, currentMonth, initials } from "../utils";

const primaryNavigation = [
  { label: "Overview", to: "/", icon: LayoutDashboard, end: true },
  { label: "Properties", to: "/units", icon: Building2 },
  { label: "Rent & reminders", to: "/reminders", icon: CreditCard },
];

const moreNavigation = [
  { label: "Cash ledger", to: "/expenses", icon: Wallet },
  { label: "Past tenants", to: "/past-tenants", icon: FileClock },
  { label: "Settings", to: "/settings", icon: Settings },
];

const pageNames = [
  { path: "/", label: "Overview" },
  { path: "/units", label: "Properties" },
  { path: "/reminders", label: "Rent & reminders" },
  { path: "/expenses", label: "Cash ledger" },
  { path: "/past-tenants", label: "Past tenants" },
  { path: "/settings", label: "Settings" },
];

function Brand({ inverse = false }) {
  return (
    <div className="flex items-center gap-3">
      <span className={classNames(
        "grid h-10 w-10 shrink-0 place-items-center rounded-xl border",
        inverse ? "border-white/10 bg-white/[0.07] text-emerald-300" : "border-emerald-100 bg-emerald-50 text-emerald-700",
      )}>
        <Building2 size={20} strokeWidth={1.8} />
      </span>
      <span className="leading-tight">
        <span className={classNames("block font-display text-[15px] font-semibold tracking-[-0.03em]", inverse ? "text-white" : "text-ink")}>estateflow</span>
        <span className={classNames("mt-1 block text-[10px] font-medium uppercase tracking-[0.12em]", inverse ? "text-slate-400" : "text-slate-500")}>Property workspace</span>
      </span>
    </div>
  );
}

function NavigationLink({ item, onClick, mobile = false }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onClick}
      className={({ isActive }) => classNames(
        "group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition-colors",
        isActive
          ? "bg-white/[0.09] text-white"
          : "text-slate-400 hover:bg-white/[0.055] hover:text-slate-100",
        mobile && "min-h-12 rounded-xl px-3.5 text-sm",
      )}
    >
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-emerald-300" />}
          <Icon size={18} strokeWidth={isActive ? 2 : 1.8} className={isActive ? "text-emerald-300" : "text-slate-500 group-hover:text-slate-300"} />
          <span>{item.label}</span>
          {mobile && <ChevronRight size={15} className="ml-auto text-slate-500" />}
        </>
      )}
    </NavLink>
  );
}

function AppShell({ user, onLogout }) {
  const navigate = useNavigate();
  const location = useLocation();
  const searchInputRef = useRef(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [units, setUnits] = useState([]);
  const [unitsLoaded, setUnitsLoaded] = useState(false);
  const [unitsLoadFailed, setUnitsLoadFailed] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const currentPage = pageNames.find((page) => page.path === location.pathname)?.label || "Workspace";
  const moreIsActive = moreNavigation.some((item) => location.pathname === item.to);

  const commands = useMemo(() => {
    const navigation = [
      { id: "overview", label: "Go to overview", description: "Collection health and this month’s rent", to: "/", icon: LayoutDashboard, keywords: "dashboard home" },
      { id: "properties", label: "Browse properties", description: "Units, tenants, and monthly rent", to: "/units", icon: Building2, keywords: "units tenants" },
      { id: "reminders", label: "Rent & reminders", description: "Payment status and reminder activity", to: "/reminders", icon: CreditCard, keywords: "rent payment" },
      { id: "ledger", label: "Open cash ledger", description: "Expenses and transfers", to: "/expenses", icon: Wallet, keywords: "expenses transfers" },
      { id: "past-tenants", label: "Past tenants", description: "Previous tenancies and settlements", to: "/past-tenants", icon: FileClock, keywords: "archive history" },
      { id: "settings", label: "Settings", description: "Profile and workspace preferences", to: "/settings", icon: Settings, keywords: "account profile" },
      { id: "add-unit", label: "Add a property or unit", description: "Create a rental unit", to: "/units?add=1", icon: Plus, keywords: "new property unit" },
      { id: "add-expense", label: "Add an expense", description: "Record a maintenance cost or transfer", to: "/expenses?add=1", icon: Plus, keywords: "new cost maintenance" },
    ];
    const paymentActions = units
      .filter((unit) => unit.status === "Occupied")
      .map((unit) => ({
        id: `payment-${unit.id}`,
        label: `Record payment · ${unit.tenant_name || unit.unit_name}`,
        description: `${unit.property_name} · ${unit.unit_name}`,
        to: `/?payUnit=${encodeURIComponent(unit.id)}&month=${currentMonth()}`,
        icon: CreditCard,
        keywords: `${unit.property_name} ${unit.unit_name} ${unit.tenant_name || ""} payment rent`,
      }));
    return [...navigation, ...paymentActions];
  }, [units]);

  const filteredCommands = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return commands.slice(0, 9);
    return commands.filter((command) =>
      `${command.label} ${command.description} ${command.keywords || ""}`
        .toLocaleLowerCase()
        .includes(normalizedQuery),
    ).slice(0, 10);
  }, [commands, query]);

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMoreOpen(false);
        setPaletteOpen(true);
      }
      if (event.key === "Escape") {
        setPaletteOpen(false);
        setMoreOpen(false);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    if (!paletteOpen) {
      setQuery("");
      return undefined;
    }
    searchInputRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [paletteOpen]);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [moreOpen]);

  useEffect(() => {
    if (!paletteOpen || unitsLoaded) return undefined;
    const controller = new AbortController();
    setUnitsLoadFailed(false);
    api.properties.list(controller.signal)
      .then((result) => {
        setUnits(Array.isArray(result) ? result : []);
        setUnitsLoadFailed(false);
      })
      .catch((error) => {
        if (error.name !== "AbortError") setUnitsLoadFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setUnitsLoaded(true);
      });
    return () => controller.abort();
  }, [paletteOpen, unitsLoaded]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  function runCommand(command) {
    navigate(command.to);
    setPaletteOpen(false);
    setMoreOpen(false);
  }

  function handleSearchKeyDown(event) {
    if (event.key === "ArrowDown" && filteredCommands.length) {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % filteredCommands.length);
    } else if (event.key === "ArrowUp" && filteredCommands.length) {
      event.preventDefault();
      setActiveIndex((index) => (index - 1 + filteredCommands.length) % filteredCommands.length);
    } else if (event.key === "Enter" && filteredCommands[activeIndex]) {
      event.preventDefault();
      runCommand(filteredCommands[activeIndex]);
    }
  }

  function openPalette() {
    setMoreOpen(false);
    setPaletteOpen(true);
  }

  return (
    <div className="min-h-screen bg-canvas text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col bg-ink px-4 pb-4 pt-5 lg:flex">
        <div className="px-2"><Brand inverse /></div>

        <button
          type="button"
          onClick={openPalette}
          className="mt-8 flex min-h-11 items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.045] px-3 text-left text-xs text-slate-400 transition hover:border-white/15 hover:bg-white/[0.075] hover:text-slate-200"
        >
          <Search size={15} />
          <span className="flex-1">Search or jump to…</span>
          <kbd className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-slate-500">Ctrl K</kbd>
        </button>

        <div className="mb-2 mt-8 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Workspace</div>
        <nav aria-label="Main navigation" className="space-y-1">
          {primaryNavigation.map((item) => <NavigationLink key={item.to} item={item} />)}
        </nav>

        <div className="mb-2 mt-8 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">Manage</div>
        <nav aria-label="Management navigation" className="space-y-1">
          {moreNavigation.map((item) => <NavigationLink key={item.to} item={item} />)}
        </nav>

        <div className="mt-auto border-t border-white/[0.08] pt-4">
          <div className="flex items-center gap-3 px-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-300/15 text-xs font-semibold text-emerald-200">
              {initials(user?.full_name || user?.name || user?.email)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-100">{user?.full_name || user?.name || "Your workspace"}</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">{user?.email || "Property manager"}</p>
            </div>
            <button type="button" onClick={onLogout} aria-label="Sign out" title="Sign out" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.07] hover:text-white">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-[248px]">
        <header className="sticky top-0 z-20 border-b border-slate-200/75 bg-white/90 backdrop-blur-xl">
          <div className="mx-auto flex h-[68px] max-w-[1560px] items-center justify-between gap-3 px-4 sm:px-7 lg:px-10">
            <div className="flex min-w-0 items-center gap-3">
              <div className="lg:hidden"><Brand /></div>
              <div className="hidden min-w-0 lg:block">
                <p className="text-[11px] font-medium text-slate-400">Workspace</p>
                <p className="mt-0.5 truncate text-sm font-semibold text-slate-800">{currentPage}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={openPalette}
              className="hidden h-10 w-full max-w-[360px] items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3 text-left text-xs text-slate-500 transition hover:border-slate-300 hover:bg-white sm:flex"
              aria-label="Search or run an action"
            >
              <Search size={15} />
              <span className="flex-1">Search units, actions…</span>
              <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-400">Ctrl K</kbd>
            </button>

            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={openPalette} aria-label="Search" className="grid h-10 w-10 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 sm:hidden">
                <Search size={19} />
              </button>
              <span className="hidden rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 md:inline-flex">{user?.currency || "INR"}</span>
              <NavLink to="/settings" aria-label="Open settings" className="grid h-9 w-9 place-items-center rounded-full bg-emerald-50 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-100 transition hover:bg-emerald-100">
                {initials(user?.full_name || user?.name || user?.email)}
              </NavLink>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1560px] px-4 pb-28 pt-6 sm:px-7 sm:pb-10 sm:pt-8 lg:px-10">
          <Outlet />
        </main>
      </div>

      <nav aria-label="Mobile navigation" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-2 pt-2 backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-4 gap-1">
          {primaryNavigation.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => classNames(
                "flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition",
                isActive ? "text-emerald-800" : "text-slate-500 hover:bg-slate-50",
              )}>
                {({ isActive }) => <><Icon size={19} strokeWidth={isActive ? 2.2 : 1.8} /><span>{item.label === "Rent & reminders" ? "Rent" : item.label}</span></>}
              </NavLink>
            );
          })}
          <button type="button" onClick={() => setMoreOpen(true)} aria-expanded={moreOpen} className={classNames(
            "flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition",
            moreIsActive || moreOpen ? "text-emerald-800" : "text-slate-500 hover:bg-slate-50",
          )}>
            <Command size={19} strokeWidth={1.8} />
            <span>More</span>
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-40 bg-slate-950/30 backdrop-blur-[2px] lg:hidden" onClick={() => setMoreOpen(false)}>
          <section role="dialog" aria-modal="true" aria-labelledby="more-menu-title" className="absolute inset-x-0 bottom-0 rounded-t-3xl border border-slate-200 bg-white px-4 pb-[max(env(safe-area-inset-bottom),1rem)] pt-3 shadow-float" onClick={(event) => event.stopPropagation()}>
            <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-slate-200" />
            <div className="flex items-center justify-between">
              <div>
                <h2 id="more-menu-title" className="font-display text-lg font-semibold text-slate-900">More</h2>
                <p className="mt-0.5 text-xs text-slate-500">Workspace and account</p>
              </div>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label="Close menu" className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600"><X size={17} /></button>
            </div>
            <nav aria-label="More navigation" className="mt-4 space-y-1">
              {moreNavigation.map((item) => <NavigationLink key={item.to} item={item} mobile onClick={() => setMoreOpen(false)} />)}
            </nav>
            <button type="button" onClick={() => { setMoreOpen(false); onLogout(); }} className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50">
              <LogOut size={17} /> Sign out
            </button>
          </section>
        </div>
      )}

      {paletteOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/35 px-3 pt-[12vh] backdrop-blur-[3px] sm:px-6" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPaletteOpen(false);
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="search-title" className="w-full max-w-[600px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-float">
            <div className="flex items-center gap-3 border-b border-slate-100 px-4">
              <Search size={18} className="shrink-0 text-emerald-700" />
              <label id="search-title" htmlFor="workspace-search" className="sr-only">Search units and actions</label>
              <input
                ref={searchInputRef}
                id="workspace-search"
                type="search"
                role="combobox"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-expanded={filteredCommands.length > 0}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                aria-controls="workspace-search-results"
                aria-activedescendant={filteredCommands[activeIndex] ? `workspace-command-${activeIndex}` : undefined}
                placeholder="Search units or jump to an action…"
                className="h-[58px] min-w-0 flex-1 border-0 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:ring-0"
                autoComplete="off"
              />
              <button type="button" onClick={() => setPaletteOpen(false)} aria-label="Close search" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800">
                <X size={17} />
              </button>
            </div>
            <div className="max-h-[min(60vh,480px)] overflow-y-auto p-2">
              <div className="px-2 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-400">
                {query.trim() ? "Results" : "Quick actions"}
              </div>
              {filteredCommands.length ? (
                <div id="workspace-search-results" role="listbox" aria-label="Search results" className="space-y-0.5">
                  {filteredCommands.map((command, index) => {
                    const Icon = command.icon;
                    return (
                      <button
                        key={command.id}
                        id={`workspace-command-${index}`}
                        type="button"
                        role="option"
                        aria-selected={index === activeIndex}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => runCommand(command)}
                        className={classNames(
                          "flex min-h-[58px] w-full items-center gap-3 rounded-xl px-3 text-left transition",
                          index === activeIndex ? "bg-emerald-50 text-emerald-950" : "text-slate-700 hover:bg-slate-50",
                        )}
                      >
                        <span className={classNames("grid h-9 w-9 shrink-0 place-items-center rounded-lg", index === activeIndex ? "bg-white text-emerald-700" : "bg-slate-100 text-slate-500")}>
                          <Icon size={17} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold">{command.label}</span>
                          <span className="mt-0.5 block truncate text-[11px] text-slate-500">{command.description}</span>
                        </span>
                        <ArrowUpRight size={15} className="shrink-0 text-slate-400" />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="px-3 py-8 text-center">
                  <p className="text-sm font-medium text-slate-700">No matching actions or units</p>
                  <p className="mt-1 text-xs text-slate-500">Try another name, property, or action.</p>
                </div>
              )}
              {unitsLoadFailed && (
                <p role="status" className="flex items-center justify-between gap-3 px-3 pb-2 pt-3 text-[11px] text-amber-700">
                  <span>Unit search is temporarily unavailable. Workspace actions are still available.</span>
                  <button type="button" onClick={() => setUnitsLoaded(false)} className="shrink-0 rounded-lg px-2 py-1 font-semibold underline underline-offset-2">Retry</button>
                </p>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-[10px] text-slate-400">
              <span>Use ↑ ↓ to navigate · Enter to open</span>
              <span className="flex items-center gap-1"><kbd className="rounded border border-slate-200 px-1">Esc</kbd> to close</span>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default AppShell;
