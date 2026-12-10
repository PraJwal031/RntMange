import { useEffect, useState } from "react";
import { api } from "../api";
import Modal, { FormField, ModalActions } from "./Modal";
import { useToast } from "./Toast";

const TYPES = ["Property Expense", "Transfer Out", "Return In"];

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function ExpenseModal({ open, entry, onClose, onSaved }) {
  const [form, setForm] = useState({ entry_date: localToday(), entry_type: TYPES[0], category_or_person: "", description: "", amount: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const showToast = useToast();

  useEffect(() => {
    if (!open) return;
    setForm(entry ? {
      entry_date: entry.entry_date,
      entry_type: entry.entry_type,
      category_or_person: entry.category_or_person,
      description: entry.description || "",
      amount: String(entry.amount),
    } : { entry_date: localToday(), entry_type: TYPES[0], category_or_person: "", description: "", amount: "" });
    setError("");
  }, [open, entry]);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const body = {
      entry_date: form.entry_date,
      entry_type: form.entry_type,
      category_or_person: form.category_or_person.trim(),
      description: form.description.trim() || null,
      amount: Number(form.amount),
    };
    try {
      if (entry) await api.expenses.update(entry.id, body);
      else await api.expenses.create(body);
      showToast(entry ? "Ledger entry updated." : "Ledger entry added.");
      onSaved();
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={entry ? "Edit ledger entry" : "Add an expense or transfer"} description="Keep cash movements clear and connected to your portfolio.">
      <form onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField as="select" label="Entry type" value={form.entry_type} onChange={set("entry_type")}>
            {TYPES.map((type) => <option key={type}>{type}</option>)}
          </FormField>
          <FormField label="Date" type="date" required value={form.entry_date} onChange={set("entry_date")} />
          <FormField label={form.entry_type === "Property Expense" ? "Category" : "Person / destination"} required maxLength={200} value={form.category_or_person} onChange={set("category_or_person")} placeholder={form.entry_type === "Property Expense" ? "Maintenance, utilities…" : "Name or account"} />
          <FormField label="Amount" type="number" min="0" step="0.01" required value={form.amount} onChange={set("amount")} placeholder="0.00" />
          <FormField as="textarea" label="Description" className="sm:col-span-2" rows={3} value={form.description} onChange={set("description")} placeholder="Optional context for this movement" />
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-700">{error}</p>}
        <ModalActions>
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-100">Cancel</button>
          <button type="submit" disabled={busy} className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:opacity-60">{busy ? "Saving…" : entry ? "Save changes" : "Add entry"}</button>
        </ModalActions>
      </form>
    </Modal>
  );
}
