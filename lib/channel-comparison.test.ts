import { describe, it, expect } from "vitest";
import { buildChannelComparison } from "./channel-comparison";
import { computeMetrics } from "./metrics";
import type { DailyMetric } from "./types";

const day = (o: Partial<DailyMetric>): DailyMetric => ({
  date: new Date(2026, 10, 1), ad_spend: 0, lead_funnel_spend: 0, branding_spend: 0,
  inquiry: 0, contact: 0, appointment: 0, est_showup: 0, showup: 0, orders: 0, sales: 0, ...o,
});

describe("buildChannelComparison", () => {
  // Made-up figures in the typical shape: a chat channel with many leads and few
  // contacts, and a lead-form channel where every lead is already a contact.
  const pm = computeMetrics([day({ ad_spend: 5400, lead_funnel_spend: 5000, inquiry: 300, contact: 30, appointment: 6 })]);
  const form = computeMetrics([day({ ad_spend: 108, lead_funnel_spend: 100, inquiry: 12, contact: 12 })]);
  const rows = buildChannelComparison([pm, form]);
  const get = (key: string) => rows.find((r) => r.key === key)!;

  it("computes each channel's figures from its own funnel", () => {
    expect(get("adSpend").values.map((v) => Math.round(v! * 100) / 100)).toEqual([5400, 108]);
    expect(get("channelLeads").values).toEqual([300, 12]);
    expect(get("cpl").values.map((v) => v!.toFixed(2))).toEqual(["18.00", "9.00"]);
    expect(get("respondRate").values.map((v) => v!.toFixed(2))).toEqual(["10.00", "100.00"]);
    expect(get("costPerContact").values.map((v) => v!.toFixed(2))).toEqual(["180.00", "9.00"]);
    expect(get("apptRate").values.map((v) => v!.toFixed(2))).toEqual(["20.00", "0.00"]);
  });

  it("shows no figure where there is no denominator instead of a fake zero", () => {
    expect(get("costPerAppointment").values[1]).toBeNull();   // form: 0 appointments
    expect(get("showUpRate").values).toEqual([null, null]);
    expect(get("costPerOrder").values).toEqual([null, null]);
  });

  it("marks the better channel for cost and rate rows, never for volumes", () => {
    expect(get("costPerContact").winner).toBe(1);
    expect(get("respondRate").winner).toBe(1);
    expect(get("cpl").winner).toBeNull();        // a "lead" is not the same thing in both channels
    expect(get("adSpend").winner).toBeNull();
    expect(get("channelLeads").winner).toBeNull();
    // only one channel has a usable value → nothing to compare
    expect(get("costPerAppointment").winner).toBeNull();
    expect(get("apptRate").winner).toBeNull();
  });

  it("a tie has no winner", () => {
    const same = buildChannelComparison([pm, pm]);
    expect(same.find((r) => r.key === "costPerContact")!.winner).toBeNull();
  });

  it("walk-in funnel drops the appointment rows and converts from visits", () => {
    const a = computeMetrics([day({ ad_spend: 100, inquiry: 50, contact: 10, orders: 2, sales: 400 })], "walkin");
    const b = computeMetrics([day({ ad_spend: 100, inquiry: 20, contact: 10, orders: 5, sales: 900 })], "walkin");
    const w = buildChannelComparison([a, b], "walkin");
    expect(w.map((r) => r.key)).toEqual(["adSpend", "channelLeads", "cpl", "visit", "visitRate", "costPerVisit", "orders", "convRate", "costPerOrder", "sales", "roas"]);
    expect(w.find((r) => r.key === "convRate")!.values).toEqual([20, 50]);
    expect(w.find((r) => r.key === "roas")!.winner).toBe(1);
  });
});
