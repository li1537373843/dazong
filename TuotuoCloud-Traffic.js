// Tuotuo Cloud traffic panel for Surge 6
// The Authorization token is supplied locally through the module parameter.
// Never commit the token to GitHub.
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
