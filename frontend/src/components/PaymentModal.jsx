import { useEffect, useState } from "react";
import { api } from "../api";
import { dueDateForMonth, formatMoney } from "../utils";
import Modal, { FormField, ModalActions } from "./Modal";
import { useToast } from "./Toast";

const PAYMENT_MODES = ["UPI", "Bank Transfer", "Card", "Cash"];

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function PaymentModal({ open, unit, log, month, currency, onClose, onSaved }) {
  const outstanding = Math.max(0, Number(log?.amount_due ?? unit?.monthly_rent ?? 0) - Number(log?.amount_paid || 0));
  const [amount, setAmount] = useState(String(outstanding));
  const [paidDate, setPaidDate] = useState(localToday);
  const [paymentMode, setPaymentMode] = useState("UPI");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const showToast = useToast();

  useEffect(() => {
    if (!open) return;
    setAmount(String(outstanding));
    setPaidDate(localToday());
    setPaymentMode("UPI");
    setError("");
  }, [open, unit?.id, log?.id, outstanding]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const received = Number(amount);
    try {
      if (log) {
        await api.rentLogs.update(log.id, {
          amount_paid: Number(log.amount_paid || 0) + received,
          paid_date: paidDate,
          payment_mode: paymentMode,
        });
      } else {
        await api.rentLogs.create({
          unit_id: unit.id,
          billing_month: month,
          due_date: dueDateForMonth(month, unit.due_day),
          paid_date: paidDate,
          amount_due: Number(unit.monthly_rent),
          amount_paid: received,
          payment_mode: paymentMode,
          notes: null,
        });
      }
      showToast("Payment recorded in your rent ledger.");
      onSaved();
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Record a rent payment" description={`${unit?.property_name} · ${unit?.unit_name} · ${month}`}>
      <form onSubmit={submit}>
        <div className="mb-5 rounded-2xl bg-slate-50 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500"><span>Rent due</span><span className="font-semibold text-slate-800">{formatMoney(log?.amount_due ?? unit?.monthly_rent, currency)}</span></div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500"><span>Received so far</span><span className="font-semibold text-slate-800">{formatMoney(log?.amount_paid || 0, currency)}</span></div>
          <div className="my-3 h-px bg-slate-200" />
          <div className="flex items-center justify-between text-xs font-bold text-slate-900"><span>Outstanding</span><span className="font-display tabular-nums text-base">{formatMoney(outstanding, currency)}</span></div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Amount received" type="number" min="0.01" max={outstanding} step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} />
          <FormField label="Payment date" type="date" required value={paidDate} onChange={(event) => setPaidDate(event.target.value)} />
          <FormField as="select" label="Payment method" value={paymentMode} onChange={(event) => setPaymentMode(event.target.value)}>
            {PAYMENT_MODES.map((mode) => <option key={mode}>{mode}</option>)}
          </FormField>
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-700">{error}</p>}
        <ModalActions>
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-100">Cancel</button>
          <button type="submit" disabled={busy || receivedIsInvalid(amount, outstanding)} className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? "Recording…" : "Save payment"}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}

function receivedIsInvalid(value, outstanding) {
  const numeric = Number(value);
  return !Number.isFinite(numeric) || numeric <= 0 || numeric > outstanding;
}
