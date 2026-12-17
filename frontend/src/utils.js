export const CURRENCY_OPTIONS = [
  { code: "INR", label: "Indian Rupee", symbol: "₹", locale: "en-IN" },
  { code: "USD", label: "US Dollar", symbol: "$", locale: "en-US" },
  { code: "EUR", label: "Euro", symbol: "€", locale: "de-DE" },
  { code: "GBP", label: "British Pound", symbol: "£", locale: "en-GB" },
  { code: "AED", label: "United Arab Emirates Dirham", symbol: "د.إ", locale: "en-AE" },
  { code: "SGD", label: "Singapore Dollar", symbol: "S$", locale: "en-SG" },
  { code: "AUD", label: "Australian Dollar", symbol: "A$", locale: "en-AU" },
  { code: "CAD", label: "Canadian Dollar", symbol: "CA$", locale: "en-CA" },
];

export const WHATSAPP_DIALING_CODES = {
  INR: "91",
  USD: "1",
  EUR: "49",
  GBP: "44",
  AED: "971",
  SGD: "65",
  AUD: "61",
  CAD: "1",
};

export function formatMoney(value, currency = "INR", compact = false) {
  const option = CURRENCY_OPTIONS.find((item) => item.code === currency) || CURRENCY_OPTIONS[0];
  return new Intl.NumberFormat(option.locale, {
    style: "currency",
    currency: option.code,
    maximumFractionDigits: 2,
    notation: compact ? "compact" : "standard",
  }).format(Number(value || 0));
}

export function formatDate(value, options = { day: "numeric", month: "short", year: "numeric" }) {
  if (!value) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

export function currentDateInTimeZone() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function currentMonth() {
  return currentDateInTimeZone().slice(0, 7);
}

export function shiftMonth(month, offset) {
  const [year, monthNumber] = month.split("-").map(Number);
  const absoluteMonth = year * 12 + monthNumber - 1 + offset;
  const shiftedYear = Math.floor(absoluteMonth / 12);
  const shiftedMonth = (absoluteMonth % 12) + 1;
  return `${shiftedYear}-${String(shiftedMonth).padStart(2, "0")}`;
}

export function monthOptions(earliestMonth = "2025-01", monthsAhead = 3) {
  const startMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(earliestMonth)
    ? earliestMonth
    : "2025-01";
  const futureLimit = shiftMonth(currentMonth(), monthsAhead);
  const endMonth = futureLimit < startMonth ? startMonth : futureLimit;
  const options = [];
  for (let value = startMonth; value <= endMonth; value = shiftMonth(value, 1)) {
    const [year, month] = value.split("-").map(Number);
    options.push({
      value,
      label: new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(
        new Date(year, month - 1, 1),
      ),
    });
  }
  return options;
}

export function rentStatus(log) {
  if (!log) return "Pending";
  return log.status || (Number(log.amount_paid) >= Number(log.amount_due) ? "Paid" : "Partial");
}

export function delayReceiptLabel(log) {
  if (!log?.paid_date) return "Awaiting payment";
  const delay = Number(log.delay_days || 0);
  return delay <= 0 ? "Paid On Time ✓" : `Paid (${delay} days after due date)`;
}

export function initials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "EF";
}

export function dueDateForMonth(month, dueDay) {
  return `${month}-${String(dueDay).padStart(2, "0")}`;
}

export function classNames(...values) {
  return values.filter(Boolean).join(" ");
}

export function formatShortDate(value) {
  if (!value) return "—";
  return formatDate(value, { day: "numeric", month: "short", year: "numeric" });
}

export function formatMonth(billingMonth) {
  if (!billingMonth) return "—";
  const [year, month] = billingMonth.split("-");
  if (!year || !month) return billingMonth;
  return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
}

export function delayLabel(row) {
  if (!row || row.status === "Pending") return null;
  const days = Number(row.delay_days || 0);
  if (days <= 0) return "Paid on time ✓";
  return `Paid ${days} day${days === 1 ? "" : "s"} after due date`;
}
