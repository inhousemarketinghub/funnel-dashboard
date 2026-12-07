"use client";

import { useState } from "react";
import type { FunnelMetrics, KPIConfig, Achievement } from "@/lib/types";
import type { TrackedMetrics } from "@/lib/sheets";
import { fmtRM } from "@/lib/utils";
import { CountUp } from "@/components/animations/count-up";
import { Stagger } from "@/components/animations/stagger";
import { t, type Lang } from "@/lib/i18n";

interface Props {
  metrics: FunnelMetrics;
  kpi: KPIConfig;
  achievement: Achievement;
  prevMetrics: FunnelMetrics;
  days: number;
  funnelType?: "appointment" | "walkin" | string;
  paceKpi?: { sales: number; ad_spend: number; orders: number };
  lang?: Lang;
  /** Column presence per metric; defaults to all-tracked so existing callers
   *  (report page) keep today's behavior. */
  tracked?: TrackedMetrics;
  /** Channel views have no targets of their own: show the actual figures only —
   *  no status pill, no target/pace lines, no target-only expanders. */
  hideTargets?: boolean;
}

function statusLabel(ach: number, lang: Lang): { text: string; color: string; bg: string } {
  if (ach >= 100) return { text: t(lang, "excellent"), color: "var(--green)", bg: "var(--green-bg)" };
  if (ach >= 80) return { text: t(lang, "warning"), color: "var(--yellow)", bg: "var(--yellow-bg)" };
  return { text: t(lang, "poor"), color: "var(--red)", bg: "var(--red-bg)" };
}

const ACCENT_COLORS = [
  "accent-red", "accent-blue", "accent-yellow", "accent-black", "accent-red",
  "accent-blue", "accent-yellow", "accent-black", "accent-red", "accent-blue",
];

interface CardDef {
  label: string;
  value: string;
  rawValue: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  preLabel?: string;
  kpiLabel: string;
  achievement: number;
  expandContent?: React.ReactNode;
  /** Underlying column(s) missing in the sheet — render "Not tracked", not a fake 0 */
  notTracked?: boolean;
  /** preLabel states a target (hidden when targets are hidden) */
  preLabelIsTarget?: boolean;
  /** expandContent shows targets/budgets only (hidden when targets are hidden) */
  targetExpand?: boolean;
}

const ALL_TRACKED: TrackedMetrics = { appointment: true, est_showup: true, showup: true };

export function HeroCards({ metrics: tm, kpi, achievement: ach, prevMetrics: lm, days, funnelType = "appointment", paceKpi, lang = "en", tracked = ALL_TRACKED, hideTargets = false }: Props) {
  const isWalkin = funnelType === "walkin";
  const pk = paceKpi || { sales: kpi.sales, ad_spend: kpi.ad_spend, orders: kpi.orders };
  const avgDaily = days > 0 ? tm.ad_spend / days : 0;
  // Lead Funnel / Branding are stored pre-tax; show taxed (×1.08). The headline total is also derived
  // from the split (see computeMetrics), so these two lines sum exactly to it.
  const leadFunnelTaxed = tm.lead_funnel_spend * 1.08;
  const brandingTaxed = tm.branding_spend * 1.08;
  const hasSpendSplit = tm.lead_funnel_spend + tm.branding_spend > 0;
  const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  const targetedDailyBudget = daysInMonth > 0 ? kpi.ad_spend / daysInMonth : 0;

  // Walk-in: Conv Rate = Orders/Visit, Visit Rate = Visit/Inquiry
  const walkinConvRate = tm.contact > 0 ? (tm.orders / tm.contact) * 100 : 0;
  const visitRate = tm.inquiry > 0 ? (tm.contact / tm.inquiry) * 100 : 0;

  const cards: CardDef[] = isWalkin ? [
    // Walk-in Row 1 (4 cards)
    { label: t(lang, "totalSales"), value: fmtRM(tm.sales), rawValue: tm.sales, prefix: "RM", decimals: 2, kpiLabel: `${t(lang, "pace")}: ${fmtRM(pk.sales)}`, achievement: ach.sales, targetExpand: true,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "monthlyTarget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(kpi.sales)}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "paceTarget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(pk.sales)}</div></div></div>),
    },
    { label: t(lang, "totalAdSpend"), value: fmtRM(tm.ad_spend), rawValue: tm.ad_spend, prefix: "RM", decimals: 2, preLabel: `${t(lang, "monthlyTarget")}: ${fmtRM(kpi.ad_spend)}`, preLabelIsTarget: true, targetExpand: true, kpiLabel: `${t(lang, "pace")}: ${fmtRM(pk.ad_spend)}`, achievement: ach.ad_spend,
      expandContent: (<div className="space-y-3">{hasSpendSplit && (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "leadFunnelAdSpend")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(leadFunnelTaxed)}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "brandingAdSpend")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(brandingTaxed)}</div></div></div>)}<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "targetedDailyBudget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(targetedDailyBudget)}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "currentDailyBudget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(kpi.daily_ad)}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "avgDaily")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(avgDaily)}</div></div></div></div>),
    },
    { label: t(lang, "cpaPct"), value: `${tm.cpa_pct.toFixed(2)}%`, rawValue: tm.cpa_pct, suffix: "%", decimals: 2, kpiLabel: `${t(lang, "target")}: ${kpi.cpa_pct}%`, achievement: tm.cpa_pct > 0 ? (kpi.cpa_pct / tm.cpa_pct) * 100 : 0 },
    { label: t(lang, "orders"), value: String(tm.orders), rawValue: tm.orders, kpiLabel: `${t(lang, "pace")}: ${Math.round(pk.orders)}`, achievement: ach.orders, targetExpand: true,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "monthlyTarget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{kpi.orders}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "paceTarget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{Math.round(pk.orders)}</div></div></div>),
    },
    // Walk-in Row 2 (4 cards)
    { label: t(lang, "cpl"), value: fmtRM(tm.cpl), rawValue: tm.cpl, prefix: "RM", decimals: 2,
      preLabel: `${t(lang, "exclSst")}: ${fmtRM(tm.cpl / 1.08)}`,
      kpiLabel: `${t(lang, "target")}: ${fmtRM(kpi.cpl)} · ${t(lang, "exclSst")}: ${fmtRM(kpi.cpl / 1.08)}`,
      achievement: ach.cpl,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "inquiryPM")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.inquiry}</div></div></div>),
    },
    { label: t(lang, "visitRate"), value: `${visitRate.toFixed(1)}%`, rawValue: visitRate, suffix: "%", decimals: 1, kpiLabel: `${t(lang, "target")}: ${kpi.respond_rate || "-"}%`, achievement: kpi.respond_rate ? (visitRate / kpi.respond_rate) * 100 : 0,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "visit")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.contact}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "inquiry")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.inquiry}</div></div></div>),
    },
    { label: t(lang, "conversionRate"), value: `${walkinConvRate.toFixed(1)}%`, rawValue: walkinConvRate, suffix: "%", decimals: 1, kpiLabel: `${t(lang, "target")}: ${kpi.conv_rate}%`, achievement: kpi.conv_rate ? (walkinConvRate / kpi.conv_rate) * 100 : 0,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "orders")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.orders}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "visit")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.contact}</div></div></div>),
    },
    { label: t(lang, "aov"), value: fmtRM(tm.aov), rawValue: tm.aov, prefix: "RM", decimals: 2, kpiLabel: `${t(lang, "target")}: ${fmtRM(kpi.aov)}`, achievement: ach.aov },
  ] : [
    // Appointment Row 1 (5 cards)
    { label: t(lang, "totalSales"), value: fmtRM(tm.sales), rawValue: tm.sales, prefix: "RM", decimals: 2, kpiLabel: `${t(lang, "pace")}: ${fmtRM(pk.sales)}`, achievement: ach.sales, targetExpand: true,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "monthlyTarget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(kpi.sales)}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "paceTarget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(pk.sales)}</div></div></div>),
    },
    { label: t(lang, "totalAdSpend"), value: fmtRM(tm.ad_spend), rawValue: tm.ad_spend, prefix: "RM", decimals: 2, preLabel: `${t(lang, "monthlyTarget")}: ${fmtRM(kpi.ad_spend)}`, preLabelIsTarget: true, targetExpand: true, kpiLabel: `${t(lang, "pace")}: ${fmtRM(pk.ad_spend)}`, achievement: ach.ad_spend,
      expandContent: (<div className="space-y-3">{hasSpendSplit && (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "leadFunnelAdSpend")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(leadFunnelTaxed)}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "brandingAdSpend")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(brandingTaxed)}</div></div></div>)}<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "targetedDailyBudget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(targetedDailyBudget)}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "currentDailyBudget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(kpi.daily_ad)}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "avgDaily")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{fmtRM(avgDaily)}</div></div></div></div>),
    },
    { label: t(lang, "cpaPct"), value: `${tm.cpa_pct.toFixed(2)}%`, rawValue: tm.cpa_pct, suffix: "%", decimals: 2, kpiLabel: `${t(lang, "target")}: ${kpi.cpa_pct}%`, achievement: tm.cpa_pct > 0 ? (kpi.cpa_pct / tm.cpa_pct) * 100 : 0 },
    { label: t(lang, "orders"), value: String(tm.orders), rawValue: tm.orders, kpiLabel: `${t(lang, "pace")}: ${Math.round(pk.orders)}`, achievement: ach.orders, targetExpand: true,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "monthlyTarget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{kpi.orders}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "paceTarget")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{Math.round(pk.orders)}</div></div></div>),
    },
    { label: t(lang, "aov"), value: fmtRM(tm.aov), rawValue: tm.aov, prefix: "RM", decimals: 2, kpiLabel: `${t(lang, "target")}: ${fmtRM(kpi.aov)}`, achievement: ach.aov },
    // Appointment Row 2 (5 cards)
    { label: t(lang, "cpl"), value: fmtRM(tm.cpl), rawValue: tm.cpl, prefix: "RM", decimals: 2,
      preLabel: `${t(lang, "exclSst")}: ${fmtRM(tm.cpl / 1.08)}`,
      kpiLabel: `${t(lang, "target")}: ${fmtRM(kpi.cpl)} · ${t(lang, "exclSst")}: ${fmtRM(kpi.cpl / 1.08)}`,
      achievement: ach.cpl,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "inquiryPM")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.inquiry}</div></div></div>),
    },
    { label: t(lang, "respondRate"), value: `${tm.respond_rate.toFixed(1)}%`, rawValue: tm.respond_rate, suffix: "%", decimals: 1, kpiLabel: `${t(lang, "target")}: ${kpi.respond_rate}%`, achievement: ach.respond_rate,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "contactGiven")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.contact}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "inquiry")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.inquiry}</div></div></div>),
    },
    { label: t(lang, "appointmentRate"), value: `${tm.appt_rate.toFixed(1)}%`, rawValue: tm.appt_rate, suffix: "%", decimals: 1, kpiLabel: `${t(lang, "target")}: ${kpi.appt_rate}%`, achievement: ach.appt_rate, notTracked: !tracked.appointment,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "appointment")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.appointment}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "contactGiven")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.contact}</div></div></div>),
    },
    { label: t(lang, "showUpRate"), value: `${tm.showup_rate.toFixed(1)}%`, rawValue: tm.showup_rate, suffix: "%", decimals: 1, kpiLabel: `${t(lang, "target")}: ${kpi.showup_rate}%`, achievement: ach.showup_rate, notTracked: !tracked.showup || !tracked.est_showup,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "showUp")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.showup}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "estShowUp")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.est_showup}</div></div></div>),
    },
    // conv_rate = orders / showup — with showup untracked the 0.0% would be fabricated
    { label: t(lang, "conversionRate"), value: `${tm.conv_rate.toFixed(1)}%`, rawValue: tm.conv_rate, suffix: "%", decimals: 1, kpiLabel: `${t(lang, "target")}: ${kpi.conv_rate}%`, achievement: ach.conv_rate, notTracked: !tracked.showup,
      expandContent: (<div className="flex gap-4 flex-wrap"><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "orders")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.orders}</div></div><div><div className="text-[10px] text-[var(--t4)] uppercase tracking-wider mb-1">{t(lang, "showUp")}</div><div className="num text-[clamp(12px,7.5cqw,15px)] font-semibold text-[var(--t1)]">{tm.showup}</div></div></div>),
    },
  ];

  // Group cards by funnel section
  const frontendCards = isWalkin
    ? [cards[1], cards[4]]           // Total Ad Spend (1), CPL (4)
    : [cards[1], cards[5]];          // Total Ad Spend (1), CPL (5)

  const midendCards = isWalkin
    ? [cards[5]]                     // Visit Rate (5)
    : [cards[6], cards[7], cards[8]]; // Respond Rate (6), Appointment Rate (7), Show Up Rate (8)

  const backendCards = isWalkin
    ? [cards[0], cards[3], cards[6], cards[7], cards[2]] // Total Sales (0), Orders (3), Conv Rate (6), AOV (7), CPA% (2)
    : [cards[0], cards[3], cards[9], cards[4], cards[2]]; // Total Sales (0), Orders (3), Conv Rate (9), AOV (4), CPA% (2)

  function gridCols(count: number): string {
    // Phones (<640px): 1 column so the 28px headline numbers never get clipped.
    // Then step up: 2 cols @sm, 3 @md, full row @lg.
    if (count === 1) return "grid-cols-1 md:grid-cols-2";
    if (count === 2) return "grid-cols-1 sm:grid-cols-2";
    if (count === 3) return "grid-cols-1 sm:grid-cols-2 md:grid-cols-3";
    return "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5";
  }

  function renderGroup(label: string, groupCards: CardDef[], startIndex: number) {
    return (
      <div>
        <div className="font-label text-[11px] uppercase text-[var(--t4)] mb-3" style={{ letterSpacing: "0.2em" }}>
          {label}
        </div>
        <Stagger className={`grid ${gridCols(groupCards.length)} gap-4`} staggerMs={150}>
          {groupCards.map((card, i) => (
            // Key by stable position, NOT card.label: the label is translated, so
            // keying by it would remount every card on language switch — and the
            // Stagger reveal only fires once (it unobserves), leaving the remounted
            // cards stuck at opacity:0 (blank). Position keys keep cards mounted.
            <KPICard key={startIndex + i} card={card} accent={ACCENT_COLORS[startIndex + i]} lang={lang} hideTargets={hideTargets} />
          ))}
        </Stagger>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {renderGroup(t(lang, "frontendAdPerformance"), frontendCards, 0)}
      {renderGroup(t(lang, "midendLeadPipeline"), midendCards, frontendCards.length)}
      {renderGroup(t(lang, "backendRevenue"), backendCards, frontendCards.length + midendCards.length)}
    </div>
  );
}

function KPICard({ card: rawCard, accent, lang, hideTargets = false }: { card: CardDef; accent: string; lang: Lang; hideTargets?: boolean }) {
  const [open, setOpen] = useState(false);
  const card: CardDef = hideTargets
    ? {
        ...rawCard,
        preLabel: rawCard.preLabelIsTarget ? undefined : rawCard.preLabel,
        expandContent: rawCard.targetExpand ? undefined : rawCard.expandContent,
      }
    : rawCard;
  const status = statusLabel(card.achievement, lang);

  if (card.notTracked) {
    // The sheet has no column for this metric — a numeric 0 here would be a
    // fabricated figure, and a red "Poor" pill a false alarm.
    return (
      <div className={`card-base accent-top ${accent} stagger-child @container`} style={{ userSelect: "none" }}>
        <div className="font-label text-[11px] uppercase tracking-widest text-[var(--t3)] mb-1">
          {card.label}
        </div>
        <div className="text-[clamp(15px,10cqw,22px)] font-semibold tracking-tight text-[var(--t4)] leading-none mb-2">
          {t(lang, "notTracked")}
        </div>
        <span
          className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-[2px] rounded-full"
          style={{ background: "var(--bg3)", color: "var(--t4)" }}
        >
          —
        </span>
        <div className="text-[11px] text-[var(--t4)] mt-[5px]">{t(lang, "notTrackedHint")}</div>
      </div>
    );
  }

  return (
    <div
      className={`card-base accent-top ${accent} ${open ? "accordion-open" : ""} stagger-child @container`}
      style={{ cursor: card.expandContent ? "pointer" : "default", userSelect: "none" }}
      onClick={() => card.expandContent && setOpen(!open)}
    >
      <div className="font-label text-[11px] uppercase tracking-widest text-[var(--t3)] mb-1">
        {card.label}
      </div>
      <div className="text-[clamp(15px,11cqw,28px)] font-bold tracking-tight text-[var(--t1)] leading-none mb-2">
        <CountUp
          value={card.rawValue}
          prefix={card.prefix}
          suffix={card.suffix}
          decimals={card.decimals}
          className="text-[clamp(15px,11cqw,28px)] font-bold"
        />
      </div>
      {!hideTargets && (
        <span
          className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-[2px] rounded-full"
          style={{ background: status.bg, color: status.color }}
        >
          {status.text}
        </span>
      )}
      {card.preLabel && <div className="text-[11px] text-[var(--t3)] mt-[5px]">{card.preLabel}</div>}
      {!hideTargets && <div className="text-[11px] text-[var(--t3)] mt-[5px]">{card.kpiLabel}</div>}

      {card.expandContent && (
        <>
          <div className="accordion-detail">
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12, marginTop: 12 }}>
              {card.expandContent}
            </div>
          </div>
          <span className="accordion-hint" style={{ position: "absolute", bottom: 8, right: 12 }}>
            &#9662;
          </span>
        </>
      )}
    </div>
  );
}
