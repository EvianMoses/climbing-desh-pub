// A small chart of one number per week, drawn as plain SVG: columns for counts, a line for averages.
// Time runs left to right, with the current week on the right.

const WIDTH = 340;
const HEIGHT = 150;
const LEFT = 36; // room for the scale
const RIGHT = 332;
const TOP = 10;
const BOTTOM = 124; // the baseline; week labels go under it

interface Props {
  kind: 'columns' | 'line';
  /** One per week, oldest first. Null: nothing to average that week. */
  values: (number | null)[];
  /** The scale's lines, from the baseline up. */
  ticks: number[];
  formatTick?: (tick: number) => string;
  /** The first day of each week, for example '13.12'. */
  labels: string[];
  picked: number | null;
  onPick: (week: number | null) => void;
}

export function WeekChart({ kind, values, ticks, formatTick = String, labels, picked, onPick }: Props) {
  const low = ticks[0];
  const high = ticks[ticks.length - 1];
  const slot = (RIGHT - LEFT) / values.length;
  const x = (i: number) => LEFT + slot * (i + 0.5);
  const y = (value: number) => BOTTOM - ((value - low) / (high - low)) * (BOTTOM - TOP);
  const last = values.length - 1;

  // A week without feedback breaks the line instead of being drawn as zero.
  let pen = false;
  const line = values
    .map((value, i) => {
      if (value === null) {
        pen = false;
        return '';
      }
      const command = `${pen ? 'L' : 'M'}${x(i)} ${y(value)}`;
      pen = true;
      return command;
    })
    .join('');
  const alone = (i: number) => (values[i - 1] ?? null) === null && (values[i + 1] ?? null) === null;

  return (
    <svg className="chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
      {ticks.map((tick) => (
        <g key={tick}>
          <line className="grid-line" x1={LEFT} x2={RIGHT} y1={y(tick)} y2={y(tick)} />
          <text x={LEFT - 6} y={y(tick) + 4} textAnchor="end">
            {formatTick(tick)}
          </text>
        </g>
      ))}
      {picked !== null && <line className="crosshair" x1={x(picked)} x2={x(picked)} y1={TOP} y2={BOTTOM} />}

      {kind === 'columns' &&
        values.map((value, i) => {
          if (!value) return null;
          const top = y(value);
          const half = Math.min(8, slot / 2 - 1);
          const r = Math.min(4, BOTTOM - top);
          return (
            <path
              key={i}
              className={picked === null || picked === i ? 'mark' : 'mark faded'}
              d={`M${x(i) - half} ${BOTTOM}V${top + r}q0 ${-r} ${r} ${-r}H${x(i) + half - r}q${r} 0 ${r} ${r}V${BOTTOM}Z`}
            />
          );
        })}
      {kind === 'line' && (
        <>
          <path className="mark-line" d={line} />
          {values.map(
            (value, i) =>
              value !== null &&
              (i === picked || i === last || alone(i)) && (
                <circle key={i} className="mark-dot" cx={x(i)} cy={y(value)} r={i === picked ? 6 : 4.5} />
              ),
          )}
        </>
      )}

      {labels.map((label, i) => {
        const shown = picked === null ? i === 0 || i === Math.floor(last / 2) || i === last : i === picked;
        return (
          shown && (
            <text key={i} x={Math.min(x(i), RIGHT - 14)} y={HEIGHT - 8} textAnchor="middle">
              {i === last ? 'השבוע' : label}
            </text>
          )
        );
      })}

      {/* The whole height of a week answers, not only its mark. */}
      {values.map((_, i) => (
        <rect
          key={i}
          className="hit"
          x={LEFT + slot * i}
          y={0}
          width={slot}
          height={HEIGHT}
          onPointerEnter={(e) => e.pointerType === 'mouse' && onPick(i)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && onPick(null)}
          onPointerUp={(e) => e.pointerType !== 'mouse' && onPick(picked === i ? null : i)}
        />
      ))}
    </svg>
  );
}
