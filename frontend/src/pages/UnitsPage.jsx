import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  ChevronRight,
  Edit3,
  Mail,
  MapPin,
  Phone,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api";
import PageHeading, { EmptyState, ErrorState, LoadingState, PrimaryButton, SecondaryButton } from "../components/PageHeading";
import StatusPill from "../components/StatusPill";
import UnitFormModal from "../components/UnitFormModal";
import { useToast } from "../components/Toast";
import { formatMoney, formatShortDate } from "../utils";

function ReminderSwitch({ unit, onToggle, busy }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!unit.reminder_paused}
      aria-label={`Auto-reminders ${unit.reminder_paused ? "paused" : "on"} for ${unit.unit_name}`}
      onClick={() => onToggle(unit)}
      disabled={busy}
      className={`relative inline-flex h-[21px] w-[38px] items-center rounded-full transition disabled:opacity-50 ${unit.reminder_paused ? "bg-slate-300" : "bg-indigo-600"}`}
    >
      <span className={`absolute h-[15px] w-[15px] rounded-full bg-white shadow transition-transform ${unit.reminder_paused ? "translate-x-[3px]" : "translate-x-[20px]"}`} />
    </button>
  );
}

function UnitCard({ unit, currency, onEdit, onToggle, onDelete, toggling }) {
  return (
    <article className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-indigo-50 text-indigo-600"><Building2 size={19} /></span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-900">{unit.property_name}</h2>
            <p className="mt-1 truncate text-[11px] text-slate-500">{unit.unit_name}</p>
          </div>
        </div>
        <StatusPill status={unit.status} />
      </div>
      <div className="my-4 grid grid-cols-2 gap-3 border-y border-slate-100 py-3.5">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Monthly rent</p>
          <p className="mt-1 font-display text-base font-bold tabular-nums text-slate-900">{formatMoney(unit.monthly_rent, currency)}</p>
        </div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Advance held</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-slate-700">{formatMoney(unit.advance_held, currency)}</p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {unit.advance_paid_date ? `Paid ${formatShortDate(unit.advance_paid_date)}` : "Paid date —"}
          </p>
        </div>
      </div>
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs text-slate-600"><Users size={14} className="text-slate-400" /><span className="font-semibold">{unit.tenant_name || "No tenant assigned"}</span></div>
        {unit.tenant_phone && <div className="flex items-center gap-2 text-[11px] text-slate-500"><Phone size={13} className="text-slate-400" />{unit.tenant_phone}</div>}
        {unit.tenant_alt_phone && <div className="pl-5 text-[10px] text-slate-400">Alt: {unit.tenant_alt_phone}</div>}
        {unit.tenant_email && <div className="flex min-w-0 items-center gap-2 text-[11px] text-slate-500"><Mail size={13} className="shrink-0 text-slate-400" /><span className="truncate">{unit.tenant_email}</span></div>}
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        <div className="flex items-center gap-2">
          <ReminderSwitch unit={unit} onToggle={onToggle} busy={toggling} />
          <span className="text-[10px] font-medium text-slate-500">{unit.reminder_paused ? "Reminders paused" : "Auto-reminders on"}</span>
        </div>
        <div className="flex gap-1">
          <button type="button" onClick={() => onEdit(unit)} aria-label={`Edit ${unit.unit_name}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600"><Edit3 size={15} /></button>
          <button type="button" onClick={() => onDelete(unit)} aria-label={`Delete ${unit.unit_name}`} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15} /></button>
        </div>
      </div>
    </article>
  );
}

export default function UnitsPage({ user }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState({ open: false, unit: null });
  const [togglingId, setTogglingId] = useState(null);
  const showToast = useToast();
  const currency = user.currency_code || "INR";

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setUnits(await api.properties.list());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (searchParams.get("add") === "1") {
      setModal({ open: true, unit: null });
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("add");
        return next;
      }, { replace: true });
      return;
    }

    const editId = searchParams.get("edit");
    if (!editId || loading || error) return;
    const unit = units.find((item) => String(item.id) === editId);
    if (unit) {
      setModal({ open: true, unit });
    } else {
      showToast("That unit is no longer available in this workspace.", "error");
    }
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("edit");
      return next;
    }, { replace: true });
  }, [error, loading, searchParams, setSearchParams, showToast, units]);

  const occupied = useMemo(() => units.filter((unit) => unit.status === "Occupied").length, [units]);
  const totalRent = useMemo(() => units.filter((unit) => unit.status === "Occupied").reduce((sum, unit) => sum + Number(unit.monthly_rent), 0), [units]);

  async function toggleReminders(unit) {
    setTogglingId(unit.id);
    try {
      const updated = await api.properties.toggleReminders(unit.id);
      setUnits((current) => current.map((item) => item.id === updated.id ? updated : item));
      showToast(updated.reminder_paused ? "Automatic reminders paused." : "Automatic reminders enabled.");
    } catch (requestError) {
      showToast(requestError.message, "error");
    } finally {
      setTogglingId(null);
    }
  }

  async function deleteUnit(unit) {
    if (!window.confirm(`Delete ${unit.property_name} · ${unit.unit_name}? Units with rent history cannot be deleted.`)) return;
    try {
      await api.properties.remove(unit.id);
      showToast("Unit removed.");
      await load();
    } catch (requestError) {
      showToast(requestError.message, "error");
    }
  }

  return (
    <>
      <PageHeading
        eyebrow="Your portfolio"
        title="Properties & units"
        description="A living inventory of every space, tenant, and rent expectation."
        actions={<PrimaryButton icon={Plus} onClick={() => setModal({ open: true, unit: null })}>Add unit</PrimaryButton>}
      />

      <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Total units</p>
          <p className="mt-1.5 font-display text-2xl font-bold tracking-tight tabular-nums text-slate-950">{units.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Occupied</p>
          <p className="mt-1.5 font-display text-2xl font-bold tracking-tight tabular-nums text-emerald-600">{occupied}</p>
        </div>
        <div className="col-span-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card sm:col-span-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Monthly rent roll</p>
          <p className="mt-1.5 font-display text-2xl font-bold tracking-tight tabular-nums text-slate-950">{formatMoney(totalRent, currency, true)}</p>
        </div>
      </section>

      {error && <div className="mb-5"><ErrorState message={error} onRetry={load} /></div>}
      {loading && !units.length ? <LoadingState label="Loading your properties…" /> : !loading && !error && units.length === 0 ? (
        <section className="rounded-2xl border border-slate-200/80 bg-white shadow-card">
          <EmptyState icon={Building2} title="No units in your portfolio yet" description="Start with one property unit. Add its rent and occupancy details to unlock your rent ledger." action={<PrimaryButton icon={Plus} onClick={() => setModal({ open: true, unit: null })}>Add your first unit</PrimaryButton>} />
        </section>
      ) : units.length > 0 ? (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-700">{units.length} space{units.length === 1 ? "" : "s"} <span className="font-normal text-slate-400">· sorted by property</span></h2>
            <SecondaryButton icon={Building2} onClick={load} disabled={loading}>Refresh list</SecondaryButton>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {units.map((unit) => <UnitCard key={unit.id} unit={unit} currency={currency} onEdit={(item) => setModal({ open: true, unit: item })} onToggle={toggleReminders} onDelete={deleteUnit} toggling={togglingId === unit.id} />)}
          </div>
          <div className="mt-6 flex items-start gap-2 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-[11px] leading-5 text-indigo-800">
            <MapPin size={15} className="mt-0.5 shrink-0" />
            <span>Tenant settlement is available from the active rent ledger. This keeps the archive and deposit reconciliation together.</span>
            <ChevronRight size={14} className="ml-auto mt-0.5 shrink-0" />
          </div>
        </section>
      ) : null}
      <UnitFormModal open={modal.open} unit={modal.unit} onClose={() => setModal({ open: false, unit: null })} onSaved={load} />
    </>
  );
}