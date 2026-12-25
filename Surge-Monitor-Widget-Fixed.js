// Surge 6.x + 坨坨云 · 极简兼容版中号组件
// 新建独立脚本，避免旧脚本/同名副本继续被桌面组件调用。
// 所有文字只通过 ListWidget.addText 创建，不使用 Stack.addText。

const API = "https://127.0.0.1:6171";
const AIRPORT = "https://cf.tuotuoyun.fyi/api/v1/user/getSubscribe";
const KEY_NAME = "surge_widget_x_key";
const TOKEN_NAME = "tuotuo_widget_authorization";

const w = new ListWidget();
w.backgroundColor = new Color("#101722");
w.setPadding(14, 14, 14, 14);
w.url = "scriptable:///run?scriptName=Surge-Monitor-Widget-Fixed";

function line(value, size, color, bold) {
  const t = w.addText(String(value));
  t.font = bold ? Font.boldSystemFont(size || 10) : Font.systemFont(size || 10);
  t.textColor = new Color(color || "#F3F6FA");
  t.lineLimit = 1;
  return t;
}
function spacer(n) { w.addSpacer(n || 4); }
function fmtBytes(n) {
  n = Number(n || 0);
  if (n >= 1073741824) return (n / 1073741824).toFixed(2) + " GB";
  if (n >= 1048576) return (n / 1048576).toFixed(2) + " MB";
  if (n >= 1024) return (n / 1024).toFixed(1) + " KB";
  return Math.round(n) + " B";
}
function parse(s) { try { return JSON.parse(s); } catch (_) { return null; } }
async function request(url, headers) {
  const req = new Request(url);
  req.method = "GET";
  req.headers = headers || {};
  req.timeoutInterval = 12;
  const body = await req.loadString();
  if (req.response && req.response.statusCode >= 400) throw new Error("HTTP " + req.response.statusCode);
  const data = parse(body);
  if (!data) throw new Error("响应不是 JSON");
  return data;
}

async function main() {
  line("SURGE · 网络监控", 14, "#F3F6FA", true);
  spacer(5);

  const hasKey = Keychain.contains(KEY_NAME);
  const hasToken = Keychain.contains(TOKEN_NAME);
  if (!hasKey) {
    line("尚未设置 Surge X-Key", 11, "#FFB65C", true);
    line("请先在 Scriptable 中运行控制中心设置连接信息", 9, "#8D9BAD");
  } else {
    const key = Keychain.get(KEY_NAME);
    try {
      const speed = await request(API + "/v1/traffic/speed", { "X-Key": key });
      line("Surge API：已连接", 10, "#42D69A", true);
      spacer(3);
      line("↓ 下载：" + fmtBytes(speed.in) + "/s", 12, "#56B9FF", true);
      line("↑ 上传：" + fmtBytes(speed.out) + "/s", 12, "#42D69A", true);
    } catch (e) {
      line("Surge API：连接失败", 10, "#FF7777", true);
      line(String(e).slice(0, 48), 8, "#8D9BAD");
    }
  }

  spacer(6);
  line("坨坨云套餐", 11, "#F3F6FA", true);
  if (!hasToken) {
    line("未设置机场 Authorization（可选）", 9, "#8D9BAD");
  } else {
    try {
      const data = await request(AIRPORT, {
        "Authorization": Keychain.get(TOKEN_NAME),
        "Referer": "https://cf.tuotuoyun.fyi/"
      });
      const d = data.data || {};
      const total = Number(d.transfer_enable || 0);
      const used = Number(d.u || 0) + Number(d.d || 0);
      line("剩余：" + fmtBytes(Math.max(0, total - used)), 11, "#42D69A", true);
      line("已用：" + fmtBytes(used) + " / 总量：" + fmtBytes(total), 9, "#8D9BAD");
      if (d.expired_at) line("到期：" + new Date(Number(d.expired_at) * 1000).toLocaleDateString(), 9, "#8D9BAD");
    } catch (e) {
      line("套餐读取失败：" + String(e).slice(0, 38), 8, "#FF7777");
    }
  }
  spacer(5);
  line("更新：" + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), 8, "#8D9BAD");
  w.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);
}

try {
  await main();
} catch (e) {
  // 出错时仍只向 ListWidget 根容器写入文本。
  line("组件运行失败", 13, "#FF7777", true);
  line(String(e), 9, "#F3F6FA");
}
if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
