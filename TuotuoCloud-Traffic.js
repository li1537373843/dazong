// Tuotuo Cloud traffic panel for Surge 6
// The Authorization token is supplied locally through the module parameter.
// Never commit the token to GitHub.

// Node speed panel: uses Surge's built-in local API, not an external server.
if ($input && $input.panelName === "TuotuoCloud-NodeSpeed") {
  const details = $surge.selectGroupDetails() || {};
  const decisions = details.decisions || {};
  const groupName = decisions["节点选择"] ? "节点选择" : Object.keys(decisions)[0];
  const nodeName = groupName ? decisions[groupName] : null;
  const finishNode = (content, style) => $done({
    title: "坨坨云 · 当前节点速率",
    content: content,
    style: style || "info",
    icon: "arrow.up.arrow.down.circle.fill",
    "icon-color": "#5B9FE8"
  });
  if (!nodeName) {
    finishNode("暂时无法识别当前策略组或节点。\n请确认 Surge 中存在「节点选择」策略组。", "alert");
  } else {
    $httpAPI("GET", "/v1/traffic", null, (traffic) => {
      if (!traffic || !traffic.connector) {
        finishNode("已识别当前节点：" + nodeName + "\n但当前 Surge 未返回 connector 策略流量统计。", "alert");
        return;
      }
      const connector = traffic.connector;
      let entry = connector[nodeName];
      if (!entry && Array.isArray(connector)) {
        entry = connector.find(x => x && (x.policy === nodeName || x.name === nodeName));
      }
      if (!entry) {
        finishNode("当前节点：" + nodeName + "\n未找到该节点的独立流量计数。\n可能是当前连接尚无流量，或该节点统计结构与预期不同。", "info");
        return;
      }
      const findNum = (obj, keys) => {
        if (!obj || typeof obj !== "object") return null;
        for (const k of keys) if (obj[k] !== undefined && Number.isFinite(Number(obj[k]))) return Number(obj[k]);
        return null;
      };
      const down = findNum(entry, ["in", "download", "bytesIn", "received", "rx", "downloadBytes"]);
      const up = findNum(entry, ["out", "upload", "bytesOut", "sent", "tx", "uploadBytes"]);
      if (down === null || up === null) {
        finishNode("当前节点：" + nodeName + "\n已取得节点统计记录，但无法识别上传/下载累计字段。\n请把 GET /v1/traffic 的 connector 内容发我（隐藏隐私信息），我来适配。", "alert");
        return;
      }
      const now = Date.now();
      const storeKey = "tuotuo_node_rate_" + nodeName.replace(/[^a-zA-Z0-9_-]/g, "_");
      let prev = null;
      try { prev = JSON.parse($persistentStore.read(storeKey) || "null"); } catch (e) {}
      $persistentStore.write(JSON.stringify({down: down, up: up, time: now}), storeKey);
      let downRate = 0, upRate = 0, interval = 0;
      if (prev && now > prev.time && down >= prev.down && up >= prev.up) {
        interval = (now - prev.time) / 1000;
        downRate = (down - prev.down) / interval;
        upRate = (up - prev.up) / interval;
      }
      const speed = n => n >= 1024*1024 ? (n/1024/1024).toFixed(2)+" MB/s" : (n/1024).toFixed(1)+" KB/s";
      const content = "当前策略组：" + groupName + "\n" +
        "当前节点：" + nodeName + "\n\n" +
        "下载速度：" + (interval ? speed(downRate) : "采样中…") + "\n" +
        "上传速度：" + (interval ? speed(upRate) : "采样中…") + "\n\n" +
        "统计方式：节点累计流量差值 / 时间\n" +
        (interval ? "采样间隔：" + interval.toFixed(1) + " 秒" : "再次刷新后开始计算速率");
      finishNode(content, "good");
    });
  }
} else {

const token = ($argument || "").trim();
const finish = (content, style) => $done({
  title: "坨坨云 · 流量监控",
  content: content,
  style: style || "info",
  icon: "chart.bar.fill",
  "icon-color": "#5B9FE8"
});

if (!token) {
  finish("请先编辑模块参数，填写坨坨云登录后的 Authorization 值。\n不要填写 Cookie，也不要把 Token 提交到 GitHub。", "alert");
} else {
  $httpClient.get({
    url: "https://cf.tuotuoyun.fyi/api/v1/user/getSubscribe",
    headers: {
      "Accept": "application/json, text/plain, */*",
      "Authorization": token,
      "Referer": "https://cf.tuotuoyun.fyi/"
    },
    timeout: 12
  }, (error, response, body) => {
    if (error) {
      finish("读取失败：网络请求错误。\n请检查网络后刷新面板。", "error");
      return;
    }
    if (!response || response.status !== 200) {
      finish("读取失败：HTTP " + (response ? response.status : "无响应") + "\n请检查 Authorization 是否已过期，并重新登录获取。", "error");
      return;
    }
    let json;
    try {
      json = JSON.parse(body);
    } catch (e) {
      finish("读取失败：服务器返回内容不是有效 JSON。", "error");
      return;
    }
    const d = json && json.data;
    if (!d || typeof d.transfer_enable !== "number") {
      finish("接口返回中没有找到套餐流量字段。\n请检查账号状态或接口是否变化。", "error");
      return;
    }
    const uploaded = Number(d.u || 0);
    const downloaded = Number(d.d || 0);
    const total = Number(d.transfer_enable || 0);
    const used = uploaded + downloaded;
    const remaining = Math.max(0, total - used);
    const gib = 1024 * 1024 * 1024;
    const fmt = n => (n / gib).toFixed(2) + " GB";
    const percent = total > 0 ? Math.min(100, used / total * 100) : 0;
    const barCount = 12;
    const filled = Math.round(percent / 100 * barCount);
    const bar = "▰".repeat(filled) + "▱".repeat(barCount - filled);
    const expiry = d.expired_at ? new Date(Number(d.expired_at) * 1000) : null;
    const expiryText = expiry && !isNaN(expiry.getTime())
      ? expiry.getFullYear() + "-" + String(expiry.getMonth()+1).padStart(2,"0") + "-" + String(expiry.getDate()).padStart(2,"0")
      : "未知";
    const resetDay = d.reset_day ? "每月 " + d.reset_day + " 日" : "未知";
    const planName = d.plan && d.plan.name ? d.plan.name : "套餐";
    const content =
      "套餐：" + planName + "\n" +
      "剩余流量：" + fmt(remaining) + "\n" +
      "已用流量：" + fmt(used) + "\n" +
      "总流量：" + fmt(total) + "\n" +
      bar + " " + percent.toFixed(1) + "%\n\n" +
      "上传：" + fmt(uploaded) + "\n" +
      "下载：" + fmt(downloaded) + "\n" +
      "到期时间：" + expiryText + "\n" +
      "流量重置：" + resetDay + "\n" +
      "设备：" + (d.alive_ip == null ? "未知" : d.alive_ip) + " / " + (d.device_limit || (d.plan && d.plan.device_limit) || "未知") + "\n\n" +
      "更新：" + new Date().toLocaleString();
    finish(content, remaining <= total * 0.1 ? "alert" : "good");
  });
}

}
