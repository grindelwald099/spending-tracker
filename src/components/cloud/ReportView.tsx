import type { ReportDoc } from "@/lib/cloud/templates";

/** Renders any report document. `compact` trims it down for card previews. */
export function ReportView({ doc, compact = false }: { doc: ReportDoc; compact?: boolean }) {
  const max = Math.max(1, ...(doc.bars ?? []).map((b) => b.value));
  const stats = compact ? doc.stats.slice(0, 3) : doc.stats;
  const tables = compact ? [] : doc.tables.filter((t) => t.rows.length);
  const bullets = doc.bullets?.items ?? [];

  return (
    <div className={compact ? "space-y-3" : "space-y-8"}>
      <div className={`grid gap-2 ${compact ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4 sm:gap-3"}`}>
        {stats.map((s) => (
          <div key={s.label} className={`min-w-0 rounded-xl border border-slate-200/80 bg-slate-50/70 ${compact ? "px-2.5 py-2" : "p-3"}`}>
            <p className={`truncate font-medium text-slate-500 ${compact ? "text-[11px]" : "text-xs"}`}>{s.label}</p>
            <p
              className={`truncate font-semibold tabular-nums ${compact ? "text-sm" : "text-lg"} ${
                s.tone === "up" ? "text-rose-600" : s.tone === "down" ? "text-emerald-600" : "text-slate-900"
              }`}
            >
              {s.value}
            </p>
            {!compact && s.hint && <p className="truncate text-[11px] text-slate-400">{s.hint}</p>}
          </div>
        ))}
      </div>

      {doc.bars && doc.bars.length > 0 && (
        <div className={compact ? "space-y-1" : "space-y-2"}>
          {!compact && <h3 className="text-sm font-semibold text-slate-900">By category</h3>}
          {(compact ? doc.bars.slice(0, 3) : doc.bars).map((b) => (
            <div key={b.label} className="grid grid-cols-[88px_1fr_auto] items-center gap-2 text-xs sm:grid-cols-[110px_1fr_80px]">
              <span className="truncate text-slate-600">{b.label}</span>
              <span className="h-2 overflow-hidden rounded-full bg-slate-100">
                <span className="block h-full rounded-full" style={{ width: `${(b.value / max) * 100}%`, backgroundColor: b.color }} />
              </span>
              <span className="text-right font-medium tabular-nums text-slate-700">{b.display}</span>
            </div>
          ))}
        </div>
      )}

      {bullets.length > 0 && (
        <div>
          {!compact && <h3 className="mb-2 text-sm font-semibold text-slate-900">{doc.bullets!.title}</h3>}
          <ul className={compact ? "space-y-1" : "space-y-2"}>
            {(compact ? bullets.slice(0, 2) : bullets).map((i) => (
              <li key={i} className={`flex gap-2 text-slate-600 ${compact ? "text-xs" : "text-sm"}`}>
                <span className="mt-0.5 text-brand-500" aria-hidden>
                  ✦
                </span>
                <span>{i}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {compact && !bullets.length && !doc.bars?.length && doc.tables[0]?.rows.length ? (
        <ul className="space-y-1 font-mono text-[11px] text-slate-500">
          {doc.tables[0].rows.slice(0, 3).map((r, i) => (
            <li key={i} className="truncate">
              {r.join(" · ")}
            </li>
          ))}
        </ul>
      ) : null}

      {tables.map((t) => (
        <div key={t.title}>
          <h3 className="mb-2 text-sm font-semibold text-slate-900">{t.title}</h3>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  {t.columns.map((c, i) => (
                    <th key={c} className={`px-3 py-2 font-medium ${t.numeric?.includes(i) ? "text-right" : ""}`}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {t.rows.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((c, i) => (
                      <td key={i} className={`px-3 py-2 ${t.numeric?.includes(i) ? "text-right tabular-nums" : ""} ${i === 0 ? "font-medium text-slate-800" : "text-slate-600"}`}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {!compact && doc.notes?.map((n) => (
        <p key={n} className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
          {n}
        </p>
      ))}
    </div>
  );
}
