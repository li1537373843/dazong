// Surge 6.x 全功能控制中心 Pro
// Scriptable App 内运行；桌面小组件请继续使用 Surge-Monitor-Widget-Fixed.js。
// 官方 HTTP API 为唯一控制来源。X-Key / Authorization 只保存在 iOS Keychain。

const KEY_API = "surge_widget_x_key";
const KEY_AIRPORT = "tuotuo_widget_authorization";
const KEY_BASE = "scc_api_base";
const DEFAULT_API = "https://127.0.0.1:6171";
const AIRPORT_API = "https://cf.tuotuoyun.fyi/api/v1/user/getSubscribe";
const TIMEOUT = 20;

let apiKey = Keychain.contains(KEY_API) ? Keychain.get(KEY_API) : "";
let apiBase = Keychain.contains(KEY_BASE) ? Keychain.get(KEY_BASE) : DEFAULT_API;
let airportToken = Keychain.contains(KEY_AIRPORT) ? Keychain.get(KEY_AIRPORT) : "";

const S = {
  async request(path, method = "GET", body = null, raw = false) {
    const req = new Request(apiBase.replace(/\/+$/, "") + path);
    req.method = method;
    req.timeoutInterval = TIMEOUT;
    req.headers = { "X-Key": apiKey, "Accept": "*/*" };
    if (body !== null) {
      req.headers["Content-Type"] = "application/json";
      req.body = JSON.stringify(body);
    }
    const result = await req.loadString();
    const status = req.response ? req.response.statusCode : 0;
    if (status < 200 || status >= 300) throw new Error("HTTP " + status + "\n" + result.slice(0, 900));
    if (raw) return result;
    try { return JSON.parse(result); }
    catch (_) { throw new Error("接口返回无法解析的 JSON：\n" + result.slice(0, 500)); }
  },
  async get(path) { return this.request(path); },
  async post(path, body = {}) { return this.request(path, "POST", body); },
  async confirmed(title, detail) {
    const a = new Alert(); a.title = title; a.message = detail;
    a.addAction("确认执行"); a.addCancelAction("取消");
    return (await a.present()) === 0;
  },
  async menu(title, message, items) {
    const a = new Alert(); a.title = title; a.message = message || "";
    items.forEach(v => a.addAction(v));
    a.addCancelAction("返回");
    const n = await a.present();
    return n < 0 ? null : n;
  },
  async input(title, message, fields) {
    const a = new Alert(); a.title = title; a.message = message || "";
    fields.forEach(f => f.secure ? a.addSecureTextField(f.name, f.value || "") : a.addTextField(f.name, f.value || ""));
    a.addAction("保存"); a.addCancelAction("取消");
    if (await a.present() < 0) return null;
    return fields.map((_, i) => a.textFieldValue(i).trim());
  },
  async show(title, value) {
    let str = typeof value === "string" ? value : JSON.stringify(value, null, 2);
    const esc = str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const html = "<meta name='viewport' content='width=device-width,initial-scale=1'><body style='margin:0;padding:16px;background:#101722;color:#edf3fa;font:14px -apple-system'><h3 style='color:#8fc7ff'>" +
      title.replace(/</g, "&lt;") + "</h3><pre style='white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55'>" + esc + "</pre></body>";
    const w = new WebView(); await w.loadHTML(html); await w.present();
  },
  fmtBytes(n) {
    n = Number(n || 0); const units = ["B", "KB", "MB", "GB", "TB"]; let i = 0;
    while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
    return n.toFixed(i ? 2 : 0) + " " + units[i];
  },
  fmtSpeed(n) { return this.fmtBytes(n) + "/s"; },
  date(t) { return t ? new Date(Number(t) * 1000).toLocaleString() : "暂无"; },
  pick(obj, keys) {
    for (const k of keys) if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
    return undefined;
  },
  list(v) { return Array.isArray(v) ? v : (v && typeof v === "object" ? Object.keys(v).map(k => ({name:k, value:v[k]})) : []); },
  async run(title, fn) {
    try { const result = await fn(); if (result !== undefined) await this.show(title, result); }
    catch (e) { await this.show(title + " · 请求失败", String(e)); }
  }
};

async function setup() {
  if (!apiKey) {
    const v = await S.input("首次连接 Surge", "输入 Surge HTTP API 的 X-Key。密钥只写入本机 Keychain，不会上传 GitHub。", [{name:"X-Key", secure:true}]);
    if (!v || !v[0]) return false;
    apiKey = v[0]; Keychain.set(KEY_API, apiKey);
  }
  try {
    await S.get("/v1/outbound");
    return true;
  } catch (e) {
    const choice = await S.menu("连接 Surge 失败", String(e) + "\n\n请确认 Surge 正在运行、HTTP API 已开启，且本机已信任 MITM CA 证书（http-api-tls=true 时需要）。", ["修改 API 地址", "重新输入 X-Key", "重试连接"]);
    if (choice === 0) {
      const v = await S.input("API 地址", "例如 https://127.0.0.1:6171", [{name:"API Base", value:apiBase}]);
      if (v && v[0]) { apiBase = v[0].replace(/\/+$/, ""); Keychain.set(KEY_BASE, apiBase); }
      return setup();
    }
    if (choice === 1) {
      const v = await S.input("更新 X-Key", "仅保存在本机 Keychain。", [{name:"X-Key", secure:true}]);
      if (v && v[0]) { apiKey = v[0]; Keychain.set(KEY_API, apiKey); }
      return setup();
    }
    if (choice === 2) return setup();
    return false;
  }
}

async function overview() {
  const paths = ["/v1/outbound", "/v1/traffic/speed", "/v1/policy_groups", "/v1/requests/active", "/v1/dns", "/v1/modules", "/v1/diagnostic-settings"];
  const r = await Promise.all(paths.map(p => S.get(p).catch(e => ({_error:String(e)}))));
  const mode = r[0].mode || "未知";
  const speed = r[1];
  const groups = r[2].groups || r[2]["policy-groups"] || [];
  const active = S.list(r[3].requests || r[3]);
  const dns = S.list(r[4].entries || r[4].records || r[4]);
  const mods = r[5].modules || [];
  const enabled = mods.filter(x => x.enabled).length;
  const diag = r[6];
  const lines = [
    "Surge 出站模式：" + mode,
    "实时下载：" + S.fmtSpeed(speed.in),
    "实时上传：" + S.fmtSpeed(speed.out),
    "策略组数量：" + groups.length,
    "活动请求：" + active.length,
    "DNS 缓存记录：" + dns.length,
    "模块启用：" + enabled + " / " + mods.length,
    "日志等级：" + (diag["log-level"] || "未知"),
    "",
    "连接地址：" + apiBase,
    "说明：各项数据来自当前 Surge HTTP API；若某项接口不支持，会单独显示错误。"
  ];
  await S.show("Surge 运行总览", lines.join("\n"));
}

async function networkMenu() {
  const i = await S.menu("网络流量", "出站模式、实时速度、60 秒历史、接口流量与策略流量。", [
    "查看当前出站模式", "切换规则 / 全局代理 / 直连", "实时速度 + 最近 60 秒曲线", "接口累计流量", "各策略累计流量", "返回"
  ]);
  if (i === 0) return S.run("当前出站模式", () => S.get("/v1/outbound"));
  if (i === 1) {
    const modes = ["rule", "proxy", "direct"];
    const n = await S.menu("切换出站模式", "rule=规则模式；proxy=全局代理；direct=全局直连。", modes);
    if (n !== null && await S.confirmed("确认切换模式", "将出站模式切换为 " + modes[n] + "？")) return S.run("出站模式切换结果", () => S.post("/v1/outbound", {mode:modes[n]}));
  }
  if (i === 2) return S.run("实时速度与 60 秒历史", async () => {
    const v = await S.get("/v1/traffic/speed");
    const down = v.downloadSpeedHistory || [], up = v.uploadSpeedHistory || [];
    return {
      "当前下载":S.fmtSpeed(v.in), "当前上传":S.fmtSpeed(v.out),
      "下载历史（最近 60 秒，旧→新）":down.map((x,i)=>(i+1)+". "+S.fmtSpeed(x)).join("\n"),
      "上传历史（最近 60 秒，旧→新）":up.map((x,i)=>(i+1)+". "+S.fmtSpeed(x)).join("\n")
    };
  });
  if (i === 3) return S.run("接口累计流量", () => S.get("/v1/traffic"));
  if (i === 4) return S.run("策略累计流量", async () => {
    const v = await S.get("/v1/traffic");
    return v.connector || v.policies || v;
  });
}

async function policiesMenu() {
  const i = await S.menu("策略组与节点", "查看策略组、当前选择、节点详情、延迟测试和临时避让。", [
    "全部策略组与选项", "查看 / 切换策略组节点", "测试策略组", "策略组测速结果", "全部策略详情", "测试指定策略", "临时避让节点列表", "设置 / 取消避让", "清空所有避让", "全局代理默认策略", "返回"
  ]);
  if (i === 0) return S.run("策略组与可选节点", () => S.get("/v1/policy_groups"));
  if (i === 1) {
    const data = await S.get("/v1/policy_groups");
    const groups = S.list(data.groups || data["policy-groups"] || data);
    const names = groups.map(x => typeof x === "string" ? x : x.name).filter(Boolean);
    if (!names.length) return S.show("策略组数据", data);
    const n = await S.menu("选择策略组", "选择要查看或切换的策略组。", names);
    if (n === null) return;
    const group = names[n];
    const detail = await S.get("/v1/policy_groups/select?group_name=" + encodeURIComponent(group));
    const options = groups.find(x => x && x.name === group);
    const candidates = options && (options.all || options.options || options.policies || options.available);
    const current = detail.policy || "未知";
    const items = (candidates || []).map(x => typeof x === "string" ? x : x.name).filter(Boolean);
    if (!items.length) return S.show("策略组：" + group, {currentSelection:current, selection:detail, groupInfo:options || null});
    const chosen = await S.menu("切换策略组：" + group, "当前选择：" + current, items);
    if (chosen === null) return;
    if (items[chosen] === current) return S.show("策略组", "当前已经选择 " + current);
    if (await S.confirmed("确认切换节点", "策略组：" + group + "\n从：" + current + "\n切换到：" + items[chosen])) {
      return S.run("策略组切换结果", () => S.post("/v1/policy_groups/select", {group_name:group, policy:items[chosen]}));
    }
  }
  if (i === 2) {
    const data = await S.get("/v1/policy_groups");
    const groups = S.list(data.groups || data["policy-groups"] || data).map(x => typeof x === "string" ? x : x.name).filter(Boolean);
    const n = await S.menu("选择测速策略组", "立即触发该策略组测试。", groups);
    if (n !== null && await S.confirmed("确认测速", "对 " + groups[n] + " 执行策略组测试？")) return S.run("策略组测速", () => S.post("/v1/policy_groups/test", {group_name:groups[n]}));
  }
  if (i === 3) return S.run("策略组测速结果", () => S.get("/v1/policy_groups/test_results"));
  if (i === 4) {
    const data = await S.get("/v1/policies?include_external=true");
    return S.show("策略与外部节点", data);
  }
  if (i === 5) {
    const v = await S.input("测试策略", "输入策略名称和测试 URL。", [{name:"策略名称"},{name:"测试 URL",value:"https://www.gstatic.com/generate_204"}]);
    if (v && v[0] && v[1]) return S.run("策略测试", () => S.post("/v1/policies/test", {policy_names:[v[0]], url:v[1]}));
  }
  if (i === 6) return S.run("临时避让列表", () => S.get("/v1/policies/avoided"));
  if (i === 7) {
    const v = await S.input("设置节点避让", "填写准确的策略 / 节点名称。", [{name:"策略名称"},{name:"避让 true / false",value:"true"}]);
    if (v && v[0]) {
      const yes = v[1].toLowerCase() === "true";
      if (await S.confirmed("确认修改避让状态", v[0] + " → avoided=" + yes)) return S.run("避让结果", () => S.post("/v1/policies/avoided", {policy_name:v[0], avoided:yes}));
    }
  }
  if (i === 8 && await S.confirmed("清空临时避让", "将取消所有节点的临时避让状态？")) return S.run("清空避让结果", () => S.post("/v1/policies/avoided", {clear:true}));
  if (i === 9) {
    const d = await S.get("/v1/outbound/global");
    const v = await S.input("全局代理默认策略", "当前：" + (d.policy || "未知"), [{name:"策略名称",value:d.policy || ""}]);
    if (v && v[0] && await S.confirmed("确认设置全局策略", "将全局代理默认策略设为 " + v[0] + "？")) return S.run("全局策略设置结果", () => S.post("/v1/outbound/global", {policy:v[0]}));
  }
}

async function requestsMenu() {
  const i = await S.menu("请求监控", "查看活动连接、最近请求；终止请求前需要确认。", ["活动请求", "最近请求", "终止指定活动请求", "返回"]);
  if (i === 0) return S.run("活动请求", () => S.get("/v1/requests/active"));
  if (i === 1) return S.run("最近请求", () => S.get("/v1/requests/recent"));
  if (i === 2) {
    const d = await S.get("/v1/requests/active");
    const arr = S.list(d.requests || d);
    if (!arr.length) return S.show("活动请求", "当前没有活动请求。");
    const labels = arr.map(x => "#" + x.id + " " + (x.method || "") + " " + (x.host || x.url || x.hostname || "未知主机"));
    const n = await S.menu("选择要终止的请求", "仅终止选中的单条活动请求。", labels);
    if (n !== null && await S.confirmed("确认终止请求", labels[n] + "\n此操作会中断对应连接。")) return S.run("终止请求结果", () => S.post("/v1/requests/kill", {id:arr[n].id}));
  }
}

async function dnsMenu() {
  const i = await S.menu("DNS 工具", "查看 DNS 缓存、执行延迟测试或清空缓存。", ["DNS 缓存详情", "DNS 延迟测试", "清空 DNS 缓存", "返回"]);
  if (i === 0) return S.run("DNS 缓存", () => S.get("/v1/dns"));
  if (i === 1) return S.run("DNS 延迟测试", () => S.post("/v1/test/dns_delay", {}));
  if (i === 2 && await S.confirmed("确认清空 DNS", "清空 Surge 当前 DNS 缓存；之后部分域名需要重新解析。")) return S.run("DNS 清理结果", () => S.post("/v1/dns/flush", {}));
}

async function modulesMenu() {
  const i = await S.menu("模块管理", "查看模块详情、开关模块。切换会立即影响模块规则与脚本。", ["模块列表与状态", "启用 / 停用模块", "查看模块完整内容", "返回"]);
  if (i === 0) return S.run("模块列表", () => S.get("/v1/modules"));
  if (i === 1) {
    const d = await S.get("/v1/modules");
    const mods = d.modules || [];
    if (!mods.length) return S.show("模块", d);
    const labels = mods.map(x => (x.enabled ? "🟢 " : "⚪ ") + x.name);
    const n = await S.menu("选择模块", "🟢=启用，⚪=停用。", labels);
    if (n === null) return;
    const m = mods[n], next = !m.enabled;
    if (await S.confirmed("确认模块操作", (next ? "启用" : "停用") + "模块：" + m.name + "？")) {
      const body = {}; body[m.name] = next;
      return S.run("模块操作结果", () => S.post("/v1/modules", body));
    }
  }
  if (i === 2) {
    const d = await S.get("/v1/modules");
    const names = (d.modules || []).map(x => x.name);
    const n = await S.menu("选择模块查看", "查看模块详细信息与源文件内容。", names);
    if (n !== null) return S.run("模块详情", () => S.get("/v1/modules/detail?name=" + encodeURIComponent(names[n])));
  }
}

async function resourcesMenu() {
  const i = await S.menu("规则与外部资源", "管理规则集、域名集、脚本、策略组列表等外部资源。", ["资源清单 / 更新时间 / 错误", "更新全部远程资源", "更新单个资源", "Surge 当前规则列表", "返回"]);
  if (i === 0) return S.run("外部资源清单", () => S.get("/v1/external_resources"));
  if (i === 1 && await S.confirmed("确认更新全部资源", "将更新当前配置和已启用模块引用的全部远程外部资源。")) return S.run("全部资源更新结果", () => S.post("/v1/external_resources/update", {key:"all"}));
  if (i === 2) {
    const d = await S.get("/v1/external_resources");
    const arr = S.list(d.defines || d.resources || []);
    const labels = arr.map(x => (x.type || "资源") + " · " + (x.path || x.key));
    const n = await S.menu("选择要更新的资源", "仅远程资源可更新；本地资源会被 Surge 跳过。", labels);
    if (n !== null && await S.confirmed("确认更新资源", arr[n].path || arr[n].key)) return S.run("单项资源更新结果", () => S.post("/v1/external_resources/update", {key:arr[n].key}));
  }
  if (i === 3) return S.run("当前规则列表", () => S.get("/v1/rules"));
}

async function profileMenu() {
  const i = await S.menu("配置文件", "默认读取脱敏配置。编辑配置分区会替换该分区全部内容，风险较高，本版只开放读取与重载。", ["读取当前配置（脱敏）", "配置分区清单", "读取指定分区", "重新加载配置", "返回"]);
  if (i === 0) return S.run("当前配置（脱敏）", () => S.get("/v1/profiles/current?sensitive=0"));
  if (i === 1) return S.run("配置分区清单", () => S.get("/v1/profiles/sections"));
  if (i === 2) {
    const v = await S.input("读取配置分区", "例如 General、Rule、Proxy Group、MITM。", [{name:"分区名称",value:"General"}]);
    if (v && v[0]) return S.run("配置分区：" + v[0], () => S.get("/v1/profiles/section?name=" + encodeURIComponent(v[0])));
  }
  if (i === 3 && await S.confirmed("确认重新加载配置", "Surge 将重新加载当前配置文件。")) return S.run("配置重载结果", () => S.post("/v1/profiles/reload", {}));
}

async function featuresMenu() {
  const items = [
    "MITM 状态 / 开关",
    "HTTP Capture 状态 / 开关",
    "Rewrite 状态 / 开关",
    "Scripting 状态 / 开关",
    "HTTP Capture 保存会话列表",
    "HTTP Capture 捕获过滤器",
    "查看某个会话的请求记录",
    "返回"
  ];
  const i = await S.menu("功能开关与 HTTP Capture", "MITM / Capture / Rewrite / Scripting 均使用 Surge 官方功能接口。Capture 还可读取保存的会话与请求。", items);
  if (i === null || i === 7) return;
  const featureMap = [
    ["MITM", "/v1/features/mitm"],
    ["HTTP Capture", "/v1/features/capture"],
    ["Rewrite", "/v1/features/rewrite"],
    ["Scripting", "/v1/features/scripting"]
  ];
  if (i < 4) {
    const [name, path] = featureMap[i];
    const current = await S.get(path);
    const enabled = !!current.enabled;
    if (await S.confirmed("确认修改 " + name, "当前：" + (enabled ? "开启" : "关闭") + "\n将切换为：" + (!enabled ? "开启" : "关闭") + "。")) {
      return S.run(name + " 操作结果", () => S.post(path, {enabled:!enabled}));
    }
    return;
  }
  if (i === 4) return S.run("HTTP Capture 保存会话", () => S.get("/v1/capture/sessions?include_size=true"));
  if (i === 5) return S.run("HTTP Capture 过滤器", () => S.get("/v1/capture/filters"));
  if (i === 6) {
    const d = await S.get("/v1/capture/sessions");
    const sessions = d.sessions || [];
    if (!sessions.length) return S.show("HTTP Capture 会话", "没有已保存的会话。请先开启 HTTP Capture 并产生请求。");
    const names = sessions.map(x => x.name + " · " + (x.requestCount || 0) + " 条请求" + (x.active ? " · 进行中" : ""));
    const n = await S.menu("选择 Capture 会话", "选择要读取请求记录的会话。", names);
    if (n !== null) {
      const name = sessions[n].name;
      return S.run("Capture 会话请求：" + name, () => S.get("/v1/capture/sessions/requests?name=" + encodeURIComponent(name) + "&offset=0&limit=100"));
    }
  }
}

async function diagnosticsMenu() {
  const i = await S.menu("系统诊断", "查看 Surge 引擎资源占用、运行时间、请求数、DNS 缓存、日志等级。", [
    "系统诊断摘要", "完整 Prometheus 指标", "查看日志等级", "修改日志等级", "返回"
  ]);
  if (i === 0) return S.run("系统诊断摘要", async () => {
    const raw = await S.request("/v1/metrics", "GET", null, true);
    const vals = {};
    raw.split(/\\r?\\n/).forEach(line => {
      if (!line || line.startsWith("#")) return;
      const m = line.match(/^([a-zA-Z0-9_]+)(?:\\{[^}]*\\})?\\s+([-+0-9.eE]+)$/);
      if (m) vals[m[1]] = Number(m[2]);
    });
    const fmtDuration = n => {
      n = Math.floor(Number(n || 0));
      const d=Math.floor(n/86400), h=Math.floor(n%86400/3600), min=Math.floor(n%3600/60), sec=n%60;
      return (d?d+"天 ":"") + h+"小时 "+min+"分 "+sec+"秒";
    };
    return {
      "Surge 引擎内存":S.fmtBytes(vals.surge_memory_bytes),
      "引擎运行时间":fmtDuration(vals.surge_uptime_seconds),
      "活动请求数":vals.surge_active_requests,
      "DNS 缓存数":vals.surge_dns_cache_entries,
      "活动封禁数":vals.surge_active_bans,
      "原始指标":raw
    };
  });
  if (i === 1) return S.run("完整 Prometheus 指标", () => S.request("/v1/metrics", "GET", null, true));
  if (i === 2) return S.run("日志与诊断设置", () => S.get("/v1/diagnostic-settings"));
  if (i === 3) {
    const d = await S.get("/v1/diagnostic-settings");
    const v = await S.input("修改日志等级", "支持 info / notify / warning / error / verbose。", [{name:"log-level",value:d["log-level"] || "verbose"}]);
    if (v && v[0] && await S.confirmed("确认修改日志等级", "设置为 " + v[0] + "？")) {
      return S.run("日志等级修改结果", () => S.post("/v1/diagnostic-settings", {"log-level":v[0]}));
    }
  }
}

async function otherMenu() {
  const i = await S.menu("其他", "GeoIP / ASN、坨坨云套餐与 API 连接安全设置。", [
    "GeoIP / ASN 查询", "坨坨云套餐信息", "API 连接设置", "返回"
  ]);
  if (i === 0) return geoipMenu();
  if (i === 1) return airportMenu();
  if (i === 2) return settingsMenu();
}

async function scriptsMenu() {
  const i = await S.menu("脚本管理", "查看脚本配置；可立即运行已配置的 cron 脚本。", ["脚本列表", "立即运行 Cron 脚本", "返回"]);
  if (i === 0) return S.run("脚本列表", () => S.get("/v1/scripting"));
  if (i === 1) {
    const d = await S.get("/v1/scripting");
    const scripts = S.list(d.scripts || d);
    const cron = scripts.filter(x => (x.type || "").toLowerCase() === "cron");
    if (!cron.length) return S.show("Cron 脚本", "没有识别到 cron 类型脚本。可先查看完整脚本列表确认返回字段。");
    const names = cron.map(x => x.name || x.script_name);
    const n = await S.menu("选择 Cron 脚本", "立即执行会触发脚本中的任务。", names);
    if (n !== null && await S.confirmed("确认执行脚本", "立即运行 " + names[n] + "？")) return S.run("Cron 脚本执行结果", () => S.post("/v1/scripting/cron/evaluate", {script_name:names[n]}));
  }
}

async function geoipMenu() {
  const v = await S.input("IP / ASN 查询", "查询 IP 所属国家、ASN 和组织。", [{name:"IP 地址",value:"1.1.1.1"}]);
  if (v && v[0]) return S.run("GeoIP 查询", () => S.get("/v1/geoip?ip=" + encodeURIComponent(v[0])));
}

async function airportMenu() {
  if (!airportToken) {
    const v = await S.input("坨坨云授权", "输入机场订阅接口要求的 Authorization 值。仅保存在本机 Keychain。", [{name:"Authorization",secure:true}]);
    if (!v || !v[0]) return;
    airportToken = v[0]; Keychain.set(KEY_AIRPORT, airportToken);
  }
  try {
    const req = new Request(AIRPORT_API); req.method = "GET"; req.timeoutInterval = TIMEOUT;
    req.headers = {"Authorization":airportToken, "Accept":"application/json"};
    const d = await req.loadJSON();
    await S.show("坨坨云套餐信息", d);
  } catch(e) {
    const n = await S.menu("机场接口请求失败", String(e), ["重新输入 Authorization", "返回"]);
    if (n === 0) { Keychain.remove(KEY_AIRPORT); airportToken = ""; return airportMenu(); }
  }
}

async function settingsMenu() {
  const i = await S.menu("连接与安全设置", "密钥保存在 iOS Keychain。不要将 X-Key 或机场授权发给他人。", ["查看当前 API 地址", "修改 API 地址", "更新 Surge X-Key", "更新坨坨云 Authorization", "清除本机保存的授权", "返回"]);
  if (i === 0) return S.show("当前连接设置", {apiBase, apiKeySaved:!!apiKey, airportAuthorizationSaved:!!airportToken});
  if (i === 1) {
    const v = await S.input("修改 API 地址", "默认 https://127.0.0.1:6171", [{name:"API Base",value:apiBase}]);
    if (v && v[0]) { apiBase = v[0].replace(/\/+$/, ""); Keychain.set(KEY_BASE, apiBase); }
  }
  if (i === 2) {
    const v = await S.input("更新 Surge X-Key", "只保存到本机 Keychain。", [{name:"X-Key",secure:true}]);
    if (v && v[0]) { apiKey = v[0]; Keychain.set(KEY_API, apiKey); }
  }
  if (i === 3) {
    const v = await S.input("更新机场授权", "只保存到本机 Keychain。", [{name:"Authorization",secure:true}]);
    if (v && v[0]) { airportToken = v[0]; Keychain.set(KEY_AIRPORT, airportToken); }
  }
  if (i === 4 && await S.confirmed("确认清除授权", "将删除本机保存的 Surge X-Key 和机场 Authorization。")) {
    [KEY_API, KEY_AIRPORT].forEach(k => { if (Keychain.contains(k)) Keychain.remove(k); });
    apiKey = ""; airportToken = "";
  }
}

async function main() {
  if (!(await setup())) return;
  while (true) {
    const i = await S.menu("Surge 6.x · 详细控制中心",
      "iPhone / iOS 专用控制台\nAPI：" + apiBase + "\n凭据：保存在本机 Keychain",
      ["📊 运行总览", "🌐 网络流量", "🧭 策略管理", "🔎 请求监控", "🧩 功能开关", "🛠 模块管理", "📚 规则资源", "🧾 配置文件", "📡 DNS", "📜 脚本", "🧠 系统诊断", "☁️ 其他", "退出"]);
    if (i === null || i === 12) break;
    if (i === 0) await S.run("运行总览", overview);
    if (i === 1) await networkMenu();
    if (i === 2) await policiesMenu();
    if (i === 3) await requestsMenu();
    if (i === 4) await featuresMenu();
    if (i === 5) await modulesMenu();
    if (i === 6) await resourcesMenu();
    if (i === 7) await profileMenu();
    if (i === 8) await dnsMenu();
    if (i === 9) await scriptsMenu();
    if (i === 10) await diagnosticsMenu();
    if (i === 11) await otherMenu();
  }
}

await main();
