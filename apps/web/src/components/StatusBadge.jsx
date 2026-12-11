const TONE_MAP = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  verified: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  succeeded: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  reachable: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  matched: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  issued: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  completed: 'bg-sky-50 text-sky-700 ring-sky-200',
  processed: 'bg-sky-50 text-sky-700 ring-sky-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  initiated: 'bg-amber-50 text-amber-700 ring-amber-200',
  unverified: 'bg-slate-100 text-slate-700 ring-slate-200',
  delayed_confirmation: 'bg-amber-50 text-amber-700 ring-amber-200',
  open: 'bg-amber-50 text-amber-700 ring-amber-200',
  failed: 'bg-rose-50 text-rose-700 ring-rose-200',
  cancelled: 'bg-rose-50 text-rose-700 ring-rose-200',
  expired: 'bg-slate-100 text-slate-600 ring-slate-200',
  amount_mismatch: 'bg-rose-50 text-rose-700 ring-rose-200',
  missing_in_ledger: 'bg-rose-50 text-rose-700 ring-rose-200',
  missing_at_provider: 'bg-rose-50 text-rose-700 ring-rose-200',
  failed_or_reversed: 'bg-rose-50 text-rose-700 ring-rose-200',
  simulated: 'bg-violet-50 text-violet-700 ring-violet-200',
};

export const StatusBadge = ({ value, label }) => {
  const key = String(value || '').toLowerCase();
  const classes =
    TONE_MAP[key] || 'bg-slate-100 text-slate-700 ring-slate-200';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${classes}`}
    >
      {label || String(value || 'unknown').replaceAll('_', ' ')}
    </span>
  );
};
