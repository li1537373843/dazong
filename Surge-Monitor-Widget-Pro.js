// Surge 6.x · 详细中号桌面监控组件 Pro
// 基于已验证可运行的 Surge-Monitor-Widget-Fixed.js 扩展。
// 组件只负责展示；点击跳转到 Surge-Control-Center-Pro。
// 密钥只从本机 Keychain 读取，不写入脚本。

const API = "https://127.0.0.1:6171";
const AIRPORT = "https://cf.tuotuoyun.fyi/api/v1/user/getSubscribe";
const KEY_NAME = "surge_widget_x_key";
const TOKEN_NAME = "tuotuo_widget_authorization";
const CONTROL_SCRIPT = "Surge-Control-Center-Pro";

const w = new ListWidget();
w.backgroundColor = new Color("#101722");
w.setPadding(12, 13, 10, 13);
w.url = "scriptable:///run?scriptName=" + encodeURIComponent(CONTROL_SCRIPT);

function txt(s, size, color, bold) {
  const t = w.addText(String(s));
  t.font = bold ? Font.boldSystemFont(size || 10) : Font.systemFont(size || 9);
  t.textColor = new Color(color || "#EAF0F7");
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.72;
  return t;
}
function gap(n) { w.addSpacer(n || 3); }
function fmt(n) {
  n = Number(n || 0);
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return n.toFixed(i ? 1 : 0) + " " + units[i];
}
function parse(s) { try { return JSON.parse(s); } catch (_) { return null; } }
async function get(url, headers) {
  const r = new Request(url);
  r.method = "GET";
  r.headers = headers || {};
  r.timeoutInterval = 12;
  const body = await r.loadString();
  const status = r.response ? r.response.statusCode : 0;
  if (status < 200 || status >= 300) throw new Error("HTTP " + status);
  return body;
}
async function getJSON(path, key) {
  const s = await get(API + path, {"X-Key":key, "Accept":"application/json"});
  const v = parse(s);
  if (v === null) throw new Error("响应格式异常");
  return v;
}
function arr(v) {
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") return Object.keys(v).map(k => v[k]);
  return [];
}
function metric(text, name) {
  const lines = text.split(/\r?\n/);
  const line = lines.find(x => x.indexOf(name) === 0 && !x.startsWith("#"));
  if (!line) return null;
  const m = line.trim().split(/\s+/);
  return m.length > 1 ? Number(m[m.length - 1]) : null;
}
function bytes(n) { return n === null || !Number.isFinite(n) ? "—" : fmt(n); }

async function main() {
  txt("SURGE 6  ·  实时控制台", 13, "#F3F7FC", true);
  gap(3);

  const keyExists = Keychain.contains(KEY_NAME);
  if (!keyExists) {
    txt("● API 未配置：先运行控制中心设置 X-Key", 9, "#FFB65C", true);
  } else {
    const key = Keychain.get(KEY_NAME);
    try {
      const results = await Promise.all([
        getJSON("/v1/outbound", key).catch(e => ({_error:String(e)})),
        getJSON("/v1/traffic/speed", key).catch(e => ({_error:String(e)})),
        getJSON("/v1/policy_groups", key).catch(e => ({_error:String(e)})),
        getJSON("/v1/requests/active", key).catch(e => ({_error:String(e)})),
        getJSON("/v1/modules", key).catch(e => ({_error:String(e)})),
        get("/v1/metrics", {"X-Key":key, "Accept":"text/plain"}).catch(e => "")
      ]);

      const outbound = results[0], speed = results[1], policies = results[2];
      const requests = results[3], modules = results[4], metrics = results[5];

      if (outbound._error) {
        txt("● Surge API 连接失败", 10, "#FF7777", true);
        txt(outbound._error.slice(0, 42), 8, "#9AA9BA");
      } else {
        const mode = outbound.mode || outbound.outbound || "未知模式";
        txt("● API 已连接    模式：" + mode, 9, "#42D69A", true);
        if (!speed._error) {
          txt("↓ " + fmt(speed.in) + "/s     ↑ " + fmt(speed.out) + "/s", 12, "#EAF0F7", true);
        } else {
          txt("实时速率：暂不可读取", 9, "#9AA9BA");
        }

        const groups = arr(policies.groups || policies["policy-groups"] || policies);
        const reqs = arr(requests.requests || requests);
        const mods = arr(modules.modules || modules);
        const enabled = mods.filter(x => x && x.enabled === true).length;

        let globalPolicy = "";
        try {
          const g = await getJSON("/v1/outbound/global", key);
          globalPolicy = g.policy ? " · 全局：" + g.policy : "";
        } catch (_) {}

        txt("策略组：" + groups.length + globalPolicy, 9, "#AFC2D6");
        txt("活动请求：" + reqs.length + "    模块：" + enabled + "/" + mods.length + " 已启用", 9, "#AFC2D6");

        if (metrics) {
          const mem = metric(metrics, "surge_memory_usage_bytes");
          const dns = metric(metrics, "surge_dns_cache_entries");
          const up = metric(metrics, "surge_uptime_seconds");
          const parts = [];
          if (mem !== null) parts.push("内存 " + fmt(mem));
          if (dns !== null) parts.push("DNS " + dns);
          if (up !== null) parts.push("运行 " + Math.floor(up / 3600) + "h");
          if (parts.length) txt(parts.join("   "), 8, "#8297AC");
        }
      }
    } catch (e) {
      txt("● 读取 Surge 数据失败", 10, "#FF7777", true);
      txt(String(e).slice(0, 48), 8, "#9AA9BA");
    }
  }

  gap(4);
  txt("坨坨云套餐", 9, "#F3F7FC", true);
  if (Keychain.contains(TOKEN_NAME)) {
    try {
      const raw = await get(AIRPORT, {
        "Authorization":Keychain.get(TOKEN_NAME),
        "Referer":"https://cf.tuotuoyun.fyi/"
      });
      const data = parse(raw);
      if (!data) throw new Error("套餐响应格式异常");
      const d = data.data || {};
      const total = Number(d.transfer_enable || 0);
      const used = Number(d.u || 0) + Number(d.d || 0);
      txt("剩余 " + fmt(Math.max(0, total - used)) + " / " + fmt(total) + "    已用 " + fmt(used), 9, "#42D69A", true);
      if (d.expired_at) txt("到期：" + new Date(Number(d.expired_at) * 1000).toLocaleDateString(), 8, "#8297AC");
    } catch (e) {
      txt("套餐读取失败：" + String(e).slice(0, 35), 8, "#FF7777");
    }
  } else {
    txt("未配置机场授权（可在控制中心设置）", 8, "#8297AC");
  }

  gap(2);
  txt("点击打开详细控制中心  ·  " + new Date().toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"}), 8, "#8297AC");
  w.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);
}

try {
  await main();
} catch (e) {
  txt("组件运行异常", 12, "#FF7777", true);
  txt(String(e), 8, "#EAF0F7");
}
if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
