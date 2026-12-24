// Surge Module Hub - read-only catalog panel
// Displays the module catalog maintained in this GitHub repository.
const url = "https://raw.githubusercontent.com/li1537373843/dazong/main/Surge-Module-Hub.md";
$httpClient.get(url, (error, response, data) => {
  if (error || !response || response.status !== 200 || !data) {
    $done({ title: "Surge Module Hub", content: "无法读取 GitHub 模块目录。请检查网络或稍后刷新。", icon: "shippingbox", "icon-color": "#0A84FF" });
    return;
  }
  $done({ title: "Surge Module Hub", content: data, icon: "square.grid.2x2", "icon-color": "#0A84FF" });
});
