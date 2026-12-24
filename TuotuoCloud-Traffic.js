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
        // Local history: accumulate subscription counter deltas on each panel refresh.
        // Historical totals before this upgrade cannot be reconstructed from the airport API.
        const historyKey = "tuotuo_airport_history_v1";
        const nowDate = new Date();
        const dayKey = [nowDate.getFullYear(), String(nowDate.getMonth()+1).padStart(2,"0"), String(nowDate.getDate()).padStart(2,"0")].join("-");
        const monthKey = dayKey.slice(0,7);
        const dateKey = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
        let history = { last: null, days: {}, months: {} };
        try {
          const savedHistory = $persistentStore.read(historyKey);
          if (savedHistory) history = Object.assign(history, JSON.parse(savedHistory));
        } catch (_) {}
        let deltaUp = 0, deltaDown = 0;
        if (history.last) {
          const oldU = Number(history.last.u || 0), oldD = Number(history.last.d || 0);
          // A counter reset is treated as a new counter epoch.
          deltaUp = uploaded >= oldU ? uploaded - oldU : uploaded;
          deltaDown = downloaded >= oldD ? downloaded - oldD : downloaded;
        } else {
          // First sample establishes a baseline; it is not counted as today's usage.
          deltaUp = 0; deltaDown = 0;
        }
        if (!history.days[dayKey]) history.days[dayKey] = { up: 0, down: 0 };
        if (!history.months[monthKey]) history.months[monthKey] = { up: 0, down: 0 };
        history.days[dayKey].up += deltaUp;
        history.days[dayKey].down += deltaDown;
        history.months[monthKey].up += deltaUp;
        history.months[monthKey].down += deltaDown;
        history.last = { u: uploaded, d: downloaded, time: Date.now() };
        Object.keys(history.days).sort().slice(0, -45).forEach(k => delete history.days[k]);
        Object.keys(history.months).sort().slice(0, -15).forEach(k => delete history.months[k]);
        $persistentStore.write(JSON.stringify(history), historyKey);
        const yesterday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()-1);
        const yesterdayKey = dateKey(yesterday);
        const yesterdayData = history.days[yesterdayKey] || { up: 0, down: 0 };
        let weekUp = 0, weekDown = 0;
        const dayTrend = [];
        for (let i=6; i>=0; i--) {
          const k = dateKey(new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()-i));
          const v = history.days[k] || { up: 0, down: 0 };
          const dayTotal = Number(v.up || 0) + Number(v.down || 0);
          weekUp += Number(v.up || 0); weekDown += Number(v.down || 0);
          dayTrend.push({ label: k.slice(5), total: dayTotal });
        }
        const trendMax = Math.max(1, ...dayTrend.map(x => x.total));
        const trendBars = dayTrend.map(x => x.label + " " + "▁▂▃▄▅▆▇█"[Math.min(7, Math.floor(x.total / trendMax * 7))]).join("  ");
        const monthData = history.months[monthKey] || { up: 0, down: 0 };
        const monthUsed = Number(monthData.up || 0) + Number(monthData.down || 0);
        const daysElapsed = nowDate.getDate();
        const avgDaily = monthUsed / Math.max(1, daysElapsed);
        const remainingDays = avgDaily > 0 ? remaining / avgDaily : null;
        const resetDay = Number(d.reset_day || 0);
        let resetText = "未知";
        if (resetDay >= 1 && resetDay <= 31) {
          let resetDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), resetDay);
          if (resetDate <= nowDate) resetDate = new Date(nowDate.getFullYear(), nowDate.getMonth()+1, resetDay);
          resetText = Math.max(0, Math.ceil((resetDate - nowDate) / 86400000)) + " 天";
        }
        const expiryDays = expiry && !isNaN(expiry.getTime())
          ? Math.max(0, Math.ceil((expiry - nowDate) / 86400000)) : null;
        const historyText = "\n\n【流量消耗统计（升级后开始累计）】\n" +
          "今日：↑ " + fmtGB(history.days[dayKey].up) + " / ↓ " + fmtGB(history.days[dayKey].down) + "\n" +
          "昨日：↑ " + fmtGB(yesterdayData.up) + " / ↓ " + fmtGB(yesterdayData.down) + "\n" +
          "近 7 天：↑ " + fmtGB(weekUp) + " / ↓ " + fmtGB(weekDown) + "\n" +
          "每日消耗趋势：\n" + trendBars + "\n" +
          "本月：↑ " + fmtGB(monthData.up) + " / ↓ " + fmtGB(monthData.down) + "\n" +
          "本月日均： " + fmtGB(avgDaily) + "/天\n" +
          "按本月日均估算剩余流量可用：" + (remainingDays === null ? "数据积累中" : remainingDays.toFixed(1) + " 天") +
          "\n距离流量重置：" + resetText +
          "\n距离套餐到期：" + (expiryDays === null ? "未知" : expiryDays + " 天") +
          "\n流量余量：" + (100-percent).toFixed(1) + "%";
        const expiryText = expiry && !isNaN(expiry.getTime())
          ? expiry.getFullYear() + "-" + String(expiry.getMonth()+1).padStart(2,"0") + "-" + String(expiry.getDate()).padStart(2,"0")
          : "未知";
        subText = "【坨坨云 · " + ((d.plan && d.plan.name) || "套餐") + "】\n" +
          "剩余：" + fmtGB(remaining) + " / " + fmtGB(total) + "\n" +
          "已用：" + fmtGB(used) + "（" + percent.toFixed(1) + "%）\n" +
          "上传累计：" + fmtGB(uploaded) + "  下载累计：" + fmtGB(downloaded) + "\n" +
          "到期：" + expiryText + "  重置：每月 " + (d.reset_day || "?") + " 日";
        subText += historyText;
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

  // Per-policy counters from Prometheus metrics; derive rates from consecutive samples.
  apiGet("/v1/metrics", (error, response, body) => {
    if (error || !response || response.status !== 200) {
      policyText = "【策略独立速率】读取 /v1/metrics 失败：" +
        (error || ("HTTP " + (response ? response.status : "无响应")));
      complete();
      return;
    }
    try {
      const raw = String(body || "");
      const counters = {};
      const metricRe = /^surge_policy_(in|out)_bytes_total\{([^}]*)\}\s+([0-9.eE+-]+)/gm;
      const unescapeLabel = s => s.replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
      let m;
      while ((m = metricRe.exec(raw)) !== null) {
        const labelMatch = m[2].match(/(?:^|,)policy="((?:\\.|[^"])*)"/);
        if (!labelMatch) continue;
        const name = unescapeLabel(labelMatch[1]);
        if (!counters[name]) counters[name] = { in: 0, out: 0 };
        counters[name][m[1]] = Number(m[3] || 0);
      }

      const now = Date.now();
      let previous = null;
      try {
        const saved = $persistentStore.read(storageKey);
        if (saved) previous = JSON.parse(saved);
      } catch (_) {}
      const elapsed = previous && Number(previous.time)
        ? (now - Number(previous.time)) / 1000 : 0;
      const canCompare = elapsed >= 1 && elapsed <= 90 &&
        previous && previous.policies && Object.keys(previous.policies).length > 0;

      const rates = [];
      Object.keys(counters).forEach(name => {
        const old = canCompare ? previous.policies[name] : null;
        if (!old) {
          rates.push({ name, down: 0, up: 0, baseline: true });
          return;
        }
        const downDelta = counters[name].in >= Number(old.in || 0)
          ? counters[name].in - Number(old.in || 0) : counters[name].in;
        const upDelta = counters[name].out >= Number(old.out || 0)
          ? counters[name].out - Number(old.out || 0) : counters[name].out;
        rates.push({
          name,
          down: Math.max(0, downDelta / elapsed),
          up: Math.max(0, upDelta / elapsed),
          baseline: false
        });
      });

      const savedOK = $persistentStore.write(
        JSON.stringify({ time: now, policies: counters }), storageKey
      );

      if (!Object.keys(counters).length) {
        policyText = "【策略独立速率】Surge 接口已响应，但没有匹配到策略计数器。" +
          "\nHTTP：" + response.status + "，返回字符数：" + raw.length +
          "\n请检查 Surge 的 /v1/metrics 实际内容。";
      } else if (!canCompare) {
        policyText = "【策略独立速率】已读取 " + Object.keys(counters).length +
          " 个策略计数器，正在建立第二次采样。\n存储状态：" +
          (savedOK === false ? "写入失败" : "已尝试保存") +
          "\n请等待约 5 秒再刷新面板。";
      } else {
        rates.sort((a, b) => (b.down + b.up) - (a.down + a.up));
        policyText = "【各策略独立实时速率】\n" +
          rates.slice(0, 12).map(x =>
            x.name + "\n↓ 实时：" + fmtBytes(x.down) +
            "   ↑ 实时：" + fmtBytes(x.up) +
            "\n累计下载：" + fmtGB(counters[x.name].in) +
            "   累计上传：" + fmtGB(counters[x.name].out)
          ).join("\n");
        if (rates.length > 12) policyText += "\n其余 " + (rates.length - 12) + " 个策略省略";
        policyText += "\n采样间隔：" + elapsed.toFixed(1) + " 秒";
      }
    } catch (e) {
      policyText = "【策略独立速率】解析异常：" + e.message;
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
