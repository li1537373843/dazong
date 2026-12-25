// Surge Loon Radar · MCP 参数结构导出
// 只读取 tools/list，不调用任何会修改配置或策略的工具。
const BASE = "https://127.0.0.1:6171";
const ENDPOINT = BASE + "/v1/mcp";
const KEY_SLOT = "surge_loon_radar_x_key_v1";

async function getKey() {
  if (Keychain.contains(KEY_SLOT)) {
    const a = new Alert();
    a.title = "Surge MCP";
    a.message = "使用之前保存在本机 Keychain 的 X-Key？";
    a.addAction("使用已保存 Key");
    a.addAction("重新输入");
    a.addCancelAction("取消");
    const n = await a.present();
    if (n === 0) return Keychain.get(KEY_SLOT);
    if (n !== 1) return null;
  }
  const a = new Alert();
  a.title = "Surge MCP X-Key";
  a.addSecureTextField("X-Key");
  a.addAction("保存并读取");
  a.addCancelAction("取消");
  if (await a.present() !== 0) return null;
  const key = a.textFieldValue(0).trim();
  if (!key) throw new Error("X-Key 不能为空");
  Keychain.set(KEY_SLOT, key);
  return key;
}

function parseMessages(raw) {
  const out = [];
  for (const block of raw.split(/\r?\n\r?\n/)) {
    const data = block.split(/\r?\n/)
      .filter(x => x.startsWith("data:"))
      .map(x => x.slice(5).trim()).join("\n");
    const candidate = data || block.trim();
    if (!candidate || candidate === "[DONE]") continue;
    try { out.push(JSON.parse(candidate)); } catch (_) {}
  }
  return out;
}

async function callMCP(key, body, expectedId) {
  const req = new Request(ENDPOINT);
  req.method = "POST";
  req.allowInsecureRequest = true;
  req.timeoutInterval = 15;
  req.headers = {
    "Content-Type":"application/json",
    "Accept":"application/json, text/event-stream",
    "X-Key":key
  };
  req.body = JSON.stringify(body);
  const raw = await req.loadString();
  const status = req.response ? req.response.statusCode : 0;
  if (status === 401 || status === 403) throw new Error("X-Key 授权失败");
  if (status < 200 || status >= 300) throw new Error("HTTP 状态：" + status);
  const messages = parseMessages(raw);
  const msg = messages.find(x => x && (x.id === expectedId || x.error));
  if (!msg) throw new Error("没有识别到 JSON-RPC 响应：" + raw.slice(0,500));
  if (msg.error) throw new Error(msg.error.message || JSON.stringify(msg.error));
  return msg.result;
}

async function main() {
  const key = await getKey();
  if (!key) return;
  try {
    await callMCP(key, {
      jsonrpc:"2.0", id:1, method:"initialize",
      params:{
        protocolVersion:"2025-03-26",
        capabilities:{},
        clientInfo:{name:"Surge-LoonRadar-Schema-Reader",version:"1.0.0"}
      }
    }, 1);
    const listed = await callMCP(key, {
      jsonrpc:"2.0", id:2, method:"tools/list", params:{}
    }, 2);
    const all = Array.isArray(listed.tools) ? listed.tools : [];
    const wanted = new Set([
      "get_status","get_network_summary","get_environment",
      "list_policy_groups","list_policies","get_policy_detail",
      "get_proxy_runtime_status","list_requests","get_captured_body",
      "dns_lookup","geoip_lookup","match_rule","test_policy_group",
      "test_all_policies","test_policy_bandwidth","test_network",
      "http_probe","run_diagnostics","get_logs","get_diagnostic_settings",
      "get_capture_filters","get_capture_session_body","list_capture_sessions",
      "list_capture_session_requests"
    ]);
    const selected = all.filter(t => wanted.has(t.name));
    const result = {
      serverToolCount: all.length,
      selectedToolCount: selected.length,
      tools: selected
    };
    const output = JSON.stringify(result, null, 2);
    Pasteboard.copyString(output);
    const a = new Alert();
    a.title = "参数结构已复制";
    a.message = "已读取 " + selected.length + " 个重点工具的完整 inputSchema，并复制到剪贴板。\n\n请回到聊天直接粘贴内容。不要粘贴 X-Key。";
    a.addAction("完成");
    await a.present();
    Script.setShortcutOutput(output);
  } catch (e) {
    const a = new Alert();
    a.title = "读取失败";
    a.message = String(e && e.message || e);
    a.addAction("完成");
    await a.present();
  }
}
await main();
