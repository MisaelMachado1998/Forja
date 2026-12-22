export function Stat(props: { label: string; value: string; note?: string; tone?: "good" | "bad" | "warn" }) {
  const color = { good: "text-emerald-700", bad: "text-red-700", warn: "text-amber-700" };
  return (
    <div className="card flex flex-col gap-1.5 p-4">
      <p className="text-[13px] font-medium text-muted">{props.label}</p>
      <p className={`text-xl font-bold tracking-tight tabular-nums ${props.tone ? color[props.tone] : ""}`}>{props.value}</p>
      {props.note && <p className="text-[13px] text-muted">{props.note}</p>}
    </div>
  );
}
