// Bar chart for the Statistics screen: focus minutes or Pomodoros per hour,
// day, week or month, drawn with Recharts.
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Bucket } from "@/features/statistics/stats";
import { useThemeColors } from "@/hooks/useThemeColors";

export type Metric = "focusMinutes" | "pomodoros";

interface Props {
  data: Bucket[];
  metric: Metric;
  // Draw a 7-bucket rolling average line (daily charts only).
  trend: boolean;
}

// Average of each bucket and up to six before it. The first few use fewer
// points rather than pretending the missing days were zero.
function withRollingAverage(data: Bucket[], metric: Metric) {
  return data.map((b, i) => {
    const win = data.slice(Math.max(0, i - 6), i + 1);
    const avg = win.reduce((s, x) => s + x[metric], 0) / win.length;
    return { ...b, avg: Math.round(avg * 10) / 10 };
  });
}

export function FocusChart({ data, metric, trend }: Props) {
  // Colours are read from the current theme, so the chart follows light, dark and Retro.
  const c = useThemeColors();
  const rows = trend ? withRollingAverage(data, metric) : data;
  const unit = metric === "focusMinutes" ? " min" : "";
  const name = metric === "focusMinutes" ? "Focus" : "Pomodoros";

  return (
    <div className="h-64 w-full" role="img" aria-label={`${name} per period chart`}>
      {/* The chart is one image to screen readers; the same numbers are in the cards and summaries around it. */}
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid stroke={c.line} strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: c.muted, fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: c.line }}
            interval="preserveStartEnd"
            minTickGap={16}
          />
          <YAxis tick={{ fill: c.muted, fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={metric === "focusMinutes"} width={44} />
          <Tooltip
            cursor={{ fill: c.line, opacity: 0.4 }}
            contentStyle={{ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 8, color: c.fg, fontSize: 12 }}
            labelStyle={{ color: c.fg, fontWeight: 600 }}
            formatter={(v, key) => [`${v}${unit}`, key === "avg" ? "7-day average" : name]}
          />
          {/* Animation is off so the bars don't replay every time the period changes. */}
          <Bar dataKey={metric} fill={c.focus} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
          {trend && <Line dataKey="avg" stroke={c.fg} strokeWidth={2} dot={false} isAnimationActive={false} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
