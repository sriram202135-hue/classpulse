import React from 'react';
import { motion } from 'motion/react';

interface CompletionRingProps {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export const CompletionRing: React.FC<CompletionRingProps> = ({
  percentage,
  size = 48,
  strokeWidth = 4,
  label,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 75 ? '#34D399' : clamped >= 40 ? '#F59E0B' : '#FB7185';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={label ? `${label}: ${clamped}%` : `${clamped}%`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="#13251D"
          strokeWidth={strokeWidth}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
        />
      </svg>
      <span className="absolute text-[11px] font-mono font-semibold tabular-nums text-zinc-100">
        {clamped}%
      </span>
    </div>
  );
};
