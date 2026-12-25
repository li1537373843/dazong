// Surge 6.x · Scriptable Widget 详细仪表盘（中号组件）
// 仅使用 Widget 环境支持的 ListWidget / addText；不创建 Alert、WebView 或交互菜单。
// 点击组件可打开 Scriptable 中的 Surge-Control-Center-Pro。
// API X-Key 与坨坨云 Authorization 仅从本机 Keychain 读取，不写入脚本或 GitHub。

const API_BASE = "https://127.0.0.1:6171";
const AIRPORT_API = "https://cf.tuotuoyun.fyi/api/v1/user/getSubscribe";
const KEY_API = "surge_widget_x_key";
const KEY_AIRPORT = "tuotuo_widget_authorization";
const REFRESH_MINUTES = 5;

const w = new ListWidget();
w.backgroundColor = new Color("#101722");
w.setPadding(10, 12, 10, 12);
w.url = "scriptable:///run?scriptName=Surge-Control-Center-Pro";

const C = {
  text: "#F2F5F9", muted: "#91A0B2", blue: "#63B9FF",
  green: "#43D6A0", orange: "#FFBE69", red: "#FF7777",
  line: "#344253"
};

function add(value, size = 9, color = C.text, bold = false) {
  const t = w.addText(String(value));
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = new Color(color);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.72;
  return t;
}
function gap(n = 3) { w.addSpacer(n); }
function divider() {
  const t = w.addText("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  t.font = Font.systemFont(5);
  t.textColor = new Color(C.line);
  t.lineLimit = 1;
}
function json(s) { try { return JSON.parse(s); } catch (_) { return null; } }
function bytes(n) {
  n = Number(n || 0);
  if (!isFinite(n)) return "—";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return n.toFixed(i ? 2 : 0) + " " + u[i];
}
function speed(n) { return bytes(n) + "/s"; }
function arr(v) {
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") {
    for (const k of ["groups", "modules", "requests", "entries", "records", "policies", "results", "items"]) {
      if (Array.isArray(v[k])) return v[k];
    }
  }
  return [];
}
function pick(o, keys, fallback = "—") {
  if (!o || typeof o !== "object") return fallback;
  for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  return fallback;
}
async function get(path, key) {
  const r = new Request(API_BASE + path);
  r.method = "GET";
  r.timeoutInterval = 12;
  r.headers = { "X-Key": key, "Accept": "*/*" };
  const body = await r.loadString();
  const status = r.response ? r.response.statusCode : 0;
  if (status < 200 || status >= 300) throw new Error("HTTP " + status);
  const data = json(body);
  if (data === null) throw new Error("JSON 解析失败");
  return data;
}
async function getText(path, key) {
  const r = new Request(API_BASE + path);
  r.method = "GET";
  r.timeoutInterval = 12;
  r.headers = { "X-Key": key, "Accept": "*/*" };
  const body = await r.loadString();
  const status = r.response ? r.response.statusCode : 0;
  if (status < 200 || status >= 300) throw new Error("HTTP " + status);
  return body;
}
function metricValue(text, metric) {
  const lines = text.split("\n");
  for (const line of lines) {
    if (line.startsWith(metric + " ") || line.startsWith(metric + "{")) {
      const m = line.match(/\s([-+]?[0-9]*\.?[0-9]+)(?:e[-+]?[0-9]+)?$/i);
      if (m) return Number(m[1]);
    }
  }
  return null;
}
function metricByName(text, fragments) {
  const lines = text.split("\n");
  for (const line of lines) {
    if (fragments.some(x => line.toLowerCase().includes(x.toLowerCase())) && !line.startsWith("#")) {
      const m = line.match(/\s([-+]?[0-9]*\.?[0-9]+)(?:e[-+]?[0-9]+)?$/i);
      if (m) return Number(m[1]);
    }
  }
  return null;
}
function trend(values) {
  if (!Array.isArray(values) || !values.length) return "暂无历史曲线";
  const chars = "▁▂▃▄▅▆▇█";
  const nums = values.map(Number).filter(x => isFinite(x));
  if (!nums.length) return "暂无历史曲线";
  const min = Math.min(...nums), max = Math.max(...nums);
  return nums.slice(-24).map(x => chars[max === min ? 0 : Math.min(7, Math.floor((x-min)/(max-min)*7))]).join("");
}
function groupSummary(data) {
  const groups = arr(data);
  if (!groups.length) return { count: 0, current: "未返回策略组数据" };
  const names = groups.map(g => typeof g === "string" ? g : pick(g, ["name", "group_name"], ""));
  const selected = groups.find(g => g && typeof g === "object" && (g.selected || g.current || g.policy));
  let current = "策略组 " + groups.length + " 个";
  if (selected) {
    const gn = pick(selected, ["name", "group_name"], "当前策略组");
    const pn = pick(selected, ["selected", "current", "policy", "now"], "");
    current = gn + (pn && typeof pn !== "object" ? " · " + pn : "");
  } else if (names.filter(Boolean).length) current = "策略组：" + names.filter(Boolean).slice(0, 2).join(" / ");
  return { count: groups.length, current };
}
function formatDate(ts) {
  const n = Number(ts);
  if (!n) return "未知";
  const d = new Date(n > 1000000000000 ? n : n * 1000);
  return isNaN(d.getTime()) ? "未知" : d.toLocaleDateString();
}

async function main() {
  add("SURGE 6.x  ·  实时仪表盘", 12, C.text, true);
  add("状态采集 · " + new Date().toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"}), 7, C.muted);
  gap(3);

  if (!Keychain.contains(KEY_API)) {
    add("尚未设置 HTTP API X-Key", 10, C.orange, true);
    add("先在 Scriptable 运行 Surge-Control-Center-Pro", 8, C.muted);
    add("完成首次连接后重新添加 / 刷新本组件", 8, C.muted);
    return;
  }
  const key = Keychain.get(KEY_API);
  const jobs = await Promise.all([
    get("/v1/outbound", key).catch(e => ({_error:String(e)})),
    get("/v1/traffic/speed", key).catch(e => ({_error:String(e)})),
    get("/v1/traffic", key).catch(e => ({_error:String(e)})),
    get("/v1/policy_groups", key).catch(e => ({_error:String(e)})),
    get("/v1/requests/active", key).catch(e => ({_error:String(e)})),
    get("/v1/dns", key).catch(e => ({_error:String(e)})),
    get("/v1/modules", key).catch(e => ({_error:String(e)})),
    getText("/v1/metrics", key).catch(e => null)
  ]);
  const [out, sp, traffic, pg, requests, dns, modules, metrics] = jobs;
  const apiOK = !out._error;
  add(apiOK ? "● Surge API 已连接" : "● Surge API 连接异常：" + out._error, 9, apiOK ? C.green : C.red, true);

  const modeRaw = pick(out, ["mode", "outbound_mode"], "未知");
  const modeMap = {rule:"规则模式", proxy:"全局代理", direct:"全局直连"};
  add("出站模式：" + (modeMap[modeRaw] || modeRaw), 9, C.blue, true);
  if (out._error) add("请检查 Surge 运行状态、HTTP API 与 X-Key", 7, C.muted);

  const gs = groupSummary(pg);
  add("策略组：" + gs.count + " 组  ·  " + gs.current, 8, C.text);
  gap(2);
  divider();

  const down = pick(sp, ["in", "download", "download_speed"], null);
  const up = pick(sp, ["out", "upload", "upload_speed"], null);
  add("实时网速", 9, C.text, true);
  add("↓ 下载  " + (down === null ? "—" : speed(down)) + "     ↑ 上传  " + (up === null ? "—" : speed(up)), 10, C.green, true);
  const dh = pick(sp, ["downloadSpeedHistory", "download_history", "in_history"], []);
  const uh = pick(sp, ["uploadSpeedHistory", "upload_history", "out_history"], []);
  add("下载 " + trend(dh), 7, C.blue);
  add("上传 " + trend(uh), 7, C.green);
  gap(2);
  divider();

  const active = arr(requests);
  const dnsRows = arr(dns);
  const mods = arr(modules);
  const enabled = mods.filter(m => m && (m.enabled === true || m.enabled === 1)).length;
  add("运行状态", 9, C.text, true);
  add("活动请求：" + (requests._error ? "读取失败" : active.length) +
      "   DNS 缓存：" + (dns._error ? "读取失败" : dnsRows.length), 8, C.text);
  add("模块启用：" + (modules._error ? "读取失败" : enabled + " / " + mods.length), 8, C.text);

  if (metrics) {
    const mem = metricByName(metrics, ["memory_bytes", "memory_usage_bytes", "process_resident_memory"]);
    const uptime = metricByName(metrics, ["uptime_seconds", "uptime"]);
    if (mem !== null || uptime !== null) {
      const bits = [];
      if (mem !== null) bits.push("内存 " + bytes(mem));
      if (uptime !== null) bits.push("运行 " + (uptime >= 86400 ? (uptime/86400).toFixed(1)+"天" : (uptime/3600).toFixed(1)+"小时"));
      add(bits.join("  ·  "), 8, C.muted);
    }
  }
  const totalIn = pick(traffic, ["download", "in", "total_download"], null);
  const totalOut = pick(traffic, ["upload", "out", "total_upload"], null);
  if (totalIn !== null || totalOut !== null) {
    add("累计流量  ↓ " + (totalIn === null ? "—" : bytes(totalIn)) + "  ↑ " + (totalOut === null ? "—" : bytes(totalOut)), 8, C.muted);
  }

  gap(2);
  divider();
  add("坨坨云套餐", 9, C.text, true);
  if (!Keychain.contains(KEY_AIRPORT)) {
    add("未配置机场 Authorization（可选）", 7, C.muted);
  } else {
    try {
      const req = new Request(AIRPORT_API);
      req.method = "GET";
      req.timeoutInterval = 12;
      req.headers = {"Authorization":Keychain.get(KEY_AIRPORT),"Referer":"https://cf.tuotuoyun.fyi/"};
      const body = await req.loadString();
      const status = req.response ? req.response.statusCode : 0;
      if (status < 200 || status >= 300) throw new Error("HTTP " + status);
      const result = json(body);
      if (!result) throw new Error("返回格式错误");
      const d = result.data || {};
      const total = Number(d.transfer_enable || 0);
      const used = Number(d.u || 0) + Number(d.d || 0);
      add("剩余 " + bytes(Math.max(0,total-used)) + "  /  已用 " + bytes(used), 8, C.green, true);
      add("总量 " + bytes(total) + "  ·  到期 " + formatDate(d.expired_at), 7, C.muted);
    } catch(e) {
      add("套餐读取失败：" + String(e).slice(0, 38), 7, C.orange);
    }
  }
  gap(2);
  add("点击打开控制中心 · 自动刷新约 " + REFRESH_MINUTES + " 分钟", 7, C.muted);
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60 * 1000);
}

try {
  await main();
} catch (e) {
  add("组件运行失败", 11, C.red, true);
  add(String(e).slice(0, 80), 8, C.text);
}
if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
