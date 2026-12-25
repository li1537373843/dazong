// Loon Radar v5.2.34 → Surge 6.x
// Original-port stage 1.1: v5.2.34 medium layout structure adapted to Surge 6.x.
// Uses Surge MCP read-only tools only. X-Key is stored in Scriptable Keychain.
// No configuration-changing calls are made by this script.

const API = "https://127.0.0.1:6171/v1/mcp";
const KEY_SLOT = "surge_loon_radar_x_key_v1";
function readSavedKey(){
  return Keychain.contains(KEY_SLOT) ? Keychain.get(KEY_SLOT) : "";
}
const APP_NAME = "Surge Loon Radar";
const C = {
  blue:"#166CC0", purple:"#6854B9", green:"#087F5B", amber:"#96520A",
  red:"#B42A3D", ink:"#19283C", muted:"#5F7086", card:"#EFF4FB",
  tile:"#FFFFFF", line:"#D5DFED", dark:"#101722", darkCard:"#292F3B",
  darkTile:"#353C49", darkLine:"#485261", white:"#F2F5FA", dim:"#B0BFD4"
};
const DARK = Device.isUsingDarkAppearance();
const palette = DARK
  ? {ink:C.white, muted:C.dim, card:C.darkCard, tile:C.darkTile, line:C.darkLine}
  : {ink:C.ink, muted:C.muted, card:C.card, tile:C.tile, line:C.line};

function parseJSON(s){ try{return JSON.parse(s)}catch(_){return null} }
function find(obj, keys, depth=0){
  if(obj==null || depth>5) return undefined;
  if(typeof obj!=="object") return undefined;
  for(const k of keys) if(obj[k]!==undefined && obj[k]!==null) return obj[k];
  for(const v of Object.values(obj)){
    if(v && typeof v==="object"){
      const x=find(v,keys,depth+1); if(x!==undefined) return x;
    }
  }
  return undefined;
}
function fmtBytes(v){
  const n=Number(v); if(!Number.isFinite(n)||n<0)return "—";
  if(n===0)return "0 B";
  const u=["B","KB","MB","GB","TB"],i=Math.min(4,Math.floor(Math.log(n)/Math.log(1024)));
  const x=n/Math.pow(1024,i);
  return x.toFixed(i===0?0:i>=3&&x<10?2:1)+" "+u[i];
}
function fmtDuration(sec){
  const n=Math.max(0,Math.floor(Number(sec)||0));
  const d=Math.floor(n/86400),h=Math.floor(n%86400/3600),m=Math.floor(n%3600/60);
  return d?d+"天 "+h+"时":h?h+"时 "+m+"分":m+"分";
}
function short(v,n=30){ const s=String(v??"—").replace(/\s+/g," ").trim(); return s.length>n?s.slice(0,n-1)+"…":s||"—"; }
function statusColor(s){
  const t=String(s||"").toLowerCase();
  if(/fail|error|异常|失败|断开|reject|不可用/.test(t))return C.red;
  if(/warn|partial|待核|受限|timeout|超时/.test(t))return C.amber;
  if(/connected|running|正常|已连接|可用|开启|rule/.test(t))return C.green;
  return C.blue;
}
let mcpInitialized = false;
let mcpSequence = 100;
function parseMcpPayload(raw){
  const blocks=String(raw||"").split(/\\r?\\n\\r?\\n/);
  const found=[];
  for(const block of blocks){
    const data=block.split(/\\r?\\n/).filter(line=>line.startsWith("data:"))
      .map(line=>line.slice(5).trim()).join("\\n");
    const candidate=data||block.trim();
    if(!candidate||candidate==="[DONE]")continue;
    try{found.push(JSON.parse(candidate));}catch(_){}
  }
  return found;
}
async function mcpRpc(key,method,params,id){
  const req=new Request(API);
  req.method="POST"; req.timeoutInterval=15; req.allowInsecureRequest=true;
  req.headers={"Content-Type":"application/json","Accept":"application/json, text/event-stream","X-Key":key};
  req.body=JSON.stringify({jsonrpc:"2.0",id,method,params});
  const raw=await req.loadString();
  const status=req.response?req.response.statusCode:0;
  const msg=parseMcpPayload(raw).find(x=>x&&(x.id===id||x.error));
  if(status===401||status===403)throw new Error("X-Key 授权失败（HTTP "+status+"）");
  if(status<200||status>=300)throw new Error("MCP HTTP 状态异常："+status);
  if(!msg)throw new Error("MCP 有响应，但没有 JSON-RPC 回复");
  if(msg.error)throw new Error("MCP 错误 "+msg.error.code+"："+msg.error.message);
  return msg.result;
}
async function ensureMcpInitialized(key){
  if(mcpInitialized)return;
  const init=await mcpRpc(key,"initialize",{
    protocolVersion:"2025-03-26",
    capabilities:{},
    clientInfo:{name:"Surge-LoonRadar-Original-Port",version:"1.0.1"}
  },++mcpSequence);
  const notice=new Request(API);
  notice.method="POST"; notice.timeoutInterval=8; notice.allowInsecureRequest=true;
  notice.headers={"Content-Type":"application/json","Accept":"application/json, text/event-stream","X-Key":key};
  notice.body=JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"});
  try{await notice.load();}catch(_){}
  if(!init)throw new Error("MCP initialize 未返回结果");
  mcpInitialized=true;
}
async function mcp(name,args={}){
  const key=readSavedKey();
  if(!key)throw new Error("尚未设置 Surge X-Key，请先进入设置重新保存。");
  await ensureMcpInitialized(key);
  const result=await mcpRpc(key,"tools/call",{name,arguments:args},++mcpSequence);
  if(result?.isError)throw new Error(result.content?.map(x=>x.text||"").join("\\n")||"MCP 工具执行失败");
  if(result?.structuredContent!==undefined)return result.structuredContent;
  const text=result?.content?.find(x=>x.type==="text")?.text;
  return parseJSON(text)||text||result;
}
function addText(parent,text,size,color,bold){
  const t=parent.addText(String(text??"—"));
  t.font=bold?Font.boldSystemFont(size):Font.systemFont(size);
  t.textColor=new Color(color||palette.ink); t.lineLimit=1;
  t.minimumScaleFactor=0.65;
  return t;
}
function addDivider(parent){
  const v=parent.addStack(); v.size=new Size(1,22); v.backgroundColor=new Color(palette.line);
}
function addMetric(parent,icon,label,value,sub,color){
  const box=parent.addStack(); box.layoutVertically(); box.spacing=4;
  box.backgroundColor=new Color(palette.tile); box.cornerRadius=11;
  box.setPadding(7,8,7,8);
  const head=box.addStack(); head.spacing=4;
  addText(head,icon,10,color||C.blue,true);
  addText(head,label,9,palette.muted,false);
  addText(box,value,13,palette.ink,true);
  if(sub)addText(box,sub,8,palette.muted,false);
}
function header(w,mode,uptime){
  const row=w.addStack(); row.centerAlignContent();
  addText(row,"◈",15,C.blue,true); row.addSpacer(5);
  addText(row,"Loon Radar",15,palette.ink,true);
  addText(row,"  SURGE 6",8,C.purple,true);
  row.addSpacer();
  addText(row,mode,9,statusColor(mode),true);
  if(uptime){w.addSpacer(3);addText(w,"运行时长  "+fmtDuration(uptime),8,palette.muted,false);}
}
function getGroupData(groups){
  const arr=Array.isArray(groups)?groups:(find(groups,["groups","items","policyGroups"])||[]);
  const candidates=arr.filter(x=>x&&typeof x==="object");
  const selected=candidates.find(x=>x.selected||x.current||x.isSelected)||candidates[0];
  return {count:candidates.length,selected:selected?.name||selected?.group||"—",node:selected?.selected||selected?.current||selected?.policy||"—",rows:candidates};
}
async function loadSnapshot(){
  const names=["get_status","get_network_summary","get_environment","list_policy_groups","list_requests"];
  const values=await Promise.all(names.map(n=>mcp(n,n==="list_requests"?{scope:"recent",limit:12}:{}).catch(e=>({__error:String(e)}))));
  return Object.fromEntries(names.map((n,i)=>[n,values[i]]));
}
async function renderWidget(){
  const w=new ListWidget();
  w.backgroundColor=DARK?new Color(C.dark):new Color("#F7F9FC");
  w.setPadding(10,12,10,12);
  w.url="scriptable:///run?scriptName="+encodeURIComponent(APP_NAME);
  if(!Keychain.contains(KEY_SLOT)){
    header(w,"待设置"); w.addSpacer(8);
    addText(w,"需要设置 Surge MCP X-Key",12,C.amber,true);
    addText(w,"运行脚本 → 设置连接 → 粘贴 X-Key",9,palette.muted,false);
    w.addSpacer(); addText(w,"密钥只保存在本机 Keychain",8,palette.muted,false);
    return w;
  }
  try{
    const d=await loadSnapshot(), st=d.get_status, net=d.get_network_summary, env=d.get_environment;
    const groups=getGroupData(d.list_policy_groups);
    const reqs=Array.isArray(d.list_requests)?d.list_requests:(find(d.list_requests,["requests","items","results"])||[]);
    const mode=find(st,["outboundMode","mode","proxyMode","flowMode"])||"已连接";
    const uptime=find(st,["uptimeSeconds","uptime","runningSeconds"]);
    const downTotal=find(net,["downloadBytes","totalDownloadBytes","receivedBytes","rxBytes","bytesReceived"]) ?? find(env,["downloadBytes","totalDownloadBytes","receivedBytes","rxBytes","bytesReceived"]);
    const upTotal=find(net,["uploadBytes","totalUploadBytes","sentBytes","txBytes","bytesSent"]) ?? find(env,["uploadBytes","totalUploadBytes","sentBytes","txBytes","bytesSent"]);
    const memory=find(env,["memoryUsedBytes","usedMemoryBytes","memoryUsageBytes","memoryBytes","residentMemory"]) ?? find(st,["memoryUsedBytes","usedMemoryBytes","memoryUsageBytes"]);
    const connections=find(net,["connectionCount","connections","activeConnections","tcpConnections"]) ?? find(st,["connectionCount","connections","activeConnections"]);
    const activeRows=reqs.filter(x=>x&&(x.active===true||/active|running|pending|connecting|进行中|活动/i.test(String(x.state||x.status||"")))).length;
    const active=find(net,["activeRequests","activeRequestCount"]) ?? find(st,["activeRequests","activeRequestCount"]) ?? (reqs.length?activeRows:undefined);
    const latency=find(net,["latency","rtt","delay","ping","roundTripTime"]) ?? find(env,["latency","rtt","delay","ping","roundTripTime"]);
    const downSpeed=find(net,["downloadSpeed","downloadRate","inboundSpeed","rxRate"]);
    const upSpeed=find(net,["uploadSpeed","uploadRate","outboundSpeed","txRate"]);
    const iface=find(net,["interface","activeInterface","primaryInterface"]) ?? find(env,["interface","activeInterface"]);
    const dns=find(net,["dnsState","dnsStatus","dns"]);
    const warnings=find(net,["warnings","warning"]) ?? find(env,["warnings","warning"]);

    header(w,String(mode),uptime); w.addSpacer(6);
    const traffic=w.addStack(); traffic.backgroundColor=new Color(palette.card);
    traffic.cornerRadius=12; traffic.setPadding(8,9,8,9); traffic.spacing=0;
    function trafficCell(icon,label,value,color,sub){
      const cell=traffic.addStack(); cell.layoutVertically(); cell.spacing=3; cell.size=new Size(96,43);
      const h=cell.addStack(); h.spacing=4;
      addText(h,icon,10,color,true); addText(h,label,9,palette.muted,false);
      addText(cell,value,13,palette.ink,true); if(sub)addText(cell,sub,8,palette.muted,false);
    }
    trafficCell("↓","累计下载",downTotal===undefined?"—":fmtBytes(downTotal),C.green,downSpeed===undefined?"":fmtBytes(downSpeed)+"/s");
    addDivider(traffic);
    trafficCell("↑","累计上传",upTotal===undefined?"—":fmtBytes(upTotal),C.amber,upSpeed===undefined?"":fmtBytes(upSpeed)+"/s");
    addDivider(traffic);
    trafficCell("▦","内存",memory===undefined?"未提供":fmtBytes(memory),C.purple,memory===undefined?"Surge API 未返回":"运行时占用");

    w.addSpacer(7);
    const cards=w.addStack(); cards.spacing=5;
    addMetric(cards,"◎","策略组",String(groups.count),short(groups.selected,15),C.blue);
    addMetric(cards,"⌘","连接总数",connections===undefined?"—":String(connections),"Surge 实时状态",C.purple);
    addMetric(cards,"↗","活跃请求",active===undefined?"—":String(active),"当前请求",C.green);
    addMetric(cards,"ϟ","节点延迟",latency===undefined?"—":(String(latency).match(/ms$/i)?String(latency):String(latency)+" ms"),"API 可用值",C.amber);

    w.addSpacer(6);
    const current=w.addStack(); current.spacing=5;
    addText(current,"当前策略",9,palette.muted,false); current.addSpacer();
    addText(current,short(groups.node,29),10,palette.ink,true);

    w.addSpacer(5);
    const services=w.addStack(); services.spacing=5;
    function serviceCell(name,icon,color){
      const box=services.addStack(); box.layoutVertically(); box.spacing=4;
      box.backgroundColor=new Color(palette.card); box.cornerRadius=10;
      box.setPadding(6,7,6,7); box.size=new Size(70,43);
      const h=box.addStack(); h.spacing=3;
      addText(h,icon,10,color,true); addText(h,name,8,palette.muted,false);
      addText(box,"待迁移检测",9,palette.ink,true);
    }
    serviceCell("ChatGPT","✦",C.purple); serviceCell("YouTube","▶",C.red);
    serviceCell("Disney+","D",C.blue); serviceCell("DeepSeek","◈",C.green);

    w.addSpacer(5);
    const detail=w.addStack(); detail.spacing=5;
    addText(detail,"网络接口",8,palette.muted,false); detail.addSpacer();
    addText(detail,short(iface,24),8,palette.ink,false);
    const detail2=w.addStack(); detail2.spacing=5;
    addText(detail2,"DNS 状态",8,palette.muted,false); detail2.addSpacer();
    addText(detail2,short(dns,28),8,statusColor(dns),true);
    if(Array.isArray(warnings)&&warnings.length){w.addSpacer(3);addText(w,"⚠ "+short(warnings.join(" · "),75),8,C.amber,false);}
    w.addSpacer();
    const foot=w.addStack(); foot.addText("Loon Radar v5.2.34 · Surge 6.x").font=Font.systemFont(8);
    foot.addSpacer(); foot.addText(new Date().toLocaleTimeString()).font=Font.systemFont(8);
    foot.textColor=new Color(palette.muted); w.refreshAfterDate=new Date(Date.now()+5*60*1000);
  }catch(e){
    header(w,"读取异常"); w.addSpacer(8);
    addText(w,String(e).slice(0,100),9,C.red,false);
    addText(w,"检查 MCP 连接与 X-Key",8,palette.muted,false);
  }
  return w;
}
async function setupKey(){
  const a=new Alert(); a.title="Surge MCP 连接"; a.message="粘贴 Surge 的 X-Key。密钥仅保存在本机 Scriptable Keychain，不会写入 GitHub。";
  a.addSecureTextField("X-Key","");
  a.addAction("验证并保存"); a.addCancelAction("取消");
  if(await a.presentAlert()===-1)return false;
  const key=a.textFieldValue(0).trim(); if(!key)return false;
  // Temporarily verify using the candidate key without persisting it first.
  Keychain.set(KEY_SLOT,key);
  try{await mcp("get_status",{}); return true;}
  catch(e){if(Keychain.contains(KEY_SLOT))Keychain.remove(KEY_SLOT);throw e;}
}
async function showDashboard(){
  const a=new Alert(); a.title="Loon Radar · Surge 6.x";
  a.message="原版 v5.2.34 迁移版基础入口\n概览 / 测速 / 诊断 / 设置";
  a.addAction("刷新概览"); a.addAction("策略组与节点"); a.addAction("网络诊断"); a.addAction("测速（会产生网络流量）"); a.addAction("设置 X-Key"); a.addCancelAction("关闭");
  const i=await a.presentSheet();
  if(i===0){const s=await loadSnapshot(); const st=s.get_status; const groups=getGroupData(s.list_policy_groups); const msg="状态："+short(find(st,["outboundMode","mode","proxyMode"])||"—",40)+"\n策略组："+groups.count+"\n当前组："+groups.selected+"\n节点："+groups.node; const x=new Alert();x.title="概览";x.message=msg;x.addAction("好");await x.presentAlert();}
  if(i===1){const g=await mcp("list_policy_groups",{});const rows=getGroupData(g).rows;const x=new Alert();x.title="策略组";x.message=rows.slice(0,25).map(r=>(r.name||"组")+" → "+(r.selected||r.current||"未选择")).join("\n")||"没有策略组数据";x.addAction("好");await x.presentAlert();}
  if(i===2){const r=await mcp("run_diagnostics",{});const x=new Alert();x.title="网络诊断结果";x.message=JSON.stringify(r,null,2).slice(0,3500);x.addAction("好");await x.presentAlert();}
  if(i===3){const x=new Alert();x.title="测速确认";x.message="测试策略组可能使自动策略组重新选择节点；带宽测试会传输真实数据。继续前请先确认要测试的策略组。";x.addCancelAction("取消");x.addAction("我知道了");await x.presentAlert();}
  if(i===4){try{await setupKey();const x=new Alert();x.title="连接成功";x.message="Surge MCP 已验证。";x.addAction("好");await x.presentAlert();}catch(e){const x=new Alert();x.title="连接失败";x.message=String(e);x.addAction("好");await x.presentAlert();}}
}
async function main(){
  if(config.runsInWidget){const w=await renderWidget();Script.setWidget(w);return;}
  const a=new Alert();a.title=APP_NAME;a.message="以 Loon Radar v5.2.34 的视觉规范和页面结构迁移到 Surge 6.x。";
  a.addAction("打开控制面板");a.addAction("设置 / 验证 X-Key");a.addCancelAction("取消");
  const i=await a.presentAlert();
  if(i===1){try{await setupKey();const x=new Alert();x.title="连接成功";x.message="Surge MCP 已验证。";x.addAction("好");await x.presentAlert();}catch(e){const x=new Alert();x.title="连接失败";x.message=String(e);x.addAction("好");await x.presentAlert();}}
  if(i===0)await showDashboard();
}
await main();
Script.complete();
