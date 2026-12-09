import { AlertTriangle, X } from 'lucide-react';

interface ConfirmCancelModalProps {
  open: boolean;
  seatCount: number;
  loading: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmCancelModal({
  open,
  seatCount,
  loading,
  onConfirm,
  onClose,
}: ConfirmCancelModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-hold-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#11111c] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/5 hover:text-white disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h2
          id="cancel-hold-title"
          className="mt-4 font-display text-xl font-bold text-white"
        >
          Release Held Seats?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-300">
          Cancelling this hold will immediately release your{' '}
          <span className="font-semibold text-white">
            {seatCount} held seat{seatCount === 1 ? '' : 's'}
          </span>{' '}
          back to the public pool so other fans can book them.
        </p>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
          >
            Keep Hold
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Releasing Seats...' : 'Yes, Cancel Hold'}
          </button>
        </div>
      </div>
    </div>
  );
}
