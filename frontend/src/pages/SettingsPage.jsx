import { useEffect, useState } from "react";
import { CircleUserRound, Settings2 } from "lucide-react";
import { api } from "../api";
import { FormField, ModalActions } from "../components/Modal";
import PageHeading from "../components/PageHeading";
import { useToast } from "../components/Toast";
import { CURRENCY_OPTIONS } from "../utils";

export default function SettingsPage({ user, onUserUpdated }) {
  const [fullName, setFullName] = useState(user.full_name);
  const [currencyCode, setCurrencyCode] = useState(user.currency_code);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const showToast = useToast();

  useEffect(() => {
    setFullName(user.full_name);
    setCurrencyCode(user.currency_code);
  }, [user.full_name, user.currency_code]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const updatedUser = await api.auth.updateMe({
        full_name: fullName.trim(),
        currency_code: currencyCode,
      });
      onUserUpdated(updatedUser);
      showToast("Workspace profile updated.");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading
        eyebrow="Workspace"
        title="Your settings"
        description="Update your profile and choose how amounts are displayed across the workspace."
      />
      <section className="max-w-2xl rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card sm:p-7">
        <div className="mb-6 flex items-start gap-3 border-b border-slate-100 pb-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><CircleUserRound size={19} /></span>
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">Account profile</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">Your currency preference applies to rent, expenses, and settlements.</p>
          </div>
          <Settings2 size={16} className="ml-auto mt-1 text-slate-300" />
        </div>
        <form onSubmit={submit}>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              label="Full name"
              autoComplete="name"
              required
              maxLength={160}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            />
            <FormField label="Email address" type="email" value={user.email} disabled className="[&_input]:bg-slate-50 [&_input]:text-slate-500" />
            <FormField
              as="select"
              label="Workspace currency"
              value={currencyCode}
              onChange={(event) => setCurrencyCode(event.target.value)}
            >
              {CURRENCY_OPTIONS.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.symbol} {currency.code} — {currency.label}
                </option>
              ))}
            </FormField>
          </div>
          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3.5 py-3 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}
          <ModalActions>
            <button
              type="submit"
              disabled={busy || !fullName.trim()}
              className="min-h-11 rounded-xl bg-indigo-600 px-5 py-2.5 text-[13px] font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save settings"}
            </button>
          </ModalActions>
        </form>
      </section>
    </>
  );
}
