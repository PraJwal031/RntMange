import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { formatMoney } from "../utils";
import Modal, { FormField, ModalActions } from "./Modal";
import { useToast } from "./Toast";

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function SettlementModal({ open, unit, currency, onClose, onSaved }) {
  const [form, setForm] = useState({ move_in_date: "", move_out_date: localToday(), deductions: "0", deduction_reason: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const showToast = useToast();
  const netRefunded = useMemo(
    () => Math.max(0, Number(unit?.advance_held || 0) - Number(form.deductions || 0)),
    [unit, form.deductions],
  );
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  useEffect(() => {
    if (!open) return;
    setForm({ move_in_date: "", move_out_date: localToday(), deductions: "0", deduction_reason: "" });
    setError("");
  }, [open, unit?.id]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.properties.vacate(unit.id, {
        move_in_date: form.move_in_date || null,
        move_out_date: form.move_out_date,
        deductions: Number(form.deductions || 0),
        deduction_reason: form.deduction_reason.trim() || null,
      });
      showToast("Tenant archived and settlement completed.");
      onSaved();
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const deductionAmount = Number(form.deductions || 0);
  const invalid = deductionAmount < 0 || deductionAmount > Number(unit?.advance_held || 0);

  return (
    <Modal open={open} onClose={onClose} title="Vacate & settle" description={`Archive ${unit?.tenant_name || "this tenant"} and prepare the final deposit return.`}>
      <form onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Move-in date (optional)" type="date" value={form.move_in_date} onChange={set("move_in_date")} />
          <FormField label="Move-out date" type="date" required value={form.move_out_date} onChange={set("move_out_date")} />
          <FormField label="Deposit deductions" type="number" min="0" max={unit?.advance_held || 0} step="0.01" value={form.deductions} onChange={set("deductions")} />
          <FormField label="Deduction reason" value={form.deduction_reason} onChange={set("deduction_reason")} placeholder="Repairs, cleaning…" />
        </div>
        <div className="mt-5 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4">
          <div className="flex items-center justify-between text-xs text-indigo-800"><span>Advance held</span><span className="font-semibold">{formatMoney(unit?.advance_held, currency)}</span></div>
          <div className="mt-2 flex items-center justify-between text-xs text-indigo-800"><span>Deductions</span><span className="font-semibold">− {formatMoney(form.deductions, currency)}</span></div>
          <div className="my-3 h-px bg-indigo-200/70" />
          <div className="flex items-center justify-between text-xs font-bold text-indigo-950"><span>Net refunded</span><span className="font-display tabular-nums text-xl">{formatMoney(netRefunded, currency)}</span></div>
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-700">{error}</p>}
        <ModalActions>
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-100">Keep tenant active</button>
          <button type="submit" disabled={busy || invalid} className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? "Settling…" : "Archive & settle"}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}
