import { classNames } from "../utils";

const STYLES = {
  Paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
  Partial: "border-amber-200 bg-amber-50 text-amber-700",
  Pending: "border-slate-200 bg-slate-50 text-slate-600",
  Overdue: "border-rose-200 bg-rose-50 text-rose-700",
  Occupied: "border-emerald-200 bg-emerald-50 text-emerald-700",
  Vacant: "border-slate-200 bg-slate-50 text-slate-500",
};

export default function StatusPill({ status, children, className = "" }) {
  return (
    <span className={classNames("inline-flex min-h-6 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold", STYLES[status] || STYLES.Pending, className)}>
      {status === "Paid" && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
      {children || status}
    </span>
  );
}
