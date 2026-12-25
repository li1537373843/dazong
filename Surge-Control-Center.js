// Surge 6.x Control Center · Scriptable for iPhone
// API credentials stay in local iOS Keychain. Do not publish them.
const CFG={apiBase:"https://127.0.0.1:6171",airportURL:"https://cf.tuotuoyun.fyi/api/v1/user/getSubscribe",key:"surge_widget_x_key",token:"tuotuo_widget_authorization",timeout:15};
let XKEY="",TOKEN="";
const A=async(title,msg,buttons=["确定"])=>{let a=new Alert();a.title=title;a.message=String(msg||"");buttons.forEach(x=>a.addAction(x));a.addCancelAction("取消");return await a.present();};
const choose=async(title,items)=>{let a=new Alert();a.title=title;items.forEach(x=>a.addAction(String(x)));a.addCancelAction("返回");let n=await a.present();return n<0?null:n;};
const ask=async(title,msg,fields)=>{let a=new Alert();a.title=title;a.message=msg;fields.forEach(f=>f.secure?a.addSecureTextField(f.name,f.value||""):a.addTextField(f.name,f.value||""));a.addAction("保存");a.addCancelAction("取消");if(await a.present()<0)return null;return fields.map((_,i)=>a.textFieldValue(i).trim());};
const confirm=async(t,m)=>await A(t,m,["确认执行"])===0;
const json=s=>{try{return JSON.parse(s)}catch(_){return {raw:s}}};
const fmt=n=>{n=Number(n||0);let u=["B","KB","MB","GB","TB"],i=0;while(n>=1024&&i<4){n/=1024;i++;}return n.toFixed(i?2:0)+" "+u[i];};
const ts=n=>n?new Date(Number(n)*1000).toLocaleString():"未知";
async function get(path,method="GET",body=null){
 let r=new Request(CFG.apiBase+path);r.method=method;r.headers={"X-Key":XKEY,"Accept":"application/json","Content-Type":"application/json"};r.timeoutInterval=CFG.timeout;if(body!==null)r.body=JSON.stringify(body);
 let raw=await r.loadString(),code=r.response?r.response.statusCode:0,d=json(raw);if(code<200||code>=300)throw new Error("HTTP "+code+" "+JSON.stringify(d).slice(0,500));return d;
}
async function show(title,data){
 let s=typeof data==="string"?data:JSON.stringify(data,null,2),h=s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 let w=new WebView();await w.loadHTML("<html><meta name='viewport' content='width=device-width,initial-scale=1'><body style='background:#101722;color:#f3f6fa;font:14px -apple-system;padding:16px'><h3>"+title+"</h3><pre style='white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5'>"+h+"</pre></body></html>");await w.present();
}
async function airport(){
 if(!TOKEN)throw new Error("未设置坨坨云 Authorization，请到「设置」中填写。");
 let r=new Request(CFG.airportURL);r.method="GET";r.headers={"Authorization":TOKEN,"Referer":"https://cf.tuotuoyun.fyi/","Accept":"application/json"};r.timeoutInterval=CFG.timeout;
 let raw=await r.loadString(),code=r.response?r.response.statusCode:0;if(code<200||code>=300)throw new Error("机场接口 HTTP "+code+" "+raw.slice(0,300));let d=JSON.parse(raw).data;if(!d)throw new Error("接口未返回套餐数据");return d;
}
async function init(){
 XKEY=Keychain.contains(CFG.key)?Keychain.get(CFG.key):"";
 TOKEN=Keychain.contains(CFG.token)?Keychain.get(CFG.token):"";
 if(!XKEY){let v=await ask("连接 Surge","输入 HTTP API 的 X-Key。只保存在本机 Keychain。",[{name:"X-Key",secure:true}]);if(!v||!v[0])throw new Error("未设置 X-Key");XKEY=v[0];Keychain.set(CFG.key,XKEY);}
 if(!TOKEN){let v=await ask("坨坨云授权（可选）","需要显示机场流量时填写 Authorization。",[{name:"Authorization",secure:true}]);if(v&&v[0]){TOKEN=v[0];Keychain.set(CFG.token,TOKEN);}}
}
async function overview(){
 let paths=["/v1/outbound","/v1/traffic/speed","/v1/policies?include_external=true","/v1/modules","/v1/requests/active","/v1/features/mitm","/v1/metrics"];
 let rs=await Promise.all(paths.map(p=>get(p).then(v=>({ok:true,v})).catch(e=>({ok:false,e:String(e)}))));
 let lines=["Surge 6.x · API 已连接","运行模式："+(rs[0].ok?rs[0].v.mode:rs[0].e)];
 if(rs[1].ok)lines.push("实时下载："+fmt(rs[1].v.in)+"/s\n实时上传："+fmt(rs[1].v.out)+"/s");
 if(rs[2].ok)lines.push("代理："+(rs[2].v.proxies||[]).length+" 个；策略组："+(rs[2].v["policy-groups"]||[]).length+" 个");
 if(rs[3].ok)lines.push("模块："+(rs[3].v.enabled||[]).length+" 个启用 / "+(rs[3].v.available||[]).length+" 个可用");
 if(rs[4].ok)lines.push("活动请求："+(Array.isArray(rs[4].v)?rs[4].v.length:(rs[4].v.requests||[]).length));
 if(rs[5].ok)lines.push("MITM："+(rs[5].v.enabled?"开启":"关闭"));
 if(!rs[6].ok)lines.push("指标接口："+rs[6].e);
 await show("状态总览",lines.join("\n\n"));
}
async function network(){
 let n=await choose("网络模式与速度",["查看模式","切换规则模式","切换全局代理","切换直连","设置全局代理策略","查看实时流量指标"]);
 if(n===null)return;if(n===0)return show("当前模式",await get("/v1/outbound"));
 if(n>=1&&n<=3){let mode=["rule","proxy","direct"][n-1];if(await confirm("切换模式","确认将 Surge 切换为 "+mode+"？")){await get("/v1/outbound","POST",{mode});await A("完成","已提交切换请求。");}return;}
 if(n===4){let p=await get("/v1/policies"),a=p.proxies||[],i=await choose("选择全局策略",a);if(i!==null&&await confirm("更改全局策略","设为 "+a[i]+"？")){await get("/v1/outbound/global","POST",{policy:a[i]});await A("完成","已提交。");}return;}
 return show("Prometheus 指标",await get("/v1/metrics"));
}
async function policies(){
 let p=await get("/v1/policy_groups"),groups=p["policy-groups"]||[],i=await choose("策略组",groups);if(i===null)return;
 let g=groups[i],d=await get("/v1/policy_groups/select?group_name="+encodeURIComponent(g));
 let act=await choose(g+" · 当前："+(d.policy||"未知"),["查看组信息","立即测速","切换节点"]);if(act===null)return;
 if(act===0)return show(g,d);
 if(act===1){if(await confirm("策略组测速","立即测试 "+g+"？"))return show("测速结果",await get("/v1/policy_groups/test","POST",{group_name:g}));return;}
 let opts=Array.isArray(p[g])?p[g]:[];if(!opts.length){let all=await get("/v1/policies?include_external=true");opts=all.proxies||[];}
 let j=await choose("选择节点",opts);if(j!==null&&await confirm("确认切换","将 "+g+" 切换为 "+opts[j]+"？")){await get("/v1/policy_groups/select","POST",{group_name:g,policy:opts[j]});await A("完成","节点切换请求已提交。");}
}
async function features(){
 let names=["mitm","capture","rewrite","scripting"],labels=["MITM","HTTP 捕获","URL Rewrite","脚本"],i=await choose("功能开关",labels);if(i===null)return;
 let path="/v1/features/"+names[i],d=await get(path),next=!d.enabled;
 if(await confirm("确认操作",labels[i]+" 当前："+(d.enabled?"开启":"关闭")+"；切换为："+(next?"开启":"关闭"))){await get(path,"POST",{enabled:next});await A("完成","已提交。");}
}
async function modules(){
 let d=await get("/v1/modules"),a=d.modules||[],i=await choose("模块管理（● 启用 / ○ 停用）",a.map(x=>(x.enabled?"● ":"○ ")+x.name));if(i===null)return;
 let m=a[i],act=await choose(m.name,["查看详情",m.enabled?"停用":"启用"]);if(act===null)return;
 if(act===0)return show(m.name,await get("/v1/modules/detail?name="+encodeURIComponent(m.name)));
 let body={};body[m.name]=!m.enabled;if(await confirm("确认模块操作",(m.enabled?"停用":"启用")+" "+m.name+"？")){await get("/v1/modules","POST",body);await A("完成","模块操作已提交。");}
}
async function requests(){
 let n=await choose("请求管理",["活动请求","最近请求","终止活动请求"]);if(n===null)return;
 let d=await get(n===1?"/v1/requests/recent":"/v1/requests/active"),a=Array.isArray(d)?d:(d.requests||[]);
 if(n!==2)return show(n===0?"活动请求":"最近请求",d);
 let i=await choose("选择终止的请求",a.map(x=>"#"+x.id+" "+(x.host||x.url||"未知")));if(i!==null&&await confirm("终止请求","确定终止请求 #"+a[i].id+"？")){await get("/v1/requests/kill","POST",{id:a[i].id});await A("完成","已提交。");}
}
async function dns(){
 let n=await choose("DNS 工具",["查看 DNS 缓存","清空 DNS 缓存","测试 DNS 延迟"]);if(n===null)return;
 if(n===0)return show("DNS 缓存",await get("/v1/dns"));
 if(n===1){if(await confirm("清空 DNS","确认清空 Surge DNS 缓存？")){await get("/v1/dns/flush","POST",{});await A("完成","已提交。");}return;}
 if(await confirm("DNS 测试","立即测试 DNS 延迟？"))return show("DNS 延迟",await get("/v1/test/dns_delay","POST",{}));
}
async function resources(){
 let d=await get("/v1/external_resources"),a=d.defines||[],n=await choose("外部资源 · "+a.length+" 项",["查看列表","更新全部远程资源"]);if(n===null)return;
 if(n===0)return show("外部资源",a.map((x,i)=>(i+1)+". "+x.type+"\n"+x.path+"\n就绪："+x.ready+"；本地："+x.local+(x.error?"；错误："+x.error:"")).join("\n\n"));
 if(await confirm("更新资源","更新所有远程规则集、脚本和策略资源？"))return show("更新结果",await get("/v1/external_resources/update","POST",{key:"all"}));
}
async function profile(){
 let n=await choose("配置文件",["查看脱敏配置","查看配置分区","重新加载配置"]);if(n===null)return;
 if(n===0)return show("脱敏后的当前配置",await get("/v1/profiles/current?sensitive=0"));
 if(n===1)return show("配置分区",await get("/v1/profiles/sections"));
 if(await confirm("重新加载配置","确认重新加载当前 Surge 配置？")){await get("/v1/profiles/reload","POST",{});await A("完成","配置重载请求已提交。");}
}
async function airportPanel(){
 let d=await airport(),u=Number(d.u||0),down=Number(d.d||0),total=Number(d.transfer_enable||0),used=u+down;
 await show("坨坨云 · "+(d.plan&&d.plan.name||"套餐"),"总量："+fmt(total)+"\n已用："+fmt(used)+" ("+(total?(used/total*100).toFixed(1):"0")+"%)\n剩余："+fmt(Math.max(0,total-used))+"\n累计上传："+fmt(u)+"\n累计下载："+fmt(down)+"\n到期："+ts(d.expired_at)+"\n重置：每月 "+(d.reset_day||"未知")+" 日");
}
async function settings(){
 let n=await choose("设置",["修改 API 地址","修改 Surge X-Key","设置坨坨云 Authorization","删除本机凭据","连接帮助"]);if(n===null)return;
 if(n===0){let v=await ask("API 地址","默认 https://127.0.0.1:6171",[{name:"API Base",value:Keychain.contains("scc_api_base")?Keychain.get("scc_api_base"):CFG.apiBase}]);if(v&&v[0])Keychain.set("scc_api_base",v[0].replace(/\/$/,""));return;}
 if(n===1){let v=await ask("X-Key","仅保存在本机。",[{name:"X-Key",secure:true}]);if(v&&v[0]){XKEY=v[0];Keychain.set(CFG.key,XKEY);}return;}
 if(n===2){let v=await ask("Authorization","坨坨云机场授权，仅保存在本机。",[{name:"Authorization",secure:true}]);if(v&&v[0]){TOKEN=v[0];Keychain.set(CFG.token,TOKEN);}return;}
 if(n===3){if(await confirm("删除凭据","删除本机保存的 Surge 和机场凭据？")){Keychain.remove(CFG.key);Keychain.remove(CFG.token);XKEY="";TOKEN="";}return;}
 await A("连接帮助","1. Surge 启用 HTTP API，端口默认 6171。\n2. 需要填写 X-Key。\n3. 开启 http-api-tls 时，iOS 必须安装并完全信任 Surge MITM CA，否则 Scriptable 可能无法连接。\n4. 坨坨云 Authorization 可选。\n\nAPI 密钥具备较高控制权限，请勿公开分享。");
}
async function main(){
 const menu=["状态总览","网络模式 / 实时速度 / 指标","策略组与节点切换","MITM / 捕获 / Rewrite / 脚本开关","模块管理","活动请求 / 最近请求","DNS 缓存与测试","规则及外部资源更新","配置文件查看与重载","坨坨云套餐流量","设置与连接"];
 let i=await choose("Surge 全功能控制中心",menu);if(i===null)return;
 switch(i){case 0:return overview();case 1:return network();case 2:return policies();case 3:return features();case 4:return modules();case 5:return requests();case 6:return dns();case 7:return resources();case 8:return profile();case 9:return airportPanel();case 10:return settings();}
}
try{
 CFG.apiBase=Keychain.contains("scc_api_base")?Keychain.get("scc_api_base"):CFG.apiBase;
 await init();await main();
}catch(e){await A("Surge 控制中心错误",String(e)+"\n\n若是 TLS/证书错误，请确认已在 iOS 安装并完全信任 Surge MITM CA。");}
Script.complete();
