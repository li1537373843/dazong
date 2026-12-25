// Surge 6.x · Loon 风格状态仪表盘（Scriptable 中号 Widget）
// Widget 安全版：仅 ListWidget.addText，不使用 Alert / WebView / Stack.addText。
// 点击打开 Scriptable 控制中心；所有密钥只从本机 Keychain 读取。

const API = "https://127.0.0.1:6171";
const AIRPORT_API = "https://cf.tuotuoyun.fyi/api/v1/user/getSubscribe";
const KEY_API = "surge_widget_x_key";
const KEY_AIRPORT = "tuotuo_widget_authorization";
const CONTROL_SCRIPT = "Surge-Control-Center-Pro";
const REFRESH_MINUTES = 5;

const w = new ListWidget();
w.backgroundColor = new Color("#111923");
w.setPadding(11, 12, 10, 12);
w.url = "scriptable:///run?scriptName=" + encodeURIComponent(CONTROL_SCRIPT);

const K = {
  white: "#F4F7FB", muted: "#92A0B2", blue: "#68BFFF",
  green: "#45D6A0", orange: "#FFBE69", red: "#FF7777",
  line: "#344252", violet: "#B9A0FF"
};

function txt(s, size, color, bold) {
  const t = w.addText(String(s));
  t.font = bold ? Font.boldSystemFont(size || 9) : Font.systemFont(size || 9);
  t.textColor = new Color(color || K.white);
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.65;
  return t;
}
function pair(left, right) {
  // 真正的水平双列：左右各自占用 WidgetStack 的布局空间，不靠空格模拟对齐。
  const row = w.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  const a = row.addText(String(left || ""));
  a.font = Font.mediumSystemFont(7);
  a.textColor = new Color(K.white);
  a.lineLimit = 1;
  a.minimumScaleFactor = 0.55;
  row.addSpacer(); // 弹性占位，强制把右列推到组件最右侧
  const b = row.addText(String(right || ""));
  b.font = Font.mediumSystemFont(7);
  b.textColor = new Color(K.blue);
  b.lineLimit = 1;
  b.minimumScaleFactor = 0.55;
  b.rightAlignText = true;
  return row;
}
function gap(n) { w.addSpacer(n === undefined ? 3 : n); }
function rule() {
  const t = w.addText("────────────────────────────────");
  t.font = Font.systemFont(5);
  t.textColor = new Color(K.line);
  t.lineLimit = 1;
}
function parse(s) { try { return JSON.parse(s); } catch (_) { return null; } }
function bytes(v) {
  let n = Number(v);
  if (!isFinite(n)) return "—";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (Math.abs(n) >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return n.toFixed(i ? 2 : 1) + " " + u[i];
}
function duration(sec) {
  if (!isFinite(Number(sec)) || Number(sec) < 0) return "—";
  let n = Math.floor(Number(sec));
  const d = Math.floor(n / 86400); n %= 86400;
  const h = Math.floor(n / 3600); n %= 3600;
  const m = Math.floor(n / 60);
  if (d) return d + "天" + h + "时";
  if (h) return h + "时" + m + "分";
  return m + "分";
}
function listOf(v, keys) {
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") {
    for (const k of keys || ["requests","groups","modules","items","results","entries","records"]) {
      if (Array.isArray(v[k])) return v[k];
    }
  }
  return [];
}
function value(o, keys) {
  if (!o || typeof o !== "object") return null;
  for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k];
  return null;
}
async function request(path, key) {
  const r = new Request(API + path);
  r.method = "GET"; r.timeoutInterval = 12;
  r.headers = {"X-Key":key,"Accept":"*/*"};
  const body = await r.loadString();
  const status = r.response ? r.response.statusCode : 0;
  if (status < 200 || status >= 300) throw new Error("HTTP " + status);
  const data = parse(body);
  if (data === null) throw new Error("JSON 格式错误");
  return data;
}
async function rawRequest(path, key) {
  const r = new Request(API + path);
  r.method = "GET"; r.timeoutInterval = 12;
  r.headers = {"X-Key":key,"Accept":"*/*"};
  const body = await r.loadString();
  const status = r.response ? r.response.statusCode : 0;
  if (status < 200 || status >= 300) throw new Error("HTTP " + status);
  return body;
}
function metric(text, test) {
  if (!text) return null;
  for (const line of text.split("\n")) {
    if (!line || line.startsWith("#") || !test(line.toLowerCase())) continue;
    const m = line.match(/\s([-+]?[0-9]*\.?[0-9]+)(?:e[-+]?[0-9]+)?$/i);
    if (m) return Number(m[1]);
  }
  return null;
}
function metricExact(text, names) {
  if (!text) return null;
  for (const line of text.split("\n")) {
    for (const name of names) {
      if (line.startsWith(name + " ") || line.startsWith(name + "{")) {
        const m = line.match(/\s([-+]?[0-9]*\.?[0-9]+)(?:e[-+]?[0-9]+)?$/i);
        if (m) return Number(m[1]);
      }
    }
  }
  return null;
}
function dateString(ts) {
  const n = Number(ts);
  if (!n) return "未知";
  const d = new Date(n > 1e12 ? n : n * 1000);
  return isNaN(d.getTime()) ? "未知" : d.toLocaleDateString();
}
function firstRequestId(recent) {
  const a = listOf(recent);
  if (!a.length) return "—";
  const r = a[0];
  return value(r, ["id","request_id","number"]) ?? "—";
}
function modeName(out) {
  const m = value(out, ["mode","outbound_mode"]);
  return ({rule:"规则分流",proxy:"全局代理",direct:"全局直连"})[m] || m || "未知模式";
}
function currentPolicy(out, global) {
  return value(global, ["policy","name","selected"]) ||
    value(out, ["policy","policy_name","current_policy","selected_policy"]) || "策略由规则决定";
}

async function main() {
  if (!Keychain.contains(KEY_API)) {
    txt("SURGE  ●  未配置 API", 12, K.orange, true);
    gap(4);
    txt("请先在 Scriptable 运行控制中心完成连接设置", 8, K.muted);
    return;
  }

  const key = Keychain.get(KEY_API);
  const tasks = await Promise.all([
    request("/v1/outbound", key).catch(e => ({_error:String(e)})),
    request("/v1/traffic", key).catch(e => ({_error:String(e)})),
    request("/v1/requests/active", key).catch(e => ({_error:String(e)})),
    request("/v1/requests/recent", key).catch(e => ({_error:String(e)})),
    request("/v1/policy_groups", key).catch(e => ({_error:String(e)})),
    request("/v1/outbound/global", key).catch(e => ({_error:String(e)})),
    request("/v1/policies", key).catch(e => ({_error:String(e)})),
    rawRequest("/v1/metrics", key).catch(e => null)
  ]);
  const [out, traffic, activeData, recentData, groupsData, globalData, policiesData, metrics] = tasks;
  const ok = !out._error;
  const active = listOf(activeData);
  const recentId = firstRequestId(recentData);
  // Official API exposes group names in /v1/policies; select endpoint returns the
  // current member for select-type groups. Automatic groups may not return a selection.
  const groupNames = Array.isArray(policiesData["policy-groups"]) ? policiesData["policy-groups"] :
    listOf(groupsData, ["groups","policy-groups","items"]).map(x => typeof x === "string" ? x : value(x, ["name","group_name"])).filter(Boolean);
  const groupSelections = await Promise.all(groupNames.map(async name => {
    try {
      const d = await request("/v1/policy_groups/select?group_name=" + encodeURIComponent(name), key);
      return d && d.policy ? {name:name, policy:d.policy} : null;
    } catch (_) { return null; }
  }));
  const selectedGroups = groupSelections.filter(Boolean);

  // 双列仪表盘：用一行文本承载左右两组数据，避免 WidgetStack API 兼容问题。
  txt(ok ? "SURGE  ●  实时状态" : "SURGE  ●  API 异常", 12, ok ? K.green : K.red, true);
  const mode = modeName(out);
  const node = currentPolicy(out, globalData);
  pair("模式  " + mode, "全局策略  " + (mode === "全局代理" ? node : "规则自动分流"));
  const proxies = Array.isArray(policiesData.proxies) ? policiesData.proxies : [];
  pair("策略组  " + groupNames.length + " 组", "节点/策略  " + proxies.length + " 个");
  const preferredGroups = ["节点选择", "谷歌服务", "苹果服务", "油管视频", "电报信息", "智能助理"];
  const orderedSelections = selectedGroups.slice().sort((a,b) => {
    const ai = preferredGroups.indexOf(a.name), bi = preferredGroups.indexOf(b.name);
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi);
  });
  const showSelections = orderedSelections.slice(0, 4);
  if (showSelections.length) {
    for (let i = 0; i < showSelections.length; i += 2) {
      const a = showSelections[i];
      const b = showSelections[i + 1];
      pair(a.name + " → " + a.policy, b ? b.name + " → " + b.policy : " ");
    }
  } else {
    pair("策略组选择", "自动策略/暂不可读取");
  }
  if (groupNames.length > showSelections.length) {
    pair("已显示 " + showSelections.length + " 组", "其余 " + (groupNames.length - showSelections.length) + " 组在控制中心");
  }
  gap(2);
  rule();

  // Traffic totals
  let down = value(traffic, ["download","in","total_download","received","download_bytes"]);
  let up = value(traffic, ["upload","out","total_upload","sent","upload_bytes"]);
  if (down === null) down = metric(metrics, s => (s.includes("interface") || s.includes("traffic")) && (s.includes("received") || s.includes("download") || s.includes("in_bytes")));
  if (up === null) up = metric(metrics, s => (s.includes("interface") || s.includes("traffic")) && (s.includes("sent") || s.includes("upload") || s.includes("out_bytes")));
  pair("累计下行  " + (down === null ? "—" : bytes(down)), "累计上行  " + (up === null ? "—" : bytes(up)));

  // Memory / uptime / connections
  let memory = metricExact(metrics, ["process_resident_memory_bytes","surge_memory_bytes","memory_usage_bytes"]);
  if (memory === null) memory = metric(metrics, s => s.includes("memory") && (s.includes("bytes") || s.includes("resident")));
  let uptime = metricExact(metrics, ["process_uptime_seconds","surge_uptime_seconds","uptime_seconds"]);
  if (uptime === null) uptime = metric(metrics, s => s.includes("uptime_seconds"));
  if (uptime === null) {
    const startTime = metric(metrics, s => s.includes("process_start_time_seconds"));
    if (startTime !== null) uptime = Date.now()/1000 - startTime;
  }
  pair("内存占用  " + (memory === null ? "—" : bytes(memory)), "活跃连接  " + (activeData._error ? "读取失败" : active.length));
  pair("运行时长  " + (uptime === null ? "—" : duration(uptime)), "最近请求号  " + recentId);
  const latestActive = active.length ? active[0] : null;
  const activeHost = latestActive ? value(latestActive, ["hostname","host","domain","url","destination","request"]) : null;
  pair("活动请求  " + (activeData._error ? "不可用" : active.length + " 条"), "目标  " + (activeHost || "暂无活动请求"));
  gap(2);
  rule();

  // Airport subscription
  if (Keychain.contains(KEY_AIRPORT)) {
    try {
      const r = new Request(AIRPORT_API);
      r.method = "GET"; r.timeoutInterval = 12;
      r.headers = {"Authorization":Keychain.get(KEY_AIRPORT),"Referer":"https://cf.tuotuoyun.fyi/"};
      const body = await r.loadString();
      const status = r.response ? r.response.statusCode : 0;
      if (status < 200 || status >= 300) throw new Error("HTTP " + status);
      const result = parse(body);
      if (!result || !result.data) throw new Error("订阅数据格式错误");
      const d = result.data;
      const total = Number(d.transfer_enable || 0);
      const used = Number(d.u || 0) + Number(d.d || 0);
      const remain = Math.max(0, total - used);
      const percent = total > 0 ? Math.min(100, Math.max(0, used / total * 100)) : 0;
      const airportName = value(d, ["plan_name","name","remark","plan","product_name"]) || "机场套餐";
      pair("机场套餐  " + airportName, "流量使用  " + percent.toFixed(1) + "%");
      pair("剩余流量  " + bytes(remain), "已用流量  " + bytes(used));
      pair("套餐总量  " + bytes(total), "到期日期  " + dateString(d.expired_at));
      const barWidth = 28;
      const filled = Math.round(percent / 100 * barWidth);
      txt("流量进度  [" + "■".repeat(filled) + "□".repeat(barWidth - filled) + "]", 7, K.green);
    } catch(e) {
      pair("机场信息", "读取失败：" + String(e).slice(0, 20));
    }
  } else {
    pair("机场订阅", "未配置 Authorization");
  }

  gap(3);
  txt("点击进入控制中心  ·  每 " + REFRESH_MINUTES + " 分钟刷新  ·  " + new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}), 7, K.muted);
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60 * 1000);
}

try {
  await main();
} catch(e) {
  txt("组件运行失败", 11, K.red, true);
  txt(String(e).slice(0, 70), 8, K.white);
}
if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
