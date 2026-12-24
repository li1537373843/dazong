// Tuotuo Cloud + Surge live traffic panel
// Credentials are supplied through local Surge module arguments only.
// Never commit Authorization or X-Key values to GitHub.
const args = ($argument || "").split(",");
const token = (args[0] || "").trim();
const apiKey = (args[1] || "").trim();
const apiPort = (args[2] || "6171").trim() || "6171";
const apiBase = "https://127.0.0.1:" + apiPort;
const storageKey = "tuotuo_policy_traffic_v1";

const finish = (content, style) => $done({
  title: "坨坨云 · 流量与实时网速",
  content: content,
  style: style || "info",
  icon: "chart.bar.fill",
  "icon-color": "#5B9FE8"
});
const fmtBytes = n => {
  n = Number(n || 0);
  if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(2) + " MB/s";
  if (n >= 1024) return (n / 1024).toFixed(1) + " KB/s";
  return n.toFixed(0) + " B/s";
};
const fmtGB = n => (Number(n || 0) / 1073741824).toFixed(2) + " GB";
const apiGet = (path, callback, timeout) => $httpClient.get({
  url: apiBase + path,
  headers: { "X-Key": apiKey, "Accept": "application/json, text/plain, */*" },
  timeout: timeout || 8
}, callback);

if (!token) {
  finish("请在模块参数中填写坨坨云 Authorization。", "alert");
} else if (!apiKey) {
  finish("请在模块参数中填写 Surge HTTP API 的 X-Key。\n不要把密钥提交到 GitHub。", "alert");
} else {
  let doneCount = 0;
  let subText = "正在读取坨坨云套餐…";
  let speedText = "正在读取 Surge 实时总速率…";
  let nodeText = "正在读取当前节点…";
  let policyText = "正在计算节点独立速率…";
  let finalStyle = "good";
  const complete = () => {
    doneCount++;
    if (doneCount < 4) return;
    finish(
      subText + "\n\n" + nodeText + "\n\n" + speedText + "\n\n" +
      policyText + "\n\n更新：" + new Date().toLocaleString(),
      finalStyle
    );
  };

  // Airport subscription information.
  $httpClient.get({
    url: "https://cf.tuotuoyun.fyi/api/v1/user/getSubscribe",
    headers: {
      "Accept": "application/json, text/plain, */*",
      "Authorization": token,
      "Referer": "https://cf.tuotuoyun.fyi/"
    },
    timeout: 12
  }, (error, response, body) => {
    if (error || !response || response.status !== 200) {
      subText = "坨坨云读取失败：" + (error || ("HTTP " + (response ? response.status : "无响应")));
      finalStyle = "alert";
    } else {
      try {
        const d = JSON.parse(body).data;
        if (!d || typeof d.transfer_enable !== "number") throw new Error("缺少流量字段");
        const uploaded = Number(d.u || 0);
        const downloaded = Number(d.d || 0);
        const total = Number(d.transfer_enable || 0);
        const used = uploaded + downloaded;
        const remaining = Math.max(0, total - used);
        const percent = total > 0 ? Math.min(100, used / total * 100) : 0;
        const expiry = d.expired_at ? new Date(Number(d.expired_at) * 1000) : null;
        const expiryText = expiry && !isNaN(expiry.getTime())
          ? expiry.getFullYear() + "-" + String(expiry.getMonth()+1).padStart(2,"0") + "-" + String(expiry.getDate()).padStart(2,"0")
          : "未知";
        subText = "【坨坨云 · " + ((d.plan && d.plan.name) || "套餐") + "】\n" +
          "剩余：" + fmtGB(remaining) + " / " + fmtGB(total) + "\n" +
          "已用：" + fmtGB(used) + "（" + percent.toFixed(1) + "%）\n" +
          "上传累计：" + fmtGB(uploaded) + "  下载累计：" + fmtGB(downloaded) + "\n" +
          "到期：" + expiryText + "  重置：每月 " + (d.reset_day || "?") + " 日";
      } catch (e) {
        subText = "坨坨云数据解析失败：" + e.message;
        finalStyle = "alert";
      }
    }
    complete();
  });

  // Total interface speed and its 60-second history.
  apiGet("/v1/traffic/speed", (error, response, body) => {
    if (error || !response || response.status !== 200) {
      speedText = "【Surge 实时总速率】读取失败：" +
        (error || ("HTTP " + (response ? response.status : "无响应")));
      finalStyle = "alert";
    } else {
      try {
        const s = JSON.parse(body);
        const spark = arr => {
          const chars = "▁▂▃▄▅▆▇█";
          const vals = (Array.isArray(arr) ? arr : []).slice(-30);
          if (!vals.length) return "暂无";
          const max = Math.max.apply(null, vals.concat([1]));
          return vals.map(v => chars[Math.min(7, Math.floor(Number(v || 0) / max * 7))]).join("");
        };
        speedText = "【Surge 实时总速率】\n" +
          "↓ 下载：" + fmtBytes(s.in) + "\n" +
          "↑ 上传：" + fmtBytes(s.out) + "\n" +
          "最近 30 秒下载：" + spark(s.downloadSpeedHistory) + "\n" +
          "最近 30 秒上传：" + spark(s.uploadSpeedHistory);
      } catch (e) {
        speedText = "Surge 总速率解析失败：" + e.message;
        finalStyle = "alert";
      }
    }
    complete();
  });

  // Per-policy counters from Prometheus metrics; calculate rates from successive samples.
  apiGet("/v1/metrics", (error, response, body) => {
    if (error || !response || response.status !== 200) {
      policyText = "【节点独立速率】暂不可用：" +
        (error || ("HTTP " + (response ? response.status : "无响应"))) +
        "\n请确认 Surge 支持 /v1/metrics（iOS 5.22.0+）。";
      complete();
      return;
    }
    try {
      const counters = {};
      const text = String(body || "");
      const re = /^surge_policy_(in|out)_bytes_total\{[^}]*policy="((?:\\.|[^"])*)"[^}]*\}\s+([0-9.eE+-]+)/gm;
      let match;
      const unescapeLabel = s => s.replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
      while ((match = re.exec(text)) !== null) {
        const direction = match[1];
        const name = unescapeLabel(match[2]);
        if (!counters[name]) counters[name] = { in: 0, out: 0 };
        counters[name][direction] = Number(match[3] || 0);
      }
      const now = Date.now();
      let previous = null;
      try { previous = JSON.parse($persistentStore.read(storageKey) || "null"); } catch (_) {}
      const elapsed = previous && previous.time ? (now - previous.time) / 1000 : 0;
      const rates = [];
      if (elapsed > 0.5 && elapsed < 90 && previous.policies) {
        Object.keys(counters).forEach(name => {
          const old = previous.policies[name];
          if (!old) return;
          const downDelta = counters[name].in >= old.in ? counters[name].in - old.in : counters[name].in;
          const upDelta = counters[name].out >= old.out ? counters[name].out - old.out : counters[name].out;
          const down = downDelta / elapsed;
          const up = upDelta / elapsed;
          if (down > 1 || up > 1) rates.push({ name: name, down: down, up: up, total: down + up });
        });
      }
      $persistentStore.write(JSON.stringify({ time: now, policies: counters }));
      if (!Object.keys(counters).length) {
        policyText = "【节点独立速率】接口已连接，但暂未读取到策略计数器。";
      } else if (!elapsed || elapsed >= 90) {
        policyText = "【节点独立速率】正在建立采样基线；约 5 秒后刷新即可显示各节点速率。";
      } else if (!rates.length) {
        policyText = "【节点独立速率】当前采样间隔内没有检测到明显的节点流量。";
      } else {
        rates.sort((a, b) => b.total - a.total);
        policyText = "【节点独立实时速率】（按策略统计）\n" +
          rates.slice(0, 8).map(x =>
            x.name + "\n↓ " + fmtBytes(x.down) + "   ↑ " + fmtBytes(x.up)
          ).join("\n");
        if (rates.length > 8) policyText += "\n其余 " + (rates.length - 8) + " 个有流量的策略已省略";
      }
    } catch (e) {
      policyText = "节点独立速率解析失败：" + e.message;
      finalStyle = "alert";
    }
    complete();
  });

  // Current selected policy: use documented HTTP API endpoints.
  apiGet("/v1/outbound", (error, response, body) => {
    if (error || !response || response.status !== 200) {
      nodeText = "【当前节点】读取出站模式失败：" +
        (error || ("HTTP " + (response ? response.status : "无响应")));
      complete();
      return;
    }
    let mode = "unknown";
    try { mode = JSON.parse(body).mode || "unknown"; } catch (_) {}
    if (mode === "direct") {
      nodeText = "【当前节点】直连模式";
      complete();
      return;
    }
    if (mode === "proxy") {
      apiGet("/v1/outbound/global", (e2, r2, b2) => {
        let policy = null;
        try { if (!e2 && r2 && r2.status === 200) policy = JSON.parse(b2).policy; } catch (_) {}
        nodeText = "【当前节点】全局代理模式\n当前策略：" + (policy || "接口未返回策略名");
        complete();
      });
      return;
    }
    apiGet("/v1/policies", (e3, r3, b3) => {
      let groups = [];
      try {
        const p = JSON.parse(b3 || "{}");
        groups = Array.isArray(p["policy-groups"]) ? p["policy-groups"] :
          (Array.isArray(p.policyGroups) ? p.policyGroups : []);
      } catch (_) {}
      if (!groups.length) {
        nodeText = "【当前节点】规则模式\n未能读取策略组列表。";
        complete();
        return;
      }
      const preferred = groups.filter(name => /节点选择|节点|proxy|select/i.test(name));
      const candidates = preferred.concat(groups.filter(name => preferred.indexOf(name) < 0));
      const tryGroup = index => {
        if (index >= candidates.length) {
          nodeText = "【当前节点】规则模式\n已读取策略组：" + groups.join("、") +
            "\n但未能取得手动选择组的当前选项。";
          complete();
          return;
        }
        const group = candidates[index];
        apiGet("/v1/policy_groups/select?group_name=" + encodeURIComponent(group), (e4, r4, b4) => {
          let selected = null;
          try { if (!e4 && r4 && r4.status === 200) selected = JSON.parse(b4).policy; } catch (_) {}
          if (selected) {
            nodeText = "【当前节点】规则模式\n策略组：" + group + "\n当前选中：" + selected;
            complete();
          } else {
            tryGroup(index + 1);
          }
        });
      };
      tryGroup(0);
    });
  });

}
