export default function PageHeading({ eyebrow, title, description, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-600">{eyebrow}</div>}
        <h1 className="font-display text-[27px] font-bold leading-tight tracking-[-0.06em] text-slate-950 sm:text-[32px]">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PrimaryButton({ children, icon: Icon, className = "", ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-55 ${className}`}
    >
      {Icon && <Icon size={15} strokeWidth={2.2} />}
      {children}
    </button>
  );
}

export function SecondaryButton({ children, icon: Icon, className = "", ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-600 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-55 ${className}`}
    >
      {Icon && <Icon size={15} />}
      {children}
    </button>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-600">
        {Icon && <Icon size={21} />}
      </span>
      <h3 className="mt-4 font-display text-sm font-bold text-slate-900">{title}</h3>
      <p className="mt-1.5 max-w-sm text-xs leading-5 text-slate-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading your workspace…" }) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-xs font-medium text-slate-400">
      <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-indigo-100 border-t-indigo-600" />
      {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
      <p className="font-semibold">We couldn’t load this view.</p>
      <p className="mt-1 text-xs leading-5 text-rose-600">{message}</p>
      {onRetry && <button type="button" onClick={onRetry} className="mt-3 text-xs font-bold underline underline-offset-2">Try again</button>}
    </div>
  );
}
