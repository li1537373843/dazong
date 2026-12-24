// Tuotuo Cloud + Surge live traffic panel
// Credentials are supplied through local Surge module arguments only.
// Never commit Authorization or X-Key values to GitHub.
const args = ($argument || "").split(",");
const token = (args[0] || "").trim();
const apiKey = (args[1] || "").trim();
const apiPort = (args[2] || "6171").trim() || "6171";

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

if (!token) {
  finish("请在模块参数中填写坨坨云 Authorization。", "alert");
} else if (!apiKey) {
  finish("请在模块参数中填写 Surge HTTP API 的 X-Key。\n先在 Surge [General] 启用 http-api，例如 你的密钥@127.0.0.1:6171。\n不要把密钥提交到 GitHub。", "alert");
} else {
  let doneCount = 0;
  let subText = "正在读取坨坨云套餐…";
  let speedText = "正在读取 Surge 实时速率…";
  let finalStyle = "good";
  const complete = () => {
    doneCount++;
    if (doneCount < 2) return;
    finish(subText + "\n\n" + speedText + "\n\n更新：" + new Date().toLocaleString(), finalStyle);
  };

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

  $httpClient.get({
    url: "http://127.0.0.1:" + apiPort + "/v1/traffic/speed",
    headers: { "X-Key": apiKey, "Accept": "application/json" },
    timeout: 5
  }, (error, response, body) => {
    if (error || !response || response.status !== 200) {
      const statusText = response && response.status ? ("HTTP " + response.status) : "无 HTTP 状态码";
      const errorText = error ? String(error) : "请求未成功";
      const bodyText = body ? String(body).replace(/\\s+/g, " ").slice(0, 240) : "（没有返回内容）";
      speedText = "【Surge 实时网速】API 请求失败" +
        "\\n请求地址：http://127.0.0.1:" + apiPort + "/v1/traffic/speed" +
        "\\n状态：" + statusText +
        "\\n错误：" + errorText +
        "\\n返回：" + bodyText +
        "\\n请把这几行诊断结果截图发来；不要发送 API 密钥。";
      finalStyle = "alert";
    } else {
      try {
        const s = JSON.parse(body);
        const down = Number(s.in || 0);
        const up = Number(s.out || 0);
        const downHistory = Array.isArray(s.downloadSpeedHistory) ? s.downloadSpeedHistory : [];
        const upHistory = Array.isArray(s.uploadSpeedHistory) ? s.uploadSpeedHistory : [];
        const spark = arr => {
          const chars = "▁▂▃▄▅▆▇█";
          const vals = arr.slice(-30);
          const max = Math.max.apply(null, vals.concat([1]));
          return vals.map(v => chars[Math.min(7, Math.floor(Number(v || 0) / max * 7))]).join("");
        };
        speedText = "【Surge 实时总速率】\n" +
          "↓ 下载：" + fmtBytes(down) + "\n" +
          "↑ 上传：" + fmtBytes(up) + "\n" +
          "最近 30 秒下载：" + (downHistory.length ? spark(downHistory) : "暂无") + "\n" +
          "最近 30 秒上传：" + (upHistory.length ? spark(upHistory) : "暂无") + "\n" +
          "数据范围：Surge 所有网络接口合计（非单个节点独立速率）";
      } catch (e) {
        speedText = "Surge 速率数据解析失败：" + e.message;
        finalStyle = "alert";
      }
    }
    complete();
  });
}
