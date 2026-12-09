export function SeatLegend() {
  const items = [
    {
      label: 'Available',
      boxClass: 'bg-zinc-200 border-zinc-300',
      textClass: 'text-zinc-300',
    },
    {
      label: 'Selected',
      boxClass: 'bg-violet-600 border-violet-300 shadow-[0_0_8px_rgba(139,92,246,0.75)]',
      textClass: 'text-violet-200',
    },
    {
      label: 'Held (5m)',
      boxClass: 'bg-amber-500 border-amber-400',
      textClass: 'text-amber-200',
    },
    {
      label: 'Booked',
      boxClass: 'bg-zinc-800 border-zinc-700',
      textClass: 'text-zinc-500',
    },
  ];

  return (
    <div
      className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-white/10 bg-[#0d0d17] px-4 py-2.5 text-xs"
      aria-label="Seat status legend"
    >
      <span className="font-semibold uppercase tracking-wider text-zinc-400">
        Legend:
      </span>
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2">
          <span
            className={`h-4 w-4 rounded border ${item.boxClass}`}
            aria-hidden="true"
          />
          <span className={`font-medium ${item.textClass}`}>{item.label}</span>
        </div>
      ))}
    </div>
  );
}
