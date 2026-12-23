// 滴滴出行去广告 - Surge 6
// 由 ZenmoFeiShi/Qx Didichuxing.snippet 转换
// JSON 结构修改采用安全路径检查；接口结构变化时保留原响应。
const url = $request.url || "";
let obj;
try { obj = JSON.parse($response.body || ""); } catch (_) { $done({}); }
if (!obj || typeof obj !== "object") $done({});
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
const del = (o, keys) => { if (isObj(o)) keys.forEach(k => delete o[k]); };
const arr = (v, fn) => Array.isArray(v) ? v.filter(fn) : v;
const path = (o, keys) => keys.reduce((v,k) => v == null ? undefined : v[k], o);
const setPath = (o, keys, value) => {
  let p=o; for(let i=0;i<keys.length-1;i++){ if(!isObj(p[keys[i]]) && !Array.isArray(p[keys[i]])) return; p=p[keys[i]]; }
  if(p != null) p[keys[keys.length-1]]=value;
};
const u = url;
if (/\/resapi\/activity\/mget(?:\?|$)/.test(u)) {
  if (isObj(obj.data)) obj.data = {};
} else if (/\/homepage\/v\d\/other\/fast(?:\?|$)/.test(u)) {
  del(path(obj,["data","order_cards"]),["marketing_card","super_banner_card","car_owner_widget_card","widget_card"]);
  del(path(obj,["data","disorder_cards"]),["communicate_card","not_login_bottom_bar","riding_code_card"]);
  del(path(obj,["data","disorder_cards","car_icon","data"]),["icon_info_new_agreement"]);
} else if (/\/homepage\/v\d\/other\/slow(?:\?|$)/.test(u)) {
  del(path(obj,["data","order_cards"]),["new_loss_banner_card"]);
} else if (/\/dynamic\/conf(?:\?|$)/.test(u)) {
  del(path(obj,["data"]),["bottom_bar"]);
  if (isObj(path(obj,["data","dache_card_info"]))) obj.data.dache_card_info={};
} else if (/\/common\/v[5-9]\/usercenter\/layout(?:\?|$)/.test(u)) {
  const d=obj.data;
  if(isObj(d) && isObj(d.layout) && Array.isArray(d.layout.order))
    d.layout.order=d.layout.order.filter(x=>["center_base_info_card","center_order_related_card","center_wallet_finance_card"].includes(x));
  const vi=path(d,["instances","center_wallet_finance_card","data","view_info"]);
  if(Array.isArray(vi)) d.instances.center_wallet_finance_card.data.view_info=vi.filter(x=>x && x.title==="优惠卡券");
  del(path(d,["instances"]),["center_marketing_card","center_member_card","center_tool_card","center_widget_list"]);
} else if (/\/common\/v\d\/usercenter\/me(?:\?|$)/.test(u)) {
  if(Array.isArray(path(obj,["data","cards"]))) obj.data.cards=obj.data.cards
    .filter(x=>x && !["天天领福利","金融服务","更多服务","企业服务","安全中心"].includes(x.title))
    .map(x=>{ if(x.tag==="wallet"){ if(Array.isArray(x.items)) x.items=x.items.filter(y=>y && y.title==="优惠券");
      if(x.card_type===4 && Array.isArray(x.bottom_items)) x.bottom_items=x.bottom_items.filter(y=>y && ["省钱套餐","出行里程"].includes(y.title)); } return x; });
} else if (/\/homepage\/v\d\/core(?:\?|$)/.test(u)) {
  const d=obj.data;
  const nav=path(d,["order_cards","nav_list_card","data"]);
  if(Array.isArray(nav)) d.order_cards.nav_list_card.data=nav.filter(x=>x && ["dache_anycar","driverservice","bike","carmate","nav_more_v3"].includes(x.nav_id));
  const bottom=path(d,["disorder_cards","bottom_nav_list","data"]);
  if(Array.isArray(bottom)) d.disorder_cards.bottom_nav_list.data=bottom.filter(x=>x && ["v6x_home","home_page","user_center"].includes(x.id));
  const top=path(d,["disorder_cards","top_nav_list","data","top_nav_info"]);
  if(Array.isArray(top)) d.disorder_cards.top_nav_list.data.top_nav_info=top.filter(x=>x && !["旅行","车主"].includes(x.name));
} else if (/\/pGetSceneList(?:\?|$)/.test(u)) {
  if(Array.isArray(path(obj,["data","scene_list"]))) obj.data.scene_list=obj.data.scene_list.filter(x=>x && x.text!=="优惠商城");
  if(Array.isArray(path(obj,["data","show_data"]))) obj.data.show_data=obj.data.show_data.map(x=>{ if(Array.isArray(x.scene_ids)) x.scene_ids=x.scene_ids.filter(y=>y!=="scene_coupon_mall"); return x; });
} else if (/\/homepage\/v1\/oversea\/layout(?:\?|$)/.test(u)) {
  del(path(obj,["data","instances"]),["oversea_main_banner"]);
} else if (/\/dache_homepage_layout(?:\?|$)/.test(u)) {
  del(path(obj,["data","instances"]),["xp-card-01"]);
} else if (/\/pInTripLayout(?:\?|$)/.test(u)) {
  const comps=path(obj,["data","order_components"]);
  if(Array.isArray(comps)){ if(comps[8] && isObj(comps[8].data)) delete comps[8].data; obj.data.order_components=comps.filter(x=>!x || x.name!=="passenger_common_casper"); }
} else if (/\/wallet\/homepage(?:\?|$)/.test(u)) {
  const cards=path(obj,["data","cardList"]);
  if(Array.isArray(cards)) obj.data.cardList=cards.filter(x=>x && x.mcode==="index_assets_v6").map(x=>{ const d=x.detailData;
    if(isObj(d)){ delete d.myCreditLimit; if(Array.isArray(d.discountList)) d.discountList=d.discountList.slice(0,3); delete d.noticeList; } return x; });
} else if (/\/get-assets-data(?:\?|$)/.test(u)) {
  del(path(obj,["data"]),["myQuotaModularRes","banner","myGuaranteeModularRes"]);
  del(path(obj,["data","assetsData"]),["myQuotaModularRes","banner","myGuaranteeModularRes"]);
} else if (/\/module-is-show(?:\?|$)/.test(u)) {
  if(isObj(obj.data)) obj.data=[];
} else if (/\/get-all-config(?:\?|$)/.test(u)) {
  if(isObj(path(obj,["data"]))) obj.data.result=[];
} else if (/\/get-apollo-config(?:\?|$)/.test(u)) {
  if(isObj(path(obj,["data","result"]))) obj.data.result.hideList=[];
}
$done({body: JSON.stringify(obj)});
