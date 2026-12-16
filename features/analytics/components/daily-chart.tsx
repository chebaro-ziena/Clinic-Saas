import { format } from "date-fns";
import type { ClinicMetrics } from "../metrics";

type DailyChartProps = { daily: ClinicMetrics["daily"] };

const label = (date: string) => format(new Date(`${date}T12:00:00`), "MMM d");

/**
 * One series, so no legend. Bars grow from the baseline, carry a hover
 * tooltip, and the same numbers are available as a table below.
 */
export const DailyChart = ({ daily }: DailyChartProps) => {
  const max = Math.max(1, ...daily.map(({ count }) => count));
  const first = daily[0];
  const last = daily.at(-1);
  return (
    <figure className="flex flex-col gap-2">
      <div className="text-muted-foreground flex items-baseline justify-between text-xs tabular-nums">
        <span>Max {max} a day</span>
      </div>
      <div
        className="border-border flex h-40 items-end gap-0.5 border-b"
        role="img"
        aria-label="Appointments per day"
      >
        {daily.map(({ date, count }) => (
          <div
            key={date}
            className="group relative flex h-full flex-1 items-end"
          >
            <div
              className="bg-primary/80 group-hover:bg-primary w-full rounded-t-sm transition-colors"
              style={{ height: `${(count / max) * 100}%` }}
            />
            <span className="bg-popover text-popover-foreground pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border px-2 py-1 text-xs whitespace-nowrap shadow-sm group-hover:block">
              {label(date)}: <span className="tabular-nums">{count}</span>
            </span>
          </div>
        ))}
      </div>
      {first && last && (
        <figcaption className="text-muted-foreground flex justify-between text-xs">
          <span>{label(first.date)}</span>
          <span>{label(last.date)}</span>
        </figcaption>
      )}
      <details className="text-sm">
        <summary className="text-muted-foreground cursor-pointer">
          Show as table
        </summary>
        <table className="mt-2 w-full text-start tabular-nums">
          <thead>
            <tr className="text-muted-foreground">
              <th className="font-normal">Day</th>
              <th className="font-normal">Appointments</th>
            </tr>
          </thead>
          <tbody>
            {daily.map(({ date, count }) => (
              <tr key={date}>
                <td>{label(date)}</td>
                <td>{count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
};
