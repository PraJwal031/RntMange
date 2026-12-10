import { useEffect, useState } from "react";
import { api } from "../api";
import { useToast } from "./Toast";
import Modal, { FormField, ModalActions } from "./Modal";

const EMPTY_FORM = {
  property_name: "",
  unit_name: "",
  tenant_name: "",
  tenant_phone: "",
  tenant_alt_phone: "",
  tenant_email: "",
  monthly_rent: "",
  advance_held: "0",
  advance_paid_date: "",
  due_day: "1",
  status: "Vacant",
  reminder_paused: false,
};

export default function UnitFormModal({ open, unit, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const showToast = useToast();

  useEffect(() => {
    if (!open) return;
    setError("");
    setForm(unit ? {
      property_name: unit.property_name || "",
      unit_name: unit.unit_name || "",
      tenant_name: unit.tenant_name || "",
      tenant_phone: unit.tenant_phone || "",
      tenant_alt_phone: unit.tenant_alt_phone || "",
      tenant_email: unit.tenant_email || "",
      monthly_rent: String(unit.monthly_rent ?? ""),
      advance_held: String(unit.advance_held ?? 0),
      advance_paid_date: unit.advance_paid_date || "",
      due_day: String(unit.due_day ?? 1),
      status: unit.status || "Vacant",
      reminder_paused: Boolean(unit.reminder_paused),
    } : EMPTY_FORM);
  }, [open, unit]);

  const set = (key) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [key]: value }));
  };

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (form.status === "Occupied" && !form.tenant_name.trim()) {
      setError("Enter a tenant name before marking this unit as occupied.");
      return;
    }
    setBusy(true);
    const body = {
      property_name: form.property_name.trim(),
      unit_name: form.unit_name.trim(),
      tenant_name: form.tenant_name.trim() || null,
      tenant_phone: form.tenant_phone.trim() || null,
      tenant_alt_phone: form.tenant_alt_phone.trim() || null,
      tenant_email: form.tenant_email.trim() || null,
      monthly_rent: Number(form.monthly_rent),
      advance_held: Number(form.advance_held || 0),
      advance_paid_date: form.advance_paid_date || null,
      due_day: Number(form.due_day),
      status: form.status,
      reminder_paused: Boolean(form.reminder_paused),
    };
    try {
      if (unit) await api.properties.update(unit.id, body);
      else await api.properties.create(body);
      showToast(unit ? "Unit details updated." : "Your new unit is ready.");
      onSaved();
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={unit ? "Edit unit" : "Add a property unit"} description="Keep the essentials close. You can update these details anytime.">
      <form onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Property name" required maxLength={200} value={form.property_name} onChange={set("property_name")} placeholder="e.g. Cedar House" />
          <FormField label="Unit name" required maxLength={160} value={form.unit_name} onChange={set("unit_name")} placeholder="e.g. Floor 1 · 2B" />
          <FormField label="Monthly rent" required type="number" min="0" step="0.01" value={form.monthly_rent} onChange={set("monthly_rent")} placeholder="0.00" />
          <FormField label="Advance held" type="number" min="0" step="0.01" value={form.advance_held} onChange={set("advance_held")} placeholder="0.00" />
          <FormField label="Advance paid date" type="date" hint="Optional deposit payment date." value={form.advance_paid_date} onChange={set("advance_paid_date")} />
          <FormField
            label="Tenant name"
            required={form.status === "Occupied"}
            hint={form.status === "Occupied" ? "Required for an occupied unit." : "Optional until occupied."}
            value={form.tenant_name}
            onChange={set("tenant_name")}
            placeholder="Tenant name"
          />
          <FormField label="Tenant phone" type="tel" value={form.tenant_phone} onChange={set("tenant_phone")} placeholder="+1 555 010 1234" />
          <FormField label="Alternate Phone (Optional)" type="tel" value={form.tenant_alt_phone} onChange={set("tenant_alt_phone")} placeholder="+91 98765 43211" />
          <FormField label="Tenant email" type="email" value={form.tenant_email} onChange={set("tenant_email")} placeholder="tenant@email.com" />
          <FormField label="Rent due day" type="number" min="1" max="28" required value={form.due_day} onChange={set("due_day")} />
          <FormField as="select" label="Occupancy" value={form.status} onChange={set("status")}>
            <option value="Vacant" disabled={unit?.status === "Occupied"}>Vacant{unit?.status === "Occupied" ? " · settle tenant first" : ""}</option>
            <option value="Occupied">Occupied</option>
          </FormField>
          <label className="flex items-center gap-2.5 self-end pb-3 text-xs font-medium text-slate-600 sm:col-span-2">
            <input type="checkbox" checked={form.reminder_paused} onChange={set("reminder_paused")} className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500" />
            Pause automatic reminders
          </label>
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-700">{error}</p>}
        <ModalActions>
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500 hover:bg-slate-100">Cancel</button>
          <button type="submit" disabled={busy} className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60">
            {busy ? "Saving…" : unit ? "Save changes" : "Create unit"}
          </button>
        </ModalActions>
      </form>
    </Modal>
  );
}