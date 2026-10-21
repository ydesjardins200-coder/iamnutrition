/**
 * The "plate": a ring split by calories from protein / carbs / fat.
 * The signature element of the site (hero, calculator, dashboard).
 */
export const MACRO_COLORS = { protein: "var(--leaf)", carb: "var(--citrus)", fat: "var(--plum)" } as const;

export function MacroPlate({
  proteinG, carbG, fatG, size = 220, stroke = 26, children, className = "",
}: {
  proteinG: number; carbG: number; fatG: number; size?: number; stroke?: number; children?: React.ReactNode; className?: string;
}) {
  const kcal = [proteinG * 4, carbG * 4, fatG * 9];
  const total = kcal.reduce((a, b) => a + b, 0) || 1;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = 4;
  const colors = [MACRO_COLORS.protein, MACRO_COLORS.carb, MACRO_COLORS.fat];
  let offset = 0;
  return (
    <div className={`relative ${className}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.08} strokeWidth={stroke} />
        {kcal.map((k, i) => {
          const len = Math.max(0, (k / total) * c - gap);
          const el = (
            <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors[i]} strokeWidth={stroke}
              strokeDasharray={`${len} ${c}`} strokeDashoffset={-offset} strokeLinecap="butt"
              style={{ transition: "stroke-dasharray 500ms ease, stroke-dashoffset 500ms ease" }} />
          );
          offset += (k / total) * c;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

export function MacroLegend({ proteinG, carbG, fatG, light = false }: { proteinG: number; carbG: number; fatG: number; light?: boolean }) {
  const rows = [
    { label: "Protéines", g: proteinG, color: MACRO_COLORS.protein },
    { label: "Glucides", g: carbG, color: MACRO_COLORS.carb },
    { label: "Lipides", g: fatG, color: MACRO_COLORS.fat },
  ];
  return (
    <dl className="grid grid-cols-3 gap-3">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-col gap-0.5">
          <dt className={`flex items-center gap-1.5 text-xs ${light ? "text-sprout/80" : "text-muted"}`}>
            <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />{r.label}
          </dt>
          <dd className="font-display text-xl font-bold tabular-nums">{Math.round(r.g)} g</dd>
        </div>
      ))}
    </dl>
  );
}
