/** The percent of a workout that was done, as a ring. Without a percent it is an empty ring around a label. */
export function Ring({ percent, label }: { percent: number | null; label?: string }) {
  return (
    <span
      className="ring"
      role="img"
      aria-label={percent === null ? (label ?? 'אין נתונים') : `בוצע ${percent}%`}
    >
      <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true">
        <circle cx="23" cy="23" r="20" />
        {percent !== null && (
          <circle
            className="value"
            cx="23"
            cy="23"
            r="20"
            pathLength="100"
            strokeDasharray={`${percent} 100`}
            transform="rotate(-90 23 23)"
          />
        )}
      </svg>
      <span className="ring-text">{percent === null ? label : `${percent}%`}</span>
    </span>
  );
}
