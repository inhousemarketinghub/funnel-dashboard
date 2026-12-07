import type { FunnelMetrics } from "./types";

/**
 * Side-by-side channel comparison (e.g. PM ads vs Lead Form ads).
 *
 * The headline CPL is NOT comparable across channels: a PM "lead" is a chat
 * that was started, while a lead-form "lead" already carries a phone number
 * (it is born at the Contact stage). The like-for-like figures are the cost of
 * reaching the same funnel stage — cost per contact, per appointment, per
 * order — so those rows are part of the table and are the ones worth reading.
 */
export type ComparisonFormat = "rm" | "int" | "pct" | "roas";

export interface ComparisonRow {
  /** i18n key of the row label */
  key: string;
  format: ComparisonFormat;
  /** One entry per channel, in channel order. null = cannot be computed (no denominator). */
  values: (number | null)[];
  /** Which direction is better; null for plain volumes. */
  better: "low" | "high" | null;
  /** Index of the winning channel, or null (volume row, a tie, or fewer than two comparable values). */
  winner: number | null;
}

const ratio = (num: number, den: number): number | null => (den > 0 ? num / den : null);

function pickWinner(values: (number | null)[], better: "low" | "high" | null): number | null {
  if (!better) return null;
  const usable = values
    .map((v, i) => ({ v, i }))
    .filter((x): x is { v: number; i: number } => x.v !== null && x.v > 0);
  if (usable.length < 2) return null;
  const sorted = [...usable].sort((a, b) => (better === "low" ? a.v - b.v : b.v - a.v));
  return sorted[0].v === sorted[1].v ? null : sorted[0].i;
}

export function buildChannelComparison(
  metrics: FunnelMetrics[],
  funnelType: "appointment" | "walkin" | string = "appointment",
): ComparisonRow[] {
  const isWalkin = funnelType === "walkin";
  const row = (
    key: string, format: ComparisonFormat, better: "low" | "high" | null,
    fn: (m: FunnelMetrics) => number | null,
  ): ComparisonRow => {
    const values = metrics.map(fn);
    return { key, format, values, better, winner: pickWinner(values, better) };
  };

  return [
    row("adSpend", "rm", null, (m) => m.ad_spend),
    row("channelLeads", "int", null, (m) => m.inquiry),
    // No winner mark on CPL: a "lead" means different things per channel (see above).
    row("cpl", "rm", null, (m) => ratio(m.ad_spend, m.inquiry)),
    row(isWalkin ? "visit" : "contactGiven", "int", null, (m) => m.contact),
    row(isWalkin ? "visitRate" : "respondRate", "pct", "high", (m) => (m.inquiry > 0 ? (m.contact / m.inquiry) * 100 : null)),
    row(isWalkin ? "costPerVisit" : "costPerContact", "rm", "low", (m) => ratio(m.ad_spend, m.contact)),
    ...(isWalkin ? [] : [
      row("appointment", "int", null, (m) => m.appointment),
      row("apptRate", "pct", "high", (m) => (m.contact > 0 ? (m.appointment / m.contact) * 100 : null)),
      row("costPerAppointment", "rm", "low", (m) => ratio(m.ad_spend, m.appointment)),
      row("estShowUp", "int", null, (m) => m.est_showup),
      row("showUp", "int", null, (m) => m.showup),
      row("showUpRate", "pct", "high", (m) => (m.est_showup > 0 ? (m.showup / m.est_showup) * 100 : null)),
    ]),
    row("orders", "int", null, (m) => m.orders),
    row("convRate", "pct", "high", (m) => {
      const base = isWalkin ? m.contact : m.showup;
      return base > 0 ? (m.orders / base) * 100 : null;
    }),
    row("costPerOrder", "rm", "low", (m) => ratio(m.ad_spend, m.orders)),
    row("sales", "rm", null, (m) => m.sales),
    row("roas", "roas", "high", (m) => ratio(m.sales, m.ad_spend)),
  ];
}
