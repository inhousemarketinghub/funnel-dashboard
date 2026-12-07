// ── Dashboard i18n (EN/ZH) ──────────────────────────────────────
// Central translation dictionary. Per-viewer language lives in the
// `dashboard_lang` cookie (read server-side); components receive `lang` as a
// prop and call t(lang, key). Industry/sheet-aligned acronyms (CPL, AOV, CPA%,
// ROAS, KPI) are intentionally left untranslated in both languages.

export type Lang = "en" | "zh";

export const LANG_COOKIE = "dashboard_lang";

export function normalizeLang(v: string | undefined | null): Lang {
  return v === "zh" ? "zh" : "en";
}

type Dict = Record<string, { en: string; zh: string }>;

const D: Dict = {
  // ── Metrics / card labels ──
  totalSales: { en: "Total Sales", zh: "总销售额" },
  totalAdSpend: { en: "Total Ad Spend", zh: "总广告花费" },
  adSpend: { en: "Ad Spend", zh: "广告花费" },
  leadFunnelSpend: { en: "↳ Lead Funnel (CPL basis)", zh: "↳ Lead Funnel(CPL 基准)" },
  cpl: { en: "CPL", zh: "CPL" },
  cpaPct: { en: "CPA%", zh: "CPA%" },
  orders: { en: "Orders", zh: "订单数" },
  aov: { en: "AOV", zh: "AOV" },
  roas: { en: "ROAS", zh: "ROAS" },
  visitRate: { en: "Visit Rate", zh: "到访率" },
  respondRate: { en: "Respond Rate", zh: "回复率" },
  conversionRate: { en: "Conversion Rate", zh: "转化率" },
  convRate: { en: "Conv Rate", zh: "转化率" },
  apptRate: { en: "Appt Rate", zh: "预约率" },
  appointmentRate: { en: "Appointment Rate", zh: "预约率" },
  showUpRate: { en: "Show Up Rate", zh: "出席率" },

  // ── Funnel stages / breakdown counts ──
  inquiry: { en: "Inquiry", zh: "询问数" },
  inquiryPM: { en: "Inquiry (PM)", zh: "询问数 (PM)" },
  contact: { en: "Contact", zh: "联系" },
  contactGiven: { en: "Contact Given", zh: "已联系" },
  visit: { en: "Visit", zh: "到访" },
  appointment: { en: "Appointment", zh: "预约" },
  showUp: { en: "Show Up", zh: "出席" },
  estShowUp: { en: "Est. Show Up", zh: "预估出席" },
  estShowUpShort: { en: "Est.Show Up", zh: "预估出席" },
  sales: { en: "Sales", zh: "销售额" },

  // ── Status pills ──
  excellent: { en: "Excellent", zh: "优秀" },
  warning: { en: "Warning", zh: "警示" },
  poor: { en: "Poor", zh: "偏低" },

  // ── Target / pace sub-labels ──
  monthlyTarget: { en: "Monthly Target", zh: "月目标" },
  paceTarget: { en: "Pace Target", zh: "进度目标" },
  pace: { en: "Pace", zh: "进度" },
  target: { en: "Target", zh: "目标" },
  monthly: { en: "Monthly", zh: "月度" },
  prev: { en: "Prev", zh: "上期" },
  leadFunnelAdSpend: { en: "Lead Funnel Ad Spend", zh: "引流广告花费" },
  brandingAdSpend: { en: "Branding Ad Spend", zh: "品牌广告花费" },
  targetedDailyBudget: { en: "Targeted Daily Budget", zh: "目标日预算" },
  currentDailyBudget: { en: "Current Daily Budget", zh: "当前日预算" },
  avgDaily: { en: "Avg. Daily", zh: "日均花费" },

  // ── Hero group headers ──
  frontendAdPerformance: { en: "FRONTEND — Ad Performance", zh: "前端 — 广告表现" },
  midendLeadPipeline: { en: "MIDEND — Lead Pipeline", zh: "中端 — 线索管道" },
  backendRevenue: { en: "BACKEND — Revenue", zh: "后端 — 营收" },

  // ── Page section headers ──
  performanceOverview: { en: "Performance Overview", zh: "业绩总览" },
  conversion: { en: "Conversion", zh: "转化" },
  leadFunnel: { en: "Lead Funnel", zh: "线索漏斗" },
  analysis: { en: "Analysis", zh: "分析" },
  periodComparison: { en: "Period Comparison", zh: "周期对比" },
  targetsSection: { en: "Targets", zh: "目标" },
  kpiAchievement: { en: "KPI Achievement", zh: "KPI 达成" },
  team: { en: "Team", zh: "团队" },
  personPerformance: { en: "Person Performance", zh: "人员表现" },
  products: { en: "Products", zh: "产品" },
  brandPerformanceTitle: { en: "Brand Performance", zh: "品牌表现" },

  // ── MoM table headers ──
  metric: { en: "Metric", zh: "指标" },
  pop: { en: "PoP", zh: "环比" },
  kpiCol: { en: "KPI", zh: "KPI" },

  // ── Person Performance ──
  appointmentSetter: { en: "Appointment Setter", zh: "预约专员" },
  salesPersonLabel: { en: "Sales Person", zh: "销售人员" },
  all: { en: "All", zh: "全部" },
  personApptDistribution: { en: "Person Appt Distribution", zh: "各人预约分布" },
  personVisit: { en: "Person Visit", zh: "各人到访" },
  personEstShowUp: { en: "Person Est.Show Up", zh: "各人预估出席" },
  personSales: { en: "Person Sales", zh: "各人销售" },
  brandOrders: { en: "Brand Orders", zh: "品牌订单" },
  brandSales: { en: "Brand Sales", zh: "品牌销售" },
  appointmentsUnit: { en: "appointments", zh: "个预约" },
  visitsUnit: { en: "visits", zh: "次到访" },
  estShowUpUnit: { en: "est.show up", zh: "预估出席" },
  ordersUnit: { en: "orders", zh: "个订单" },

  // ── Brand Performance ──
  totalProductsSold: { en: "Total Products Sold", zh: "总售出产品数" },
  brandByQty: { en: "Brand · Qty", zh: "品牌 · 数量" },
  brandBySales: { en: "Brand · Sales", zh: "品牌 · 销售" },
  productByQty: { en: "Product · Qty", zh: "产品 · 数量" },
  productBySales: { en: "Product · Sales", zh: "产品 · 销售" },
  unitsUnit: { en: "units", zh: "件" },
  salesUnit: { en: "sales", zh: "销售" },

  // ── Top nav / layout ──
  projectOverview: { en: "Project Overview", zh: "项目总览" },
  settings: { en: "Settings", zh: "设置" },
  diagnostics: { en: "Data Diagnostics", zh: "数据诊断" },
  switchClient: { en: "Switch client", zh: "切换客户" },
  adsProjection: { en: "Ads Projection", zh: "广告推演" },
  monthlyReport: { en: "Monthly Report", zh: "月度报告" },
  projectCustomization: { en: "Project Customization", zh: "项目定制" },
  navPlanning: { en: "Planning", zh: "规划" },
  navData: { en: "Data", zh: "数据" },
  navAdmin: { en: "Admin", zh: "管理" },
  notTracked: { en: "Not tracked", zh: "未追踪" },
  notTrackedHint: { en: "Column missing in Performance Tracker", zh: "Performance Tracker 缺少该列" },
  source: { en: "Source", zh: "来源" },
  exclSst: { en: "Excl SST", zh: "不含 SST" },
  allSources: { en: "All sources", zh: "全部来源" },
  signOut: { en: "Sign Out", zh: "登出" },
  trends: { en: "Trends", zh: "趋势" },
  theme: { en: "Theme", zh: "主题" },

  // ── Refresh button ──
  refresh: { en: "Refresh", zh: "刷新" },
  refreshing: { en: "Refreshing…", zh: "刷新中…" },
  dataUpdatedAt: { en: "Updated at", zh: "数据更新于" },
  dataAsOf: { en: "Data as of", zh: "数据截至" },
  dataChangedSinceReport: { en: "Data updated since report", zh: "本月数据在报告生成后有更新" },
  changeList: { en: "Change list", zh: "变更清单" },
  notifications: { en: "Notifications", zh: "通知" },
  notifEmpty: { en: "No notifications in the last 14 days", zh: "近 14 天没有通知" },
  notifAllQuiet: { en: "all quiet", zh: "一切正常" },
  notifClientsQuiet: { en: "clients all quiet", zh: "家一切正常" },
  notifSyncFailed: { en: "Sync failed", zh: "同步失败" },
  notifKpiMirror: { en: "KPI mirror issue", zh: "KPI 镜像异常" },
  notifCplSpike: { en: "CPL spiked to", zh: "CPL 飙升至" },
  notifBaseline: { en: "30-day avg", zh: "30 天均值" },
  notifQuarantine: { en: "quarantined rows", zh: "隔离区新增" },
  notifChanges: { en: "data changes", zh: "笔数据改动" },
  sanityShowupEst: { en: "Showed Up exceeds Est.Show Up", zh: "实际出席大于预计出席" },
  sanityOrdersShowup: { en: "Orders exceed Showed Up", zh: "订单数大于实际出席" },
  sanityContactInquiry: { en: "Contact exceeds Inquiry", zh: "联系数大于询盘数" },
  sanitySalesNoOrders: { en: "Sales recorded with 0 orders", zh: "有销售额但订单为 0" },

  // ── Month picker / report ──
  monthlyPerformanceOverview: { en: "Monthly Performance Overview", zh: "月度业绩报告" },
  selectReportMonth: { en: "Select Report Month", zh: "选择报告月份" },
  monthField: { en: "Month", zh: "月份" },
  yearField: { en: "Year", zh: "年份" },
  generate: { en: "Generate", zh: "生成报告" },

  // ── Date range picker ──
  currentPeriodTab: { en: "Current Period", zh: "当前周期" },
  comparePeriodTab: { en: "Compare Period", zh: "对比周期" },
  apply: { en: "Apply", zh: "应用" },
  cancel: { en: "Cancel", zh: "取消" },
  selectDateRange: { en: "Select date range", zh: "选择日期范围" },
  comparePeriodHint: { en: "Select the period to compare against", zh: "选择要对比的周期" },
  vsLabel: { en: "vs.", zh: "对比" },

  // ── Brand selector ──
  overall: { en: "Overall", zh: "全部品牌" },
  // ── Channel split (Channel Tracker@… tabs) ──
  channel: { en: "Channel", zh: "渠道" },
  channels: { en: "Channels", zh: "渠道" },
  allChannels: { en: "Overall", zh: "全部渠道" },
  channelComparison: { en: "Channel Comparison", zh: "渠道对比" },
  channelLeads: { en: "Leads", zh: "Lead 数" },
  costPerContact: { en: "Cost per Contact", zh: "每个联系成本" },
  costPerVisit: { en: "Cost per Visit", zh: "每个到访成本" },
  costPerAppointment: { en: "Cost per Appointment", zh: "每个预约成本" },
  costPerOrder: { en: "Cost per Order", zh: "每张订单成本" },
  channelBetter: { en: "Better of the channels", zh: "表现较好的渠道" },
  channelCompareNote: {
    en: "CPL is not like-for-like across channels: a lead-form lead already includes a phone number, a chat lead does not. Compare cost per contact, per appointment and per order. Ad spend includes 8% SST. ● marks the better channel.",
    zh: "各渠道的 CPL 不能直接比:表单 lead 一进来就有电话,聊天 lead 没有。要比的是每个联系、每个预约、每张订单的成本。广告花费已含 8% SST。● 表示表现较好的渠道。",
  },
  channelTargetsNote: {
    en: "Targets are set for the account as a whole, so a channel view shows actual numbers only.",
    zh: "目标是按整体账户设定的,所以分渠道画面只显示实际数字。",
  },

  // ── Error states ──
  unableToLoadData: { en: "Unable to load data", zh: "无法加载数据" },
  unableToLoadDataHint: {
    en: 'Make sure the Google Sheet is shared as "Anyone with the link can view" and contains the required tabs.',
    zh: "请确认 Google Sheet 已设为「任何有链接的人可查看」,且包含所需的分页。",
  },

  // ── Mobile dashboard ──
  overviewTab: { en: "Overview", zh: "总览" },
  funnelTab: { en: "Funnel", zh: "漏斗" },
  avgAchievement: { en: "avg achievement", zh: "平均达成" },
  allOnTrack: { en: "all on track", zh: "全部达标" },
  ofTarget: { en: "of target", zh: "占目标" },
  previous: { en: "Previous", zh: "上期" },
  close: { en: "Close", zh: "关闭" },

  // ── Trends page ──
  historicalTrends: { en: "Historical Trends", zh: "历史趋势" },
  allBrands: { en: "All Brands", zh: "全部品牌" },
  monthlyGran: { en: "Monthly", zh: "按月" },
  weeklyGran: { en: "Weekly", zh: "按周" },
  compareOff: { en: "Compare Off", zh: "关闭对比" },
  compareOn: { en: "Compare On", zh: "开启对比" },
  comparisonPeriod: { en: "Comparison period", zh: "对比周期" },
  frontendGroup: { en: "Frontend", zh: "前端" },
  midendGroup: { en: "Midend", zh: "中端" },
  backendGroup: { en: "Backend", zh: "后端" },
  performanceLabel: { en: "performance", zh: "业绩" },
  weeksUnit: { en: "weeks", zh: "周" },
  monthsUnit: { en: "months", zh: "个月" },
  metricsLabel: { en: "Metrics", zh: "指标" },
  periodAverage: { en: "Period Average", zh: "周期平均" },
  avgPrefix: { en: "Avg", zh: "平均" },
  incomplete: { en: "incomplete", zh: "未完整" },
  selectMetricHint: { en: "Select at least one metric to display the chart.", zh: "请至少选择一个指标以显示图表。" },

  // ── KPI target history ──
  targetChanges: { en: "Target changes this period", zh: "本期目标变更" },
  backfilledTag: { en: "backfilled · monthly", zh: "历史回填 · 月度" },
  noTargetChanges: { en: "No target changes in this period.", zh: "本期内目标无变更。" },
  kpiHistory: { en: "KPI History", zh: "KPI 历史" },
  monthCol: { en: "Month", zh: "月份" },
  targetCol: { en: "Target", zh: "目标" },
  actualCol: { en: "Actual", zh: "实际" },
  tgtActLegend: { en: "Each cell: actual (top) / target (bottom)", zh: "每格:上=实际,下=目标" },
  changesThisMonth: { en: "Changes this month", zh: "本月变更" },
  dailyBudgetHistory: { en: "Daily Budget History (Incl SST)", zh: "每日预算变更历史(含 SST)" },
  noBudgetChanges: { en: "No daily-budget changes recorded yet.", zh: "暂无每日预算变更记录。" },
  perDay: { en: "/day", zh: "/天" },
  allYears: { en: "All years", zh: "全部年份" },
  changesSuffix: { en: "changes", zh: "次改动" },
  changeOne: { en: "change", zh: "次改动" },
  noKpiChanges: { en: "No target changes this month (carried forward).", zh: "本月目标无改动(沿用上月)。" },
  initialSet: { en: "Initial target set", zh: "初始目标设定" },
  noChangeThisRow: { en: "No fields changed", zh: "无字段变更" },

  // ── My Account page ──
  myAccount: { en: "My Account", zh: "我的账户" },
  accountSubtitle: { en: "Manage your profile, sign-in and preferences", zh: "管理你的个人资料、登录与偏好" },
  backLabel: { en: "Back", zh: "返回" },
  profileSection: { en: "Profile", zh: "个人信息" },
  photoLabel: { en: "Photo", zh: "头像" },
  uploadPhoto: { en: "Upload photo", zh: "上传头像" },
  removePhoto: { en: "Remove", zh: "移除" },
  displayName: { en: "Display name", zh: "显示名称" },
  phoneLabel: { en: "Phone (optional)", zh: "电话(选填)" },
  saveChanges: { en: "Save changes", zh: "保存修改" },
  savingLabel: { en: "Saving…", zh: "保存中…" },
  savedLabel: { en: "Saved", zh: "已保存" },
  securitySection: { en: "Security", zh: "安全" },
  changePassword: { en: "Change password", zh: "修改密码" },
  newPassword: { en: "New password", zh: "新密码" },
  confirmPassword: { en: "Confirm new password", zh: "确认新密码" },
  updatePassword: { en: "Update password", zh: "更新密码" },
  passwordMismatch: { en: "The two passwords do not match", zh: "两次输入的密码不一致" },
  passwordTooShort: { en: "Password must be at least 6 characters", zh: "密码至少 6 位" },
  passwordUpdated: { en: "Password updated", zh: "密码已更新" },
  accountSection: { en: "Account & sign-in", zh: "账号与登录" },
  signInEmail: { en: "Sign-in email", zh: "登录邮箱" },
  googleLinked: { en: "Google connected", zh: "已绑定 Google" },
  googleNotLinked: { en: "Not connected", zh: "未绑定" },
  connectGoogle: { en: "Connect Google", zh: "绑定 Google" },
  accessSection: { en: "My access", zh: "我的权限" },
  yourRole: { en: "Your role", zh: "你的角色" },
  projectsAccess: { en: "Projects you can access", zh: "你能查看的项目" },
  noProjectsAssigned: { en: "No projects assigned yet", zh: "暂无分配的项目" },
  preferencesSection: { en: "Preferences", zh: "偏好" },
  languageLabel: { en: "Language", zh: "语言" },
  themeLabel: { en: "Theme", zh: "主题" },
  roleOwnerLabel: { en: "Owner", zh: "拥有者" },
  roleManagerLabel: { en: "Manager", zh: "管理员" },
  roleViewerLabel: { en: "Viewer", zh: "查看者" },
  accountLink: { en: "Account", zh: "账户" },
  currentPassword: { en: "Current password", zh: "当前密码" },
  currentPasswordWrong: { en: "Current password is incorrect", zh: "当前密码不正确" },
  changeEmail: { en: "Change email", zh: "更换登录邮箱" },
  newEmailLabel: { en: "New email", zh: "新邮箱" },
  updateEmail: { en: "Update email", zh: "更新邮箱" },
  emailUpdated: { en: "Email updated — use it next time you sign in", zh: "邮箱已更新,下次请用新邮箱登录" },
  invalidEmail: { en: "Enter a valid email address", zh: "请输入有效的邮箱地址" },
  cancelLabel: { en: "Cancel", zh: "取消" },
  googleManaged: { en: "You sign in with Google — password and email are managed there.", zh: "你用 Google 登录,密码与邮箱由 Google 管理。" },
  emailChangeHint: { en: "Changes immediately. You'll sign in with the new email next time.", zh: "立即生效,下次用新邮箱登录。" },
  changeGoogle: { en: "Change", zh: "更换" },
  unlinkGoogle: { en: "Unlink", zh: "解绑" },
  googleUnlinked: { en: "Google account unlinked", zh: "已解绑 Google 账号" },
  googleOnlyNote: { en: "Set a password in Security first to switch", zh: "先在「安全」里设置密码才能更换" },
  setPassword: { en: "Set password", zh: "设置密码" },
  setPasswordHint: { en: "Add a password so you can also sign in without Google.", zh: "设置一个密码,这样不用 Google 也能登录。" },
  passwordSet: { en: "Password set", zh: "密码已设置" },
  googleLinkingDisabled: { en: "Google re-linking isn't enabled yet — turn on Manual Linking in Supabase to use it.", zh: "Google 换绑功能尚未启用——需先在 Supabase 后台打开「Manual Linking」开关。" },
  manageAccessNav: { en: "Manage Access", zh: "权限管理" },
  teamInvitesNav: { en: "Team & Invites", zh: "团队与邀请" },
  workspaceLabel: { en: "Workspace", zh: "工作区" },
  newClientNav: { en: "New Client", zh: "新建客户" },
};

/** Translate a key for the given language; falls back to English then the key. */
export function t(lang: Lang, key: string): string {
  const entry = D[key];
  if (!entry) return key;
  return entry[lang] ?? entry.en ?? key;
}
