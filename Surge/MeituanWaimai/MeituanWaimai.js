// 美团外卖去广告 - Surge 6
// 兼容 Stash 原版的 mock 与 response-jq 功能
const u = ($request && $request.url) || "";
const arg = String($argument || "");
function opt(k, d) {
  const m = arg.match(new RegExp("(?:^|[;,])" + k + "=([^;,]*)"));
  return m ? m[1] === "true" : d;
}
function jsonBody() {
  try { return JSON.parse($response.body || "{}"); } catch (_) { return null; }
}
function finishJSON(o) {
  $done({body: JSON.stringify(o), headers: Object.assign({}, $response.headers, {"Content-Type":"application/json; charset=utf-8"})});
}
const startupMock = {
  code: 0, msg: "成功",
  data: {startpicture: [], start_pictures: [], start_picture: "{\"ad\":[],\"mk\":[],\"birthdaymk\":[]}"}
};
const emptyMock = {code:0, msg:"成功", data:{}};

// Request phase: return mock responses directly; no upstream request.
if (typeof $response === "undefined") {
  if (/\/(?:api|mtapi|sgapi|dp)?\/?v7\/(?:openscreen|startpicture)(?:\?|$)/i.test(u)) {
    $done({response:{status:200,headers:{"Content-Type":"application/json; charset=utf-8"},body:JSON.stringify(startupMock)}});
  } else if (/\/api\/launch\/renderinfo(?:\?|$)/i.test(u) ||
      /\/(?:adhub\/lite\/(?:landingPage\/)?getAds|api\/(?:adx\/ads|franchise\/(?:category\/)?ads?\/get))(?:\?|$)/i.test(u) ||
      /\/marketing\/unLoginapi\/pgy_sdk\/ad\/(?:getSdkAd|container\/getSdkMaterial)(?:\?|$)/i.test(u)) {
    $done({response:{status:200,headers:{"Content-Type":"application/json; charset=utf-8"},body:JSON.stringify(emptyMock)}});
  } else {
    $done({});
  }
} else {
  // Response phase: rewrite only known JSON endpoints; leave all other responses untouched.
  const p = u.toLowerCase();
  const o = jsonBody();
  if (!o || typeof o !== "object") { $done({}); }
  else {
    const data = o.data;
    if (/\/v7\/loadinfo(?:\?|$)/i.test(p) && data && typeof data === "object") {
      if (Object.prototype.hasOwnProperty.call(data,"startpicture")) data.startpicture = [];
      if (typeof data.start_picture === "string") data.start_picture = "{\"ad\":[],\"mk\":[],\"birthdaymk\":[]}";
      else if (data.start_picture && typeof data.start_picture === "object") {
        data.start_picture.ad=[]; data.start_picture.mk=[]; data.start_picture.birthdaymk=[];
      }
      finishJSON(o);
    } else if (opt("clean_home_buoy",true) && /\/v6\/home\/topbuoy(?:\?|$)/i.test(p) && data && typeof data === "object") {
      data.positions=[]; finishJSON(o);
    } else if (opt("clean_home_buoy",true) && /\/(?:v6\/home\/bottom\/resources|dsp\/push_auth_layers)(?:\?|$)/i.test(p)) {
      o.data={}; finishJSON(o);
    } else if (opt("clean_home_popups",true) && /\/(?:dsp\/getwindows|v6\/home\/feeds\/listwindows)(?:\?|$)/i.test(p)) {
      o.data={}; finishJSON(o);
    } else if (opt("clean_home_popups",true) && /\/v1\/activity\/(?:dialog|banner)(?:\?|$)/i.test(p)) {
      o.data={}; finishJSON(o);
    } else if (opt("clean_search_ads",true) && /\/search\/home\/rcmd\/word(?:\?|$)/i.test(p) && data && typeof data === "object") {
      data.roll_keywords=[]; finishJSON(o);
    } else if (opt("clean_search_ads",true) && /\/(?:v1[123]\/search\/promotionwords|search\/guide\/ranks)(?:\?|$)/i.test(p)) {
      o.data={}; finishJSON(o);
    } else if (opt("clean_search_ads",true) && /\/api\/search\/hotword(?:\?|$)/i.test(p)) {
      o.data={}; finishJSON(o);
    } else {
      $done({});
    }
  }
}
