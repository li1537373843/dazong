// Surge Radar Complete · Scriptable edition
// Independent Surge 6.x port inspired by LoonRadar's feature set.
// API key is stored only in iOS Keychain. Never put secrets in this file.
const VERSION = "1.0.0";
const DEFAULT_API = "https://127.0.0.1:6171";
const KEY_API = "surge_widget_x_key";
const KEY_BASE = "surge_radar_api_base";
const KEY_LAST = "surge_radar_last_snapshot";
const SERVICES = [
  ["Netflix","https://www.netflix.com"],["Disney+","https://www.disneyplus.com"],
  ["Spotify","https://open.spotify.com"],["YouTube","https://www.youtube.com"],
  ["Prime Video","https://www.primevideo.com"],["ChatGPT","https://chatgpt.com"],
  ["Claude","https://claude.ai"],["Gemini","https://gemini.google.com"],
  ["DeepSeek","https://chat.deepseek.com"],["Grok","https://grok.com"],
  ["Perplexity","https://www.perplexity.ai"],["Apple","https://www.apple.com"]
];
const C = {bg:new Color("#101722"),text:new Color("#F2F6FC"),muted:new Color("#9AAABD"),green:new Color("#39D98A"),blue:new Color("#64A9FF"),orange:new Color("#FFB454"),red:new Color("#FF6B6B")};
function apiBase(){return Keychain.contains(KEY_BASE)?Keychain.get(KEY_BASE).replace(/\/+$/,""):DEFAULT_API;}
function apiKey(){return Keychain.contains(KEY_API)?Keychain.get(KEY_API):"";}
function saveJSON(k,v){Keychain.set(k,JSON.stringify(v));}
function readJSON(k,fallback){try{return Keychain.contains(k)?JSON.parse(Keychain.get(k)):fallback;}catch(e){return fallback;}}
function fmtBytes(n){n=Number(n);if(!Number.isFinite(n)||n<0)return "—";const u=["B","KB","MB","GB","TB"];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++;}return (i===0?n.toFixed(0):n.toFixed(2))+" "+u[i];}
function fmtSpeed(n){n=Number(n);return Number.isFinite(n)&&n>=0?fmtBytes(n)+"/s":"—";}
function fmtDuration(sec){sec=Math.max(0,Math.floor(Number(sec)||0));const d=Math.floor(sec/86400),h=Math.floor(sec%86400/3600),m=Math.floor(sec%3600/60);return d?d+"天 "+h+"小时":h?h+"小时 "+m+"分":m+"分";}
function metricMap(text){const out={};for(const line of String(text||"").split(/\r?\n/)){if(!line||line[0]==="#")continue;const m=line.match(/^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+([-+0-9.eE]+)$/);if(!m)continue;const labels={};if(m[2])for(const p of m[2].matchAll(/([a-zA-Z_][a-zA-Z0-9_]*)="((?:\\.|[^"])*)"/g))labels[p[1]]=p[2].replace(/\\"/g,'"');(out[m[1]]||=[]).push({labels,value:Number(m[3])});}return out;}
async function api(path,method="GET",body=null,raw=false){const key=apiKey();if(!key)throw new Error("尚未设置 Surge X-Key");const req=new Request(apiBase()+path);req.method=method;req.headers={"X-Key":key,"Accept":"*/*"};req.timeoutInterval=12;if(body!==null){req.headers["Content-Type"]="application/json";req.body=JSON.stringify(body);}const value=raw?await req.loadString():await req.loadJSON();const status=req.response?.statusCode||0;if(status<200||status>=300)throw new Error("HTTP "+(status||"无状态码")+" · "+path);if(!raw&&value&&value.error)throw new Error(String(value.error));return value;}
function getMetric(m,n){return m[n]?.[0]?.value;}
function sumMetrics(m,n){return (m[n]||[]).reduce((s,x)=>s+x.value,0);}
async function snapshot(){
 const jobs=await Promise.allSettled([api("/v1/metrics","GET",null,true),api("/v1/outbound"),api("/v1/outbound/global"),api("/v1/policies"),api("/v1/requests/active"),api("/v1/requests/recent"),api("/v1/traffic/speed")]);
 const val=i=>jobs[i].status==="fulfilled"?jobs[i].value:null;
 const errors=jobs.map((x,i)=>x.status==="rejected"?["metrics","outbound","global","policies","active","recent","speed"][i]+": "+x.reason:null).filter(Boolean);
 const metrics=val(0)?metricMap(val(0)):{},groups=Array.isArray(val(3)?.["policy-groups"])?val(3)["policy-groups"]:[];
 const selections=[];
 for(const name of groups.slice(0,12)){try{const x=await api("/v1/policy_groups/select?group_name="+encodeURIComponent(name));if(x.policy)selections.push({group:name,policy:x.policy});}catch(e){}}
 const data={at:Date.now(),version:VERSION,metrics,outbound:val(1)||{},global:val(2)||{},policies:val(3)||{},active:val(4)||{},recent:val(5)||{},speed:val(6)||{},groups,selections,errors};
 saveJSON(KEY_LAST,data);return data;
}
function extractList(o,keys){for(const k of keys)if(Array.isArray(o?.[k]))return o[k];return [];}
function traffic(s){const m=s.metrics||{};const by={};for(const x of (m.surge_policy_in_bytes_total||[])){by[x.labels.policy]=by[x.labels.policy]||{down:0,up:0};by[x.labels.policy].down+=x.value;}for(const x of (m.surge_policy_out_bytes_total||[])){by[x.labels.policy]=by[x.labels.policy]||{down:0,up:0};by[x.labels.policy].up+=x.value;}const ranking=Object.keys(by).map(name=>({name,down:by[name].down,up:by[name].up,total:by[name].down+by[name].up})).sort((a,b)=>b.total-a.total);return {down:sumMetrics(m,"surge_interface_in_bytes_total"),up:sumMetrics(m,"surge_interface_out_bytes_total"),active:getMetric(m,"surge_active_requests"),memory:getMetric(m,"surge_memory_bytes"),uptime:getMetric(m,"surge_uptime_seconds"),dns:getMetric(m,"surge_dns_cache_entries"),ranking};}
function txt(w,text,size,color,bold){const t=w.addText(String(text??"—"));t.font=bold?Font.boldSystemFont(size):Font.systemFont(size);t.textColor=color||C.text;t.lineLimit=2;return t;}
function section(w,title,items){txt(w,title,11,C.blue,true);for(const x of items)txt(w,x,10,C.text,false);}
async function buildWidget(){
 let s=null,err="";
 try{s=await snapshot();}catch(e){err=String(e);}
 if(!s)s=readJSON(KEY_LAST,null);
 const w=new ListWidget();
 w.backgroundColor=new Color("#0D1420");
 w.setPadding(11,11,10,11);
 w.url=URLScheme.forRunningScript();
 const card=(parent,bg)=>{const x=parent.addStack();x.backgroundColor=new Color(bg);x.cornerRadius=10;x.setPadding(7,8,7,8);return x;};
 const label=(parent,str,size,color,bold=false)=>{const t=parent.addText(String(str??"—"));t.font=bold?Font.boldSystemFont(size):Font.systemFont(size);t.textColor=new Color(color);t.lineLimit=1;return t;};
 const metricCard=(parent,caption,value,accent)=>{const c=card(parent,"#182536");c.layoutVertically();label(c,caption,9,"#A9B8CA");c.addSpacer(3);label(c,value,15,accent,true);return c;};
 const twoCol=(parent,left,right)=>{const row=parent.addStack();row.layoutHorizontally();row.spacing=7;const a=row.addStack();a.layoutVertically();a.size=new Size(0,0);left(a);row.addSpacer(0);const b=row.addStack();b.layoutVertically();b.size=new Size(0,0);right(b);};
 const header=w.addStack();header.layoutHorizontally();header.centerAlignContent();
 label(header,"◉",15,"#62B5FF",true);header.addSpacer(5);
 label(header,"LOON-STYLE  /  SURGE RADAR",11,"#F1F5FA",true);header.addSpacer();
 label(header,s?"● ONLINE":"● OFFLINE",9,s?"#39D98A":"#FF7373",true);
 w.addSpacer(8);
 if(!s){label(w,err||"请打开脚本设置 Surge API",10,"#FFB454");w.refreshAfterDate=new Date(Date.now()+300000);return w;}
 const v=traffic(s);
 const mode={rule:"规则分流",proxy:"全局代理",direct:"全局直连"}[s.outbound?.mode]||"状态未知";
 const row=w.addStack();row.layoutHorizontally();row.spacing=6;
 metricCard(row,"↓ DOWNLOAD",fmtBytes(v.down),"#65B7FF");
 metricCard(row,"↑ UPLOAD",fmtBytes(v.up),"#FFB454");
 metricCard(row,"MEMORY",fmtBytes(v.memory),"#B69CFF");
 w.addSpacer(6);
 const live=card(w,"#182536");live.layoutHorizontally();live.centerAlignContent();
 label(live,"实时",9,"#9FB0C4",true);live.addSpacer(7);
 label(live,"↓ "+fmtSpeed(s.speed?.in),10,"#65B7FF",true);live.addSpacer();
 label(live,"↑ "+fmtSpeed(s.speed?.out),10,"#FFB454",true);
 w.addSpacer(6);
 const columns=w.addStack();columns.layoutHorizontally();columns.spacing=7;
 const left=columns.addStack();left.layoutVertically();left.spacing=4;
 const right=columns.addStack();right.layoutVertically();right.spacing=4;
 const section=(parent,title)=>{label(parent,title,9,"#72B8FF",true);};
 section(left,"运行状态");
 label(left,"模式  "+mode,9,"#E8EEF6");
 label(left,"运行  "+fmtDuration(v.uptime),9,"#B9C6D5");
 label(left,"活跃请求  "+(v.active??"—")+"   DNS "+(v.dns??"—"),9,"#B9C6D5");
 left.addSpacer(3);section(left,"策略选择");
 for(const x of s.selections.slice(0,3))label(left,x.group+"  ›  "+x.policy,9,"#E8EEF6");
 if(!s.selections.length)label(left,"暂未读取到策略",9,"#8D9CAF");
 section(right,"节点流量排行");
 for(const x of v.ranking.slice(0,3))label(right,x.name+"  ↓"+fmtBytes(x.down),9,"#E8EEF6");
 if(!v.ranking.length)label(right,"当前版本未提供策略流量",9,"#8D9CAF");
 right.addSpacer(3);section(right,"请求监控");
 const rec=extractList(s.recent,["requests","items"]),act=extractList(s.active,["requests","items"]),last=rec[0]||{};
 label(right,"活动连接  "+act.length,9,"#B9C6D5");
 label(right,String(last.host||last.URL||last.url||"暂无最近请求").slice(0,30),9,"#B9C6D5");
 w.addSpacer(5);
 const footer=w.addStack();footer.layoutHorizontally();label(footer,"SURGE 6.x  ·  "+new Date(s.at).toLocaleTimeString(),8,"#75869B");footer.addSpacer();label(footer,"点击打开控制中心  ↗",8,"#75869B");
 if(err)label(w,"部分接口不可用："+err.slice(0,65),8,"#FFB454");
 w.refreshAfterDate=new Date(Date.now()+300000);
 return w;
}

async function msg(title,message){const a=new Alert();a.title=title;a.message=String(message).slice(0,3500);a.addAction("好");await a.present();}
async function ask(title,message,placeholder,secure,initial){const a=new Alert();a.title=title;a.message=message;if(secure)a.addSecureTextField(placeholder,initial||"");else a.addTextField(placeholder,initial||"");a.addAction("保存");a.addCancelAction("取消");return (await a.presentAlert())===0?a.textFieldValue(0):null;}
async function confirm(title,message){const a=new Alert();a.title=title;a.message=message;a.addDestructiveAction("继续");a.addCancelAction("取消");return (await a.presentAlert())===0;}
async function choose(title,options){const a=new Alert();a.title=title;options.forEach(x=>a.addAction(x));a.addCancelAction("返回");const i=await a.presentAlert();return i>=0?i:-1;}

async function mcpPost(payload){
 const key=apiKey();if(!key)throw new Error("缺少 Surge X-Key，请先在设置 Surge API 中保存。");
 const req=new Request(apiBase()+"/v1/mcp");req.method="POST";req.timeoutInterval=15;
 req.headers={"X-Key":key,"Content-Type":"application/json","Accept":"application/json, text/event-stream"};
 req.body=JSON.stringify(payload);
 let body="";try{body=await req.loadString();}catch(e){const st=req.response?.statusCode||0;throw new Error("MCP 请求失败"+(st?" · HTTP "+st:"")+" · "+String(e));}
 const status=req.response?.statusCode||0;
 if(status<200||status>=300)throw new Error("MCP HTTP "+(status||"无状态码")+"："+body.slice(0,500));
 let parsed=null;try{parsed=JSON.parse(body);}catch(e){const dataLine=body.split(/\r?\n/).find(x=>x.startsWith("data:"));if(dataLine){try{parsed=JSON.parse(dataLine.slice(5).trim());}catch(_){}}}
 if(!parsed)throw new Error("MCP 返回内容不是可识别的 JSON："+body.slice(0,500));
 if(parsed.error)throw new Error("MCP JSON-RPC 错误 "+(parsed.error.code??"")+"："+(parsed.error.message||JSON.stringify(parsed.error)));
 return parsed;
}
async function mcpDiagnostics(){
 const report=["地址："+apiBase()+"/v1/mcp","传输：HTTPS Streamable HTTP","认证：X-Key（密钥不显示）"];
 try{
  const init=await mcpPost({jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"Surge-Radar-Scriptable",version:VERSION}}});
  const result=init.result||{};
  report.push("✓ MCP 初始化成功","协议版本："+(result.protocolVersion||"服务器未回报"),"服务端："+(result.serverInfo?.name||"Surge MCP")+(result.serverInfo?.version?" · "+result.serverInfo.version:""));
  const listed=await mcpPost({jsonrpc:"2.0",id:2,method:"tools/list",params:{}});
  const tools=listed.result?.tools||[];
  report.push("✓ 工具列表读取成功","可用工具数量："+tools.length);
  if(tools.length)report.push("工具示例："+tools.slice(0,12).map(x=>x.name).join("、"));
  await msg("Surge MCP 连接成功",report.join("\n")+"\n\n本次仅执行 initialize 和 tools/list，没有调用控制工具，也没有修改 Surge 配置。");
 }catch(e){
  const detail=String(e);report.push("× MCP 连接失败",detail);
  if(detail.includes("403"))report.push("建议：检查 http-api-mcp=true，以及 iOS Surge MCP 功能订阅是否已解锁。");
  else if(detail.includes("401")||detail.includes("Unauthorized"))report.push("建议：重新检查 X-Key 是否与 Surge HTTP API 密钥一致。");
  else if(detail.toLowerCase().includes("certificate")||detail.toLowerCase().includes("tls"))report.push("建议：检查 Surge MITM CA 是否已安装并在 iOS 设置中完全信任。");
  await msg("Surge MCP 诊断结果",report.join("\n"));
 }
}

async function setup(){
 const base=await ask("Surge API 地址","默认使用本机 HTTPS API。请确认 iOS 已信任 Surge MITM CA。","https://127.0.0.1:6171",false,apiBase());
 if(base!==null&&base.trim())Keychain.set(KEY_BASE,base.trim().replace(/\/+$/,""));
 const key=await ask("Surge X-Key","只保存在本机 iOS Keychain，不会上传 GitHub。","输入 HTTP API X-Key",true,apiKey());
 if(key!==null&&key.trim())Keychain.set(KEY_API,key.trim());
 try{const o=await api("/v1/outbound");await msg("连接成功","Surge API 已连接。\n当前模式："+(o.mode||"未知")+"\nAPI："+apiBase());}
 catch(e){await msg("连接失败",String(e)+"\n请检查 Surge HTTP API、端口、TLS 证书和 X-Key。");}
}
async function policyTest(){
 try{const p=await api("/v1/policies"),names=(p.proxies||[]).concat(p["policy-groups"]||[]).slice(0,35);if(!names.length)throw new Error("没有可测试的策略");
 const i=await choose("选择测速策略",names);if(i<0)return;const name=names[i];
 if(!await confirm("策略测试","将测试「"+name+"」访问 gstatic generate_204，不会切换当前策略。"))return;
 const r=await api("/v1/policies/test","POST",{policy_names:[name],url:"https://www.gstatic.com/generate_204"});await msg("策略测试结果",JSON.stringify(r,null,2));
 }catch(e){await msg("策略测试失败",String(e));}
}
async function speedTest(){
 if(!await confirm("网络测速","通过当前 Surge 路由访问 Cloudflare：下载约 4 MiB、上传约 1 MiB。会消耗流量；不会强制切换节点。"))return;
 const out=[];
 try{const r=new Request("https://speed.cloudflare.com/__down?bytes=4194304&radar="+Date.now());r.timeoutInterval=30;const t=Date.now(),d=await r.load(),ms=Date.now()-t;out.push("下载："+fmtBytes(d.length)+" · "+(d.length*8/Math.max(ms,1)*1000/1000000).toFixed(2)+" Mbps");}catch(e){out.push("下载失败："+e);}
 try{const r=new Request("https://speed.cloudflare.com/__up");r.method="POST";r.headers={"Content-Type":"application/octet-stream"};r.body=Data.fromString("x".repeat(1024*1024));r.timeoutInterval=30;const t=Date.now();await r.loadString();const ms=Date.now()-t;out.push("上传："+(8*1024*1024/Math.max(ms,1)*1000/1000000).toFixed(2)+" Mbps");}catch(e){out.push("上传失败："+e);}
 await msg("测速结果",out.join("\n")+"\n\n结果反映当前规则路由，不代表所有节点。");
}
async function latencyTest(){
 try{const p=await api("/v1/policies"),names=(p.proxies||[]).slice(0,30);if(!names.length)throw new Error("没有代理节点");
 if(!await confirm("节点延迟测试","测试前 "+names.length+" 个节点访问 gstatic generate_204，不会切换当前策略。"))return;
 const r=await api("/v1/policies/test","POST",{policy_names:names,url:"https://www.gstatic.com/generate_204"});await msg("节点测试结果",JSON.stringify(r,null,2));
 }catch(e){await msg("节点测试失败",String(e));}
}
async function serviceCheck(){
 if(!await confirm("平台连通性检测","访问 12 个平台的公开首页，使用当前 Surge 规则。可达不代表账号可用。"))return;
 const out=[];for(const [name,url] of SERVICES){try{const r=new Request(url);r.method="HEAD";r.timeoutInterval=8;await r.load();out.push(name+"  ✓ HTTP "+(r.response?.statusCode||"OK"));}catch(e){out.push(name+"  × 连接失败");}}
 await msg("平台检测结果",out.join("\n"));
}
async function ipCheck(){
 if(!await confirm("出口 IP 检测","将访问 ipify 和 ipapi.co。查询服务会看到当前出口 IP。"))return;
 try{const a=await new Request("https://api.ipify.org?format=json").loadJSON(),b=await new Request("https://ipapi.co/json/").loadJSON();await msg("出口信息","IP："+(a.ip||"—")+"\n地区："+(b.country_name||"—")+" "+(b.region||"")+" "+(b.city||"")+"\nASN："+(b.org||"—"));}
 catch(e){await msg("出口检测失败",String(e));}
}
async function diagnostics(){
 const paths=[["运行模式","/v1/outbound"],["全局策略","/v1/outbound/global"],["策略列表","/v1/policies"],["活动请求","/v1/requests/active"],["最近请求","/v1/requests/recent"],["DNS 缓存","/v1/dns"],["模块","/v1/modules"],["脚本","/v1/scripting"],["规则","/v1/rules"],["外部资源","/v1/external_resources"],["速度","/v1/traffic/speed"]];
 const out=[];for(const [name,path] of paths){try{const v=await api(path);out.push("✓ "+name+"："+JSON.stringify(v).slice(0,145));}catch(e){out.push("× "+name+"："+String(e).slice(0,90));}}
 try{const m=metricMap(await api("/v1/metrics","GET",null,true));out.push("✓ 内存："+fmtBytes(getMetric(m,"surge_memory_bytes")),"✓ 运行："+fmtDuration(getMetric(m,"surge_uptime_seconds")),"✓ 活跃请求："+(getMetric(m,"surge_active_requests")??"—"),"✓ DNS 缓存："+(getMetric(m,"surge_dns_cache_entries")??"—"));}
 catch(e){out.push("× Prometheus 指标："+String(e));}
 await msg("Surge 环境诊断",out.join("\n"));
}
async function overview(){
 try{const s=await snapshot(),v=traffic(s),mode={rule:"规则分流",proxy:"全局代理",direct:"全局直连"}[s.outbound?.mode]||"未知",last=extractList(s.recent,["requests","items"])[0]||{};
 const lines=["模式："+mode,"全局策略："+(s.global?.policy||"—"),"累计下载："+fmtBytes(v.down),"累计上传："+fmtBytes(v.up),"当前下载："+fmtSpeed(s.speed?.in),"当前上传："+fmtSpeed(s.speed?.out),"内存："+fmtBytes(v.memory),"运行时长："+fmtDuration(v.uptime),"活跃请求："+(v.active??"—"),"DNS 缓存："+(v.dns??"—"),"策略组："+s.groups.length,"策略选择："].concat(s.selections.map(x=>"  "+x.group+" → "+x.policy),["最近请求："+(last.URL||last.url||"—")]);await msg("Surge Radar 概览",lines.join("\n"));}
 catch(e){await msg("读取失败",String(e));}
}
async function menu(){
 while(true){const i=await choose("SURGE RADAR · "+VERSION,["运行总览","策略节点测试","下载/上传测速","平台连通性检测","出口 IP / 地区检测","系统诊断","MCP 连接诊断","设置 Surge API"]);
 if(i<0)break;if(i===0)await overview();if(i===1)await policyTest();if(i===2)await speedTest();if(i===3)await serviceCheck();if(i===4)await ipCheck();if(i===5)await diagnostics();if(i===6)await mcpDiagnostics();if(i===7)await setup();}
}
if(config.runsInWidget){const w=await buildWidget();Script.setWidget(w);Script.complete();}
else{await menu();Script.complete();}
