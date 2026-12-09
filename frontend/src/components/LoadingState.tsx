interface LoadingStateProps {
  variant?: 'seats' | 'cards' | 'checkout';
  message?: string;
}

export function LoadingState({ variant = 'cards', message }: LoadingStateProps) {
  if (variant === 'seats') {
    return (
      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0e0e18] p-5">
        <div className="flex items-center justify-between">
          <div className="h-5 w-40 animate-pulse rounded-lg bg-white/10" />
          <div className="h-5 w-24 animate-pulse rounded-lg bg-white/10" />
        </div>
        <div className="space-y-2.5 pt-2">
          {Array.from({ length: 5 }).map((_, rowIdx) => (
            <div key={rowIdx} className="flex items-center gap-2">
              <div className="h-7 w-14 shrink-0 animate-pulse rounded bg-white/10" />
              <div className="grid flex-1 grid-cols-10 gap-1.5 sm:grid-cols-[repeat(20,minmax(0,1fr))]">
                {Array.from({ length: 20 }).map((__, colIdx) => (
                  <div
                    key={colIdx}
                    className="h-7 animate-pulse rounded bg-white/5"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        {message && <p className="pt-2 text-center text-xs text-zinc-400">{message}</p>}
      </div>
    );
  }

  if (variant === 'checkout') {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="h-24 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
        <div className="grid gap-6 md:grid-cols-3">
          <div className="h-64 animate-pulse rounded-2xl border border-white/10 bg-white/5 md:col-span-2" />
          <div className="h-64 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
        </div>
        {message && <p className="text-center text-sm text-zinc-400">{message}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-36 animate-pulse rounded-2xl border border-white/10 bg-white/5"
          />
        ))}
      </div>
      {message && <p className="text-center text-sm text-zinc-400">{message}</p>}
    </div>
  );
}
