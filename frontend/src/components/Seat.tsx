import React from 'react';
import { SeatOut } from '../types';

interface SeatProps {
  seat: SeatOut;
  isSelected: boolean;
  onToggle: (seat: SeatOut) => void;
}

function SeatComponent({ seat, isSelected, onToggle }: SeatProps) {
  const isAvailable = seat.status === 'AVAILABLE';

  let statusClass = '';
  let statusText = 'Available';

  if (isSelected) {
    statusClass =
      'bg-violet-600 text-white border-violet-300 ring-1 ring-violet-300 shadow-[0_0_12px_rgba(139,92,246,0.75)] scale-105 z-10';
    statusText = 'Selected';
  } else if (seat.status === 'AVAILABLE') {
    statusClass =
      'bg-zinc-200/95 text-zinc-900 border-zinc-300 hover:bg-violet-200 hover:border-violet-400 hover:scale-105';
    statusText = 'Available';
  } else if (seat.status === 'HELD') {
    statusClass =
      'bg-amber-500 text-zinc-950 border-amber-400 cursor-not-allowed opacity-90';
    statusText = 'Held';
  } else {
    statusClass =
      'bg-zinc-800 text-zinc-600 border-zinc-700/70 cursor-not-allowed opacity-65';
    statusText = 'Booked';
  }

  return (
    <button
      type="button"
      disabled={!isAvailable}
      onClick={() => onToggle(seat)}
      aria-pressed={isSelected}
      aria-label={`${seat.section} Row ${seat.row} Seat ${seat.seat_number} — ${statusText}`}
      title={`${seat.section} • Row ${seat.row} • Seat #${seat.seat_number} (${statusText})`}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-[10px] font-semibold transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-violet-400 focus:ring-offset-1 focus:ring-offset-[#0c0c14] ${statusClass}`}
    >
      {seat.seat_number}
    </button>
  );
}

export const Seat = React.memo(
  SeatComponent,
  (prev, next) =>
    prev.isSelected === next.isSelected &&
    prev.seat.id === next.seat.id &&
    prev.seat.status === next.seat.status
);
