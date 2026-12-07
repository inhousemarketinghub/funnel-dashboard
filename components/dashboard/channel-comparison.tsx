import type { ComparisonRow } from "@/lib/channel-comparison";
import { fmtRM, fmtROAS } from "@/lib/utils";
import { t, type Lang } from "@/lib/i18n";

interface Props {
  channels: string[];
  rows: ComparisonRow[];
  /** Channel currently selected in the switch (its column is tinted), if any */
  activeChannel?: string | null;
  lang?: Lang;
}

function fmt(v: number | null, format: ComparisonRow["format"]): string {
  if (v === null) return "—";
  if (format === "rm") return fmtRM(v);
  if (format === "pct") return `${v.toFixed(1)}%`;
  if (format === "roas") return fmtROAS(v);
  return String(Math.round(v));
}

const TH = "font-label text-[10px] uppercase tracking-widest text-[var(--t4)]";
// Tighter cells on phones so two channel columns fit beside the label
const PAD = "px-2 py-[10px] md:px-4";

/** Side-by-side channel table — one column per "Channel Tracker@…" tab. */
export function ChannelComparison({ channels, rows, activeChannel, lang = "en" }: Props) {
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full" style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th className={`${TH} ${PAD} text-left`}>{t(lang, "metric")}</th>
              {channels.map((c) => (
                <th
                  key={c}
                  className={`${TH} ${PAD} text-right whitespace-nowrap`}
                  style={{ color: c === activeChannel ? "var(--blue)" : undefined }}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-[var(--border)] hover:bg-[var(--bg3)] transition-colors">
                <td className={`${PAD} text-[13px] font-medium text-[var(--t1)]`}>
                  {t(lang, r.key)}
                </td>
                {r.values.map((v, i) => {
                  const win = r.winner === i;
                  return (
                    <td
                      key={channels[i] ?? i}
                      className={`${PAD} num whitespace-nowrap text-right text-[13px] ${v === null ? "text-[var(--t4)]" : win ? "font-semibold" : "text-[var(--t1)]"}`}
                      style={{ color: win ? "var(--green)" : undefined }}
                    >
                      {fmt(v, r.format)}
                      {win && <span aria-label={t(lang, "channelBetter")} title={t(lang, "channelBetter")}> ●</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-[var(--t4)]">{t(lang, "channelCompareNote")}</p>
    </div>
  );
}
