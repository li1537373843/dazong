// Surge Loon Radar · MCP 连接核验
// Scriptable 版；只读取 MCP 能力清单，不修改 Surge 配置。
// API Key 仅保存在本机 Scriptable Keychain，不会上传到 GitHub。
const BASE = "https://127.0.0.1:6171";
const ENDPOINT = BASE + "/v1/mcp";
const KEY_SLOT = "surge_loon_radar_x_key_v1";

async function askKey() {
  if (Keychain.contains(KEY_SLOT)) {
    const a = new Alert();
    a.title = "Surge MCP";
    a.message = "检测到本机已保存 X-Key。";
    a.addAction("使用已保存的 Key");
    a.addAction("重新输入");
    a.addCancelAction("取消");
    const n = await a.present();
    if (n === 0) return Keychain.get(KEY_SLOT);
    if (n !== 1) return null;
  }
  const a = new Alert();
  a.title = "输入 Surge MCP X-Key";
  a.message = "从 Surge 的 HTTP API / MCP 设置中复制 X-Key。不要把 Key 发给他人。";
  a.addSecureTextField("X-Key");
  a.addAction("保存并测试");
  a.addCancelAction("取消");
  if (await a.present() !== 0) return null;
  const key = a.textFieldValue(0).trim();
  if (!key) throw new Error("X-Key 不能为空");
  Keychain.set(KEY_SLOT, key);
  return key;
}

function parsePayload(raw) {
  const blocks = raw.split(/\r?\n\r?\n/);
  const found = [];
  for (const block of blocks) {
    const data = block.split(/\r?\n/)
      .filter(line => line.startsWith("data:"))
      .map(line => line.slice(5).trim())
      .join("\n");
    const candidate = data || block.trim();
    if (!candidate || candidate === "[DONE]") continue;
    try { found.push(JSON.parse(candidate)); } catch (_) {}
  }
  return found;
}

async function rpc(key, method, params, id) {
  const req = new Request(ENDPOINT);
  req.method = "POST";
  req.allowInsecureRequest = true;
  req.timeoutInterval = 12;
  req.headers = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
    "X-Key": key
  };
  req.body = JSON.stringify({jsonrpc:"2.0", id, method, params});
  const raw = await req.loadString();
  const status = req.response ? req.response.statusCode : 0;
  const messages = parsePayload(raw);
  const msg = messages.find(x => x && (x.id === id || x.error));
  if (status === 401 || status === 403) throw new Error("授权失败：请检查 Surge X-Key 和 MCP 权限");
  if (status < 200 || status >= 300) throw new Error("HTTP 状态异常：" + status);
  if (!msg) throw new Error("服务有响应，但没有找到 JSON-RPC 回复；响应类型可能与当前探测器不兼容");
  if (msg.error) throw new Error("MCP 错误 " + msg.error.code + "：" + msg.error.message);
  return msg.result;
}

async function main() {
  const key = await askKey();
  if (!key) return;
  const a = new Alert();
  a.title = "正在检查 Surge MCP";
  a.message = "连接本机 HTTPS API，读取 MCP 初始化信息和工具清单……";
  a.addAction("继续");
  await a.present();
  try {
    const init = await rpc(key, "initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: {name:"Surge-LoonRadar-MCP-Check", version:"1.0.0"}
    }, 1);
    const req = new Request(ENDPOINT);
    req.method = "POST";
    req.allowInsecureRequest = true;
    req.timeoutInterval = 8;
    req.headers = {
      "Content-Type":"application/json",
      "Accept":"application/json, text/event-stream",
      "X-Key":key
    };
    req.body = JSON.stringify({jsonrpc:"2.0", method:"notifications/initialized"});
    try { await req.load(); } catch (_) {}
    const listed = await rpc(key, "tools/list", {}, 2);
    const tools = Array.isArray(listed.tools) ? listed.tools : [];
    const names = tools.map(t => t.name).filter(Boolean);
    const lines = [
      "连接成功",
      "地址：" + ENDPOINT,
      "协议版本：" + (init.protocolVersion || "服务端未返回"),
      "服务端：" + (init.serverInfo && init.serverInfo.name || "未提供名称"),
      "工具数量：" + names.length,
      "",
      "可用工具：",
      ...(names.length ? names : ["（服务端未返回工具列表）"])
    ];
    const result = new Alert();
    result.title = "Surge MCP 检查结果";
    result.message = lines.join("\n");
    result.addAction("完成");
    await result.present();
    Script.setShortcutOutput(lines.join("\n"));
  } catch (e) {
    const result = new Alert();
    result.title = "Surge MCP 检查失败";
    result.message = String(e && e.message || e) + "\n\n已保存的 Key 仍只在本机 Keychain。请勿截图或发送 Key。";
    result.addAction("完成");
    await result.present();
    Script.setShortcutOutput("失败：" + String(e && e.message || e));
  }
}
await main();
