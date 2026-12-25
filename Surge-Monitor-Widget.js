// Surge 6.x + 坨坨云 · 中文中号桌面组件
// Scriptable。首次在 App 内运行，输入两项凭据；仅保存在本机 Keychain。
// 沿用仓库现有面板的机场接口和认证方式，不修改原 Surge 模块。

const CFG = {
  surge: "https://127.0.0.1:6171",
  airport: "https://cf.tuotuoyun.fyi/api/v1/user/getSubscribe",
  tokenKey: "tuotuo_widget_authorization",
  apiKeyKey: "surge_widget_x_key",
  refreshMinutes: 5
};
const C = { bg:"#101722", text:"#F3F6FA", muted:"#8D9BAD", blue:"#56B9FF", green:"#42D69A", orange:"#FFB65C", red:"#FF7777", track:"#2B394B", line:"#273548" };

// Scriptable 中 Stack 并不保证提供 addText；统一通过父级 ListWidget 添加文本，避免组件直接崩溃。
let ROOT_WIDGET = null;
const txt = (p,v,size=10,color=C.text,bold=false) => {
  const host = (p && typeof p.addText === "function") ? p : ROOT_WIDGET;
  if (!host || typeof host.addText !== "function") throw new Error("当前 Scriptable 环境不支持添加组件文本");
  const t=host.addText(String(v)); t.font=bold?Font.boldSystemFont(size):Font.systemFont(size); t.textColor=new Color(color); t.lineLimit=1; return t;
};
const gb = n => (Number(n||0)/1073741824).toFixed(2)+" GB";
const rate = n => {
  n=Number(n||0); if(n>=1048576)return (n/1048576).toFixed(2)+" MB/s";
  if(n>=1024)return (n/1024).toFixed(1)+" KB/s"; return Math.round(n)+" B/s";
};
const date = ts => { if(!ts)return "未知"; const d=new Date(Number(ts)*1000); return isNaN(d)? "未知":d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
const json = s => { try{return JSON.parse(s)}catch(_){return null} };

function credentials(){
  const token=Keychain.contains(CFG.tokenKey)?Keychain.get(CFG.tokenKey):"";
  const key=Keychain.contains(CFG.apiKeyKey)?Keychain.get(CFG.apiKeyKey):"";
  return token&&key?{token,key}:null;
}
async function get(url,headers={}){
  const r=new Request(url); r.method="GET"; r.headers=Object.assign({"Accept":"application/json, text/plain, */*"},headers); r.timeoutInterval=12;
  const body=await r.loadString(); if(r.response&&r.response.statusCode>=400)throw new Error("HTTP "+r.response.statusCode+" "+body.slice(0,80));
  const v=json(body); if(!v)throw new Error("接口返回不是 JSON"); return v;
}
function pair(p,label,value,color=C.text){
  const c=p.addStack(); c.layoutVertically(); txt(c,label,8,C.muted); c.addSpacer(2); txt(c,value,11,color,true); return c;
}
function bars(p,values,color){
  const a=(values||[]).slice(-22).map(Number), max=Math.max(1,...a), row=p.addStack(); row.layoutHorizontally(); row.bottomAlignContent(); row.spacing=2;
  for(const n of a){const b=row.addStack();b.size=new Size(4,Math.max(3,18*n/max));b.backgroundColor=new Color(color);b.cornerRadius=2;}
}
async function nodeInfo(h){
  const o=await get(CFG.surge+"/v1/outbound",h);
  if(o.mode==="direct")return {mode:"直连模式",group:"当前节点",node:"DIRECT"};
  if(o.mode==="proxy"){let n="未读取";try{n=(await get(CFG.surge+"/v1/outbound/global",h)).policy||n}catch(_){}return {mode:"全局代理",group:"全局策略",node:n};}
  let groups=[];try{const p=await get(CFG.surge+"/v1/policies",h);groups=p["policy-groups"]||p.policyGroups||[]}catch(_){}
  const sorted=groups.filter(x=>/节点选择|节点|proxy|select/i.test(x)).concat(groups.filter(x=>!/节点选择|节点|proxy|select/i.test(x)));
  for(const g of sorted){try{const s=await get(CFG.surge+"/v1/policy_groups/select?group_name="+encodeURIComponent(g),h);if(s.policy)return {mode:"规则模式",group:g,node:s.policy};}catch(_){}}
  return {mode:"规则模式",group:"策略组",node:"暂未读取到"};
}
async function build(){
  const w=new ListWidget(); ROOT_WIDGET = w; w.backgroundColor=new Color(C.bg); w.setPadding(12,14,12,14); w.url="scriptable:///run?scriptName=Surge%20%E5%85%A8%E5%8A%9F%E8%83%BD%E6%8E%A7%E5%88%B6%E4%B8%AD%E5%BF%83";
  const cr=credentials();
  if(!cr){txt(w,"需要先设置连接信息",13,C.text,true);w.addSpacer(5);txt(w,"点击组件打开「Surge 全功能控制中心」",9,C.muted);txt(w,"在设置中填写 X-Key 和坨坨云 Authorization",8,C.muted);w.refreshAfterDate=new Date(Date.now()+CFG.refreshMinutes*60000);return w;}
  const h={"X-Key":cr.key};
  const results=await Promise.allSettled([
    get(CFG.airport,{"Authorization":cr.token,"Referer":"https://cf.tuotuoyun.fyi/"}),
    get(CFG.surge+"/v1/traffic/speed",h),
    nodeInfo(h)
  ]);
  const head=w.addStack();head.centerAlignContent();txt(head,"SURGE 监控",14,C.text,true);head.addSpacer();
  txt(head,results[1].status==="fulfilled"?"● API 已连接":"● API 未连接",9,results[1].status==="fulfilled"?C.green:C.red,true);
  w.addSpacer(6); const sep=w.addStack();sep.size=new Size(0,1);sep.backgroundColor=new Color(C.line);w.addSpacer(6);
  if(results[2].status==="fulfilled"){const n=results[2].value;txt(w,"当前节点："+n.node,12,C.text,true);txt(w,n.mode+"  ·  策略组："+n.group,8,C.muted);}
  else {txt(w,"节点信息读取失败",10,C.orange,true);txt(w,String(results[2].reason).slice(0,70),8,C.muted);}
  w.addSpacer(7);
  if(results[1].status==="fulfilled"){
    const s=results[1].value, row=w.addStack();row.layoutHorizontally();
    pair(row,"↓ 实时下载",rate(s.in),C.blue);row.addSpacer();pair(row,"↑ 实时上传",rate(s.out),C.green);
    w.addSpacer(5);const chart=w.addStack();chart.layoutHorizontally();
    const left=chart.addStack();left.layoutVertically();txt(left,"下载趋势",8,C.muted);left.addSpacer(2);bars(left,s.downloadSpeedHistory,C.blue);
    chart.addSpacer(10);const right=chart.addStack();right.layoutVertically();txt(right,"上传趋势",8,C.muted);right.addSpacer(2);bars(right,s.uploadSpeedHistory,C.green);
  }else{txt(w,"实时网速读取失败",10,C.red,true);txt(String(results[1].reason).slice(0,90),8,C.muted);}
  w.addSpacer(7);const sep2=w.addStack();sep2.size=new Size(0,1);sep2.backgroundColor=new Color(C.line);w.addSpacer(6);
  if(results[0].status==="fulfilled"){
    const d=results[0].value.data;if(!d||typeof d.transfer_enable!=="number")throw new Error("机场接口缺少套餐流量字段");
    const used=Number(d.u||0)+Number(d.d||0), total=Number(d.transfer_enable||0), remain=Math.max(0,total-used), pct=total?Math.min(100,used/total*100):0;
    txt(w,"坨坨云 · "+(d.plan&&d.plan.name||"套餐"),11,C.text,true);w.addSpacer(3);
    const row=w.addStack();row.layoutHorizontally();txt(row,"剩余 "+gb(remain),12,C.green,true);row.addSpacer();txt(row,"总量 "+gb(total),9,C.muted);
    w.addSpacer(4);const track=w.addStack();track.size=new Size(0,6);track.backgroundColor=new Color(C.track);track.cornerRadius=4;
    const fill=track.addStack();fill.size=new Size(Math.max(2,250*pct/100),6);fill.backgroundColor=new Color(pct>=90?C.orange:C.blue);fill.cornerRadius=4;
    w.addSpacer(4);const stats=w.addStack();stats.layoutHorizontally();pair(stats,"已用流量",gb(used));stats.addSpacer();pair(stats,"使用比例",pct.toFixed(1)+"%",pct>=90?C.orange:C.text);stats.addSpacer();pair(stats,"上传 / 下载",gb(d.u)+" / "+gb(d.d));
    w.addSpacer(5);const dates=w.addStack();dates.layoutHorizontally();txt(dates,"到期："+date(d.expired_at),8,C.muted);dates.addSpacer();txt(dates,"重置：每月 "+(d.reset_day||"未知")+" 日",8,C.muted);
  }else{txt(w,"坨坨云套餐读取失败",10,C.red,true);txt(String(results[0].reason).slice(0,90),8,C.muted);}
  w.addSpacer();const foot=w.addStack();foot.centerAlignContent();txt(foot,"更新时间",8,C.muted);foot.addSpacer();txt(foot,new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}),8,C.muted);
  w.refreshAfterDate=new Date(Date.now()+CFG.refreshMinutes*60000);return w;
}
try{const w=await build();if(config.runsInWidget)Script.setWidget(w);else await w.presentMedium();}
catch(e){const w=new ListWidget(); ROOT_WIDGET = w; w.backgroundColor=new Color(C.bg);w.setPadding(16,16,16,16);txt(w,"组件运行失败",14,C.red,true);txt(w,String(e),9,C.text);if(config.runsInWidget)Script.setWidget(w);else await w.presentMedium();}
Script.complete();
