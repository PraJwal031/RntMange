import { useEffect, useState } from "react";
import { Mail, MessageCircle, MessageSquareText, ReceiptText, Send, ChevronDown } from "lucide-react";
import { api } from "../api";
import { formatMoney, rentStatus, WHATSAPP_DIALING_CODES } from "../utils";

function normalizeWhatsAppPhone(phone, currency) {
  const rawPhone = (phone || "").trim();
  let digits = rawPhone.replace(/\D/g, "");
  const countryCode = WHATSAPP_DIALING_CODES[currency] || WHATSAPP_DIALING_CODES.INR;
  const explicitlyInternational = rawPhone.startsWith("+") || rawPhone.startsWith("00");

  if (rawPhone.startsWith("00")) digits = digits.slice(2);
  if (explicitlyInternational) return digits;
  if (digits.length === 11 && digits.startsWith("0")) {
    return `${countryCode}${digits.slice(1)}`;
  }
  if (digits.length === 10) return `${countryCode}${digits}`;
  if (digits.length > 10) return digits;
  return digits ? `${countryCode}${digits}` : "";
}

function messageLinks(unit, log, month, currency) {
  const phone = normalizeWhatsAppPhone(unit.tenant_phone || unit.tenant_alt_phone, currency);
  const isPaid = rentStatus(log) === "Paid";
  const body = isPaid
    ? `Payment receipt · ${month}\n${unit.property_name}, ${unit.unit_name}\nAmount received: ${formatMoney(log?.amount_paid, currency)}${log?.paid_date ? `\nReceived on: ${log.paid_date}` : ""}.`
    : `Hello ${unit.tenant_name || "Tenant"}, rent of ${formatMoney(log?.amount_due ?? unit.monthly_rent, currency)} is due for ${unit.property_name}, ${unit.unit_name}.`;
  const encoded = encodeURIComponent(body);
  return {
    body,
    whatsapp_url: phone ? `https://wa.me/${phone}?text=${encoded}` : null,
    sms_url: phone ? `sms:${phone}?body=${encoded}` : null,
    email_url: unit.tenant_email
      ? `mailto:${encodeURIComponent(unit.tenant_email)}?subject=${encodeURIComponent(isPaid ? "Rent payment receipt" : "Rent payment reminder")}&body=${encoded}`
      : null,
  };
}

export default function MessageMenu({ unit, log, month, currency }) {
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const paid = rentStatus(log) === "Paid";

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setBusy(true);
    setError("");
    const phone = normalizeWhatsAppPhone(unit.tenant_phone || unit.tenant_alt_phone, currency);
    const fetchLinks = paid
      ? Promise.resolve(messageLinks(unit, log, month, currency))
      : api.properties.reminderLinks(unit.id, month);
    fetchLinks
      .then((result) => {
        const message = result.message || result.body;
        const normalizedResult = {
          ...result,
          whatsapp_url: phone && message
            ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
            : null,
        };
        if (active) setLinks(normalizedResult);
      })
      .catch((requestError) => {
        if (active) {
          setLinks(null);
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => { active = false; };
  }, [open, unit, log, month, currency, paid]);

  const emailUrl = links?.email_url || (unit.tenant_email && links?.message
    ? `mailto:${encodeURIComponent(unit.tenant_email)}?subject=${encodeURIComponent(paid ? "Rent payment receipt" : "Rent payment reminder")}&body=${encodeURIComponent(links.message)}`
    : null);
  const actions = [
    { label: "Email", icon: Mail, href: emailUrl },
    { label: "WhatsApp", icon: MessageCircle, href: links?.whatsapp_url },
    { label: "SMS", icon: MessageSquareText, href: links?.sms_url },
  ];

  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] font-semibold text-slate-600 transition hover:border-indigo-200 hover:text-indigo-700"
      >
        {paid ? <ReceiptText size={13} /> : <Send size={13} />}
        <span>{paid ? "Receipt" : "Remind"}</span><ChevronDown size={12} />
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-float">
          <div className="mb-2 flex items-center justify-between px-1">
            <p className="text-xs font-bold text-slate-900">{paid ? "Share receipt" : "Send a reminder"}</p>
            <button type="button" onClick={() => setOpen(false)} className="text-[10px] font-semibold text-slate-400 hover:text-slate-700">Close</button>
          </div>
          {busy ? (
            <div className="flex items-center gap-2 px-1 py-3 text-xs text-slate-400"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-100 border-t-indigo-600" />Preparing message…</div>
          ) : error ? (
            <p role="alert" className="rounded-xl bg-rose-50 p-2.5 text-[11px] leading-5 text-rose-700">{error}</p>
          ) : (
            <>
              <div className="space-y-1">
                {actions.map(({ label, icon: Icon, href }) => (
                  <a
                    key={label}
                    href={href || undefined}
                    target={label === "WhatsApp" ? "_blank" : undefined}
                    rel={label === "WhatsApp" ? "noreferrer" : undefined}
                    onClick={() => href && setOpen(false)}
                    aria-disabled={!href}
                    className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-semibold transition ${
                      href ? "text-slate-700 hover:bg-indigo-50 hover:text-indigo-700" : "cursor-not-allowed text-slate-300"
                    }`}
                  >
                    <Icon size={15} />{label}<span className="ml-auto text-[10px] font-medium text-slate-400">{href ? "Open draft" : "No contact"}</span>
                  </a>
                ))}
              </div>
              {links?.message && <p className="mt-2 line-clamp-3 rounded-xl bg-slate-50 p-2.5 text-[10px] leading-4 text-slate-500">{links.message}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
