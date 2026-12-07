import type { DailyMetric, Lead, KPIConfig } from "./types";
import { getSheetsAccessToken } from "./google-auth";
import { formatDateParam } from "./dates";

const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";

/** Reads authenticate as the service account so client sheets can stay
 *  private ("anyone with the link" is no longer required). Kept on plain
 *  fetch() to preserve Next's data cache + sheet:${id} tag invalidation. */
async function authHeaders(): Promise<HeadersInit> {
  return { Authorization: `Bearer ${await getSheetsAccessToken()}` };
}

// ── Google Sheets API helpers ──────────────────────────────────

export interface SheetTab {
  name: string;
  hidden: boolean;
  gid: number;
}

export async function listSheetTabs(sheetId: string): Promise<SheetTab[]> {
  const url = `${SHEETS_API}/${sheetId}?fields=sheets.properties`;
  const res = await fetch(url, { headers: await authHeaders(), next: { revalidate: 300, tags: [`sheet:${sheetId}`] } });
  if (!res.ok) throw new Error(`Failed to list tabs: ${res.status}`);
  const data = await res.json();
  return (data.sheets || []).map((s: { properties: { title: string; hidden?: boolean; sheetId: number } }) => ({
    name: s.properties.title,
    hidden: s.properties.hidden || false,
    gid: s.properties.sheetId,
  }));
}

export async function fetchSheetData(sheetId: string, tabName: string, opts?: { fresh?: boolean }): Promise<string[][]> {
  const url = `${SHEETS_API}/${sheetId}/values/${encodeURIComponent(tabName)}?valueRenderOption=FORMATTED_VALUE`;
  // fresh: the sync engine must see Google's current state, not the 5-min page
  // cache — its mirror IS the freshness layer the pages will read.
  const res = await fetch(url, {
    headers: await authHeaders(),
    ...(opts?.fresh ? { cache: "no-store" as const } : { next: { revalidate: 300, tags: [`sheet:${sheetId}`] } }),
  });
  if (!res.ok) throw new Error(`Failed to fetch tab "${tabName}": ${res.status}`);
  const data = await res.json();
  return data.values || [];
}

/**
 * Timestamp (epoch ms) at which this sheet's cached data was last pulled from
 * Google. Reads the upstream `Date` response header from a fetch that carries
 * the same `sheet:${sheetId}` cache tag as the data fetches above — so it stays
 * frozen with the cache and refreshes together when the tag is invalidated by
 * the refresh button (updateTag). Returns null if unavailable; the UI then
 * simply omits the "last updated" label rather than erroring.
 */
export async function getDataFetchedAt(sheetId: string): Promise<number | null> {
  try {
    const url = `${SHEETS_API}/${sheetId}?fields=spreadsheetId`;
    const res = await fetch(url, { headers: await authHeaders(), next: { revalidate: 300, tags: [`sheet:${sheetId}`] } });
    if (!res.ok) return null;
    const dateHeader = res.headers.get("date");
    if (!dateHeader) return null;
    const t = Date.parse(dateHeader);
    return Number.isNaN(t) ? null : t;
  } catch {
    return null;
  }
}

// ── Tab auto-discovery ─────────────────────────────────────────
//
// Match rules are data (TAB_RULES) and selection is a pure function (pickTab)
// so the diagnostics page can show which tabs were candidates and which won,
// using the exact same rules the fetchers use.

export interface TabRule {
  includes: string[];
  excludes: string[];
}

export const TAB_RULES = {
  performance: { includes: ["performance tracker"], excludes: ["filter"] },
  // "channel tracker" is excluded so a per-channel tab such as
  // "Channel Tracker@Lead Form" can never be mistaken for the lead tab.
  lead: { includes: ["lead"], excludes: ["filter", "channel tracker"] },
  kpi: { includes: ["kpi"], excludes: [] },
  orderItems: { includes: ["order items"], excludes: [] },
} satisfies Record<string, TabRule>;

/** First tab matching the rule, in sheet order. Hidden tabs are NOT excluded. */
export function pickTab(tabs: SheetTab[], rule: TabRule): string | null {
  const match = tabs.find((t) =>
    rule.includes.every((kw) => t.name.toLowerCase().includes(kw.toLowerCase())) &&
    !rule.excludes.some((kw) => t.name.toLowerCase().includes(kw.toLowerCase()))
  );
  return match?.name ?? null;
}

export function pickPerformanceTab(tabs: SheetTab[], brandName?: string): string | null {
  if (brandName) {
    const exact = tabs.find((t) => t.name.toLowerCase() === `performance tracker@${brandName.toLowerCase()}`);
    if (exact) return exact.name;
  }
  return pickTab(tabs, TAB_RULES.performance);
}

// ── Channel tabs ───────────────────────────────────────────────
// A client that runs more than one acquisition channel (e.g. Messenger/PM ads
// and Meta lead forms) can add one tab per channel named
// "Channel Tracker@<Channel>", laid out exactly like the Performance Tracker.
// The plain Performance Tracker stays the Overall view — these tabs only ADD a
// per-channel breakdown and never feed the Overall numbers, so the channels are
// not required to sum to Overall (Overall may include spend or lead sources
// that belong to no channel). Sheets without such tabs behave exactly as before.
const CHANNEL_TAB_PREFIX = "channel tracker@";

export interface ChannelTab {
  /** Display name — the text after "@" in the tab title */
  channel: string;
  tab: string;
}

/** Channel tabs in sheet order. Pure — exported for tests and diagnostics. */
export function pickChannelTabs(tabs: SheetTab[]): ChannelTab[] {
  return tabs
    .filter((t) => t.name.toLowerCase().startsWith(CHANNEL_TAB_PREFIX))
    .map((t) => ({ channel: t.name.slice(CHANNEL_TAB_PREFIX.length).trim(), tab: t.name }))
    .filter((c) => c.channel !== "");
}

async function findPerformanceTab(sheetId: string, brandName?: string): Promise<string | null> {
  return pickPerformanceTab(await listSheetTabs(sheetId), brandName);
}

async function findLeadSalesTab(sheetId: string): Promise<string | null> {
  return pickTab(await listSheetTabs(sheetId), TAB_RULES.lead);
}

async function findKPITab(sheetId: string): Promise<string | null> {
  return pickTab(await listSheetTabs(sheetId), TAB_RULES.kpi);
}

// ── Value parsers ──────────────────────────────────────────────

function parseRM(val: string | undefined): number {
  if (!val || val.trim() === "") return 0;
  const v = val.replace(/[^\d.\-]/g, "");
  return parseFloat(v) || 0;
}

function parseInt2(val: string | undefined): number {
  if (!val || val.trim() === "") return 0;
  return parseInt(val.replace(/[^\d]/g, ""), 10) || 0;
}

function parsePercent(val: string | undefined): number {
  if (!val || val.trim() === "") return 0;
  return parseFloat(val.replace(/[^\d.\-]/g, "")) || 0;
}

function parseDate(val: string | undefined): Date | null {
  if (!val || val.trim() === "") return null;
  val = val.trim();
  const parts = val.split(/[\/\-]/);
  if (parts.length !== 3) return null;
  let d = +parts[0], m = +parts[1] - 1, y = +parts[2];
  let date = new Date(y, m, d);
  if (!isNaN(date.getTime()) && date.getFullYear() > 2000) return date;
  y = +parts[0]; m = +parts[1] - 1; d = +parts[2];
  date = new Date(y, m, d);
  if (!isNaN(date.getTime()) && date.getFullYear() > 2000) return date;
  return null;
}

// ── CSV parser (kept for tests) ────────────────────────────────

/** RFC 4180-compliant CSV line parser that preserves empty fields */
export function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let i = 0;
  while (i <= line.length) {
    if (i === line.length) { result.push(""); break; }
    if (line[i] === '"') {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '"') {
          if (j + 1 < line.length && line[j + 1] === '"') { j += 2; continue; }
          break;
        }
        j++;
      }
      result.push(line.slice(i + 1, j).replace(/""/g, '"'));
      i = j + 2;
    } else {
      const next = line.indexOf(",", i);
      if (next === -1) { result.push(line.slice(i)); break; }
      result.push(line.slice(i, next));
      i = next + 1;
    }
  }
  return result;
}

// ── Header-based column detection ──────────────────────────────
//
// All matching rules live in PERF_COL_RULES and are executed only by
// diagnosePerfColumns — the dashboard's column map and the diagnostics page
// both project from the same result, so they can never disagree.

export interface PerfColumnMap {
  date: number;
  adSpend: number;
  leadFunnelSpend: number | null;
  brandingSpend: number | null;
  inquiry: number;
  contact: number;
  appointment: number | null;
  estShowup: number | null;
  showup: number | null;
  orders: number;
  sales: number;
}

export interface ColMatch {
  index: number;
  header: string; // original casing, newlines collapsed — for display
}

/** All columns matching a keyword set, in sheet order. First one wins. */
function findColAll(headers: string[], keywords: string[], exclude: string[] = []): ColMatch[] {
  const out: ColMatch[] = [];
  for (let ci = 0; ci < headers.length; ci++) {
    const raw = (headers[ci] || "").replace(/\n/g, " ");
    const h = raw.toLowerCase();
    if (keywords.some((kw) => h.includes(kw)) && !exclude.some((ex) => h.includes(ex))) {
      out.push({ index: ci, header: raw.trim() });
    }
  }
  return out;
}

interface ColAttempt { keywords: string[]; exclude?: string[] }
interface ColRule { attempts: ColAttempt[]; fallback: number | null }

// Ordered attempts per metric; a later attempt runs only when the earlier one
// matched nothing. `fallback` is the legacy hardcoded column position used
// when no header matches at all (surfaced as usedFallback in diagnostics).
const PERF_COL_RULES: Record<keyof PerfColumnMap, ColRule> = {
  date: { attempts: [{ keywords: ["date"] }], fallback: 0 },
  adSpend: { attempts: [{ keywords: ["taxed ad spend"] }], fallback: 1 },
  leadFunnelSpend: { attempts: [{ keywords: ["lead funnel"] }], fallback: null },
  brandingSpend: { attempts: [{ keywords: ["branding"] }], fallback: null },
  // "pm" alone also matches "Cost Per PM (Included 8% SST)" — exclude it so the
  // per-lead cost column can never be mistaken for the lead count. On every
  // known sheet the PM column precedes Cost Per PM, so the chosen index is
  // unchanged; this only removes the false second match.
  inquiry: { attempts: [{ keywords: ["pm"], exclude: ["cost per"] }], fallback: 5 },
  contact: { attempts: [{ keywords: ["contact", "showroom", "visit"], exclude: ["rate"] }], fallback: 7 },
  appointment: { attempts: [{ keywords: ["appointment"], exclude: ["rate", "tracker"] }], fallback: null },
  estShowup: {
    attempts: [{ keywords: ["est.show up", "est show up", "est. show up", "estimated show up"], exclude: ["rate"] }],
    fallback: null,
  },
  // "Est.Show Up" contains the substring "show up", so a bare substring match
  // stops on the estimate column and never reaches the actuals column beside
  // it. Match the distinct "showed up" wording first and exclude "est" so the
  // estimate can never be mistaken for the actual. Sheets that only have one
  // column ("Showed Up", no estimate) still resolve through the same branch.
  showup: {
    attempts: [
      { keywords: ["showed up"], exclude: ["rate", "est"] },
      { keywords: ["show up"], exclude: ["rate", "est"] },
    ],
    fallback: null,
  },
  orders: {
    attempts: [
      { keywords: ["order count"] },
      { keywords: ["order"], exclude: ["rate", "tracker", "new", "repeat", "upsell"] },
      // Recruitment funnels (Carress@BD) label the orders column "Signed Up".
      // Without this the positional fallback landed on the adjacent "Sign Up
      // Rate" percentage column and summed rates as counts.
      { keywords: ["signed up"], exclude: ["rate", "fee"] },
    ],
    fallback: 14,
  },
  sales: { attempts: [{ keywords: ["total sales"] }], fallback: 18 },
};

export interface ColumnDiagnostic {
  metric: keyof PerfColumnMap;
  index: number | null;
  header: string | null; // header text of the chosen column (null if fallback/missing)
  matches: ColMatch[]; // every column the winning attempt matched
  // Ambiguous = the rule matched columns with DIFFERENT header text (the
  // "Est.Show Up" vs "Showed Up" class of bug). Identical-text duplicates
  // (e.g. the ROAS section repeats "Date" / "Taxed Ad Spend" on every sheet)
  // are normal layout and not flagged, though they stay visible in `matches`.
  ambiguous: boolean;
  usedFallback: boolean; // no header matched; positional legacy fallback used
}

export interface PerfDiagnosis {
  columns: ColumnDiagnostic[];
  colMap: PerfColumnMap;
  headers: string[]; // merged multi-row headers, original casing
}

export function diagnosePerfColumns(rows: string[][]): PerfDiagnosis {
  // Merge first 3 rows to build a flat header (some headers span multiple rows).
  // `merged` reproduces the legacy matching input byte-for-byte (it can absorb
  // the first data row when a sheet has fewer than 3 header rows — harmless for
  // substring matching). `display` skips rows that start with a date so the
  // diagnostics page shows clean header text.
  // Display skips data rows (first cell parses as a date) AND sparse section
  // rows ("Lead Tracker" / "ROAS Tracker" group labels with only a few cells) —
  // otherwise "Taxed Ad Spend" shows as "Lead Tracker Taxed Ad Spend" and
  // identical-text duplicate detection breaks.
  const headRows = Array.from({ length: Math.min(3, rows.length) }, (_, ri) => ri);
  const nonEmpty = headRows.map((ri) => (rows[ri] || []).filter((c) => c?.trim()).length);
  const maxNonEmpty = Math.max(1, ...nonEmpty);
  const displayRow = (ri: number) => !parseDate(rows[ri]?.[0]) && nonEmpty[ri] >= maxNonEmpty / 2;

  const merged: string[] = [];
  const display: string[] = [];
  for (let ci = 0; ci < 30; ci++) {
    const matchParts: string[] = [];
    const displayParts: string[] = [];
    for (const ri of headRows) {
      const cell = rows[ri]?.[ci]?.trim();
      if (!cell) continue;
      matchParts.push(cell);
      if (displayRow(ri)) displayParts.push(cell);
    }
    merged[ci] = matchParts.join(" ");
    display[ci] = displayParts.join(" ").replace(/\n/g, " ").trim();
  }

  const columns: ColumnDiagnostic[] = [];
  const colMap = {} as Record<keyof PerfColumnMap, number | null>;
  for (const metric of Object.keys(PERF_COL_RULES) as (keyof PerfColumnMap)[]) {
    const rule = PERF_COL_RULES[metric];
    let matches: ColMatch[] = [];
    for (const attempt of rule.attempts) {
      matches = findColAll(merged, attempt.keywords, attempt.exclude ?? []);
      if (matches.length > 0) break;
    }
    matches = matches.map((m) => ({ index: m.index, header: display[m.index] || m.header }));
    const found = matches[0]?.index ?? null;
    const distinctHeaders = new Set(matches.map((m) => m.header.toLowerCase().trim()));
    columns.push({
      metric,
      index: found ?? rule.fallback,
      header: found !== null ? matches[0].header : null,
      matches,
      ambiguous: distinctHeaders.size >= 2,
      usedFallback: found === null && rule.fallback !== null,
    });
    colMap[metric] = found ?? rule.fallback;
  }
  return { columns, colMap: colMap as PerfColumnMap, headers: display };
}

function detectPerfColumns(rows: string[][]): PerfColumnMap {
  return diagnosePerfColumns(rows).colMap;
}

/** Detect funnel type from performance tracker headers */
export function detectFunnelTypeFromColumns(colMap: PerfColumnMap): "appointment" | "walkin" {
  return colMap.appointment !== null ? "appointment" : "walkin";
}

// ── Performance data parsing ───────────────────────────────────

export function parsePerformanceRows(rows: string[][]): DailyMetric[] {
  const colMap = detectPerfColumns(rows);
  const results: DailyMetric[] = [];
  for (const cols of rows) {
    const date = parseDate(cols[colMap.date]);
    if (!date) continue;
    results.push({
      date,
      ad_spend: parseRM(cols[colMap.adSpend]),
      lead_funnel_spend: colMap.leadFunnelSpend !== null ? parseRM(cols[colMap.leadFunnelSpend]) : 0,
      branding_spend: colMap.brandingSpend !== null ? parseRM(cols[colMap.brandingSpend]) : 0,
      inquiry: parseInt2(cols[colMap.inquiry]),
      contact: parseInt2(cols[colMap.contact]),
      appointment: colMap.appointment !== null ? parseInt2(cols[colMap.appointment]) : 0,
      est_showup: colMap.estShowup !== null ? parseInt2(cols[colMap.estShowup]) : 0,
      showup: colMap.showup !== null ? parseInt2(cols[colMap.showup]) : 0,
      orders: parseInt2(cols[colMap.orders]),
      sales: parseRM(cols[colMap.sales]),
    });
  }
  return results;
}

/** CSV fallback parser (used by tests) */
export function parsePerformanceCSV(csv: string): DailyMetric[] {
  const lines = csv.trim().split("\n");
  if (lines.length < 2) return [];
  const rows = lines.map((line) => parseCSVLine(line));
  return parsePerformanceRows(rows);
}

// ── Lead data parsing ──────────────────────────────────────────

interface LeadColumnMap {
  date: number;
  source: number | null;
  appointmentPerson: number | null;
  salesPerson: number | null;
  appointmentDate: number | null;
  showedUp: number | null;
  purchaseDate: number | null;
  sales: number | null;
  brand: number | null;
}

function detectLeadColumns(header: string[]): LeadColumnMap {
  const h = header.map((v) => (v || "").toLowerCase().replace(/\n/g, " "));
  // Same collision as the Performance Tracker's showup rule: "Est.Show Up"
  // contains "show up", so prefer the distinct "showed up" wording and never
  // accept an "est" column as the actuals.
  const showedUpExact = h.findIndex((v) => v.includes("showed up") && !v.includes("est"));
  const showedUpLoose = h.findIndex((v) => v.includes("show up") && !v.includes("est"));
  const showedUpIdx = showedUpExact >= 0 ? showedUpExact : showedUpLoose;
  const sourceIdx = h.findIndex((v) => v.includes("source"));
  return {
    source: sourceIdx >= 0 ? sourceIdx : null,
    date: h.findIndex((v) => v.includes("date") && !v.includes("appointment") && !v.includes("purchase") && !v.includes("week")) >= 0
      ? h.findIndex((v) => v.includes("date") && !v.includes("appointment") && !v.includes("purchase") && !v.includes("week"))
      : 0,
    appointmentPerson: h.findIndex((v) => v.includes("appointment") && v.includes("person")) >= 0
      ? h.findIndex((v) => v.includes("appointment") && v.includes("person")) : null,
    // Recruitment funnels (Carress@BD) label the rep column just "BD" —
    // exact match only, so ordinary headers containing "bd" can't false-hit.
    salesPerson: h.findIndex((v) => v.includes("sales person")) >= 0
      ? h.findIndex((v) => v.includes("sales person"))
      : h.findIndex((v) => v === "bd") >= 0
        ? h.findIndex((v) => v === "bd") : null,
    appointmentDate: h.findIndex((v) => v.includes("appointment") && v.includes("date")) >= 0
      ? h.findIndex((v) => v.includes("appointment") && v.includes("date")) : null,
    showedUp: showedUpIdx >= 0 ? showedUpIdx : null,
    // "Signed Up Date" is the recruitment funnel's conversion date
    purchaseDate: h.findIndex((v) => (v.includes("purchase") || v.includes("signed up")) && v.includes("date")) >= 0
      ? h.findIndex((v) => (v.includes("purchase") || v.includes("signed up")) && v.includes("date")) : null,
    sales: h.findIndex((v) => v === "sales" || (v.includes("sales") && !v.includes("person") && !v.includes("new") && !v.includes("repeat") && !v.includes("total"))) >= 0
      ? h.findIndex((v) => v === "sales" || (v.includes("sales") && !v.includes("person") && !v.includes("new") && !v.includes("repeat") && !v.includes("total"))) : null,
    brand: h.findIndex((v) => v.includes("brand")) >= 0
      ? h.findIndex((v) => v.includes("brand")) : null,
  };
}

function parseLeadRows(rows: string[][]): Lead[] {
  if (rows.length < 2) return [];
  const colMap = detectLeadColumns(rows[0]);
  const leads: Lead[] = [];
  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    if (!cols || cols.length < 5) continue;
    leads.push({
      appointment_date: colMap.appointmentDate !== null ? parseDate(cols[colMap.appointmentDate]) : null,
      showed_up: colMap.showedUp !== null ? ["yes", "true"].includes((cols[colMap.showedUp] || "").toLowerCase()) : false,
      sales: colMap.sales !== null ? parseRM(cols[colMap.sales]) : 0,
      purchase_date: colMap.purchaseDate !== null ? parseDate(cols[colMap.purchaseDate]) : null,
    });
  }
  return leads;
}

// ── Lead row extraction for the sync mirror ────────────────────

/** One Lead & Sales Tracker row, only the fields the app aggregates — no lead
 *  name/phone, deliberately (the DB must hold less PII than the sheet). */
export interface SyncLeadRow {
  brand: string;
  lead_date: Date | null;
  source: string;
  appointment_person: string;
  sales_person: string;
  appointment_date: Date | null;
  /** appointment-date CELL non-empty — appt-person aggregation counts an
   *  appointment when the cell is filled, even if it doesn't parse. */
  appointment_marked: boolean;
  showed_up: boolean;
  purchase_date: Date | null;
  /** purchase-date CELL non-empty — brand breakdown counts orders by this. */
  purchase_marked: boolean;
  sales: number;
}

export interface LeadExtraction {
  rows: SyncLeadRow[];
  /** content rows where NO date column (lead/appointment/purchase) parsed */
  quarantined: { rowIndex: number; reason: string; sample: Record<string, string> }[];
  /** whether the tab has an appointment-date column (walk-in funnels don't) —
   *  mirrored to client_states so the DB read path aggregates the same way */
  appointment_col: boolean;
}

/** Map one raw lead-tab row to the shared row model. Returns null for rows too
 *  short to be content. The row model is the SINGLE input shape for person
 *  aggregation — the sheet path builds it here, the DB path reads it straight
 *  from lead_rows (PRD L83: one rule set, no second parser). */
function toSyncLeadRow(cols: string[], colMap: LeadColumnMap): SyncLeadRow | null {
  if (!cols || cols.length < 5) return null;
  const apptCell = colMap.appointmentDate !== null ? (cols[colMap.appointmentDate] || "").trim() : "";
  const purchaseCell = colMap.purchaseDate !== null ? (cols[colMap.purchaseDate] || "").trim() : "";
  return {
    brand: ((colMap.brand !== null ? cols[colMap.brand] : "") || "").trim(),
    lead_date: parseDate((cols[colMap.date] || "").trim()),
    source: ((colMap.source !== null ? cols[colMap.source] : "") || "").trim(),
    appointment_person: ((colMap.appointmentPerson !== null ? cols[colMap.appointmentPerson] : "") || "").trim(),
    sales_person: ((colMap.salesPerson !== null ? cols[colMap.salesPerson] : "") || "").trim(),
    appointment_date: apptCell ? parseDate(apptCell) : null,
    appointment_marked: apptCell !== "",
    showed_up: colMap.showedUp !== null ? ["yes", "true"].includes((cols[colMap.showedUp] || "").toLowerCase()) : false,
    purchase_date: purchaseCell ? parseDate(purchaseCell) : null,
    purchase_marked: purchaseCell !== "",
    sales: colMap.sales !== null ? parseRM(cols[colMap.sales]) : 0,
  };
}

export function extractLeadRows(rows: string[][]): LeadExtraction {
  if (rows.length < 2) return { rows: [], quarantined: [], appointment_col: false };
  const colMap = detectLeadColumns(rows[0]);
  const out: SyncLeadRow[] = [];
  const quarantined: LeadExtraction["quarantined"] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = toSyncLeadRow(rows[i], colMap);
    if (!row) continue;
    if (!row.lead_date && !row.appointment_date && !row.purchase_date) {
      // No usable date at all. Blank filler rows are normal; a row with a
      // person/source and an unparseable date is data worth flagging, not
      // silently dropping. (Rows where an appointment/purchase date DOES
      // parse are kept with lead_date=null — the aggregators count them.)
      const dateCell = (rows[i][colMap.date] || "").trim();
      const person = row.sales_person || row.appointment_person;
      if (dateCell && (person || row.source)) {
        quarantined.push({ rowIndex: i + 1, reason: "unparseable_lead_date", sample: { date: dateCell } });
      }
      continue;
    }
    out.push(row);
  }
  return { rows: out, quarantined, appointment_col: colMap.appointmentDate !== null };
}

export function parseLeadSalesCSV(csv: string): Lead[] {
  const lines = csv.trim().split("\n");
  if (lines.length < 2) return [];
  const rows = lines.map((line) => parseCSVLine(line));
  return parseLeadRows(rows);
}

// ── Person Performance parsing ─────────────────────────────────

export interface ApptPersonMetrics {
  name: string;
  contactGiven: number;
  appointment: number;
  showUp: number;
  apptRate: number;
  orders: number;
  sales: number;
}

export interface SalesPersonMetrics {
  name: string;
  appointment: number;
  showUp: number;
  showUpRate: number;
  orders: number;
  convRate: number;
  sales: number;
  aov: number;
}

export interface PersonData {
  appointmentPersons: ApptPersonMetrics[];
  salesPersons: SalesPersonMetrics[];
  brandBreakdowns: Record<string, BrandSalesBreakdown[]>;
  /** Distinct Source values present in the lead tab (before source filtering),
   *  most frequent first — feeds the person-performance source filter. */
  availableSources: string[];
}

function aggregateApptPersonsFromRows(
  rows: SyncLeadRow[],
  startDate?: Date,
  endDate?: Date,
): ApptPersonMetrics[] {
  const map = new Map<string, { contacts: number; appts: number; showUps: number; orders: number; sales: number }>();

  for (const r of rows) {
    const person = r.appointment_person;
    if (!person) continue;

    const leadInRange = !startDate || !endDate || (!!r.lead_date && r.lead_date >= startDate && r.lead_date <= endDate);
    const purchaseInRange = !!r.purchase_date && (!startDate || !endDate || (r.purchase_date >= startDate && r.purchase_date <= endDate));

    if (!leadInRange && !purchaseInRange) continue;

    if (!map.has(person)) map.set(person, { contacts: 0, appts: 0, showUps: 0, orders: 0, sales: 0 });
    const m = map.get(person)!;

    if (leadInRange) {
      m.contacts++;
      if (r.appointment_marked) m.appts++;
      if (r.showed_up) m.showUps++;
    }

    if (purchaseInRange) {
      m.orders++;
      m.sales += r.sales;
    }
  }

  return Array.from(map.entries()).map(([name, m]) => ({
    name,
    contactGiven: m.contacts,
    appointment: m.appts,
    showUp: m.showUps,
    apptRate: m.contacts > 0 ? (m.appts / m.contacts) * 100 : 0,
    orders: m.orders,
    sales: m.sales,
  })).sort((a, b) => b.contactGiven - a.contactGiven);
}

function aggregateSalesPersonsFromRows(
  rows: SyncLeadRow[],
  isWalkinFunnel: boolean,
  startDate?: Date,
  endDate?: Date,
): SalesPersonMetrics[] {
  // Sales Person: orders filter by PURCHASE DATE (not lead date) — captures
  // all orders closed in the period regardless of when the lead came in.
  const map = new Map<string, { estShowUp: number; showUps: number; orders: number; sales: number }>();

  for (const r of rows) {
    const person = r.sales_person;
    if (!person) continue;
    if (!map.has(person)) map.set(person, { estShowUp: 0, showUps: 0, orders: 0, sales: 0 });
    const m = map.get(person)!;

    if (isWalkinFunnel) {
      // Walk-in: count leads with leadDate in range ("Visit")
      if (r.lead_date && (!startDate || !endDate || (r.lead_date >= startDate && r.lead_date <= endDate))) {
        m.estShowUp++;
      }
    } else if (r.appointment_date && (!startDate || !endDate || (r.appointment_date >= startDate && r.appointment_date <= endDate))) {
      // Appointment: count leads with appointmentDate in range (same as countEstShowUp)
      m.estShowUp++;
    }

    // Show up + orders: filter by leadDate OR purchaseDate in range
    const leadInRange = r.lead_date && (!startDate || !endDate || (r.lead_date >= startDate && r.lead_date <= endDate));
    const hasOrderInRange = r.purchase_date && (!startDate || !endDate || (r.purchase_date >= startDate && r.purchase_date <= endDate));

    if (!leadInRange && !hasOrderInRange) continue;

    if (leadInRange && r.showed_up) m.showUps++;
    if (hasOrderInRange) {
      m.orders++;
      m.sales += r.sales;
    }
  }

  return Array.from(map.entries())
    .filter(([, m]) => m.estShowUp > 0 || m.orders > 0 || m.showUps > 0)
    .map(([name, m]) => ({
      name,
      appointment: m.estShowUp,
      showUp: m.showUps,
      showUpRate: m.estShowUp > 0 ? (m.showUps / m.estShowUp) * 100 : 0,
      orders: m.orders,
      convRate: isWalkinFunnel ? (m.estShowUp > 0 ? (m.orders / m.estShowUp) * 100 : 0) : (m.showUps > 0 ? (m.orders / m.showUps) * 100 : 0),
      sales: m.sales,
      aov: m.orders > 0 ? m.sales / m.orders : 0,
    })).sort((a, b) => b.orders - a.orders);
}

// ── KPI Indicator parsing ──────────────────────────────────────

function parseKPIRows(rows: string[][], brandName?: string): KPIConfig {
  const kpi: KPIConfig = {
    sales: 0, orders: 0, aov: 0, cpl: 0,
    respond_rate: 0, appt_rate: 0, showup_rate: 0, conv_rate: 0,
    ad_spend: 0, daily_ad: 0, roas: 0, cpa_pct: 0,
    target_contact: 0, target_appt: 0, target_showup: 0,
  };

  // For multi-brand sheets, find the column offset for this brand
  // Section headers can be on any of the first few rows (e.g., row 0 or row 2)
  // Format: "Carress - KPI Stimulator (Targeted CPL)" at col 3/10/17
  let colOffset = 3; // default: col 3 (single brand)
  if (brandName) {
    for (let ri = 0; ri < Math.min(5, rows.length); ri++) {
      for (let ci = 0; ci < (rows[ri]?.length || 0); ci++) {
        const h = (rows[ri][ci] || "").toLowerCase();
        if (h.includes(brandName.toLowerCase()) && (h.includes("kpi") || h.includes("stimulator"))) {
          colOffset = ci;
          break;
        }
      }
      if (colOffset !== 3) break;
    }
  }

  for (const cols of rows) {
    const label = (cols[colOffset] || "").toLowerCase().trim();
    const val4 = cols[colOffset + 1] || "";
    const val6 = cols[colOffset + 3] || "";
    const val8 = cols[colOffset + 5] || "";

    if (label.includes("targeted sales") && !label.includes("total")) {
      kpi.sales = parseRM(val4);
      if ((cols[colOffset + 2] || "").toLowerCase().includes("aov")) kpi.aov = parseRM(val6);
      if ((cols[colOffset + 4] || "").toLowerCase().includes("order")) kpi.orders = parseInt2(val8);
    } else if (label.includes("targeted cpa")) {
      kpi.cpa_pct = parsePercent(val4);
    } else if (label.includes("targeted conversion rate")) {
      kpi.conv_rate = parsePercent(val4);
    } else if (label.includes("targeted show up rate")) {
      kpi.showup_rate = parsePercent(val4);
      if ((cols[colOffset + 4] || "").toLowerCase().includes("show up")) kpi.target_showup = parseInt2(val8);
    } else if (label.includes("targeted appointment rate")) {
      kpi.appt_rate = parsePercent(val4);
      if ((cols[colOffset + 4] || "").toLowerCase().includes("appointment")) kpi.target_appt = parseInt2(val8);
    } else if (label.includes("targeted respond rate") || label.includes("targeted visit rate")) {
      kpi.respond_rate = parsePercent(val4);
      const col4Label = (cols[colOffset + 4] || "").toLowerCase();
      if (col4Label.includes("contact") || col4Label.includes("visit")) kpi.target_contact = parseInt2(val8);
    } else if (label.includes("cpl")) {
      kpi.cpl = parseRM(val4);
    } else if (label.includes("targeted") && label.includes("ad spend") && !label.includes("daily")) {
      // First match = monthly ad spend, second = daily (fallback)
      if (kpi.ad_spend === 0) {
        kpi.ad_spend = parseRM(val4);
      } else {
        kpi.daily_ad = parseRM(val4);
      }
    } else if (label.includes("roas") && !label.includes("total")) {
      kpi.roas = parseFloat(val4.replace(/[^\d.\-]/g, "")) || 0;
    }
  }

  // "Current/Actual Daily Ad Spend (Included 8% SST)" lives in a separate vertical table
  // at the bottom of the sheet: header row has the label, data row below has brand + value
  // Key: match on "daily ad spend" + "included" (SST), as some sheets say "Current" others "Actual"
  let foundDailyHeader = false;
  for (let ri = 0; ri < rows.length && !foundDailyHeader; ri++) {
    const row = rows[ri];
    for (let ci = 0; ci < (row?.length || 0); ci++) {
      const cell = (row[ci] || "").toLowerCase();
      if (cell.includes("daily ad spend") && cell.includes("included")) {
        foundDailyHeader = true;
        // Found the header — scan subsequent rows for matching brand or first data row
        for (let di = ri + 1; di < Math.min(ri + 10, rows.length); di++) {
          const dataRow = rows[di];
          if (!dataRow || dataRow.every((c) => !c || c.trim() === "")) continue;
          const rowBrand = (dataRow[0] || "").toLowerCase().replace(/\s+/g, " ").trim();
          if (brandName) {
            if (rowBrand.includes(brandName.toLowerCase())) {
              kpi.daily_ad = parseRM(dataRow[ci]);
              break;
            }
          } else {
            // No brand specified — use first data row
            kpi.daily_ad = parseRM(dataRow[ci]);
            break;
          }
        }
        break;
      }
    }
  }

  return kpi;
}

// ── Derived KPI values (blue cells) ──────────────────────────

export interface DerivedKPI {
  orders: number;
  cp_acquisition: number;
  cp_showup: number;
  target_showup: number;
  cp_visit: number;
  target_visit: number;
  cpl: number;
  fb_leads: number;
  monthly_ad_incl: number;
  monthly_ad_excl: number;
  daily_ad_targeted_incl: number;
  daily_ad_targeted_excl: number;
  cpa_pct: number;
  roi: number;
  daily_ad_actual_incl: number;
  daily_ad_current_excl: number;  // The editable "Current Daily Ad Spend (Excluded 8% SST)"
  marketing_cost: number;         // "Marketing Service Cost" from sheet (for ROI calc)
}

function parseDerivedKPIRows(rows: string[][], brandName?: string): DerivedKPI {
  const d: DerivedKPI = {
    orders: 0, cp_acquisition: 0, cp_showup: 0, target_showup: 0,
    cp_visit: 0, target_visit: 0, cpl: 0, fb_leads: 0,
    monthly_ad_incl: 0, monthly_ad_excl: 0,
    daily_ad_targeted_incl: 0, daily_ad_targeted_excl: 0,
    cpa_pct: 0, roi: 0, daily_ad_actual_incl: 0, daily_ad_current_excl: 0, marketing_cost: 0,
  };

  // Determine column offset (same logic as parseKPIRows)
  let colOffset = 3;
  if (brandName) {
    for (let ri = 0; ri < Math.min(5, rows.length); ri++) {
      for (let ci = 0; ci < (rows[ri]?.length || 0); ci++) {
        const h = (rows[ri][ci] || "").toLowerCase();
        if (h.includes(brandName.toLowerCase()) && (h.includes("kpi") || h.includes("stimulator"))) {
          colOffset = ci;
          break;
        }
      }
      if (colOffset !== 3) break;
    }
  }

  // Marketing Service Cost: typically in first few rows, col 0 label + col 1 value
  for (let ri = 0; ri < Math.min(10, rows.length); ri++) {
    const label0 = (rows[ri]?.[0] || "").toLowerCase();
    if (label0.includes("marketing") && label0.includes("cost")) {
      d.marketing_cost = parseRM(rows[ri]?.[1] || "");
      break;
    }
  }

  for (const cols of rows) {
    const label = (cols[colOffset] || "").toLowerCase().trim();
    const label4 = (cols[colOffset + 4] || "").toLowerCase().trim();

    if (label.includes("targeted sales") && !label.includes("total")) {
      // Orders at colOffset+5 (col 8 for default offset 3)
      d.orders = parseInt2(cols[colOffset + 5] || "");
    } else if (label.includes("targeted cpa")) {
      // CP.Acquisition at colOffset+3
      d.cp_acquisition = parseRM(cols[colOffset + 3] || "");
    } else if (label.includes("targeted conversion rate")) {
      // No derived values on this row
    } else if (label.includes("targeted show up rate")) {
      d.cp_showup = parseRM(cols[colOffset + 3] || "");
      d.target_showup = parseInt2(cols[colOffset + 5] || "");
    } else if (label.includes("targeted visit rate") || label.includes("targeted respond rate")) {
      d.cp_visit = parseRM(cols[colOffset + 3] || "");
      d.target_visit = parseInt2(cols[colOffset + 5] || "");
    } else if (label.includes("cpl")) {
      d.cpl = parseRM(cols[colOffset + 1] || "");
      d.fb_leads = parseInt2(cols[colOffset + 3] || "");
    } else if (label.includes("targeted") && label.includes("ad spend") && !label.includes("daily")) {
      if (d.monthly_ad_incl === 0) {
        d.monthly_ad_incl = parseRM(cols[colOffset + 1] || "");
        d.monthly_ad_excl = parseRM(cols[colOffset + 3] || "");
      } else {
        d.daily_ad_targeted_incl = parseRM(cols[colOffset + 1] || "");
        d.daily_ad_targeted_excl = parseRM(cols[colOffset + 3] || "");
      }
    } else if (label.includes("roas") && !label.includes("total")) {
      d.roi = parseFloat((cols[colOffset + 3] || "").replace(/[^\d.\-]/g, "")) || 0;
    }
  }

  // CPA% row: row after ROAS (check for standalone percentage value)
  for (let ri = 0; ri < rows.length; ri++) {
    const cols = rows[ri];
    const label = (cols[colOffset] || "").toLowerCase().trim();
    if (label.includes("roas") && !label.includes("total")) {
      // Next row has CPA% at colOffset+1
      const nextRow = rows[ri + 1];
      if (nextRow) {
        d.cpa_pct = parsePercent(nextRow[colOffset + 1] || "");
      }
      break;
    }
  }

  // Daily Ad Spend table at the bottom — read both excluded (col 1) and included (col 2)
  // Headers: [col 1] "Current Daily Ad Spend (Excluded 8% SST)" | [col 2] "Actual Daily Ad Spend (Included 8% SST)"
  for (let ri = 0; ri < rows.length; ri++) {
    const row = rows[ri];
    for (let ci = 0; ci < (row?.length || 0); ci++) {
      const cell = (row[ci] || "").toLowerCase();
      if (cell.includes("daily ad spend") && cell.includes("excluded")) {
        // Found "excluded" header — "included" header is at ci+1
        for (let di = ri + 1; di < Math.min(ri + 10, rows.length); di++) {
          const dataRow = rows[di];
          if (!dataRow || dataRow.every((c) => !c || c.trim() === "")) continue;
          const rowBrand = (dataRow[0] || "").toLowerCase().replace(/\s+/g, " ").trim();
          if (brandName) {
            if (rowBrand.includes(brandName.toLowerCase())) {
              d.daily_ad_current_excl = parseRM(dataRow[ci]);
              d.daily_ad_actual_incl = parseRM(dataRow[ci + 1] || "");
              return d;
            }
          } else {
            d.daily_ad_current_excl = parseRM(dataRow[ci]);
            d.daily_ad_actual_incl = parseRM(dataRow[ci + 1] || "");
            return d;
          }
        }
        break;
      }
    }
  }

  return d;
}

export async function fetchDerivedKPI(sheetId: string, brandName?: string): Promise<DerivedKPI | null> {
  const tabName = await findKPITab(sheetId);
  if (!tabName) return null;
  const rows = await fetchSheetData(sheetId, tabName);
  return parseDerivedKPIRows(rows, brandName);
}

// ── KPI Cell Address Discovery (for write-back) ─────────────

export interface KPIMirrorEntry {
  brand: string;
  kpi: KPIConfig;
  derived: DerivedKPI;
  position: number;
}

/** Parse the whole KPI tab into per-brand mirror entries (pure — the sync
 *  engine's KPI step and /api/kpi's write-through refresh both feed on this).
 *  Brand sections are discovered exactly like detectBrandsOrdered ("Brand -
 *  KPI Stimulator (…)" headers, left-to-right); a tab without section headers
 *  is a single-brand sheet stored under brand "". */
export function extractKPIMirror(rows: string[][]): KPIMirrorEntry[] {
  const ordered: string[] = [];
  for (let ri = 0; ri < Math.min(5, rows.length); ri++) {
    for (let ci = 0; ci < (rows[ri]?.length || 0); ci++) {
      const h = (rows[ri][ci] || "").trim();
      if ((h.toLowerCase().includes("kpi") || h.toLowerCase().includes("stimulator")) && h.includes(" - ")) {
        const brand = h.split(" - ")[0].trim();
        if (brand && !ordered.includes(brand)) ordered.push(brand);
      }
    }
  }
  if (ordered.length === 0) {
    return [{ brand: "", kpi: parseKPIRows(rows), derived: parseDerivedKPIRows(rows), position: 0 }];
  }
  return ordered.map((brand, position) => ({
    brand,
    position,
    kpi: parseKPIRows(rows, brand),
    derived: parseDerivedKPIRows(rows, brand),
  }));
}

export function colToLetter(col: number): string {
  let s = "";
  let c = col;
  while (c >= 0) {
    s = String.fromCharCode((c % 26) + 65) + s;
    c = Math.floor(c / 26) - 1;
  }
  return s;
}

function cellRef(row: number, col: number): string {
  return `${colToLetter(col)}${row + 1}`;
}

export interface KPICellMap {
  tabName: string;
  cells: Partial<Record<
    "sales" | "aov" | "cpa_pct" | "conv_rate" | "showup_rate" | "appt_rate" | "respond_rate" | "daily_ad",
    string
  >>;
}

export async function findKPICellAddresses(
  sheetId: string,
  brandName?: string,
): Promise<KPICellMap | null> {
  const tabName = await findKPITab(sheetId);
  if (!tabName) return null;
  const rows = await fetchSheetData(sheetId, tabName);

  const cells: KPICellMap["cells"] = {};

  // Determine column offset (same logic as parseKPIRows)
  let colOffset = 3;
  if (brandName) {
    for (let ri = 0; ri < Math.min(5, rows.length); ri++) {
      for (let ci = 0; ci < (rows[ri]?.length || 0); ci++) {
        const h = (rows[ri][ci] || "").toLowerCase();
        if (h.includes(brandName.toLowerCase()) && (h.includes("kpi") || h.includes("stimulator"))) {
          colOffset = ci;
          break;
        }
      }
      if (colOffset !== 3) break;
    }
  }

  // Scan rows for label matches — record cell addresses instead of values
  for (let ri = 0; ri < rows.length; ri++) {
    const cols = rows[ri];
    const label = (cols[colOffset] || "").toLowerCase().trim();

    if (label.includes("targeted sales") && !label.includes("total")) {
      cells.sales = cellRef(ri, colOffset + 1);
      if ((cols[colOffset + 2] || "").toLowerCase().includes("aov")) {
        cells.aov = cellRef(ri, colOffset + 3);
      }
    } else if (label.includes("targeted cpa")) {
      cells.cpa_pct = cellRef(ri, colOffset + 1);
    } else if (label.includes("targeted conversion rate")) {
      cells.conv_rate = cellRef(ri, colOffset + 1);
    } else if (label.includes("targeted show up rate")) {
      cells.showup_rate = cellRef(ri, colOffset + 1);
    } else if (label.includes("targeted appointment rate")) {
      cells.appt_rate = cellRef(ri, colOffset + 1);
    } else if (label.includes("targeted respond rate") || label.includes("targeted visit rate")) {
      cells.respond_rate = cellRef(ri, colOffset + 1);
    }
  }

  // Find Daily Ad Spend cell in the separate bottom table
  let foundDailyHeader = false;
  for (let ri = 0; ri < rows.length && !foundDailyHeader; ri++) {
    const row = rows[ri];
    for (let ci = 0; ci < (row?.length || 0); ci++) {
      const cell = (row[ci] || "").toLowerCase();
      if (cell.includes("daily ad spend") && cell.includes("excluded")) {
        foundDailyHeader = true;
        for (let di = ri + 1; di < Math.min(ri + 10, rows.length); di++) {
          const dataRow = rows[di];
          if (!dataRow || dataRow.every((c) => !c || c.trim() === "")) continue;
          const rowBrand = (dataRow[0] || "").toLowerCase().replace(/\s+/g, " ").trim();
          if (brandName) {
            if (rowBrand.includes(brandName.toLowerCase())) {
              cells.daily_ad = cellRef(di, ci);
              break;
            }
          } else {
            cells.daily_ad = cellRef(di, ci);
            break;
          }
        }
        break;
      }
    }
  }

  // Fallback: if "excluded" not found, try "included" header (some sheets differ)
  if (!cells.daily_ad) {
    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri];
      for (let ci = 0; ci < (row?.length || 0); ci++) {
        const cell = (row[ci] || "").toLowerCase();
        if (cell.includes("daily ad spend") && cell.includes("included")) {
          for (let di = ri + 1; di < Math.min(ri + 10, rows.length); di++) {
            const dataRow = rows[di];
            if (!dataRow || dataRow.every((c) => !c || c.trim() === "")) continue;
            const rowBrand = (dataRow[0] || "").toLowerCase().replace(/\s+/g, " ").trim();
            if (brandName) {
              if (rowBrand.includes(brandName.toLowerCase())) {
                cells.daily_ad = cellRef(di, ci);
                break;
              }
            } else {
              cells.daily_ad = cellRef(di, ci);
              break;
            }
          }
          break;
        }
      }
      if (cells.daily_ad) break;
    }
  }

  return { tabName, cells };
}

// ── KPI Write-back ───────────────────────────────────────────

export async function writeKPIValues(
  sheetId: string,
  values: Partial<Record<string, number>>,
  brandName?: string,
): Promise<void> {
  const { getSheetsClient } = await import("./google-auth");
  const cellMap = await findKPICellAddresses(sheetId, brandName);
  if (!cellMap) throw new Error("KPI Indicator tab not found");

  const data: { range: string; values: (string | number)[][] }[] = [];

  for (const [key, val] of Object.entries(values)) {
    const cellAddr = cellMap.cells[key as keyof KPICellMap["cells"]];
    if (!cellAddr || val == null) continue;

    // Write raw numbers — cell formatting in Google Sheet handles display (RM, %)
    // Percentage cells store decimals (60% = 0.6), so divide by 100
    const isPercent = key.includes("rate") || key === "cpa_pct";
    const rawVal = isPercent ? val / 100 : val;

    data.push({
      range: `'${cellMap.tabName}'!${cellAddr}`,
      values: [[rawVal]],
    });
  }

  if (data.length === 0) return;

  const sheets = getSheetsClient();
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: sheetId,
    requestBody: {
      valueInputOption: "USER_ENTERED",
      data,
    },
  });
}

// ── Public API ─────────────────────────────────────────────────

/**
 * Whether the Performance Tracker actually has a column for each
 * appointment-stage metric. Untracked (column missing) must render as
 * "not tracked" in the UI, never as 0 — a sheet without an Est.Show Up
 * column is not reporting zero estimated show-ups.
 */
export interface TrackedMetrics {
  appointment: boolean;
  est_showup: boolean;
  showup: boolean;
}

export function deriveTracked(colMap: PerfColumnMap): TrackedMetrics {
  return {
    appointment: colMap.appointment !== null,
    est_showup: colMap.estShowup !== null,
    showup: colMap.showup !== null,
  };
}

/**
 * Multi-brand Overall merges with OR: "not tracked" promises NO brand has the
 * column. If only some brands track a metric the Overall total is partial —
 * the diagnostics page surfaces that per-brand; the dashboard still shows the
 * number rather than mislabeling real data as untracked.
 */
export function mergeTracked(a: TrackedMetrics, b: TrackedMetrics): TrackedMetrics {
  return {
    appointment: a.appointment || b.appointment,
    est_showup: a.est_showup || b.est_showup,
    showup: a.showup || b.showup,
  };
}

export interface PerfResult {
  data: DailyMetric[];
  funnelType: "appointment" | "walkin";
  tracked: TrackedMetrics;
}

export async function fetchPerformanceData(sheetId: string, brandName?: string): Promise<PerfResult> {
  // If no brand specified, check if there are multiple brand tabs → merge all
  if (!brandName) {
    const tabs = await listSheetTabs(sheetId);
    const perfTabs = tabs.filter(t =>
      t.name.toLowerCase().includes("performance tracker") &&
      !t.name.toLowerCase().includes("filter") &&
      t.name.includes("@")
    );
    if (perfTabs.length > 1) {
      // Multi-brand Overall: merge all performance tabs
      let allData: DailyMetric[] = [];
      let funnelType: "appointment" | "walkin" = "appointment";
      let tracked: TrackedMetrics = { appointment: false, est_showup: false, showup: false };
      for (const tab of perfTabs) {
        const rows = await fetchSheetData(sheetId, tab.name);
        const colMap = detectPerfColumns(rows);
        funnelType = detectFunnelTypeFromColumns(colMap);
        tracked = mergeTracked(tracked, deriveTracked(colMap));
        allData = allData.concat(parsePerformanceRows(rows));
      }
      // Merge by date: sum metrics for the same date across brands
      const byDate = new Map<string, DailyMetric>();
      for (const row of allData) {
        // formatDateParam (local getters), NOT toISOString: row.date is a
        // local-midnight Date, so toISOString shifts the key back a day on any
        // machine east of UTC (latent on Vercel/UTC, live on MYT local dev and
        // the reconciliation script).
        const key = formatDateParam(row.date);
        if (byDate.has(key)) {
          const existing = byDate.get(key)!;
          existing.ad_spend += row.ad_spend;
          existing.lead_funnel_spend += row.lead_funnel_spend;
          existing.branding_spend += row.branding_spend;
          existing.inquiry += row.inquiry;
          existing.contact += row.contact;
          existing.appointment += row.appointment;
          existing.est_showup += row.est_showup;
          existing.showup += row.showup;
          existing.orders += row.orders;
          existing.sales += row.sales;
        } else {
          byDate.set(key, { ...row });
        }
      }
      return { data: Array.from(byDate.values()).sort((a, b) => a.date.getTime() - b.date.getTime()), funnelType, tracked };
    }
  }

  const tabName = await findPerformanceTab(sheetId, brandName);
  if (!tabName) throw new Error("No Performance Tracker tab found");
  const rows = await fetchSheetData(sheetId, tabName);
  const colMap = detectPerfColumns(rows);
  return {
    data: parsePerformanceRows(rows),
    funnelType: detectFunnelTypeFromColumns(colMap),
    tracked: deriveTracked(colMap),
  };
}

export interface ChannelPerf extends PerfResult {
  channel: string;
}

/** Daily metrics of every "Channel Tracker@…" tab; [] when the sheet has none. */
export async function fetchChannelPerformance(sheetId: string): Promise<ChannelPerf[]> {
  const channels = pickChannelTabs(await listSheetTabs(sheetId));
  return Promise.all(channels.map(async ({ channel, tab }) => {
    const rows = await fetchSheetData(sheetId, tab);
    const colMap = detectPerfColumns(rows);
    return {
      channel,
      data: parsePerformanceRows(rows),
      funnelType: detectFunnelTypeFromColumns(colMap),
      tracked: deriveTracked(colMap),
    };
  }));
}

export async function fetchLeadData(sheetId: string, brandName?: string): Promise<Lead[]> {
  const tabName = await findLeadSalesTab(sheetId);
  if (!tabName) throw new Error("No Lead & Sales Tracker tab found");
  const rows = await fetchSheetData(sheetId, tabName);
  const leads = parseLeadRows(rows);

  // Filter by brand if brand column exists and brandName is provided
  if (brandName && rows.length > 0) {
    const header = rows[0].map((h) => (h || "").toLowerCase());
    const brandCol = header.findIndex((h) => h.includes("brand"));
    if (brandCol >= 0) {
      // Re-parse with brand filter
      const filtered: Lead[] = [];
      const colMap = detectLeadColumns(rows[0]);
      for (let i = 1; i < rows.length; i++) {
        const cols = rows[i];
        if ((cols[brandCol] || "").toLowerCase().trim() !== brandName.toLowerCase()) continue;
        if (!cols || cols.length < 5) continue;
        filtered.push({
          appointment_date: colMap.appointmentDate !== null ? parseDate(cols[colMap.appointmentDate]) : null,
          showed_up: colMap.showedUp !== null ? ["yes", "true"].includes((cols[colMap.showedUp] || "").toLowerCase()) : false,
          sales: colMap.sales !== null ? parseRM(cols[colMap.sales]) : 0,
          purchase_date: colMap.purchaseDate !== null ? parseDate(cols[colMap.purchaseDate]) : null,
        });
      }
      return filtered;
    }
  }

  return leads;
}

export interface BrandSalesBreakdown {
  brand: string;
  orders: number;
  sales: number;
}

const EMPTY_PERSON_DATA: PersonData = { appointmentPersons: [], salesPersons: [], brandBreakdowns: {}, availableSources: [] };

export async function fetchPersonData(sheetId: string, startDate?: Date, endDate?: Date, brandName?: string, sources?: string[]): Promise<PersonData> {
  const tabName = await findLeadSalesTab(sheetId);
  if (!tabName) return EMPTY_PERSON_DATA;
  const rows = await fetchSheetData(sheetId, tabName);
  return buildPersonData(rows, startDate, endDate, brandName, sources);
}

/** Pure assembly over raw lead-tab rows — exported for tests. Thin front-end:
 *  maps sheet rows onto the shared row model, then delegates every aggregation
 *  decision to buildPersonDataFromRows (the single implementation). */
export function buildPersonData(rows: string[][], startDate?: Date, endDate?: Date, brandName?: string, sources?: string[]): PersonData {
  if (rows.length < 2) return EMPTY_PERSON_DATA;

  const colMap = detectLeadColumns(rows[0]);
  const model: SyncLeadRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = toSyncLeadRow(rows[i], colMap);
    if (r) model.push(r);
  }

  return buildPersonDataFromRows(model, {
    isWalkinFunnel: colMap.appointmentDate === null,
    startDate, endDate, brandName,
    // A sheet without a Source column never source-filters (legacy behavior).
    sources: colMap.source !== null ? sources : undefined,
  });
}

/** Person aggregation over the shared row model — the SINGLE implementation
 *  behind both the live-sheet path (buildPersonData) and the DB mirror path
 *  (lead_rows records map 1:1 onto SyncLeadRow). */
export function buildPersonDataFromRows(allRows: SyncLeadRow[], opts: {
  isWalkinFunnel: boolean;
  startDate?: Date;
  endDate?: Date;
  brandName?: string;
  sources?: string[];
}): PersonData {
  const { isWalkinFunnel, startDate, endDate, brandName, sources } = opts;

  // Brand filter first (matches the sheet path's row pre-filter)
  let filtered = brandName
    ? allRows.filter((r) => r.brand.toLowerCase() === brandName.toLowerCase())
    : allRows;

  // Enumerate sources BEFORE source filtering so the filter UI always shows
  // every option; count by frequency so the common ones (FB/IG/…) come first.
  const freq = new Map<string, { label: string; n: number }>();
  for (const r of filtered) {
    if (!r.source) continue;
    const key = r.source.toLowerCase();
    const e = freq.get(key);
    if (e) e.n++;
    else freq.set(key, { label: r.source, n: 1 });
  }
  const availableSources = [...freq.values()].sort((a, b) => b.n - a.n).map((e) => e.label);

  // Source filter: keep rows whose Source matches any selected value
  // (case-insensitive). Rows with an empty Source are unattributed → excluded.
  if (sources && sources.length > 0) {
    const wanted = new Set(sources.map((s) => s.toLowerCase().trim()));
    filtered = filtered.filter((r) => wanted.has(r.source.toLowerCase().trim()));
  }

  const appointmentPersons = aggregateApptPersonsFromRows(filtered, startDate, endDate);
  const salesPersons = aggregateSalesPersonsFromRows(filtered, isWalkinFunnel, startDate, endDate);

  // Brand breakdown per Sales Person — deliberately over ALL rows (no brand or
  // source filter): the breakdown exists to show the cross-brand split.
  const brandBreakdowns: Record<string, BrandSalesBreakdown[]> = {};
  for (const r of allRows) {
    if (!r.sales_person || !r.brand) continue;

    // Date filter
    if (startDate && endDate) {
      const inRange = (r.lead_date && r.lead_date >= startDate && r.lead_date <= endDate) ||
        (r.purchase_date && r.purchase_date >= startDate && r.purchase_date <= endDate);
      if (!inRange) continue;
    }

    if (!brandBreakdowns[r.sales_person]) brandBreakdowns[r.sales_person] = [];
    let entry = brandBreakdowns[r.sales_person].find((b) => b.brand === r.brand);
    if (!entry) { entry = { brand: r.brand, orders: 0, sales: 0 }; brandBreakdowns[r.sales_person].push(entry); }

    if (r.purchase_marked) {
      entry.orders++;
      entry.sales += r.sales;
    }
  }

  return { appointmentPersons, salesPersons, brandBreakdowns, availableSources };
}

export async function fetchKPIData(sheetId: string, brandName?: string): Promise<KPIConfig | null> {
  const tabName = await findKPITab(sheetId);
  if (!tabName) return null;
  const rows = await fetchSheetData(sheetId, tabName);
  return parseKPIRows(rows, brandName);
}

/** Sum/average policy for merging per-brand KPI targets — the SINGLE
 *  implementation shared by the live path (fetchOverallKPI) and the mirror
 *  path (lib/data-source.ts getOverallKPI). */
export function combineKPI(valid: KPIConfig[]): KPIConfig {
  if (valid.length === 0) return { sales: 0, orders: 0, aov: 0, cpl: 0, respond_rate: 0, appt_rate: 0, showup_rate: 0, conv_rate: 0, ad_spend: 0, daily_ad: 0, roas: 0, cpa_pct: 0, target_contact: 0, target_appt: 0, target_showup: 0 };

  const sum = (fn: (k: KPIConfig) => number) => valid.reduce((a, k) => a + fn(k), 0);
  const avg = (fn: (k: KPIConfig) => number) => sum(fn) / valid.length;

  return {
    sales: sum((k) => k.sales),
    orders: sum((k) => k.orders),
    aov: avg((k) => k.aov),
    cpl: avg((k) => k.cpl),
    respond_rate: avg((k) => k.respond_rate),
    appt_rate: avg((k) => k.appt_rate),
    showup_rate: avg((k) => k.showup_rate),
    conv_rate: avg((k) => k.conv_rate),
    ad_spend: sum((k) => k.ad_spend),
    daily_ad: sum((k) => k.daily_ad),
    roas: avg((k) => k.roas),
    cpa_pct: avg((k) => k.cpa_pct),
    target_contact: sum((k) => k.target_contact),
    target_appt: sum((k) => k.target_appt),
    target_showup: sum((k) => k.target_showup),
  };
}

export async function fetchOverallKPI(sheetId: string, brands: string[]): Promise<KPIConfig> {
  const kpis = await Promise.all(brands.map((b) => fetchKPIData(sheetId, b)));
  return combineKPI(kpis.filter((k): k is KPIConfig => k !== null));
}

export async function detectBrandsOrdered(sheetId: string): Promise<string[]> {
  // Try KPI Indicator tab for brand order (section headers appear left-to-right)
  const kpiTab = await findKPITab(sheetId);
  if (kpiTab) {
    const rows = await fetchSheetData(sheetId, kpiTab);
    const ordered: string[] = [];
    for (let ri = 0; ri < Math.min(5, rows.length); ri++) {
      for (let ci = 0; ci < (rows[ri]?.length || 0); ci++) {
        const h = (rows[ri][ci] || "").trim();
        if ((h.toLowerCase().includes("kpi") || h.toLowerCase().includes("stimulator")) && h.includes(" - ")) {
          const brandName = h.split(" - ")[0].trim();
          if (brandName && !ordered.includes(brandName)) ordered.push(brandName);
        }
      }
    }
    if (ordered.length > 0) return ordered;
  }
  return detectBrands(sheetId);
}

export async function detectBrands(sheetId: string): Promise<string[]> {
  const tabs = await listSheetTabs(sheetId);
  return tabs
    .filter((t) => t.name.toLowerCase().includes("performance tracker") && !t.name.toLowerCase().includes("filter"))
    .map((t) => { const m = t.name.match(/@(.+)$/); return m ? m[1] : null; })
    .filter((b): b is string => b !== null);
}

export function countEstShowUp(leads: Lead[], start: Date, end: Date): number {
  return leads.filter((l) =>
    l.appointment_date && l.appointment_date >= start && l.appointment_date <= end
  ).length;
}

/** countEstShowUp over the shared row model (DB mirror path). */
export function countEstShowUpFromRows(rows: SyncLeadRow[], start: Date, end: Date): number {
  return rows.filter((r) =>
    r.appointment_date && r.appointment_date >= start && r.appointment_date <= end
  ).length;
}

// ── Brand Performance (Order Items tab) ────────────────────────
// Only the 2990's sheet has an "Order Items" tab: one row per SKU sold, so a
// single order can split across products/brands. Joined back to the main
// Lead & Sales Tracker by Order No. for purchase-date filtering.

export interface BrandPerformanceSlice {
  name: string;
  qty: number;
  sales: number;
}

export interface BrandPerformanceData {
  byBrand: BrandPerformanceSlice[];
  byProduct: BrandPerformanceSlice[];
  totalQty: number;
  totalSales: number;
}

interface OrderItemColumnMap {
  orderNo: number;
  brand: number;
  product: number;
  qty: number;
  sales: number;
}

function detectOrderItemColumns(header: string[]): OrderItemColumnMap {
  const h = header.map((v) => (v || "").toLowerCase().replace(/\n/g, " "));
  const find = (keywords: string[], fallback: number) => {
    const idx = h.findIndex((v) => keywords.some((kw) => v.includes(kw)));
    return idx >= 0 ? idx : fallback;
  };
  return {
    orderNo: find(["order"], 0),         // A
    brand: find(["brand"], 1),           // B
    product: find(["product"], 2),       // C
    qty: find(["qty", "quantity"], 4),   // E
    sales: find(["sales", "amount"], 5), // F
  };
}

/** Pure aggregator: group Order Items rows by brand and by product, summing qty + sales */
export function aggregateOrderItems(rows: string[][]): BrandPerformanceData {
  if (rows.length < 2) return { byBrand: [], byProduct: [], totalQty: 0, totalSales: 0 };
  const col = detectOrderItemColumns(rows[0]);
  const brandMap = new Map<string, { qty: number; sales: number }>();
  const productMap = new Map<string, { qty: number; sales: number }>();
  let totalQty = 0;
  let totalSales = 0;

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    if (!cols) continue;
    const brand = (cols[col.brand] || "").trim();
    const product = (cols[col.product] || "").trim();
    const qty = parseInt2(cols[col.qty]);
    const sales = parseRM(cols[col.sales]);
    if (!brand && !product) continue;       // skip blank rows
    if (qty === 0 && sales === 0) continue;  // skip rows with no quantity/value

    if (brand) {
      const b = brandMap.get(brand) || { qty: 0, sales: 0 };
      b.qty += qty; b.sales += sales; brandMap.set(brand, b);
    }
    if (product) {
      const p = productMap.get(product) || { qty: 0, sales: 0 };
      p.qty += qty; p.sales += sales; productMap.set(product, p);
    }
    totalQty += qty;
    totalSales += sales;
  }

  const toSlices = (m: Map<string, { qty: number; sales: number }>): BrandPerformanceSlice[] =>
    Array.from(m.entries())
      .map(([name, v]) => ({ name, qty: v.qty, sales: v.sales }))
      .sort((a, b) => b.sales - a.sales);

  return { byBrand: toSlices(brandMap), byProduct: toSlices(productMap), totalQty, totalSales };
}

/** Build Order No. → Purchase Date map from the main Lead & Sales Tracker rows */
export function buildOrderDateMap(rows: string[][]): Map<string, Date | null> {
  const map = new Map<string, Date | null>();
  if (rows.length < 2) return map;
  const header = rows[0].map((v) => (v || "").toLowerCase().replace(/\n/g, " "));
  // Order No. column: header has "order" + (no/number/#); fallback to col P (15)
  let orderCol = header.findIndex(
    (v) => v.includes("order") && (v.includes("no") || v.includes("number") || v.includes("#")),
  );
  if (orderCol < 0) orderCol = 15;
  // Purchase Date: reuse lead column detection; fallback to col O (14)
  const colMap = detectLeadColumns(rows[0]);
  const purchaseCol = colMap.purchaseDate !== null ? colMap.purchaseDate : 14;

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    const orderNo = (cols[orderCol] || "").trim();
    if (!orderNo) continue;
    if (!map.has(orderNo)) map.set(orderNo, parseDate(cols[purchaseCol]));
  }
  return map;
}

/** Pure filter: keep only Order Items rows whose order's purchase date is within [start, end] */
export function filterOrderItemsByDate(
  rows: string[][],
  orderDates: Map<string, Date | null>,
  start?: Date,
  end?: Date,
): string[][] {
  if (!start || !end || rows.length < 2) return rows;
  const col = detectOrderItemColumns(rows[0]);
  const filtered: string[][] = [rows[0]];
  for (let i = 1; i < rows.length; i++) {
    const orderNo = (rows[i]?.[col.orderNo] || "").trim();
    const pd = orderDates.get(orderNo);
    if (pd && pd >= start && pd <= end) filtered.push(rows[i]);
  }
  return filtered;
}

async function findOrderItemsTab(sheetId: string): Promise<string | null> {
  return pickTab(await listSheetTabs(sheetId), TAB_RULES.orderItems);
}

/**
 * Fetch + aggregate Brand Performance from the "Order Items" tab.
 * Returns null when the tab is absent (most clients) or on any fetch error —
 * the dashboard simply hides the section instead of erroring.
 */
export async function fetchBrandPerformance(
  sheetId: string,
  startDate?: Date,
  endDate?: Date,
): Promise<BrandPerformanceData | null> {
  try {
    const tabName = await findOrderItemsTab(sheetId);
    if (!tabName) return null;
    const rows = await fetchSheetData(sheetId, tabName);
    if (rows.length < 2) return null;

    let dataRows = rows;
    if (startDate && endDate) {
      const leadTab = await findLeadSalesTab(sheetId);
      if (leadTab) {
        // Only Purchase Date (col O) + Order No. (col P) are needed for the join.
        // The full Lead & Sales Tracker tab can be several MB (over Next's 2MB fetch
        // cache limit → uncacheable + slow); reading just these two columns stays tiny.
        const leadRows = await fetchSheetData(sheetId, `'${leadTab}'!O:P`);
        const orderDates = buildOrderDateMap(leadRows);
        dataRows = filterOrderItemsByDate(rows, orderDates, startDate, endDate);
      }
    }
    return aggregateOrderItems(dataRows);
  } catch {
    return null;
  }
}
