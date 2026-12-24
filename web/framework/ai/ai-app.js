(function(){
'use strict';
var API='/api/ai';
var L=window.DSAIProfile;
if(!L) throw new Error('AI profile is not loaded');
var T=L.t, DEFAULTS=L.defaults, WORD_SOURCES=L.wordSources;
var LS_UI=L.storage.ui, LS_ART=L.storage.article, LS_THEME='ds-word-theme', LS_EXPLAIN=L.storage.explain;
var LOCAL_DICT={}, DICT_KEYS=[], localDictReady=Promise.resolve();
function voiceOf(role){
  if(!L.voiceByRole) return undefined;
  var r=String(role||'narrator');
  return L.voiceByRole[r]||L.voiceByRole.narrator;
}
var LEVELS=['A1','A2','B1','B2','C1','C2'];
var LEVEL_LABEL={A1:'入门',A2:'基础',B1:'中级',B2:'中高级',C1:'高级',C2:'精通'};
function levelLabel(code){ return LEVEL_LABEL[code]||code||''; }
/* One selected course drives every AI surface (conversation, workshop,
   reading, evaluation and sentence analysis). The selector is intentionally
   locked to the catalog's target level; switching happens in the shared
   language/course picker, never by picking an unrelated AI level. */
function coursePack(){
  var C=window.DSLearningCourse;
  if(!C) return null;
  var c=C.get(L.code)||C.defaultCourse(L.code);
  if(!c) return null;
  return { C:C, course:c, level:(LEVELS.indexOf(c.aiLevel)>=0?c.aiLevel:'B1') };
}
function applyCourseLevels(){
  var p=coursePack(); if(!p) return null;
  S.chatLevel=p.level; S.dlgLevel=p.level; S.rdLevel=p.level;
  return p;
}
function courseContext(){
  var p=coursePack(); if(!p) return '';
  return p.C.context(L.code);
}
var VERDICT={great:'很棒',ok:'还不错',needs_work:'需要加强'};
var MODE_CN={free:'自由对话',roleplay:'情景对话',script:'剧本对话'};
var GENRE_CN={story:'故事',daily:'日常',science:'科普',travel:'旅行'};
var FORM_LABELS={base:'原形',thirdPerson:'三单',past:'过去式',pastParticiple:'过去分词',presentParticiple:'现在分词',plural:'复数'};

function $(sel,root){ return (root||document).querySelector(sel); }
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function escAttr(s){ return esc(s).replace(/\n/g,' '); }
function localizedText(v){
  if(!v) return '';
  if(typeof v==='string') return v;
  return String(v.en||v[L.textKey]||v.text||'');
}
function icoSpeaker(){ return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>'; }
function extractDetail(err){ return String(err&&err.message||'请求失败'); }
function wordSourceOptions(cur){
  return WORD_SOURCES.map(function(o){ return '<option value="'+o[0]+'"'+(o[0]===cur?' selected':'')+'>'+o[1]+'</option>'; }).join('');
}

var S={
  view:'chat', chatTab:'chat', theme:'light', sideCollapsed:false,
  status:null, statusErr:'', loading:true,
  audioDevice:'', devices:[],
  chatMode:'free', chatLevel:'B1', chatTopic:'', chatScene:'', chatCast:2, chatWordSource:DEFAULTS.chatWordSource,
  conv:null, convId:'', convSeq:0, convList:[], convBusy:false, sending:false, chatInput:'',
  dlgTopic:'', dlgLevel:'B1', dlgWordSource:DEFAULTS.dlgWordSource, dlgTurns:8, dlgSpeakers:2, dlgScript:'', dlgMeta:null, dlgLines:[], dlgMyRole:'B', dlgEval:null, dlgBusy:false,
  speakerMaps:{},
  pendingMsg:'',
  article:null, rdBusy:false, rdTopic:DEFAULTS.rdTopic, rdLevel:'B1', rdWordSource:DEFAULTS.rdWordSource, rdGenre:'culture', rdLength:'long', rdWords:'', rdWeb:false,
  rdSettings:true, rdCatalog:null, rdCatalogErr:'', rdHistory:[], rdHistoryBusy:false, rdSection:0, rdProgress:{}, rdLoadSeq:0, rdDelId:'',
  showZh:true, readMode:'bi', rdFs:2, rdLh:2, rdFontPanel:false, sel:[], speaking:false, speakingIdx:-1,
  activeSent:-1, explainFor:-1, explain:null, explainBusy:false, explainErr:'', explainCache:{},
  explainHover:'', pinnedPoint:'', explainCollapsed:false, exSeq:0, _scrollSent:false,
  readForms:{}, readFormsBusy:false, wpSeq:0,
  autoSpeak:true, recording:false, recPartial:'', recErr:'', recPoll:0, recStarted:0,
  spkReport:null, spkReportBusy:false, spkReportErr:'', spkEvidence:null,
  spkHint:null, spkHintBusy:false, spkHintErr:'',
  modal:null, _threadBottom:false, _focusChat:false,
  cfg:null, cfgForm:null, cfgBusy:false, cfgTesting:false, cfgError:'', cfgTest:null, cfgSaved:false, cfgShowKey:false,
  configNeed:false
};

/* ---------- 本地存储 / 主题 ---------- */
function saveUI(){
  try{
    localStorage.setItem(LS_UI, JSON.stringify({
      courseId:(coursePack()||{}).course?coursePack().course.id:'',
      view:S.view, chatTab:S.chatTab, theme:S.theme, sideCollapsed:S.sideCollapsed,
      audioDevice:S.audioDevice, chatMode:S.chatMode, chatLevel:S.chatLevel, chatTopic:S.chatTopic, chatScene:S.chatScene, chatCast:S.chatCast, chatWordSource:S.chatWordSource,
      convId:S.convId, dlgTopic:S.dlgTopic, dlgLevel:S.dlgLevel, dlgWordSource:S.dlgWordSource, dlgTurns:S.dlgTurns, dlgSpeakers:S.dlgSpeakers, dlgMyRole:S.dlgMyRole,
      rdTopic:S.rdTopic, rdLevel:S.rdLevel, rdWordSource:S.rdWordSource, rdGenre:S.rdGenre, rdLength:S.rdLength, rdWords:S.rdWords, rdWeb:S.rdWeb, rdFs:S.rdFs, rdLh:S.rdLh, showZh:S.showZh, readMode:S.readMode,
      autoSpeak:S.autoSpeak
    }));
  }catch(_){}
}
function loadUI(){
  var storedCourse='';
  try{
    var u=JSON.parse(localStorage.getItem(LS_UI)||'{}');
    if(u && typeof u==='object'){
      if(typeof u.courseId==='string') storedCourse=u.courseId;
      ['view','chatTab','theme','audioDevice','chatMode','chatLevel','chatTopic','chatScene','convId','dlgTopic','dlgLevel','dlgMyRole','rdTopic','rdLevel','rdGenre','rdLength','rdWords','readMode','chatWordSource','dlgWordSource','rdWordSource'].forEach(function(k){ if(typeof u[k]==='string') S[k]=u[k]; });
      if(typeof u.dlgTurns==='number') S.dlgTurns=u.dlgTurns;
      if(typeof u.chatCast==='number') S.chatCast=Math.max(2,Math.min(4,Math.round(u.chatCast)));
      if(typeof u.dlgSpeakers==='number') S.dlgSpeakers=Math.max(2,Math.min(4,Math.round(u.dlgSpeakers)));
      if(typeof u.showZh==='boolean'){ S.showZh=u.showZh; if(!u.readMode) S.readMode=u.showZh?'bi':'en'; }
      if(typeof u.rdFs==='number' && u.rdFs>=1 && u.rdFs<=4) S.rdFs=Math.round(u.rdFs);
      if(typeof u.rdLh==='number' && u.rdLh>=1 && u.rdLh<=3) S.rdLh=Math.round(u.rdLh);
      if(typeof u.rdWeb==='boolean') S.rdWeb=u.rdWeb;
      if(typeof u.sideCollapsed==='boolean') S.sideCollapsed=u.sideCollapsed;
      if(typeof u.autoSpeak==='boolean') S.autoSpeak=u.autoSpeak;
    }
    if(['chat','read'].indexOf(S.view)<0) S.view='chat';
    if(['chat','workshop'].indexOf(S.chatTab)<0) S.chatTab='chat';
    if(['free','roleplay'].indexOf(S.chatMode)<0) S.chatMode='free';
    if(LEVELS.indexOf(S.chatLevel)<0) S.chatLevel='B1';
    if(LEVELS.indexOf(S.dlgLevel)<0) S.dlgLevel='B1';
    if(LEVELS.indexOf(S.rdLevel)<0) S.rdLevel='B1';
    var _ws=WORD_SOURCES.map(function(o){ return o[0]; });
    ['chatWordSource','dlgWordSource','rdWordSource'].forEach(function(k){ if(_ws.indexOf(S[k])<0) S[k]=DEFAULTS[k]||_ws[0]; });
    if(_ws.length===1){ S.chatWordSource=S.dlgWordSource=S.rdWordSource=_ws[0]; }
    if(['en','bi','zh'].indexOf(S.readMode)<0) S.readMode='bi';
    if(!(S.rdFs>=1 && S.rdFs<=4)) S.rdFs=2;
    if(!(S.rdLh>=1 && S.rdLh<=3)) S.rdLh=2;
    if(!/^[A-Za-z][A-Za-z0-9]{0,9}$/.test(String(S.dlgMyRole||''))) S.dlgMyRole='B';
    S.dlgMyRole=String(S.dlgMyRole).toUpperCase();
  }catch(_){}
  try{
    var savedTheme=localStorage.getItem(LS_THEME); if(savedTheme==='dark'||savedTheme==='light') S.theme=savedTheme;
    else S.theme=(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light';
    var art=localStorage.getItem(LS_ART); if(art){ var a=JSON.parse(art); if(a && Array.isArray(a.paragraphs) && a.lang===L.code) S.article=a; }
    var prog=localStorage.getItem('ds-ai-read-progress:'+L.code);
    if(prog){ var p=JSON.parse(prog); if(p && typeof p==='object' && !Array.isArray(p)) S.rdProgress=p; }
    loadExplainCache();
  }catch(_){}
  var p=applyCourseLevels();
  if(p && storedCourse && storedCourse!==p.course.id){
    /* Generated content and the active conversation belong to the previous
       course. History stays on the server, but no stale material is shown as
       if it belonged to the newly selected course. */
    S.convId=''; S.conv=null; S.article=null; S.dlgScript=''; S.dlgMeta=null; S.dlgLines=[]; S.dlgEval=null; S.pendingMsg='';
    try{ localStorage.removeItem(LS_ART); }catch(_){}
  }
}
function loadExplainCache(){
  try{
    var c=JSON.parse(localStorage.getItem(LS_EXPLAIN)||'{}');
    if(c && typeof c==='object' && !Array.isArray(c)) S.explainCache=c;
  }catch(_){}
}
function saveExplainCache(){
  try{
    var keys=Object.keys(S.explainCache);
    if(keys.length>40){ keys.slice(0, keys.length-40).forEach(function(k){ delete S.explainCache[k]; }); }
    localStorage.setItem(LS_EXPLAIN, JSON.stringify(S.explainCache));
  }catch(_){}
}
function applyTheme(){
  document.documentElement.setAttribute('data-theme', S.theme==='dark'?'dark':'light');
  var tb=$('#themeBtn'); if(tb) tb.textContent=S.theme==='dark'?'☀':'☾';
}
function toggleTheme(){
  S.theme=S.theme==='dark'?'light':'dark';
  try{ localStorage.setItem(LS_THEME,S.theme); }catch(_){}
  if(window.DSShared){ try{ DSShared.save({ theme:S.theme }); }catch(_){} }
  applyTheme(); saveUI();
  if(S.modal==='settings') renderModal();
}

/* ---------- 网络 ---------- */
function canonResponse(v){
  if(!v || typeof v!=='object') return v;
  /* 共享渲染器统一读取 `en` 文本槽。非英语语种以 L.textKey 字段为准（例如 ja / ko / fr / de / es），
     即使响应结构里同时带有空的 en 默认值。 */
  var tk=L.textKey||'en';
  if(tk!=='en' && typeof v[tk]==='string' && v[tk].trim() && (typeof v.en!=='string' || !v.en.trim())) v.en=v[tk];
  if(Array.isArray(v)){ for(var i=0;i<v.length;i++) canonResponse(v[i]); }
  else { Object.keys(v).forEach(function(k){ if(k!==tk) canonResponse(v[k]); }); }
  return v;
}
function needLangPath(path){ return path==='/conversations' || path==='/reading' || path.indexOf('/dialogue/')===0 || path.indexOf('/reading/')===0; }
function pageContext(extra){
  var parts=[];
  try{ parts.push(courseContext()); }catch(_){}
  try{ if(typeof window.DSAI_PERSONAL_CONTEXT==='string' && window.DSAI_PERSONAL_CONTEXT.trim()) parts.push(window.DSAI_PERSONAL_CONTEXT.trim()); }catch(_){}
  try{ if(typeof window.DSAI_CONTEXT==='string' && window.DSAI_CONTEXT.trim()) parts.push(window.DSAI_CONTEXT.trim().slice(0,900)); }catch(_){}
  if(extra) parts.push(extra);
  return parts.filter(Boolean).join('\n').slice(0,2200);
}
async function api(path, opts){
  opts=opts||{};
  var method=String(opts.method||'GET').toUpperCase();
  var body=opts.body;
  var needLang=needLangPath(path);
  if(needLang && body && typeof body==='object' && !Array.isArray(body)){
    body=Object.assign({},body); if(body.lang===undefined) body.lang=L.code;
    var cp=coursePack();
    if(cp && method!=='GET' && path!=='/config' && path.indexOf('/config/')!==0){
      body.course_id=body.course_id||cp.course.id;
      body.level=cp.level;
    }
  }
  var init={ method:method, headers:{ 'Content-Type':'application/json' }, cache:'no-store' };
  if(body!==undefined) init.body=typeof body==='string'?body:JSON.stringify(body);
  var res;
  var url = path.indexOf('http://')===0 || path.indexOf('https://')===0 ? path : (path.indexOf('/api/')===0 ? path : (API + path));
  if(needLang && method==='GET'){ url+=(url.indexOf('?')>=0?'&':'?')+'lang='+encodeURIComponent(L.code); }
  try{ res=await fetch(url, init); }
  catch(e){ throw new Error('无法连接本地服务，请确认后端已启动'); }
  if(!res.ok){
    var detail=''; try{ var d=await res.json(); detail=(d&&d.detail)||''; }catch(_){}
    if(Array.isArray(detail)) detail=detail.map(function(x){ return (x&&x.msg)||''; }).filter(Boolean).join('；');
    throw new Error(typeof detail==='string' && detail ? detail : ('请求失败（'+res.status+'）'));
  }
  try{ var out=await res.json(); return canonResponse(out); }catch(_){ return {}; }
}

var toastTimer=0;
function toast(msg, isErr){
  var el=$('#toast'); if(!el) return;
  el.textContent=String(msg||'');
  el.className='toast show'+(isErr?' err':'');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){ el.className='toast'; }, 3200);
}

/* ---------- 启动 / 状态 ---------- */
async function checkStatus(){
  try{
    var st=await api('/status');
    S.status=st; S.statusErr='';
    if(st && st.ready===false) S.statusErr=st.error||'AI 尚未配置';
    if(st && st.ready) S.configNeed=false;
  }catch(e){ S.status=null; S.statusErr=extractDetail(e); }
  render();
}
async function refreshConvList(){
  try{ var r=await api('/conversations'); S.convList=Array.isArray(r.items)?r.items:[]; }catch(e){ /* 列表加载失败不影响主流程 */ }
}
async function loadReadingCatalog(force){
  if(S.rdCatalog && !force) return S.rdCatalog;
  try{
    var r=await api('/reading/catalog');
    if(r && Array.isArray(r.lengths) && Array.isArray(r.genres)){
      S.rdCatalog=r; S.rdCatalogErr='';
      var gs=r.genres.map(function(g){ return g.id; });
      if(gs.indexOf(S.rdGenre)<0) S.rdGenre=gs[0]||'culture';
      var ls=r.lengths.map(function(x){ return x.key; });
      if(ls.indexOf(S.rdLength)<0) S.rdLength=r.default_length||'long';
      return S.rdCatalog;
    }
  }catch(e){ S.rdCatalogErr=extractDetail(e); }
  return S.rdCatalog;
}
async function loadReadingHistory(silent){
  if(S.rdHistoryBusy) return;
  S.rdHistoryBusy=true;
  try{
    var r=await api('/reading');
    S.rdHistory=Array.isArray(r.items)?r.items:[];
    /* 回来时先看到自己的书架，而不是每次都回到“新建长文”表单；
       有已打开的文章时不打断阅读，用户主动点“新长文”后也不在请求返回时抢走表单。 */
    if(S.rdHistory.length && !S.article && S.view==='read') S.rdSettings=false;
  }catch(e){
    if(!silent) toast('加载阅读历史失败：'+extractDetail(e), true);
  }
  S.rdHistoryBusy=false;
}

/* ---------- 全局栏 / 侧栏 ---------- */
function renderChrome(){
  var nav=$('#nav');
  if(nav){
    nav.innerHTML=
      '<div class="nav__title">'+esc(T.navTitle)+'</div>'+
      '<button class="nav__item '+(S.view==='chat'?'nav__item--active':'')+'" data-nav="chat"><span>'+esc(T.navChat)+'</span><span class="b">'+(S.convList.length||'–')+'</span></button>'+
      '<button class="nav__item '+(S.view==='read'?'nav__item--active':'')+'" data-nav="read"><span>'+esc(T.navRead)+'</span><span class="b">'+(S.article?'1':'–')+'</span></button>';
  }
  var app=$('#app'); if(app) app.classList.toggle('side-off', !!S.sideCollapsed);
  var crumb=$('#crumb');
  if(crumb){
    var parts=['学习',T.crumbLang];
    if(S.view==='chat'){ parts.push(T.navChat); if(S.chatTab==='workshop') parts.push('对话工坊'); }
    else parts.push(T.navRead);
    crumb.innerHTML=parts.map(function(p,i){ return i===parts.length-1?'<b>'+esc(p)+'</b>':'<span>'+esc(p)+'</span><span class="csep">/</span>'; }).join('');
  }
  var badge=$('#badge');
  if(badge){
    badge.textContent=aiStatusLabel();
    badge.className=(S.status && S.status.ready)?'badge ok':((S.status || S.statusErr)?'badge bad':'badge');
  }
  var sb=$('#statusBox');
  if(sb){
    if(S.status && S.status.ready){
      sb.className='statusbox ok';
      var src=(S.status.channel==='test')?'测试通道（当前为开发/测试环境）':'用户自配模型 · '+String(S.status.model||'')+'（仅保存在本机）';
      sb.innerHTML='<span class="dot"></span><span><b>AI 已就绪</b><small>'+esc(src)+'</small></span>';
    }else if(S.statusErr){
      sb.className='statusbox bad';
      sb.innerHTML='<span class="dot"></span><span><b>AI 尚未接入</b><small>请在全局设置中完成 AI 接入配置。</small></span>';
    }else{
      sb.className='statusbox';
      sb.innerHTML='<span class="dot"></span><span><b>正在连接模型…</b><small>准备就绪后可开始对话</small></span>';
    }
  }
  var tc=$('#themeBtn'); if(tc) tc.textContent=S.theme==='dark'?'☀':'☾';
  var sc=$('#sideClose'); if(sc) sc.style.display=S.sideCollapsed?'none':'';
}

/* ---------- 渲染主入口 ---------- */
var LANG_TITLE={en:'英语',ja:'日语',ko:'韩语',fr:'法语',de:'德语',es:'西班牙语'};
function langNoticeHtml(){
  if(!L||!L.langMismatch) return '';
  return '<div class="langnotice" role="status" style="margin:12px 0;padding:10px 14px;border-radius:10px;border:1px solid currentColor;font-size:13px;line-height:1.6;">已按学习档案把 AI 语种切换为「'+esc(LANG_TITLE[L.code]||L.code)+'」（原页面声明为「'+esc(LANG_TITLE[L.declaredLang]||L.declaredLang||'未指定')+'」）。AI 只使用你当前学习的语言，不会沿用其他语种。</div>';
}
function render(){
  if(L && L.unsupported){
    var box=$('#content');
    if(box){ box.innerHTML='<div class="unsupported-lang" role="alert" data-testid="ai-unsupported" style="max-width:640px;margin:48px auto;padding:24px;border-radius:14px;border:1px solid currentColor;line-height:1.8;"><h3 style="margin:0 0 10px;">暂不支持当前学习语种的 AI 功能</h3><p style="margin:0 0 8px;">'+esc(L.reason||'暂不支持当前学习语种的 AI 功能。')+'</p><p style="margin:0;opacity:.85;">本次不会调用模型，也不会回退到英语、日语或其他语种；阅读、查词、复习、拼写等非 AI 功能仍可正常使用。</p></div>'; }
    var sb=$('#statusBox'); if(sb) sb.innerHTML='';
    return;
  }
  renderChrome();
  var c=$('#content'); if(!c) return;
  var top=c.scrollTop;
  if(S.loading){
    c.innerHTML='<div class="loading"><span class="spinner"></span>正在加载…</div>';
  }else if(S.view==='chat'){
    c.innerHTML=langNoticeHtml()+viewChat();
  }else{
    c.innerHTML=langNoticeHtml()+viewRead();
  }
  renderModal();
  c.scrollTop=top;
  afterRender();
}
function aiStatusLabel(){
  if(S.status && S.status.ready) return S.status.channel==='test'?'AI 已接入 · 测试通道':'AI 已接入';
  if(S.status || S.statusErr) return 'AI 未配置';
  return 'AI 连接中';
}
function aiTag(){ return aiStatusLabel(); }
/* 连接状态只由右上角标识（及侧栏状态点）表达，不在页面顶部常驻配置按钮。
   未配置时等用户真正点新建/发送/生成，再在右侧结果区给出可点击的配置提示。 */
function statusBanner(){ return ''; }
function aiReady(){ return !!(S.status && S.status.ready); }
function requireAiConfig(){
  if(aiReady()) return true;
  S.configNeed=true; S._threadBottom=true; render();
  return false;
}
function configPromptHtml(){
  return '<button type="button" class="needconfig" data-act="open-ai-config" aria-label="需要配置 API，点击打开 AI 接入配置">'+
    '<span class="needconfig__ico" aria-hidden="true">⚙</span>'+
    '<b>需要先配置 API</b>'+
    '<span class="needconfig__txt">当前尚未接入 AI 模型。点击这里填写 API 接口与密钥（仅保存在本机），配置完成后即可继续使用。</span>'+
    '<span class="needconfig__cta">配置 API</span>'+
  '</button>';
}
function afterRender(){
  var c=$('#content');
  if(S._threadBottom){
    var th=$('#thread'); if(th) th.scrollTop=th.scrollHeight;
    S._threadBottom=false;
  }
  if(S._focusChat){
    var inp=$('#chatInput'); if(inp && !S.sending){ inp.focus(); var v=inp.value; inp.setSelectionRange(v.length,v.length); }
    S._focusChat=false;
  }
  if(S.view==='read' && S.article) ensureReadForms();
  if(S.view==='read' && S.explain && S.explainFor>=0){
    applyPointHighlight(S.explainHover || S.pinnedPoint || '');
  }
  if(S.view==='read' && S._scrollSent){
    S._scrollSent=false;
    scrollSentIntoView(S.activeSent);
  }
}
function afterRenderModal(){ /* reserved */ }

/* ---------- 对话：与 AI 对话 ---------- */
function viewChat(){
  var html='<div class="page">'+
    '<div class="pagehead"><div>'+
      '<h2>'+esc(T.brandTitle)+' <span class="cap">'+esc(T.brandCap)+'</span></h2>'+
      '<p class="sub">'+esc(T.chatSub)+'</p>'+
    '</div></div>';
  html+=statusBanner();
  html+='<div class="subtabs">'+
      '<button class="subtab '+(S.chatTab==='chat'?'on':'')+'" data-act="chat-tab" data-tab="chat">与 AI 对话</button>'+
      '<button class="subtab '+(S.chatTab==='workshop'?'on':'')+'" data-act="chat-tab" data-tab="workshop">对话工坊 · 生成与评判</button>'+
    '</div>';
  html+=(S.chatTab==='workshop')?viewWorkshop():viewChatRoom();
  html+='</div>';
  return html;
}

function viewChatRoom(){
  var html='<div class="split">';
  /* 左：新建 + 历史 */
  html+='<aside class="panel" aria-label="对话设置">'+
    '<div class="panel__title">新建对话</div>'+
    '<div class="field"><div class="label">模式</div><div class="seg">'+
      '<button data-act="chat-mode" data-mode="free" aria-pressed="'+(S.chatMode==='free')+'">自由对话</button>'+
      '<button data-act="chat-mode" data-mode="roleplay" aria-pressed="'+(S.chatMode==='roleplay')+'">情景对话</button>'+
    '</div></div>'+
    '<label class="field"><span class="label">话题（可选）</span><input class="input" id="chatTopic" value="'+escAttr(S.chatTopic)+'" placeholder="'+escAttr(DEFAULTS.chatTopicPlaceholder)+'"></label>'+
    '<label class="field"><span class="label">生成用词</span><select class="input" id="chatWordSource">'+wordSourceOptions(S.chatWordSource)+'</select><span class="hint" style="font-weight:400;margin-top:2px">'+esc(T.chatWordHint)+'</span></label>'+
    '<div class="grid2">'+
      '<label class="field"><span class="label">级别</span><select class="input" id="chatLevel">'+levelOptions(S.chatLevel)+'</select></label>'+
      '<label class="field" style="'+(S.chatMode==='roleplay'?'':'opacity:.55')+'"><span class="label">场景说明'+(S.chatMode==='roleplay'?'（可选）':'（情景才用）')+'</span><input class="input" id="chatScene" value="'+escAttr(S.chatScene)+'" placeholder="'+escAttr(DEFAULTS.chatScenePlaceholder)+'" '+(S.chatMode==='roleplay'?'':'disabled')+'></label>'+
    '</div>'+
    (S.chatMode==='roleplay'?'<label class="field"><span class="label">情景人物总人数（包含你）</span><select class="input" id="chatCast">'+[2,3,4].map(function(n){ return '<option value="'+n+'"'+(Number(S.chatCast)===n?' selected':'')+'>'+n+' 人（你 1 人 + AI '+(n-1)+' 个角色）</option>'; }).join('')+'</select><span class="hint" style="font-weight:400;margin-top:2px">AI 会扮演其余角色；勾选自动朗读后，每个角色用不同音色读自己的台词。</span></label>':'')+
    '<button class="btn btn--gold" data-act="new-conv" '+(S.convBusy?'disabled':'')+'>'+(S.convBusy?'<span class="spinner"></span> 创建中…':'＋ 新建对话')+'</button>'+
    '<div class="panel__title" style="margin-top:14px">最近对话 <span class="cnt">'+S.convList.length+'</span></div>'+
    '<div class="convlist">'+
      (S.convList.length?S.convList.map(function(c){
        return '<div class="conv '+(S.conv&&S.conv.id===c.id?'on':'')+'"><button class="conv__open" data-act="open-conv" data-id="'+escAttr(c.id)+'"><b>'+esc(c.title||'未命名对话')+'</b><small>'+esc(MODE_CN[c.mode]||c.mode||'')+' · '+esc(levelLabel(S.chatLevel))+' · '+esc(c.message_count||0)+' 条消息</small></button><button class="conv__del" data-act="del-conv" data-id="'+escAttr(c.id)+'" title="删除" aria-label="删除对话">×</button></div>';
      }).join(''):'<div class="hint" style="padding:4px 2px">还没有对话，写个话题点「新建对话」开始。</div>')+
    '</div>'+
  '</aside>';
  /* 右：聊天 */
  html+='<section class="panel chatmain" aria-label="对话内容">';
  if(!S.conv){
    html+='<div class="emptystate">'+(S.configNeed?configPromptHtml():'<div class="empty"><b>'+esc(T.chatEmptyTitle)+'</b>'+T.chatEmptyBody+'</div>')+'</div>';
  }else{
    var conv=S.conv, sc=conv.scenario||{};
    var titleTxt=conv.title||'AI 对话', modeTxt=MODE_CN[conv.mode]||conv.mode;
    var aiRoles=(Array.isArray(sc.ai_roles)&&sc.ai_roles.length)?sc.ai_roles.slice():(sc.ai_role?[sc.ai_role]:[]);
    html+='<div class="chathead"><div><h3>'+esc(titleTxt)+(titleTxt!==modeTxt?' <span class="tag">'+esc(modeTxt)+'</span>':'')+' <span class="tag tag--gold">'+esc(levelLabel(S.chatLevel))+'</span>'+(aiRoles.length>1?' <span class="tag">'+aiRoles.length+' 个 AI 角色</span>':'')+'</h3>';
    if(sc.scenario) html+='<p>'+esc(sc.scenario)+'</p>';
    if(Array.isArray(sc.goals)&&sc.goals.length) html+='<div class="goals">'+sc.goals.map(function(g){return '<span class="tag">'+esc(g)+'</span>';}).join('')+'</div>';
    var natural=isNaturalCoach(conv);
    if(natural){
      html+='<div style="display:flex;flex-direction:column;align-items:flex-end;gap:5px"><span class="tag tag--gold">先聊后评</span><button class="btn btn--sm" data-act="finish-speaking" type="button" '+((S.sending||S.spkReportBusy)?'disabled':'')+'>'+(S.spkReportBusy?'<span class="spinner"></span> 正在整理…':'结束对话 · 生成复盘讲义')+'</button></div>';
    }
    html+='</div></div>';
    if(natural){
      var spokenTurns=(conv.messages||[]).filter(function(m){ return m.role==='user' && !m.local; }).length;
      html+='<div class="spk-flow" aria-label="口语对练流程">'+
        '<div class="spk-flow__step is-done"><i>01</i><span><b>选好情境</b><small>'+esc(sc.scenario||titleTxt)+'</small></span></div>'+
        '<div class="spk-flow__step '+(S.spkReport?'is-done':'is-on')+'"><i>02</i><span><b>自然开口 · 不打断</b><small>'+spokenTurns+' 轮真实发言 · 错了也先把话说完</small></span></div>'+
        '<div class="spk-flow__step '+(S.spkReport?'is-done':(S.spkReportBusy?'is-on':''))+'"><i>03</i><span><b>结束看复盘讲义</b><small>'+(S.spkReport?'已生成，可回看你的原话与改进':(S.spkReportBusy?'正在整理你的真实表达…':'聊完再总结：亮点、优先改进与可跟读示范'))+'</small></span></div>'+
      '</div>';
      var mem=(Array.isArray(sc.memory)?sc.memory:[]).filter(function(x){ return !!String(x||'').trim(); });
      if(mem.length){
        html+='<div class="spk-memory" aria-label="AI 记住的信息"><b>AI 记住了</b>'+mem.slice(-5).map(function(x){ return '<span title="'+escAttr(x)+'">'+esc(x)+'</span>'; }).join('')+'</div>';
      }
    }
    var scriptArr=Array.isArray(sc.script)?sc.script:[];
    if(scriptArr.length){
      html+='<details class="scriptpane" open><summary>剧本对照 · 你扮演 '+esc(sc.user_role||'?')+' · AI 扮演 '+esc(aiRoles.length?aiRoles.join(' / '):'?')+'（点击可收起）</summary>';
      scriptArr.forEach(function(l){
        var isMe=String(l.speaker||'').toUpperCase()===String(sc.user_role||'').toUpperCase();
        html+='<div class="scriptline'+(isMe?' scriptline--me':'')+'"><b>'+esc(l.speaker||'')+'</b><div><span>'+esc(localizedText(l))+'</span>'+(l.zh?'<small>'+esc(l.zh)+'</small>':'')+'</div></div>';
      });
      html+='</details>';
    }
    html+='<div class="thread" id="thread">';
    var msgs=conv.messages||[];
    msgs.forEach(function(m){
      var isUser=m.role==='user';
      if(isUser){
        html+='<div class="msg msg--user"><div class="msg__av">我</div><div class="msg__body"><div class="msg__meta"><span>我</span></div><div class="bubble">'+esc(m.content)+'</div>';
        if(!isNaturalCoach(conv) && m.evaluation && (m.evaluation.score!==undefined || m.evaluation.feedback || m.evaluation.corrected)) html+=chatEvalCard(m.evaluation);
        html+='</div></div>';
      }else{
        html+=renderAiMessageBody(m, conv);
      }
    });
    if(S.pendingMsg){
      html+='<div class="msg msg--user"><div class="msg__av">我</div><div class="msg__body"><div class="msg__meta"><span>我</span></div><div class="bubble">'+esc(S.pendingMsg)+'</div></div></div>';
    }
    if(S.sending) html+='<div class="msg"><div class="msg__av">AI</div><div class="msg__body"><div class="typing"><span class="spinner"></span>AI 正在思考并回复…</div></div></div>';
    if(S.configNeed && !S.sending) html+='<div class="threadconfig">'+configPromptHtml()+'</div>';
    if(natural && S.spkReportBusy) html+='<div class="spk-loading"><span class="spinner"></span> 正在通读整段对话，整理你的真实表达与改进建议…</div>';
    if(natural && S.spkReportErr) html+='<div class="repline" style="border-color:var(--bad);color:var(--bad)"><b>复盘生成失败：</b><span>'+esc(S.spkReportErr)+'</span><button class="btn btn--sm btn--ghost" data-act="finish-speaking" type="button">重试生成复盘</button></div>';
    if(natural && S.spkReport) html+=speakingReportHtml(S.spkReport);
    html+='</div>';
    var isScript=conv.mode==='script';
    var ph=isScript?T.scriptInputPlaceholder.replace('{role}',sc.user_role||'?'):T.chatInputPlaceholder;
    var hint=natural?'对话中只自然交流，不打断、不打分。想到什么就说什么；聊完点右上角「生成复盘讲义」，再回看自己的表达与改进。':(isScript?('按剧本顺序练习，也可以自由发挥；AI 扮演 '+(aiRoles.length?aiRoles.join(' / '):'?')+'，每句话都会被评分并给出更自然的说法。'):(conv.mode==='roleplay'&&Number(sc.cast||1)>1?'情景里有 '+(sc.cast)+' 人（你 + '+aiRoles.length+' 个 AI 角色），AI 会分角色回复；每句话都会被评分。':'每句话都会由模型评判：分数、更自然的说法、问题与提示；对话会自动保存。'));
    html+='<div class="composer">';
    if(S.recording){
      html+='<div class="recline"><span class="dot"></span><b>'+esc(T.listening)+'</b><span class="partial">'+esc(S.recPartial||'请开始说话，停顿约 1 秒会自动结束并发送')+'</span><button class="btn btn--sm btn--ghost" data-act="stop-listen" type="button">停止并发送</button></div>';
    }
    if(S.recErr){
      html+='<div class="recline" style="border-color:var(--bad);color:var(--bad)"><b>语音输入：</b><span>'+esc(S.recErr)+'</span><button class="btn btn--sm btn--ghost" data-act="clear-rec-err" type="button">知道了</button></div>';
    }
    if(natural){
      var hintObj=S.spkHint||null;
      html+='<div class="spk-hintbar"><button class="btn btn--sm" data-act="speak-hint" type="button" '+((S.sending||S.spkHintBusy||!conv)?'disabled':'')+'>'+(S.spkHintBusy?'<span class="spinner"></span> 正在想一句合适的…':(hintObj?'换一句提示':'💡 不知道怎么说？给我一句提示'))+'</button><span class="hint">卡壳时可以要一句当前语言的接话建议，不会自动发送，也不计入复盘。怎么改、用不用都由你决定。</span></div>';
      if(S.spkHintErr){
        html+='<div class="spk-hint__err"><b>提示暂时没拿到：</b>'+esc(S.spkHintErr)+' <button class="linkico" data-act="speak-hint" type="button">再试一次</button></div>';
      }
      if(hintObj && hintObj.suggestion){
        html+='<div class="spk-hint" role="note" aria-label="接话提示">'+
          '<div class="spk-hint__head"><b>可以这样接（参考，不是标准答案）</b><button class="linkico" data-act="dismiss-hint" type="button" title="收起提示" aria-label="收起提示">×</button></div>'+
          '<div class="spk-hint__target"><p>'+esc(hintObj.suggestion)+'</p><button class="linkico" data-act="speak-text" data-role="narrator" data-text="'+escAttr(hintObj.suggestion)+'" type="button" title="听示范朗读" aria-label="听示范朗读">'+icoSpeaker()+'</button></div>'+
          (hintObj.zh?'<div class="spk-hint__zh">'+esc(hintObj.zh)+'</div>':'')+
          (hintObj.tip?'<div class="spk-hint__tip">小提示：'+esc(hintObj.tip)+'</div>':'')+
          '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn--sm btn--gold" data-act="use-hint" type="button">填入输入框</button><button class="btn btn--sm btn--ghost" data-act="dismiss-hint" type="button">先不用</button></div>'+
        '</div>';
      }
    }
    html+='<div class="composer__row"><textarea id="chatInput" rows="2" placeholder="'+escAttr(ph)+'" '+((S.sending||!conv)?'disabled':'')+'>'+esc(S.chatInput)+'</textarea>'+
      '<button class="btn '+(S.recording?'micbtn rec':'micbtn')+'" data-act="'+(S.recording?'stop-listen':'start-listen')+'" '+((S.sending||!conv||S.recording&&false)?'disabled':'')+' type="button" title="语音输入：点击说话，说完自动发送">'+(S.recording?'⏹ 停止':'🎤 语音')+'</button>'+
      '<button class="btn btn--gold" data-act="send-chat" '+((S.sending||!conv)?'disabled':'')+'>'+(S.sending?'<span class="spinner"></span> 等待中':'发送')+'</button></div>'+
      '<div class="hint" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center"><span>'+esc(hint)+'</span><label class="voiceopt"><input type="checkbox" id="autoSpeak" '+(S.autoSpeak?'checked':'')+'> 自动朗读 AI 回复</label></div></div>';
  }
  html+='</section></div>';
  return html;
}

function levelOptions(cur){
  var p=coursePack();
  if(p) return '<option value="'+p.level+'" selected>'+esc(p.level+' · '+levelLabel(p.level)+' · '+p.course.name+'（课程锁定）')+'</option>';
  return LEVELS.map(function(lv){ return '<option value="'+lv+'"'+(lv===cur?' selected':'')+'>'+levelLabel(lv)+'</option>'; }).join('');
}
function isMultiRole(conv){
  if(!conv) return false;
  var sc=conv.scenario||{};
  if(conv.mode==='script') return Array.isArray(sc.ai_roles)?sc.ai_roles.length>1:false;
  if(conv.mode==='roleplay') return Number(sc.cast||1)>1;
  return false;
}
function convSpeakerNames(conv){
  var names=[], sc=(conv&&conv.scenario)||{}, msgs=(conv&&conv.messages)||[];
  var re=/^([A-Za-z][A-Za-z0-9 _-]{0,14})\s*[:：]\s*(.+)$/;
  if(conv&&conv.mode==='script'&&Array.isArray(sc.ai_roles)&&sc.ai_roles.length>1){
    sc.ai_roles.forEach(function(r){ var n=String(r||'').toUpperCase(); if(n && names.indexOf(n)<0) names.push(n); });
    return names.slice(0,4);
  }
  msgs.forEach(function(m){
    if(m.role==='user') return;
    String(m.content||'').split(/\r?\n/).forEach(function(line){
      var t=line.trim(), mm=t.match(re);
      if(mm){
        var name=mm[1].trim();
        if(names.indexOf(name)<0 && names.length<4) names.push(name);
      }
    });
  });
  return names;
}
function roleLetterForName(name, conv, names){
  var n=String(name||'').trim();
  if(/^[A-Da-d]$/.test(n)) return n.toUpperCase();
  var ai=n.match(/^AI(\d+)$/i);
  if(ai) return 'ABCD'[Math.max(0,Math.min(3,Number(ai[1])-1))];
  var idx=-1;
  for(var i=0;i<names.length;i++){ if(String(names[i]).toLowerCase()===n.toLowerCase()){ idx=i; break; } }
  if(idx<0) idx=0;
  return 'ABCD'[Math.max(0,Math.min(3,idx))];
}
function parseRoleLines(content, conv){
  var raw=String(content==null?'':content).trim();
  if(!raw) return [];
  var sc=(conv&&conv.scenario)||{};
  var fallbackRole=(conv&&conv.mode==='script'&&sc.ai_role)?String(sc.ai_role).toUpperCase():'A';
  if(!isMultiRole(conv)){
    return [{ who:'AI 搭档', role:fallbackRole, text:raw }];
  }
  // 模型偶尔把多角色台词写在同一行：在句末标点后、下一个「Name:」前补换行
  raw=raw.replace(/([.!?。！？])\s+([A-Z][A-Za-z0-9 _-]{0,14})\s*[:：]\s*/g, '$1\n$2: ');
  var names=convSpeakerNames(conv);
  var re=/^([A-Za-z][A-Za-z0-9 _-]{0,14})\s*[:：]\s*(.+)$/;
  var rows=[];
  raw.split(/\r?\n/).forEach(function(rawLine){
    var t=rawLine.trim(); if(!t) return;
    var mm=t.match(re);
    if(mm){
      var who=mm[1].trim();
      if(names.indexOf(who)<0 && names.length<4) names.push(who);
      rows.push({ who:who, text:mm[2].trim() });
    }else{
      rows.push({ who:'', text:t });
    }
  });
  var out=[];
  rows.forEach(function(r){
    if(r.who){
      out.push({ who:r.who, role:roleLetterForName(r.who, conv, names), text:r.text });
    }else{
      // 未带角色前缀的续句：若上一句有角色就并入，否则当默认 AI 角色
      if(out.length){ out[out.length-1].text += ' '+r.text; }
      else out.push({ who:(conv&&conv.mode==='script')?(sc.ai_role||'AI'):'AI 搭档', role:fallbackRole, text:r.text });
    }
  });
  return out.length?out:[{ who:'AI 搭档', role:fallbackRole, text:raw }];
}
function renderAiMessageBody(m, conv){
  var lines=parseRoleLines(m.content, conv);
  var h='<div class="msg"><div class="msg__av">AI</div><div class="msg__body"><div class="msg__meta"><span>AI 搭档</span><button class="linkico" data-act="speak-ai-msg" data-text="'+escAttr(m.content)+'" title="朗读这条回复" aria-label="朗读这条回复">'+icoSpeaker()+'</button></div>';
  if(lines.length<=1){
    h+='<div class="bubble">'+esc(lines[0]?lines[0].text:m.content)+'</div>';
  }else{
    h+='<div class="bubble">'+lines.map(function(l){
      return '<div class="rline"><button class="rline__who" data-act="speak-ai-line" data-role="'+escAttr(l.role)+'" data-text="'+escAttr(l.text)+'" title="朗读这句" aria-label="朗读 '+escAttr(l.who)+' 的台词">'+esc(l.who)+'</button><div class="rline__txt">'+esc(l.text)+'</div></div>';
    }).join('')+'</div>';
  }
  h+='</div></div>';
  return h;
}
function toneClass(ev){
  var verdict=(ev&&ev.verdict)||'';
  if(verdict==='great') return 'ok';
  if(verdict==='needs_work') return 'bad';
  var score=Number(ev&&ev.score);
  if(!isNaN(score)){ if(score>=85) return 'ok'; if(score<60) return 'bad'; }
  return '';
}
function chatEvalCard(ev){
  var tone=toneClass(ev);
  var h='<div class="eval '+(tone==='ok'?'eval--ok':tone==='bad'?'eval--bad':'')+'">';
  h+='<div class="eval__head">';
  if(ev.score!==undefined) h+='<span class="score '+(tone==='ok'?'score--ok':tone==='bad'?'score--bad':'')+'">'+esc(ev.score)+' 分</span>';
  h+='<span class="verdict">'+esc(VERDICT[ev.verdict]||'')+'</span>';
  h+='</div>';
  if(ev.corrected) h+='<div class="eval__line"><b>更自然/正确：</b><span class="eval__fix">'+esc(ev.corrected)+'</span></div>';
  if(ev.feedback) h+='<div class="eval__line">'+esc(ev.feedback)+'</div>';
  if(Array.isArray(ev.issues)&&ev.issues.length){
    h+='<div class="eval__issues">';
    ev.issues.forEach(function(it){
      if(!it) return;
      if(typeof it==='string'){ h+='<div class="issue issue--bad">'+esc(it)+'</div>'; }
      else{
        h+='<div class="issue issue--bad">';
        if(it.type) h+='<span class="tag">'+esc(it.type)+'</span> ';
        if(it.detail) h+='<span>'+esc(it.detail)+'</span>';
        if(it.fix) h+='<span> → <b>'+esc(it.fix)+'</b></span>';
        h+='</div>';
      }
    });
    h+='</div>';
  }
  if(ev.tip) h+='<div class="eval__tip"><b>提示：</b>'+esc(ev.tip)+'</div>';
  h+='</div>';
  return h;
}

/* ---------- 口语复盘讲义：表达看转写，发音参考只在有录音听辨证据时显示 ---------- */
function speakingReportHtml(r){
  if(!r || !r.summary) return '';
  var scores=r.scores||{}, labels=r.score_labels||{};
  function arr(v){ return Array.isArray(v)?v:[]; }
  var h='<article class="spk-report" aria-label="本次口语复盘讲义">';
  h+='<div class="spk-report__top"><div><div class="spk-eyebrow">SPEAKING REVIEW · 口语复盘</div><h3>'+esc(r.title||'本次练习复盘')+'</h3><p class="spk-basis">'+esc(r.basis_label||'仅基于转写文本的表达评估')+'</p></div>';
  h+='<div class="ring spk-ring" style="--p:'+Math.max(0,Math.min(100,Number(r.overall)||0))+';--ring:var(--brand)"><div><b>'+esc(r.overall==null?'—':r.overall)+'</b><small>表达参考分</small></div></div></div>';
  h+='<div class="spk-summary">'+esc(r.summary)+'</div>';
  var remembered=arr(r.memory);
  if(remembered.length){
    h+='<section class="spk-memorybox" aria-label="本次对话记住的信息"><h4>本次对话里记住的关于你</h4><div>'+remembered.map(function(x){ return '<span>'+esc(x)+'</span>'; }).join('')+'</div></section>';
  }
  var keys=Object.keys(scores);
  if(keys.length){
    h+='<div class="spk-scores">'+keys.map(function(k){
      var v=Math.max(0,Math.min(100,Number(scores[k])||0));
      return '<div class="spk-score"><div class="spk-score__row"><span>'+esc(labels[k]||k)+'</span><b>'+v+'</b></div><div class="spk-bar"><i style="width:'+v+'%"></i></div></div>';
    }).join('')+'</div>';
  }
  var pron=r.pronunciation||{};
  var evmeta=(r.evidence?'<div class="spk-evmeta">学习者发言 '+esc(r.evidence.learner_turns)+' 轮 · 已保存录音 '+esc(r.evidence.recorded_turns)+' 轮'+(r.evidence.total_recorded_seconds?' · 共 '+esc(r.evidence.total_recorded_seconds)+' 秒':'')+'</div>':'');
  if(pron.available){
    h+='<section class="spk-listen" aria-label="发音听辨参考"><div class="spk-listen__head"><div><div class="spk-eyebrow">PRONUNCIATION · 发音听辨参考</div><h4>模型听到了什么，与转写预期差在哪</h4></div><div class="spk-listen__score"><b>'+esc(pron.score)+'</b><small>/ 100 参考分</small></div></div>';
    h+='<p class="spk-basis">'+esc(pron.band||'')+' · '+esc(pron.message||'')+'</p>';
    h+='<p class="spk-listen__hint">绿色 ✓：模型听出的音与转写预期吻合；黄色 ?：只是建议回放核对的线索，不等于你读错。转写误差、口音、麦克风噪声或说话太快都可能让模型听偏。</p>';
    var pt=arr(pron.turns);
    pt.forEach(function(t){
      if(!t||!t.available) return;
      h+='<div class="spk-lturn"><div class="spk-lturn__top"><b>第 '+esc(t.turn)+' 轮</b><span class="tag">听辨参考 '+esc(t.score)+' 分</span>'+(t.audio_url?'<audio controls preload="none" src="'+escAttr(t.audio_url)+'"></audio>':'')+'</div>';
      h+='<div class="spk-words" aria-label="逐词听辨结果">';
      arr(t.words).forEach(function(w){
        var good=w.status==='good';
        var diffs=arr(w.differences).map(function(d){return esc(d.expected)+' → '+esc(d.heard||'未听清')+(d.issue==='missing'?'（漏音）':'');}).join('；');
        h+='<span class="spk-word '+(good?'is-good':'is-check')+'" title="预期读音：'+escAttr(w.reading||w.word||'')+(diffs?'；听辨差异：'+escAttr(diffs):'')+'"><i aria-hidden="true">'+(good?'✓':'?')+'</i>'+esc(w.word||'')+'<small>'+esc(w.reading&&w.reading!==w.word?w.reading:'')+'</small></span>';
      });
      h+='</div><details class="spk-heard"><summary>查看模型实际听到的音素序列</summary><div><span>转写预期</span><code>'+esc(t.expected_preview||'')+'</code></div><div><span>模型听到</span><code>'+esc(t.heard_preview||'')+'</code></div></details></div>';
    });
    h+='<div class="spk-evmeta">'+esc(pron.engine||'')+' · '+evmeta.replace(/^<div[^>]*>|<\/div>$/g,'')+'</div></section>';
  }else{
    h+='<div class="spk-pron"><b>'+esc(pron.label||'发音评估：未执行')+'</b><p>'+esc(pron.message||'当前未接入音素级发音评测，不评价发音准确度。')+'</p>'+evmeta+'</div>';
  }
  var st=arr(r.strengths);
  if(st.length){
    h+='<section class="spk-section"><h4><span class="spk-dot spk-dot--good"></span>你做得好的地方</h4><div class="spk-grid">'+st.map(function(x){
      return '<div class="spk-item spk-item--good"><b>'+esc(x.title||'')+'</b><div class="spk-quote">“'+esc(x.evidence||'')+'”</div><p>'+esc(x.detail||'')+'</p>'+(x.audio_url?'<audio controls preload="none" src="'+escAttr(x.audio_url)+'"></audio>':'')+'</div>';
    }).join('')+'</div></section>';
  }
  var pr=arr(r.priorities);
  if(pr.length){
    h+='<section class="spk-section"><h4><span class="spk-dot"></span>最值得改的 '+pr.length+' 点</h4><div class="spk-priority">';
    pr.forEach(function(x,i){
      h+='<div class="spk-fix"><div class="spk-fix__head"><span class="spk-num">0'+(i+1)+'</span><b>'+esc(x.title||'')+'</b><span class="tag">第 '+esc(x.turn)+' 轮</span></div>';
      h+='<div class="spk-swap"><div><small>你当时说</small><p>'+esc(x.original||'')+'</p></div><div class="spk-swap__new"><small>更自然的说法 <button class="linkico" data-act="speak-text" data-role="narrator" data-text="'+escAttr(x.improved||'')+'" title="听示范发音" aria-label="听示范发音">'+icoSpeaker()+'</button></small><p>'+esc(x.improved||'')+'</p></div></div>';
      h+='<p class="spk-why"><b>为什么：</b>'+esc(x.why||'')+'</p><p class="spk-practice"><b>怎么练：</b>'+esc(x.practice||'')+'</p>';
      if(x.audio_url) h+='<div class="spk-audio"><span>回听你的原音</span><audio controls preload="none" src="'+escAttr(x.audio_url)+'"></audio></div>';
      h+='</div>';
    });
    h+='</div></section>';
  }
  var tf=arr(r.turn_feedback);
  if(tf.length){
    h+='<section class="spk-section"><h4>逐轮回看</h4><div class="spk-turns">';
    tf.forEach(function(x){
      h+='<div class="spk-turn"><div class="spk-turn__no">'+esc(x.turn)+'</div><div class="spk-turn__body"><div class="spk-turn__row"><span class="tag">我的原话</span></div><p class="spk-orig">'+esc(x.original||'')+'</p>';
      if(x.improved) h+='<div class="spk-turn__new"><span class="tag tag--gold">可更自然</span> '+esc(x.improved)+'</div>';
      if(x.comment) h+='<p class="spk-comment">'+esc(x.comment)+'</p>';
      if(x.audio_url) h+='<audio controls preload="none" src="'+escAttr(x.audio_url)+'"></audio>';
      h+='</div></div>';
    });
    h+='</div></section>';
  }
  var drills=arr(r.drills);
  if(drills.length||r.next_goal){
    h+='<section class="spk-section"><h4>带走这组小练习</h4>';
    if(drills.length) h+='<ol class="spk-drills">'+drills.map(function(x){
      return '<li><span>'+esc(x.instruction||'')+'</span><div class="spk-target">“'+esc(x.target||'')+'” <button class="linkico" data-act="speak-text" data-role="narrator" data-text="'+escAttr(x.target||'')+'" title="听示范发音" aria-label="听示范发音">'+icoSpeaker()+'</button></div></li>';
    }).join('')+'</ol>';
    if(r.next_goal) h+='<p class="spk-next"><b>下一步：</b>'+esc(r.next_goal)+'</p>';
    h+='</section>';
  }
  h+='<p class="spk-foot">表达参考分由模型依据本次转写文本给出，用来观察练习重点，不是标准化口语考试分数。'+(pron.available?'发音参考分来自本地模型对录音的声学听辨与文本读音对齐，仅供复盘定位，不是专业发音认证。':'本次未产生发音参考分。')+'想再练一遍，可直接在同一对话继续，或新建对话开始新的场景。</p>';
  h+='</article>';
  return h;
}

/* ---------- 对话工坊：生成与评判 ---------- */
function viewWorkshop(){
  var lines=S.dlgScript.split(/\n/).filter(function(x){return x.trim();}).length;
  var cast=Math.max(2,Math.min(4,Number(S.dlgSpeakers)||2));
  var speakers=['A','B','C','D'].slice(0,cast);
  if(speakers.indexOf(S.dlgMyRole)<0) S.dlgMyRole=speakers.indexOf('B')>=0?'B':speakers[0];
  var html='<div class="split">';
  html+='<aside class="panel" aria-label="对话生成设置">'+
    '<div class="panel__title">生成一段对话</div>'+
    '<label class="field"><span class="label">话题</span><input class="input" id="dlgTopic" value="'+escAttr(S.dlgTopic)+'" placeholder="'+escAttr(DEFAULTS.dlgTopicPlaceholder)+'"></label>'+
    '<label class="field"><span class="label">生成用词</span><select class="input" id="dlgWordSource">'+wordSourceOptions(S.dlgWordSource)+'</select><span class="hint" style="font-weight:400;margin-top:2px">'+esc(T.dlgWordHint)+'</span></label>'+
    '<div class="grid2">'+
      '<label class="field"><span class="label">级别</span><select class="input" id="dlgLevel">'+levelOptions(S.dlgLevel)+'</select></label>'+
      '<label class="field"><span class="label">句数</span><select class="input" id="dlgTurns">'+[4,6,8,10,12,16].map(function(n){return '<option value="'+n+'"'+(n===S.dlgTurns?' selected':'')+'>'+n+' 句</option>';}).join('')+'</select></label>'+
    '</div>'+
    '<label class="field"><span class="label">角色人数</span><select class="input" id="dlgSpeakers">'+[2,3,4].map(function(n){return '<option value="'+n+'"'+(n===cast?' selected':'')+'>'+n+' 人（'+speakers.concat(['A','B','C','D']).filter(function(x,i,a){return a.indexOf(x)===i;}).slice(0,n).join(' / ')+'）</option>';}).join('')+'</select><span class="hint" style="font-weight:400;margin-top:2px">人数越多，AI 越容易写出多角色对话；朗读时会自动区分每个角色的音色。</span></label>'+
    '<div class="field"><div class="label">剧本对话里我扮演</div><div class="seg">'+
      speakers.map(function(r){ return '<button data-act="dlg-role" data-role="'+r+'" aria-pressed="'+(S.dlgMyRole===r)+'">'+r+'（AI 扮演 '+speakers.filter(function(x){return x!==r;}).join('/')+'）</button>'; }).join('')+
    '</div></div>'+
    '<button class="btn btn--gold" data-act="gen-dialogue" '+(S.dlgBusy?'disabled':'')+'>'+(S.dlgBusy?'<span class="spinner"></span> AI 正在写…':'✨ AI 生成对话')+'</button>'+
    '<button class="btn btn--sm" style="margin-top:8px" data-act="clear-dialogue">清空对话稿</button>'+
    (S.dlgMeta?'<div class="note"><b>'+esc(S.dlgMeta.title||'')+'</b>'+(S.dlgMeta.scenario?'<br>'+esc(S.dlgMeta.scenario):'')+'</div>':'')+
      '<p class="hint" style="margin-top:10px">也可以自己写剧本，每行一句，用 <code>A:</code> / <code>B:</code> / <code>C:</code> / <code>D:</code> 开头；写好后可以让 AI 评判，也可以直接点「进入自然对练」，由 AI 陪你自然演下去、不逐句打断。</p>'+
  '</aside>';
  html+='<section class="panel dlgmain" aria-label="对话稿与评判">'+
    '<div class="panel__title">对话稿 <span class="cnt">'+(lines?lines+' 行':'空')+'</span></div>'+
    '<textarea class="script" id="dlgText" spellcheck="false" placeholder="'+escAttr(DEFAULTS.dlgPlaceholder)+'">'+esc(S.dlgScript)+'</textarea>'+
    '<div class="dlgrow"><button class="btn btn--gold" data-act="script-practice" '+((S.dlgBusy||!S.dlgScript.trim())?'disabled':'')+'>▶ 进入自然对练</button><button class="btn btn--gold" data-act="eval-dialogue" '+((S.dlgBusy||!S.dlgScript.trim())?'disabled':'')+'>'+(S.dlgBusy?'<span class="spinner"></span> AI 正在评判…':'让 AI 评判')+'</button><span class="hint">点「进入自然对练」，AI 会顺着剧本陪你自然交流，不逐句打分；聊完生成复盘讲义。也可以先让 AI 评判语法、用词和自然度。</span></div>'+
    '<div class="dlgresult" id="dlgResult">'+
      (S.dlgEval&&!S.configNeed?dialogueEvalCard(S.dlgEval):(S.configNeed?configPromptHtml():'<div class="empty"><b>还没有评判结果</b>写一段对话或点左侧「AI 生成对话」，再点「让 AI 评判」。</div>'))+
    '</div>'+
  '</section></div>';
  return html;
}
function dialogueEvalCard(ev){
  var tone=toneClass(ev);
  var ringColor=tone==='ok'?'var(--ok)':tone==='bad'?'var(--bad)':'var(--brand)';
  var score=Number(ev.score)||0;
  var h='<div class="evalbig">';
  h+='<div class="ring" style="--p:'+Math.max(0,Math.min(100,score))+';--ring:'+ringColor+'"><div><b>'+esc(score)+'</b><small>/ 100</small></div></div>';
  h+='<div class="evalbig__body">';
  h+='<div class="evalbig__verdict"><span class="verdict">'+esc(VERDICT[ev.verdict]||'')+'</span></div>';
  if(ev.overall) h+='<div style="font-size:12.5px;line-height:1.7;color:var(--ink-2)">'+esc(ev.overall)+'</div>';
  if(Array.isArray(ev.corrected_lines)&&ev.corrected_lines.length){
    h+='<div class="corrected">'+ev.corrected_lines.map(function(cl){ return '<div>'+esc(cl)+'</div>'; }).join('')+'</div>';
  }
  if(Array.isArray(ev.issues)&&ev.issues.length){
    h+='<div class="eval__issues">';
    ev.issues.forEach(function(it){
      if(!it) return;
      h+='<div class="issue issue--bad">';
      if(it.line) h+='<div><del>'+esc(it.line)+'</del>'+(it.fix?' → <b>'+esc(it.fix)+'</b>':'')+'</div>';
      else if(it.fix) h+='<div><b>'+esc(it.fix)+'</b></div>';
      if(it.issue) h+='<div>'+esc(it.issue)+'</div>';
      if(it.comment) h+='<div style="color:var(--ink-4)">'+esc(it.comment)+'</div>';
      h+='</div>';
    });
    h+='</div>';
  }
  if(Array.isArray(ev.tips)&&ev.tips.length){
    h+='<ul class="tips">'+ev.tips.map(function(t){return '<li>'+esc(t)+'</li>';}).join('')+'</ul>';
  }
  h+='</div></div>';
  return h;
}

/* ---------- 阅读 ---------- */
function flatSentences(article){
  var out=[];
  if(!article||!Array.isArray(article.paragraphs)) return out;
  article.paragraphs.forEach(function(para,pi){
    if(!Array.isArray(para)) return;
    para.forEach(function(s,si){ if(s&&s.en) out.push({en:String(s.en),zh:String(s.zh||''),pi:pi,si:si}); });
  });
  return out;
}
function hlTargets(text, words){
  var escaped=esc(text);
  if(!words||!words.length) return escaped;
  var sorted=words.filter(Boolean).slice().sort(function(a,b){return b.length-a.length;});
  try{
    var re=new RegExp('\\b('+sorted.map(function(w){return w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}).join('|')+')\\b','gi');
    return escaped.replace(re, function(m){ return '<mark class="tw">'+m+'</mark>'; });
  }catch(_){ return escaped; }
}
function generatedForms(w){
  var out=[], s=String(w||'').toLowerCase();
  if(!s) return out;
  out.push(s+'s');
  if(/[^aeiou]y$/.test(s)) out.push(s.slice(0,-1)+'ies');
  else if(/(s|x|z|ch|sh)$/.test(s)) out.push(s+'es');
  else if(/[^aeiou]o$/.test(s)) out.push(s+'es');
  if(s.slice(-1)==='e') out.push(s+'d', s+'ed');
  else if(/[^aeiou]y$/.test(s)) out.push(s.slice(0,-1)+'ied', s+'ed');
  else out.push(s+'ed');
  var stem=s.slice(-1)==='e'?s.slice(0,-1):s;
  out.push(stem+'ing');
  if(/[^aeiou][aeiou][^aeiou]$/.test(s)){ var c=s.slice(-1); out.push(s+c+'ing', s+c+'ed'); }
  out.push(s+'er', stem+'r', s+'est', stem+'st');
  return out;
}
function targetVariantSet(words, formsMap){
  var set={};
  (words||[]).forEach(function(w){
    var low=String(w||'').toLowerCase(); if(!low) return;
    set[low]=1;
    /* 只有英语词表使用规则词形变化（target_words 来自英语词库）；其他语种不做英语式变形 */
    if(L.code==='en') generatedForms(low).forEach(function(x){ if(x) set[x]=1; });
    var f=formsMap && formsMap[low];
    if(f && typeof f==='object'){
      Object.keys(f).forEach(function(k){ if(k!=='base' && f[k]) set[String(f[k]).toLowerCase()]=1; });
    }
  });
  return set;
}
function tokenizeRead(text, words, formsMap, sid){
  var src=String(text==null?'':text);
  if(L.script==='cjk') return tokenizeCjkRead(src, words, sid);
  if(L.script==='ko') return tokenizeKoRead(src, words, sid);
  var variants=targetVariantSet(words, formsMap);
  /* 拉丁字母语种（英/法/德/西）：按 Unicode 字母切词，带变音符的词（français, über, mañana…）整体成词 */
  var re;
  try{ re=/[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu; }
  catch(_){ re=/[A-Za-z\u00C0-\u024F]+(?:['’\-][A-Za-z\u00C0-\u024F]+)*/g; }
  var out='', last=0, m;
  var sidAttr=(sid===undefined||sid===null||sid==='')?'':' data-sent="'+Number(sid)+'"';
  while((m=re.exec(src))){
    if(m.index>last) out+=esc(src.slice(last,m.index));
    var tok=m[0], low=tok.toLowerCase(), hl=!!variants[low];
    var hasLookup=(L.lookup!=='none');
    out+='<span class="w-tok'+(hl?' w-tok--hl':'')+'"'+(hasLookup?' data-act="lookup-word"':'')+' data-w="'+escAttr(tok)+'" data-s="'+m.index+'" data-e="'+re.lastIndex+'"'+sidAttr+(hl?' data-hl="1"':'')+'>'+esc(tok)+'</span>';
    last=re.lastIndex;
  }
  out+=esc(src.slice(last));
  return out;
}
function tokenizeKoRead(src, words, sid){
  var variants=targetVariantSet(words, null);
  var sidAttr=(sid===undefined||sid===null||sid==='')?'':' data-sent="'+Number(sid)+'"';
  var out='';
  function emit(tok, at, lookupable){
    if(!tok) return;
    var hl=!!variants[tok.toLowerCase()];
    out+='<span class="w-tok'+(hl?' w-tok--hl':'')+'"'+(lookupable?' data-act="lookup-word"':'')+' data-w="'+escAttr(tok)+'" data-s="'+at+'" data-e="'+(at+tok.length)+'"'+sidAttr+(hl?' data-hl="1"':'')+'>'+esc(tok)+'</span>';
  }
  /* 韩语按空白/标点分词：每个语节（eojeol）可点击请求 AI 讲解；词典未接入，不再走英语查词 */
  try{
    if(typeof Intl!=='undefined' && Intl.Segmenter){
      var it=new Intl.Segmenter('ko',{granularity:'word'}).segment(src);
      for(var seg of it){
        if(seg.isWordLike){ emit(seg.segment, seg.index, true); }
        else { out+=esc(seg.segment); }
      }
      return out;
    }
  }catch(_){ out=''; }
  var i=0, n=src.length, hangul=/[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]+/;
  while(i<n){
    var rest=src.slice(i), m=rest.match(hangul);
    if(!m){ out+=esc(rest); break; }
    if(m.index>0){ out+=esc(rest.slice(0,m.index)); i+=m.index; continue; }
    emit(m[0], i, true); i+=m[0].length;
  }
  return out;
}
function tokenizeCjkRead(src, words, sid){
  var variants=targetVariantSet(words, null);
  var sidAttr=(sid===undefined||sid===null||sid==='')?'':' data-sent="'+Number(sid)+'"';
  var out='', pending='', pendingStart=0;
  function emit(tok, at){
    if(!tok) return;
    var hl=!!variants[tok.toLowerCase()];
    out+='<span class="w-tok'+(hl?' w-tok--hl':'')+'" data-act="lookup-word" data-w="'+escAttr(tok)+'" data-s="'+at+'" data-e="'+(at+tok.length)+'"'+sidAttr+(hl?' data-hl="1"':'')+'>'+esc(tok)+'</span>';
  }
  /* Prefer the browser's Japanese word segmenter (ICU). Its inflected verbs
     are sometimes split into short kana tails, so word-like hiragana tails
     are folded back into the preceding word, while particles stay separate. */
  if(typeof Intl!=='undefined' && Intl.Segmenter){
    var singleParticle=/^[はがをにへとものやかねよなで]$/;
    var allHira=/^[\u3040-\u309f]+$/;
    var it=new Intl.Segmenter('ja',{granularity:'word'}).segment(src);
    var segs=[];
    for(var seg of it) segs.push(seg);
    for(var si=0; si<segs.length; si++){
      var seg=segs[si];
      var text=seg.segment;
      if(!seg.isWordLike){ if(pending){ emit(pending,pendingStart); pending=''; } out+=esc(text); continue; }
      if(pending){
        /* ICU may split i-adjective past forms as 高|か|っ|た or 面白|か|っ|た.
           Keep か attached only when the very next segment is the っ of かった,
           so a question particle (学生ですか) stays a separate word.
           When pending is already an i-adjective stem, keep the whole でした
           tail attached too (e.g. 面白かったです). */
        var adjKa=(text==='か' && !!(segs[si+1] && /^っ/.test(segs[si+1].segment||'')));
        var adjTail=(pending.length>=2 && allHira.test(pending) && pending.slice(-1)==='か' && text==='っ');
        var mergeTail=allHira.test(text) && text.length<=2 && (!singleParticle.test(text) || adjKa || (pending==='で'&&text==='した'));
        if(adjKa) mergeTail=true;
        if(mergeTail && !(singleParticle.test(pending) && !adjKa && !adjTail && !(pending==='で'&&text==='した'))){ pending+=text; continue; }
        emit(pending,pendingStart); pending='';
      }
      pending=text; pendingStart=seg.index;
    }
    if(pending) emit(pending,pendingStart);
    return out;
  }
  /* Minimal fallback for engines without Intl.Segmenter: keep the whole
     neighbouring text readable and clickable instead of dropping it. */
  var i=0, n=src.length, cjk=/[\u3040-\u30ff\u3400-\u9fffー々]/;
  while(i<n){
    var j=i;
    while(j<n && cjk.test(src.charAt(j))) j++;
    if(j>i){ emit(src.slice(i,j),i); i=j; }
    else { out+=esc(src.charAt(i)); i++; }
  }
  return out;
}
if(L.lookup==='local'){
  localDictReady=Promise.resolve(window.DSJaReady).then(function(adapter){
    var entries=(adapter&&adapter.content&&Array.isArray(adapter.content.allWords))?adapter.content.allWords:[];
    entries.forEach(function(it){
      if(!it||!it.w) return;
      LOCAL_DICT[String(it.w)]={
        word:String(it.w), reading:String(it.uk||''), uk:String(it.uk||''),
        means:[[String(it.pos||''), it.m||T.lookupMissing]],
        forms:{}, ex:(it.extra&&Array.isArray(it.extra.ex))?it.extra.ex:[], source:'ja', lookupSource:T.lookupSource
      };
    });
    DICT_KEYS=Object.keys(LOCAL_DICT).sort(function(a,b){ return b.length-a.length || (a<b?-1:1); });
    return adapter;
  }, function(){ return null; });
}
/* Japanese reader words are often inflected and the 5,142-entry local
   catalogue is necessarily incomplete. Load the open JMdict + Chinese
   thesaurus supplement and the rule-based de-inflector only when a local
   exact lookup misses, so other languages and the first paint stay untouched. */
var jaLookupData=null, jaLookupLoading=null;
var JA_LOOKUP_ENGINE_SRC='/static/framework/languages/ja-lookup-engine.js?v=20261219-r1';
var JA_LOOKUP_DATA_SRC='/static/framework/languages/ja-lookup.js';
function loadJaLookupScript(src){
  return new Promise(function(resolve,reject){
    var s=document.createElement('script'); s.src=src; s.async=true;
    s.onload=function(){ resolve(); };
    s.onerror=function(){ reject(new Error('无法加载日语词典资源')); };
    document.head.appendChild(s);
  });
}
function ensureJaLookupData(){
  if(jaLookupData) return Promise.resolve(jaLookupData);
  if(jaLookupLoading) return jaLookupLoading;
  jaLookupLoading=(async function(){
    if(!window.DSJaLookupEngine) await loadJaLookupScript(JA_LOOKUP_ENGINE_SRC);
    if(!window.DSJaLookupEngine) throw new Error('日语词典引擎不可用');
    if(!window.__DS_JA_LOOKUP_B64__) await loadJaLookupScript(JA_LOOKUP_DATA_SRC);
    var b64=String(window.__DS_JA_LOOKUP_B64__||'');
    if(!b64 || typeof atob!=='function' || typeof DecompressionStream!=='function') throw new Error('日语词典数据或解压能力不可用');
    var bin=atob(b64), bytes=new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
    var stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    var text=await new Response(stream).text();
    var parsed=JSON.parse(text);
    if(!parsed || !Array.isArray(parsed.entries) || !parsed.map) throw new Error('日语词典数据格式无效');
    jaLookupData=parsed;
    return parsed;
  })().catch(function(err){ jaLookupLoading=null; throw err; });
  return jaLookupLoading;
}
function jaWordDataFromResult(res, token){
  if(!res) return null;
  if(res.source==='local'){
    var local=LOCAL_DICT[res.key];
    if(!local) return null;
    return Object.assign({}, local, {
      word:local.word||res.key, lookupVia:res.via||'exact', lookupDepth:res.depth||0,
      lookupKind:'local', lookupOriginal:String(token||''), lookupSource:local.lookupSource||T.lookupSource||''
    });
  }
  if(res.source==='grammar'){
    var g=res.grammar||{};
    return {
      word:String(res.key||token||''), reading:'', uk:'',
      means:[[String(g.kind||''),String(g.text||'')]], forms:{}, ex:[],
      source:'ja-usage', lookupKind:'usage', lookupOriginal:String(token||''),
      lookupSource:'语法用法提示：按词形规则生成，并非词典释义。'
    };
  }
  if(res.source==='supplement'){
    var means=[];
    if(res.zh) means.push([String(res.pos||'词义'), res.zh]);
    if(res.en) means.push([res.zh?'英·JMdict':'英', res.en]);
    if(!means.length) means.push([String(res.pos||''), T.lookupMissing]);
    return {
      word:String(res.word||res.key||token||''), reading:String(res.reading||''), uk:String(res.reading||''),
      means:means, forms:{}, ex:[], source:'ja-jmdict', lookupKind:'supplement',
      lookupReading:'假名读音', lookupOriginal:String(token||''),
      lookupVia:res.via||'exact', lookupDepth:res.depth||0,
      lookupHeadPrefix:(res.depth>0?'原形 ':(String(res.word||res.key||'')!==String(res.key||'')?'词典写法 ':'')),
      lookupSource:'读音与释义自动抽取：JMdict_e（CC BY-SA 4.0）、Japanese-Chinese-thesaurus（Unlicense）；未逐条人工核验。'
    };
  }
  return null;
}
async function lookupWordData(word){
  if(L.lookup==='local'){
    await localDictReady;
    var key=String(word||'').normalize('NFC');
    var local=LOCAL_DICT[word]||LOCAL_DICT[key];
    if(L.code==='ja'){
      /* Common particles and auxiliaries often share spelling with a rare or
         different lexical noun (に=二, は=歯/派, で=出…). Show the usage note
         before an exact local dictionary hit can mislabel them as that word.
         Only the small rule engine is needed here; the large supplement stays lazy. */
      try{
        if(!window.DSJaLookupEngine) await loadJaLookupScript(JA_LOOKUP_ENGINE_SRC);
        var usage=window.DSJaLookupEngine ? window.DSJaLookupEngine.grammar(key) : null;
        var usageData=usage ? jaWordDataFromResult(usage,key) : null;
        if(usageData) return usageData;
      }catch(_){ /* If the optional engine cannot load, exact local entries still work. */ }
    }
    if(local) return local;
    if(L.code==='ja'){
      try{
        var data=await ensureJaLookupData();
        if(window.DSJaLookupEngine){
          var found=window.DSJaLookupEngine.lookup(data,key,{local:LOCAL_DICT});
          var mapped=jaWordDataFromResult(found,key);
          if(mapped) return mapped;
        }
      }catch(_){ /* Resource or decompression failure falls back to the honest missing state. */ }
    }
    return { word:String(word||''), reading:'', means:[['',T.lookupMissing]], forms:{}, ex:[], source:'ja', missing:true, lookupSource:T.lookupSource };
  }
  if(L.lookup==='none'){
    /* 本地词典尚未接入的语种（韩/法/德/西）：不做英语查词回退，明确告知，引导用 AI 句子讲解 */
    return { word:String(word||''), reading:'', means:[['', (T.lookupMissing||'该语种词典暂未接入')+'；可点击句子「解析」用 AI 讲解']], forms:{}, ex:[], missing:true, lookupSource:T.lookupSource||'' };
  }
  try{
    var res=await fetch('/api/word-module/lookup?word='+encodeURIComponent(word), { headers:{ 'Content-Type':'application/json' } });
    if(!res.ok) return null;
    return await res.json();
  }catch(_){ return null; }
}
function ensureReadForms(){
  if(!S.article || L.lookup!=='remote' || L.code!=='en') return;
  var words=(S.article.target_words||[]).map(function(w){ return String(w).toLowerCase(); });
  var miss=words.filter(function(w){ return !(w in S.readForms); });
  if(!miss.length || S.readFormsBusy) return;
  S.readFormsBusy=true;
  Promise.all(miss.map(function(w){
    return lookupWordData(w).then(function(d){ S.readForms[w]=(d && d.forms) || {}; }, function(){ S.readForms[w]={}; });
  })).then(function(){
    S.readFormsBusy=false;
    if(S.view==='read') render();
  });
}
function closeWordPop(){ var p=document.getElementById('aiWordPop'); if(p) p.remove(); }
function positionWordPop(pop, anchor){
  var r=anchor.getBoundingClientRect(), vw=window.innerWidth, vh=window.innerHeight;
  var w=pop.offsetWidth, h=pop.offsetHeight;
  var left=Math.min(vw-w-10, Math.max(10, r.left));
  var top=r.bottom+8; if(top+h>vh-10) top=Math.max(10, r.top-h-8);
  pop.style.left=left+'px'; pop.style.top=top+'px';
}
async function openWordPop(token, anchor){
  closeWordPop();
  if(!token) return;
  var pop=document.createElement('div'); pop.id='aiWordPop'; pop.className='wpop'; pop.setAttribute('role','dialog');
  pop.innerHTML='<button class="wpop__x" data-act="wordpop-close" aria-label="关闭">✕</button><div class="wpop__loading">查询中…</div>';
  document.body.appendChild(pop); positionWordPop(pop, anchor);
  var seq=++S.wpSeq, base=String(token).toLowerCase();
  var d=await lookupWordData(base);
  if(seq!==S.wpSeq || !document.body.contains(pop)) return;
  if(!d){ pop.querySelector('.wpop__loading').textContent='查词失败，请稍后重试'; return; }
  var head=String(d.word||base);
  var h='<button class="wpop__x" data-act="wordpop-close" aria-label="关闭">✕</button>';
  h+='<div class="wpop__w">'+esc(head)+'</div>';
  if(head.toLowerCase()!==base) h+='<div class="wpop__from">'+esc(token)+' → '+esc(d.lookupHeadPrefix===undefined?'原形 ':d.lookupHeadPrefix)+esc(head)+'</div>';
  var ph=[];
  if(d.uk) ph.push(d.lookupReading?esc(d.lookupReading+' '+d.uk):(L.lookup==='local'?esc(T.lookupReading+' '+d.uk):('英 '+esc(/^\/.*\/$/.test(d.uk)?d.uk:'/'+d.uk+'/'))));
  if(d.us) ph.push('美 '+esc(/^\/.*\/$/.test(d.us)?d.us:'/'+d.us+'/'));
  if(ph.length) h+='<div class="wpop__ph">'+ph.map(function(x){ return '<span>'+x+'</span>'; }).join('')+'</div>';
  var means=Array.isArray(d.means)?d.means:[];
  if(means.length){
    h+='<div class="wpop__sec"><div class="sec__t">释义</div><div class="wpop__means">';
    means.slice(0,4).forEach(function(m){
      var pos=Array.isArray(m)?m[0]:(m.pos||''), zh=Array.isArray(m)?m[1]:(m.zh||'');
      h+='<div class="wpop__mean"><i>'+esc(pos)+'</i><span>'+esc(zh)+'</span></div>';
    });
    h+='</div></div>';
  }
  var forms=d.forms||{}, keys=Object.keys(forms).filter(function(k){ return k!=='base' && forms[k]; });
  if(keys.length){
    h+='<div class="wpop__sec"><div class="sec__t">词形变化</div><div class="wforms">';
    keys.forEach(function(k){ h+='<span class="wf"><i>'+esc(FORM_LABELS[k]||k)+'</i><b>'+esc(forms[k])+'</b></span>'; });
    h+='</div></div>';
  }
  var ex=Array.isArray(d.ex)?d.ex:[];
  if(ex.length){
    h+='<div class="wpop__sec"><div class="sec__t">例句</div>';
    ex.slice(0,2).forEach(function(it){
      var en=Array.isArray(it)?it[0]:(it&&it.en), zh=Array.isArray(it)?it[1]:(it&&it.zh);
      if(en) h+='<div class="wpop__ex">'+esc(en)+'</div>'+(zh?'<div class="wpop__excn">'+esc(zh)+'</div>':'');
    });
    h+='</div>';
  }
  if(d.lookupSource) h+='<div class="wpop__from" data-lookup-source="'+escAttr(d.source||'')+'" style="margin-top:8px;line-height:1.55">'+esc(d.lookupSource)+'</div>';
  pop.innerHTML=h; positionWordPop(pop, anchor);
}
/* ---------- 阅读：句子讲解（下沉窗口） ---------- */
function explainKindLabel(k){
  return ({ grammar:'语法', word_form:'词形变化', pattern:'句型/搭配', vocab:'词汇', sentence:'句式' }[k])||'知识点';
}
function explainVars(ci){
  var i=Math.abs(Number(ci)||0)%6;
  return '--ex:var(--ex'+i+');--exw:var(--ex'+i+'w)';
}
function explainKey(en){
  var lv=(S.article&&S.article.level)||S.rdLevel||'B1';
  return lv+'|'+String(en||'');
}
function explainSentencePreview(i){
  var fs=flatSentences(S.article), s=fs[i]; if(!s) return '';
  var words=(S.article&&S.article.target_words||[]).map(function(w){ return String(w); });
  return tokenizeRead(String(s.en), words, S.readForms, i);
}
function explainPointId(p, idx){ return String((p&&p.id)||('p'+(idx+1))); }
function renderExplainDrawer(){
  var i=S.explainFor;
  if(!S.article || i<0) return '';
  var fs=flatSentences(S.article), sent=fs[i]; if(!sent) return '';
  var h='<section class="explain'+(S.explainCollapsed?' explain--collapsed':'')+'" id="explainDrawer" aria-label="句子讲解">';
  h+='<div class="explain__head"><div class="explain__title">句法讲解 <span class="tag tag--gold">AI 解析</span><span class="hint" style="font-weight:400">悬停知识点高亮对应单词</span></div><div class="explain__acts"><button class="btn btn--sm btn--ghost" data-act="explain-collapse" aria-expanded="'+(!S.explainCollapsed)+'">'+(S.explainCollapsed?'展开':'收起')+'</button><button class="iconbtn" data-act="explain-close" title="关闭讲解" aria-label="关闭讲解">×</button></div></div>';
  h+='<div class="explain__sent" data-explain-sent="'+i+'">'+explainSentencePreview(i)+'</div>';
  if(S.explainBusy){
    h+='<div class="explain__loading"><span class="spinner"></span> AI 正在分析这句话的语法与词形…</div>';
  }else if(S.explainErr){
    h+='<div class="explain__err"><span>讲解失败：'+esc(S.explainErr)+'</span><button class="btn btn--sm" data-act="explain-retry">重试</button></div>';
  }else if(S.explain){
    var ex=S.explain;
    if(ex.translation) h+='<div class="explain__trans"><b>整句翻译：</b>'+esc(ex.translation)+'</div>';
    if(ex.structure) h+='<div class="explain__struct"><b>结构拆解：</b>'+esc(ex.structure)+'</div>';
    if(ex.summary) h+='<div class="explain__summary">'+esc(ex.summary)+'</div>';
    var pts=Array.isArray(ex.points)?ex.points:[];
    h+='<div class="explain__body">';
    if(!pts.length) h+='<div class="explain__loading">这句话没有可讲解的知识点。</div>';
    pts.forEach(function(p,idx){
      var spans=Array.isArray(p.spans)?p.spans:[];
      h+='<div class="expoint" data-act="explain-point" data-pid="'+escAttr(explainPointId(p,idx))+'" tabindex="0" role="button" style="'+explainVars(idx)+'">';
      h+='<div class="expoint__top"><span class="expoint__dot"></span><span class="expoint__title">'+esc(p.title||('知识点 '+(idx+1)))+'</span><span class="expoint__kind">'+esc(explainKindLabel(p.kind))+'</span></div>';
      if(p.detail) h+='<div class="expoint__detail">'+esc(p.detail)+'</div>';
      if(spans.length){
        h+='<div class="expoint__chips"><span>高亮：</span>';
        spans.forEach(function(sp){ if(sp && sp.text) h+='<span class="exq">'+esc(sp.text)+'</span>'; });
        h+='</div>';
      }
      if(p.example) h+='<div class="expoint__ex">'+esc(p.example)+'</div>';
      h+='</div>';
    });
    h+='</div>';
  }
  h+='</section>';
  return h;
}
function loadExplain(i, force){
  if(!S.article) return;
  var fs=flatSentences(S.article), s=fs[i]; if(!s) return;
  S.explainHover=''; S.pinnedPoint='';
  var key=explainKey(s.en);
  if(!force && S.explainCache[key]){
    S.explain=S.explainCache[key]; S.explainFor=i; S.explainBusy=false; S.explainErr='';
    return;
  }
  if(!force && S.explainFor===i && S.explainBusy) return;
  S.explainFor=i; S.explain=null; S.explainErr=''; S.explainBusy=true;
  var seq=++S.exSeq;
  api('/reading/explain',{ method:'POST', body:{ sentence:s.en, level:(S.article.level||S.rdLevel||'B1'), zh:s.zh||'', context:pageContext('正在做句子讲解') } }).then(function(r){
    if(r && typeof r==='object'){
      S.explainCache[key]=r; saveExplainCache();
    }
    if(seq!==S.exSeq) return;
    S.explain=r||{ summary:'', points:[] }; S.explainBusy=false;
    if(S.view==='read'){ S._scrollSent=true; render(); }
  }).catch(function(e){
    if(seq!==S.exSeq) return;
    S.explainBusy=false; S.explainErr=extractDetail(e);
    if(S.view==='read'){ S._scrollSent=true; render(); }
  });
}
function applyPointHighlight(pid){
  var pts=(S.explain && Array.isArray(S.explain.points))?S.explain.points:[];
  var idx=-1, pt=null;
  for(var k=0;k<pts.length;k++){
    if(explainPointId(pts[k], k)===String(pid)){ idx=k; pt=pts[k]; break; }
  }
  var spans=(pt && Array.isArray(pt.spans))?pt.spans:[];
  var sent=S.explainFor;
  var toks=document.querySelectorAll('.w-tok[data-sent="'+sent+'"]');
  for(var a=0;a<toks.length;a++){
    var t=toks[a];
    t.classList.remove('ex-hl'); t.style.removeProperty('--ex'); t.style.removeProperty('--exw');
    if(spans.length && idx>=0){
      var s=Number(t.dataset.s), e=Number(t.dataset.e);
      for(var b=0;b<spans.length;b++){
        var sp=spans[b];
        if(!sp) continue;
        if(s < Number(sp.end) && e > Number(sp.start)){
          t.classList.add('ex-hl');
          t.style.setProperty('--ex','var(--ex'+(idx%6)+')');
          t.style.setProperty('--exw','var(--ex'+(idx%6)+'w)');
          break;
        }
      }
    }
  }
  var rows=document.querySelectorAll('.expoint');
  for(var r=0;r<rows.length;r++){
    var rid=String(rows[r].dataset.pid||'');
    rows[r].classList.toggle('is-hover', !!pid && rid===String(pid));
    rows[r].classList.toggle('is-pin', !!S.pinnedPoint && rid===String(S.pinnedPoint));
  }
}
function hoverExplainPoint(pid){
  S.explainHover=pid||'';
  applyPointHighlight(S.explainHover || S.pinnedPoint || '');
}
function toggleExplainPin(pid){
  pid=String(pid||'');
  if(!pid) return;
  S.pinnedPoint=(S.pinnedPoint===pid)?'':pid;
  S.explainHover=pid;
  applyPointHighlight(S.explainHover || S.pinnedPoint || '');
}
function scrollSentIntoView(i){
  var el=document.querySelector('.sent[data-i="'+i+'"]'); if(!el) return;
  var dock=document.querySelector('.bottomdock');
  var dockH=dock?dock.getBoundingClientRect().height:0;
  var topLimit=76, bottomLimit=window.innerHeight - dockH - 16;
  var r=el.getBoundingClientRect();
  if(r.top<topLimit || r.bottom>bottomLimit){
    var c=$('#content'); if(!c) return;
    var visibleCenter=(topLimit+bottomLimit)/2;
    var delta=r.top + r.height/2 - visibleCenter;
    c.scrollTop += delta;
  }
}
function rdGenres(){
  if(S.rdCatalog && Array.isArray(S.rdCatalog.genres)) return S.rdCatalog.genres;
  return [{id:'business',label:'商务职场'},{id:'culture',label:'文化社会'},{id:'technology',label:'科技与创新'},{id:'travel',label:'旅行见闻'},{id:'daily',label:'日常生活'},{id:'story',label:'故事叙事'},{id:'science',label:'科普自然'}];
}
function rdLengths(){
  if(S.rdCatalog && Array.isArray(S.rdCatalog.lengths)) return S.rdCatalog.lengths;
  return [{key:'short',label:'短篇 · 约 600'},{key:'medium',label:'中篇 · 约 900'},{key:'long',label:'长篇 · 约 1500'},{key:'xl',label:'深度长文 · 约 2200'}];
}
function rdGenreLabel(art){
  var m=(art&&art.meta)||{}, id=(art&&art.genre)||m.genre||'';
  if(m.genre_label) return m.genre_label;
  var gs=rdGenres();
  for(var i=0;i<gs.length;i++) if(gs[i].id===id) return gs[i].label;
  return id||'长文';
}
function rdUnit(art){
  var m=(art&&art.meta)||{};
  return art.unit_label||m.unit_label||(S.rdCatalog&&S.rdCatalog.unit_label)||'词';
}
function rdSections(art){
  if(!art) return [];
  var m=art.meta||{}, secs=Array.isArray(m.sections)?m.sections:[];
  if(secs.length) return secs;
  var ps=Array.isArray(art.paragraphs)?art.paragraphs:[];
  return [{heading:'',heading_zh:'',target_units:0,actual_units:(art.word_count||m.actual_units||0),start_paragraph:0,paragraph_count:ps.length}];
}
function rdProgressOf(art){
  var key=String(art&&art.id!=null?art.id:(art&&art.title)||'draft');
  var v=S.rdProgress[key], n=rdSections(art).length||1;
  if(typeof v==='number') return {pos:Math.max(0,Math.min(n-1,v||0)),max:Math.max(1,Math.min(n,v||1))};
  if(v && typeof v==='object'){
    return {pos:Math.max(0,Math.min(n-1,Number(v.pos)||0)),max:Math.max(1,Math.min(n,Number(v.max)||1))};
  }
  return {pos:0,max:1};
}
function rdMarkProgress(art, idx){
  var key=String(art&&art.id!=null?art.id:(art&&art.title)||'draft');
  var old=rdProgressOf(art), n=rdSections(art).length||1;
  var next={pos:Math.max(0,Math.min(n-1,idx||0)),max:Math.max(old.max,Math.min(n,(idx||0)+1))};
  S.rdProgress[key]=next;
  try{ localStorage.setItem('ds-ai-read-progress:'+L.code, JSON.stringify(S.rdProgress)); }catch(_){}
}
function rdResetArticleState(art){
  S.article=art||null;
  var p=rdProgressOf(art);
  S.rdSection=p.pos||0;
  S.sel=[]; S.activeSent=-1; S.explainFor=-1; S.explain=null; S.explainBusy=false; S.explainErr='';
  S.explainHover=''; S.pinnedPoint=''; S.exSeq++;
  S.speaking=false; S.speakingIdx=-1; S.readForms={}; S._scrollSent=false;
  closeWordPop(); ++S.wpSeq;
}
function rdDate(t){
  var s=String(t||'');
  if(!s) return '';
  return s.slice(0,10);
}

/* ---------- 长篇阅读：侧栏（生成条件 / 历史书架） ---------- */
function viewReadAside(){
  var h='';
  if(S.rdSettings){
    var gs=rdGenres(), ls=rdLengths(), curG=null;
    for(var i=0;i<gs.length;i++) if(gs[i].id===S.rdGenre) curG=gs[i];
    if(!curG) curG=gs[0];
    var topics=(curG&&Array.isArray(curG.topics))?curG.topics:[];
    h+='<aside class="panel rd-aside" aria-label="长篇阅读生成设置">'+
      '<div class="rd-aside__head"><div><div class="rd-eyebrow">COMPOSE · 新建长文</div><div class="panel__title" style="margin:2px 0 0">定制一篇完整长文</div></div>'+
      (S.article?'<button class="iconbtn" data-act="rd-cancel-settings" title="收起条件，回到文章" aria-label="收起条件">×</button>':'')+'</div>'+
      '<label class="field"><span class="label">主题 · 写什么</span><input class="input" id="rdTopic" value="'+escAttr(S.rdTopic)+'" placeholder="输入你想读的主题，或点下方推荐话题"></label>';
    if(topics.length){
      h+='<div class="rd-topics" aria-label="推荐话题">'+topics.map(function(t){
        return '<button type="button" class="rd-topic'+(String(S.rdTopic||'').trim()===String(t).trim()?' on':'')+'" data-act="rd-topic" data-topic="'+escAttr(t)+'">'+esc(t)+'</button>';
      }).join('')+'</div>';
    }
    h+='<div class="grid2">'+
      '<label class="field"><span class="label">体裁</span><select class="input" id="rdGenre">'+gs.map(function(g){return '<option value="'+escAttr(g.id)+'"'+(g.id===S.rdGenre?' selected':'')+'>'+esc(g.label)+'</option>';}).join('')+'</select></label>'+
      '<label class="field"><span class="label">水平</span><select class="input" id="rdLevel">'+levelOptions(S.rdLevel)+'</select></label>'+
    '</div>'+
    '<div class="field"><span class="label">篇幅 · 完整篇章，不是几句摘要</span><div class="rd-lengths" role="group" aria-label="长文篇幅">'+
      ls.map(function(x){
        return '<button type="button" class="rd-length'+(x.key===S.rdLength?' on':'')+'" data-act="rd-length" data-key="'+escAttr(x.key)+'" aria-pressed="'+(x.key===S.rdLength)+'"><b>'+esc(String(x.label).split(' · ')[0])+'</b><small>'+esc(String(x.label).split(' · ').slice(1).join(' · ')||('约 '+x.units+' '+((S.rdCatalog&&S.rdCatalog.unit_label)||'词')))+'</small></button>';
      }).join('')+'</div></div>'+
      '<label class="field"><span class="label">生成用词</span><select class="input" id="rdWordSource">'+wordSourceOptions(S.rdWordSource)+'</select><span class="hint" style="font-weight:400;margin-top:2px">'+esc(T.rdWordHint)+'</span></label>'+
      '<label class="field"><span class="label">想练的词（可选）</span><input class="input" id="rdWords" value="'+escAttr(S.rdWords)+'" placeholder="'+escAttr(DEFAULTS.rdWordsPlaceholder)+'"></label>'+
      '<div class="field"><span class="label">联网搜索</span><div class="rd-lengths" role="group" aria-label="联网搜索">'+
        '<button type="button" class="rd-length'+(!S.rdWeb?' on':'')+'" data-act="rd-web" data-val="0" aria-pressed="'+(!S.rdWeb)+'"><b>关</b><small>按原文写作</small></button>'+
        '<button type="button" class="rd-length'+(S.rdWeb?' on':'')+'" data-act="rd-web" data-val="1" aria-pressed="'+(S.rdWeb)+'"><b>开</b><small>先搜要点</small></button>'+
      '</div><span class="hint" style="font-weight:400;margin-top:2px">开启后先联网搜索主题要点（最多 3 条）再生成；搜索失败会自动按原文继续</span></div>'+
      '<button class="btn btn--gold rd-generate" data-act="gen-reading" '+(S.rdBusy?'disabled':'')+'>'+(S.rdBusy?'<span class="spinner"></span> AI 正在写长文…':'✦ 生成长篇阅读')+'</button>'+
      '<div class="rd-note"><b>长文怎么生成？</b><span>先按主题规划篇章，再逐章写作并核对篇幅；生成需要约 30–120 秒。成稿会自动保存到「我的长文」，之后随时回来分章读。</span></div>'+
    '</aside>';
  }else{
    h+='<aside class="panel rd-aside" aria-label="我的长文历史"><div class="rd-aside__head"><div><div class="rd-eyebrow">LIBRARY · 我的书架</div><div class="panel__title" style="margin:2px 0 0">已保存的长文 <span class="cnt">'+S.rdHistory.length+'</span></div></div><button class="btn btn--sm btn--gold" data-act="rd-new">＋ 新长文</button></div>';
    h+='<div class="rd-hist">';
    if(!S.rdHistory.length) h+='<div class="hint" style="padding:8px 2px">'+(S.rdHistoryBusy?'正在加载历史长文…':'还没有保存的长文。点「新长文」开始写一篇。')+'</div>';
    S.rdHistory.forEach(function(a){
      var on=S.article && String(S.article.id)===String(a.id);
      var secs=rdSections(a), cnt=secs.length||1;
      h+='<div class="rd-hcard'+(on?' on':'')+'"><button type="button" class="rd-hcard__open" data-act="rd-open" data-id="'+escAttr(a.id)+'"><b>'+esc(a.title||'未命名长文')+'</b><div class="rd-hcard__meta"><span>'+esc(rdGenreLabel(a))+'</span><span>'+esc(a.word_count||'')+' '+esc(rdUnit(a))+'</span><span>'+cnt+' 节</span></div><small>'+esc(levelLabel(a.level||''))+' · '+esc(rdDate(a.created_at))+'</small></button><button type="button" class="rd-hcard__del" data-act="rd-delete" data-id="'+escAttr(a.id)+'" title="删除这篇长文" aria-label="删除这篇长文">'+(String(S.rdDelId)===String(a.id)?'确认删除':'×')+'</button></div>';
    });
    h+='</div><div class="rd-side-foot">每篇长文按语种分别保存，历史只显示当前语种（'+esc((S.rdCatalog&&S.rdCatalog.language)||L.code)+'）的内容。</div></aside>';
  }
  return h;
}

/* ---------- 长篇阅读：章节分页正文 ---------- */
function viewReadReader(){
  if(S.rdBusy){
    return '<section class="panel reader longread" aria-label="阅读文章" aria-busy="true"><div class="rd-loading"><div class="rd-loading__mark"><span class="spinner"></span></div><div class="rd-eyebrow">LONG-FORM READING · 正在创作</div><h3>正在为你写一篇完整的长文…</h3><p>AI 正在规划篇章、逐章写作并核对篇幅。长篇通常需要 30–120 秒，请保持页面打开。</p>'+(S.rdTopic?'<div class="rd-loading__topic">主题：'+esc(S.rdTopic)+'</div>':'')+'<div class="rd-skeleton"><i></i><i></i><i></i><i></i></div></div></section>';
  }
  var art=S.article;
  if(!art){
    return '<section class="panel reader longread" aria-label="阅读文章"><div class="emptystate"><div class="empty"><b>把想读的主题，变成一篇值得精读的长文。</b><br>在左边选好体裁、水平和篇幅，点「生成长篇阅读」。<br>生成后会分章呈现：点词查释义、点句听读、逐句解析，也可以切换原文 / 双语 / 译文。</div></div></section>';
  }
  var m=art.meta||{}, sections=rdSections(art), n=sections.length, idx=Math.max(0,Math.min(n-1,Number(S.rdSection)||0));
  S.rdSection=idx;
  var sec=sections[idx]||{};
  var total=Number(art.word_count||m.word_count||m.actual_units||0);
  var unit=rdUnit(art);
  var progress=rdProgressOf(art), maxRead=Math.min(n,Math.max(progress.max,idx+1));
  var pct=Math.round(maxRead/n*100);
  var RD_FS=['15px','17px','19px','21px'], RD_LH=['1.7','1.95','2.3'];
  var html='<section class="panel reader reader--'+escAttr(S.readMode)+' longread" style="--rd-fs:'+RD_FS[S.rdFs-1]+';--rd-lh:'+RD_LH[S.rdLh-1]+'" aria-label="长文阅读">';
  html+='<div class="lr-hero"><div class="lr-hero__main"><div class="rd-eyebrow">LONGFORM READING · 长篇精读</div><h3 class="lr-title">'+esc(art.title||T.rdFallbackTitle)+'</h3>';
  if(art.summary_zh) html+='<p class="lr-dek">'+esc(art.summary_zh)+'</p>';
  html+='<div class="reader__meta lr-meta"><span class="tag tag--gold">'+esc(levelLabel(art.level||S.rdLevel))+'</span><span class="tag">'+esc(rdGenreLabel(art))+'</span><span class="tag">'+esc(total)+' '+esc(unit)+'</span><span class="tag">全文 '+n+' 节</span><span class="tag">'+esc(art.lang||L.code)+'</span></div></div>';
  html+='<div class="reader__actions lr-actions">'+
    '<button class="btn btn--sm '+(S.rdSettings?'btn--ghost':'')+'" data-act="rd-settings" aria-expanded="'+(S.rdSettings?'true':'false')+'">'+(S.rdSettings?'收起生成条件':'＋ 新建 / 条件')+'</button>'+
    '<div class="reader__mode" role="group" aria-label="显示模式">'+[['en','原文'],['bi','双语'],['zh','译文']].map(function(o){return '<button type="button" data-act="read-mode" data-mode="'+o[0]+'" class="'+(S.readMode===o[0]?'on':'')+'" aria-pressed="'+(S.readMode===o[0])+'">'+o[1]+'</button>';}).join('')+'</div>'+
    '<button type="button" class="btn btn--sm'+(S.rdFontPanel?' btn--ghost':'')+'" data-act="rd-font" aria-expanded="'+(S.rdFontPanel?'true':'false')+'" title="字号与行距">Aa</button>'+
    (S.rdFontPanel?('<div class="reader__mode" role="group" aria-label="字号">'+[1,2,3,4].map(function(v){var t=['小','中','大','特大'][v-1];return '<button type="button" data-act="rd-fs" data-v="'+v+'" class="'+(S.rdFs===v?'on':'')+'" aria-pressed="'+(S.rdFs===v)+'">'+t+'</button>';}).join('')+'</div><div class="reader__mode" role="group" aria-label="行距">'+[1,2,3].map(function(v){var t=['紧凑','标准','宽松'][v-1];return '<button type="button" data-act="rd-lh" data-v="'+v+'" class="'+(S.rdLh===v?'on':'')+'" aria-pressed="'+(S.rdLh===v)+'">'+t+'</button>';}).join('')+'</div>'):'')+
    '<div class="reader__voice"><button class="btn btn--sm" data-act="speak-section">'+icoSpeaker()+' 朗读本节</button><button class="btn btn--sm" data-act="speak-article">通读全文</button><button class="btn btn--sm" data-act="voice-pause" title="暂停 / 继续朗读">'+((window.DSVoice&&DSVoice.state()==='paused')?'继续':'暂停')+'</button><button class="btn btn--sm btn--ghost" data-act="voice-stop" title="停止朗读">停止</button></div>'+
  '</div></div>';
  /* 章节导航 + 进度 */
  html+='<div class="lr-nav"><div class="lr-track" role="tablist" aria-label="章节导航">';
  sections.forEach(function(s,i){
    var lab=s.heading||('第 '+(i+1)+' 节');
    html+='<button type="button" role="tab" aria-selected="'+(i===idx)+'" class="lr-tab'+(i===idx?' on':'')+(i<maxRead?' is-seen':'')+'" data-act="rd-section" data-index="'+i+'" title="'+escAttr(lab)+'"><span class="lr-tab__no">'+String(i+1).padStart(2,'0')+'</span><span class="lr-tab__t">'+esc(lab.length>16?lab.slice(0,16)+'…':lab)+'</span></button>';
  });
  html+='</div><div class="lr-progress"><div class="lr-progress__label"><span>阅读进度</span><b>'+maxRead+' / '+n+' 节</b></div><div class="lr-progress__bar"><i style="width:'+pct+'%"></i></div></div></div>';
  /* 当前章节头部 */
  if(n>1 || sec.heading){
    html+='<div class="lr-chapter"><div class="lr-eyebrow"><span>CHAPTER '+String(idx+1).padStart(2,'0')+'</span><span>/ '+String(n).padStart(2,'0')+'</span></div><h4 class="lr-chapter__title">'+esc(sec.heading||('第 '+(idx+1)+' 节'))+'</h4>'+(sec.heading_zh?'<p class="lr-chapter__sub">'+esc(sec.heading_zh)+'</p>':'')+'</div>';
  }
  var start=Number(sec.start_paragraph)||0;
  var count=Number(sec.paragraph_count)||((art.paragraphs||[]).length-start);
  if(count<=0) count=(art.paragraphs||[]).length-start;
  var end=Math.min((art.paragraphs||[]).length,start+count);
  var idxSent=0, targetWords=(art.target_words||[]).map(function(w){return String(w);});
  html+='<div class="reader__body lr-body" id="readerBody">';
  (art.paragraphs||[]).forEach(function(para,pi){
    var list=(Array.isArray(para)?para:[]).filter(function(s){return s && s.en;});
    if(pi<start || pi>=end){ idxSent+=list.length; return; }
    var base=idxSent;
    var en='', zh='';
    list.forEach(function(s,j){
      var i=idxSent++; var on=S.sel.indexOf(i)>=0; var isActive=(i===S.activeSent); var isSpeaking=(i===S.speakingIdx);
      en+='<span class="sent '+(on?'on ':'')+(isActive?'sent--active ':'')+(isSpeaking?'speaking':'')+'" data-act="sent" data-i="'+i+'" role="button" tabindex="0" aria-label="选中并朗读第 '+(i+1)+' 句">'+tokenizeRead(String(s.en), targetWords, S.readForms, i)+'</span><button class="sentparse" data-act="parse-sentence" data-i="'+i+'" data-hover-sent="'+i+'" type="button" title="选中并详细解析这句话">解析</button> ';
      var zi=base+j, t=String(s.zh||'');
      if(t){
        var zon=S.sel.indexOf(zi)>=0; var zisAct=(zi===S.activeSent); var zisSpeak=(zi===S.speakingIdx);
        zh+='<span class="sent sent--zh '+(zon?'on ':'')+(zisAct?'sent--active ':'')+(zisSpeak?'speaking':'')+'" data-act="sent" data-i="'+zi+'" role="button" tabindex="0" aria-label="选中并朗读第 '+(zi+1)+' 句">'+esc(t)+'</span> ';
      }
    });
    html+='<div class="lr-para"><div class="artcol artcol--en lr-src">'+en+'</div><div class="artcol artcol--zh lr-zh">'+(zh||'<span class="lr-nozh">（本页暂无中文译文）</span>')+'</div></div>';
  });
  html+='</div>';
  /* 底部翻页 */
  html+='<div class="lr-pager"><button type="button" class="btn btn--sm" data-act="rd-step" data-step="-1" '+(idx<=0?'disabled':'')+'>← 上一节</button><div class="lr-pager__mid"><b>第 '+(idx+1)+' / '+n+' 节</b><small>'+esc(n>1?(sec.actual_units!=null?(sec.actual_units+' '+unit+' · 目标 '+sec.target_units+' '+unit):('共 '+total+' '+unit)):('全文共 '+total+' '+unit))+'</small></div><button type="button" class="btn btn--sm '+(idx<n-1?'btn--gold':'')+'" data-act="rd-step" data-step="1" '+(idx>=n-1?'disabled':'')+'>'+(idx<n-1?'下一节 →':'已到全篇结尾')+'</button></div>';
  if(art.target_words&&art.target_words.length) html+='<div class="lr-words"><span>本篇目标词</span>'+art.target_words.slice(0,24).map(function(w){return '<span class="tag">'+esc(w)+'</span>';}).join('')+'</div>';
  html+='<div class="legend">'+(T.legend||[]).map(function(x){return '<span>'+esc(x)+'</span>';}).join('')+'<span>点词查释义 · 点句听读与解析 · 滑到页尾翻到下一节</span></div>';
  html+='</section>';
  return html;
}

function viewRead(){
  var html='<div class="page rd-page">'+
    '<div class="pagehead rd-pagehead"><div>'+
      '<div class="rd-eyebrow">AI READING · 长篇精读</div>'+
      '<h2>'+esc(T.rdTitle)+' <span class="cap">LONG-FORM READER</span></h2>'+
      '<p class="sub">给每个主题一整篇好文章：AI 按章节写出有头有尾的长文，读完一节再翻下一节；查词、听读、句法解析一个都不少。</p>'+
    '</div></div>';
  html+=statusBanner();
  html+='<div class="split rd-split'+(S.article&&!S.rdSettings?'':' rd-split--gen')+'">';
  html+=viewReadAside();
  if(S.configNeed && S.article && !S.rdBusy) html+='<section class="panel reader longread"><div class="readerconfig">'+configPromptHtml()+'</div></section>';
  html+=viewReadReader();
  html+='</div>';
  if(S.article && !S.rdBusy && (S.sel.length || S.explainFor>=0)){
    html+='<div class="bottomdock">';
    if(S.sel.length){
      var fs=flatSentences(S.article);
      var picked=S.sel.slice().sort(function(a,b){return a-b;}).map(function(i){return fs[i];}).filter(Boolean);
      var preview=picked.map(function(x){return x.en;}).join(' ');
      html+='<div class="selbar" role="region" aria-label="已选句子">'+
        '<div class="selbar__txt"><b>已选 '+picked.length+' 句：</b>'+esc(preview)+'</div>'+
        (S.activeSent>=0?'<button class="btn btn--sm" data-act="explain-current">解析当前句</button>':'')+
        '<button class="btn btn--gold btn--sm" data-act="speak-selected">'+icoSpeaker()+' 朗读选中</button>'+
        '<button class="btn btn--sm" data-act="copy-selected">复制</button>'+
        '<button class="btn btn--sm btn--ghost" data-act="clear-selected">清空</button>'+
      '</div>';
    }
    if(S.explainFor>=0) html+=renderExplainDrawer();
    html+='</div>';
  }
  html+='</div>';
  return html;
}

/* ---------- 动作处理 ---------- */
function clearSpeakingHint(){
  S.spkHint=null; S.spkHintBusy=false; S.spkHintErr='';
}
async function createConversation(){
  if(S.convBusy) return;
  if(!requireAiConfig()) return;
  S.convBusy=true; render();
  try{
    var conv=await api('/conversations',{ method:'POST', body:{ mode:S.chatMode, coach_mode:'natural', topic:(S.chatTopic||'').trim(), level:S.chatLevel, scene:S.chatMode==='roleplay'?(S.chatScene||'').trim():'', cast:S.chatMode==='roleplay'?(Number(S.chatCast)||2):1, word_source:S.chatWordSource, context:pageContext('当前场景：'+(S.chatMode==='roleplay'?'情景对话（角色扮演）':'自由对话')+'；水平 '+S.chatLevel+'；话题：'+((S.chatTopic||'').trim()||'由 AI 自选')) } });
    S.convSeq=(S.convSeq||0)+1;
    S.conv=conv; S.convId=conv.id; S.chatInput=''; S.chatTab='chat'; S._threadBottom=true; S._focusChat=true;
    S.spkReport=null; S.spkReportBusy=false; S.spkReportErr=''; S.spkEvidence=null;
    clearSpeakingHint();
    await refreshConvList(); saveUI();
  }catch(e){ toast(extractDetail(e), true); }
  S.convBusy=false; render();
}
async function openConversation(id){
  var seq=(S.convSeq||0)+1; S.convSeq=seq;
  try{
    var conv=await api('/conversations/'+encodeURIComponent(id));
    if(S.convSeq!==seq) return;
    S.conv=conv; S.convId=id; S.chatTab='chat'; S._threadBottom=true;
    S.spkReport=null; S.spkReportBusy=false; S.spkReportErr=''; S.spkEvidence=null;
    clearSpeakingHint();
    if(isNaturalCoach(conv)){
      try{ var rr=await api('/speaking/conversations/'+encodeURIComponent(id)+'/report'); if(S.convSeq===seq && rr && rr.report && rr.report.summary) S.spkReport=rr.report; }catch(_){}
    }
    saveUI();
  }catch(e){ toast(extractDetail(e), true); }
  render();
}
async function deleteConversation(id){
  try{
    await api('/conversations/'+encodeURIComponent(id), { method:'DELETE' });
    if(S.conv && S.conv.id===id){ S.convSeq=(S.convSeq||0)+1; S.conv=null; S.convId=''; S.spkReport=null; S.spkReportErr=''; clearSpeakingHint(); }
    await refreshConvList(); saveUI();
  }catch(e){ toast(extractDetail(e), true); }
  render();
}
async function sendChat(overrideText, evidence){
  if(S.sending || !S.conv) return;
  if(!requireAiConfig()) return;
  var text=(typeof overrideText==='string'?overrideText:(S.chatInput||'')).trim();
  if(!text){ toast(T.topicEmptyToast); S._focusChat=true; render(); return; }
  S.pendingMsg=text; S.chatInput=''; S.sending=true; S._threadBottom=true; clearSpeakingHint(); render();
  try{
    var body={ message:text, context:pageContext('当前水平 '+S.chatLevel+'；对话模式 '+((S.conv&&S.conv.mode)==='roleplay'?'情景对话/角色扮演':((S.conv&&S.conv.mode)==='script'?'剧本对话':'自由对话'))) };
    if(evidence && evidence.recording_id) body.evidence=evidence;
    var r=await api('/conversations/'+encodeURIComponent(S.conv.id)+'/chat',{ method:'POST', body:body });
    if(r && r.conversation) S.conv=r.conversation;
    S.spkReport=null; S.spkReportErr=''; S.spkEvidence=null;
    S.pendingMsg=''; S._threadBottom=true; S._focusChat=true;
    await refreshConvList();
    if(S.autoSpeak && r && r.assistantMessage && r.assistantMessage.content){
      speakConvMessage(r.assistantMessage.content, S.conv);
    }
  }catch(e){
    toast(extractDetail(e), true);
    S.pendingMsg=''; S.chatInput=text; S._focusChat=true;
  }
  S.sending=false; S.pendingMsg=''; render();
}
function isNaturalCoach(conv){ return !!(conv && conv.scenario && conv.scenario.coach_mode==='natural'); }
async function finishSpeaking(){
  if(S.spkReportBusy || !S.conv || !isNaturalCoach(S.conv)) return;
  if(!requireAiConfig()) return;
  var id=S.conv.id, seq=S.convSeq;
  clearSpeakingHint();
  S.spkReportBusy=true; S.spkReportErr=''; S._threadBottom=true; render();
  try{
    var r=await api('/speaking/conversations/'+encodeURIComponent(id)+'/finish',{ method:'POST', body:{ context:pageContext('口语复盘；水平 '+S.chatLevel+'；话题 '+((S.conv&&S.conv.topic)||'')) } });
    if(S.convSeq!==seq || !S.conv || S.conv.id!==id) return;
    S.spkReport=r && r.report ? r.report : null; S._threadBottom=true;
  }catch(e){
    if(S.convSeq===seq){ S.spkReportErr=extractDetail(e); toast(extractDetail(e), true); }
  }
  S.spkReportBusy=false; render();
}
async function requestSpeakingHint(){
  if(S.spkHintBusy || S.sending || !S.conv || !isNaturalCoach(S.conv)) return;
  if(!requireAiConfig()) return;
  var id=S.conv.id, seq=S.convSeq;
  if(!(S.conv.messages||[]).length){ toast('先开始对话，再向 AI 要一句接话提示'); return; }
  S.spkHintBusy=true; S.spkHintErr=''; render();
  try{
    var r=await api('/speaking/conversations/'+encodeURIComponent(id)+'/hint',{
      method:'POST',
      body:{ context:pageContext('自然对练卡壳求助；目标语言 '+L.name+'；水平 '+S.chatLevel+'；最近场景 '+((S.conv.scenario&&S.conv.scenario.scenario)||S.conv.topic||'')) }
    });
    if(S.convSeq!==seq || !S.conv || S.conv.id!==id) return;
    if(r && r.suggestion){ S.spkHint={ suggestion:r.suggestion, zh:r.zh||'', tip:r.tip||'' }; S.spkHintErr=''; }
    else { S.spkHintErr='这次没有拿到建议，请再试一次。'; }
  }catch(e){
    if(S.convSeq===seq){ S.spkHintErr=extractDetail(e); toast('接话提示生成失败：'+extractDetail(e), true); }
  }
  if(S.convSeq===seq && S.conv && S.conv.id===id){ S.spkHintBusy=false; render(); }
}
function parseScriptLines(text){
  var out=[], byEn={};
  (S.dlgLines||[]).forEach(function(l){
    if(l && l.en) byEn[String(l.en).trim().toLowerCase()] = l;
  });
  String(text||'').split(/\r?\n/).forEach(function(raw){
    var line=raw.trim(); if(!line) return;
    var m=line.match(/^([A-Za-z][A-Za-z0-9 _-]{0,11})\s*[:：]\s*(.+)$/);
    var speaker='A', body=line;
    if(m){ speaker=m[1].trim().toUpperCase(); body=m[2].trim(); }
    var zh='';
    var known=byEn[body.toLowerCase()];
    if(known && known.zh) zh=known.zh;
    if(!zh){
      var bar=body.split('|');
      if(bar.length>1){ body=bar[0].trim(); zh=bar.slice(1).join('|').trim(); }
    }
    if(body){
      var item={ speaker:speaker, en:body, zh:zh };
      if(L.textKey && L.textKey!=='en') item[L.textKey]=body;
      out.push(item);
    }
  });
  return out;
}
async function startScriptPractice(){
  if(S.convBusy) return;
  if(!requireAiConfig()) return;
  var lines=parseScriptLines(S.dlgScript);
  if(!lines.length){ toast('先写或生成一段剧本对话'); return; }
  S.convBusy=true; render();
  try{
    var speakers=[];
    lines.forEach(function(l){ if(speakers.indexOf(l.speaker)<0) speakers.push(l.speaker); });
    var my=String(S.dlgMyRole||'B').toUpperCase();
    if(speakers.indexOf(my)<0) my=speakers.indexOf('B')>=0?'B':speakers[0];
    var aiRoles=speakers.filter(function(r){ return r!==my; });
    var ai=aiRoles[0]||'A';
    var title=(S.dlgMeta&&S.dlgMeta.title)||(S.dlgTopic||'').trim()||'剧本对话';
    var conv=await api('/conversations',{ method:'POST', body:{
      mode:'script', coach_mode:'natural', topic:(S.dlgTopic||'').trim()||title, level:S.dlgLevel,
      script:lines, ai_role:ai, user_role:my, title:title, word_source:S.dlgWordSource,
      context:pageContext('正在用对话工坊生成的剧本做角色扮演练习；你的角色 '+ai+'，我的角色 '+my+'；水平 '+S.dlgLevel)
    } });
    S.convSeq=(S.convSeq||0)+1;
    S.conv=conv; S.convId=conv.id; S.chatTab='chat'; S.view='chat';
    S.chatInput=''; S.pendingMsg=''; S._threadBottom=true; S._focusChat=true;
    S.spkReport=null; S.spkReportBusy=false; S.spkReportErr=''; S.spkEvidence=null; clearSpeakingHint();
    await refreshConvList(); saveUI();
  }catch(e){ toast(extractDetail(e), true); }
  S.convBusy=false; render();
}
async function generateDialogue(){
  if(S.dlgBusy) return;
  if(!requireAiConfig()) return;
  S.dlgBusy=true; render();
  try{
    var r=await api('/dialogue/generate',{ method:'POST', body:{ topic:(S.dlgTopic||'').trim()||DEFAULTS.dlgDefaultTopic, level:S.dlgLevel, turns:Number(S.dlgTurns)||8, speakers:Math.max(2,Math.min(4,Number(S.dlgSpeakers)||2)), word_source:S.dlgWordSource, context:pageContext('对话工坊·生成剧本对话；水平 '+S.dlgLevel+'；话题 '+((S.dlgTopic||'').trim()||DEFAULTS.dlgDefaultTopic)) } });
    S.dlgMeta={ title:r.title||'', scenario:r.scenario||'' };
    S.dlgLines=(r.lines||[]).map(function(l){ return { speaker:String(l.speaker||'A').toUpperCase(), en:String(l[L.textKey]||l.en||''), zh:String(l.zh||'') }; }).filter(function(l){ return l.en; });
    S.dlgScript=r.text || S.dlgLines.map(function(l){ return l.speaker+': '+l.en; }).join('\n');
    S.dlgEval=null;
  }catch(e){ toast(extractDetail(e), true); }
  S.dlgBusy=false; render();
}
async function evaluateDialogue(){
  if(S.dlgBusy) return;
  if(!requireAiConfig()) return;
  var text=(S.dlgScript||'').trim();
  if(!text){ toast('先写或生成一段对话'); return; }
  S.dlgBusy=true; render();
  try{
    var r=await api('/dialogue/evaluate',{ method:'POST', body:{ text:text, level:S.dlgLevel, context:pageContext('对话工坊·评判我写的'+T.crumbLang+'对话；水平 '+S.dlgLevel) } });
    S.dlgEval=r.evaluation||null;
  }catch(e){ toast(extractDetail(e), true); }
  S.dlgBusy=false; render();
}
async function generateReading(){
  if(S.rdBusy) return;
  if(!requireAiConfig()) return;
  if(window.DSVoice && DSVoice.state && DSVoice.state()!=='idle'){ try{ DSVoice.stop(); }catch(_){} }
  var seq=++S.rdLoadSeq;
  S.rdBusy=true; S.rdSettings=false; S.configNeed=false; render();
  try{
    var words=(S.rdWords||'').split(/[,，\s]+/).map(function(x){return x.trim();}).filter(Boolean).slice(0,20);
    var r=await api('/reading/generate',{ method:'POST', body:{ topic:(S.rdTopic||'').trim()||DEFAULTS.rdDefaultTopic, level:S.rdLevel, genre:S.rdGenre, length:S.rdLength, words:words, word_source:S.rdWordSource, web_search:!!S.rdWeb, context:pageContext('AI 阅读·生成文章；水平 '+S.rdLevel+'；体裁 '+S.rdGenre+'；长度 '+S.rdLength) } });
    if(seq===S.rdLoadSeq && r && Array.isArray(r.paragraphs) && r.paragraphs.length){
      rdResetArticleState(r);
      rdMarkProgress(r,0);
      S.rdSettings=false;
      try{ localStorage.setItem(LS_ART, JSON.stringify(r)); }catch(_){}
      try{ toast('长文已生成，共 '+rdSections(r).length+' 节，已保存到「我的长文」'); }catch(_){}
      loadReadingHistory(true).then(function(){ if(S.view==='read' && !S.rdBusy) render(); });
    }else if(seq===S.rdLoadSeq){
      toast('模型没有返回有效文章，请调整主题后重试', true);
    }
  }catch(e){
    if(seq===S.rdLoadSeq){
      S.rdSettings=true;
      toast('生成失败：'+extractDetail(e), true);
    }
  }
  if(seq===S.rdLoadSeq){ S.rdBusy=false; render(); }
}
async function openReading(id){
  if(!id || S.rdBusy) return;
  if(window.DSVoice && DSVoice.state && DSVoice.state()!=='idle'){ try{ DSVoice.stop(); }catch(_){} }
  var seq=++S.rdLoadSeq;
  try{
    var r=await api('/reading/'+encodeURIComponent(id));
    if(seq!==S.rdLoadSeq) return;
    if(!r || !Array.isArray(r.paragraphs)) throw new Error('文章内容为空');
    rdResetArticleState(r);
    S.rdSettings=false; S.configNeed=false;
    try{ localStorage.setItem(LS_ART, JSON.stringify(r)); }catch(_){}
    render();
  }catch(e){ if(seq===S.rdLoadSeq) toast('打开长文失败：'+extractDetail(e), true); }
}
async function deleteReading(id){
  if(!id || S.rdBusy) return;
  S.rdDelId='';
  try{
    await api('/reading/'+encodeURIComponent(id),{ method:'DELETE' });
    S.rdHistory=S.rdHistory.filter(function(a){ return String(a.id)!==String(id); });
    if(S.article && String(S.article.id)===String(id)){
      ++S.rdLoadSeq; rdResetArticleState(null); S.rdSettings=true;
      try{ localStorage.removeItem(LS_ART); }catch(_){}
    }
    toast('已删除这篇长文');
    render();
    loadReadingHistory(true).then(function(){ if(S.view==='read') render(); });
  }catch(e){ toast('删除失败：'+extractDetail(e), true); render(); }
}
function goReadSection(i){
  if(!S.article) return;
  var n=rdSections(S.article).length||1, next=Math.max(0,Math.min(n-1,Number(i)||0));
  if(next===S.rdSection && S.sel.length===0 && S.explainFor<0) return;
  if(window.DSVoice && DSVoice.state && DSVoice.state()!=='idle'){ try{ DSVoice.stop(); }catch(_){} }
  S.rdSection=next; S.sel=[]; S.activeSent=-1; S.explainFor=-1; S.explain=null; S.explainBusy=false; S.explainErr=''; S.explainHover=''; S.pinnedPoint=''; S.exSeq++;
  S.speaking=false; S.speakingIdx=-1;
  if(window.closeWordPop) closeWordPop();
  rdMarkProgress(S.article,next);
  var c=$('#content'); if(c) c.scrollTop=0;
  render();
}
function speakCurrentSection(){
  if(!S.article) return;
  var secs=rdSections(S.article), n=secs.length, idx=Math.max(0,Math.min(n-1,S.rdSection)), sec=secs[idx]||{};
  var start=Number(sec.start_paragraph)||0;
  var count=Number(sec.paragraph_count)||((S.article.paragraphs||[]).length-start);
  if(count<=0) count=(S.article.paragraphs||[]).length-start;
  var end=Math.min((S.article.paragraphs||[]).length,start+count);
  var indices=[], gi=0;
  (S.article.paragraphs||[]).forEach(function(para,pi){
    var list=(Array.isArray(para)?para:[]).filter(function(s){return s && s.en;});
    if(pi>=start && pi<end){ for(var j=0;j<list.length;j++) indices.push(gi+j); }
    gi+=list.length;
  });
  if(indices.length) playReading(indices);
}
function updateVoiceButtons(){
  var b=document.querySelector('[data-act="voice-pause"]');
  if(b && window.DSVoice) b.textContent=(DSVoice.state()==='paused')?'继续':'暂停';
}
function setSpeakingSentence(i, scroll){
  S.speaking = i>=0;
  S.speakingIdx = i>=0?i:-1;
  var els=document.querySelectorAll('.sent.speaking');
  for(var k=0;k<els.length;k++) els[k].classList.remove('speaking');
  if(i>=0){
    var cur=document.querySelectorAll('.sent[data-i="'+i+'"]');
    for(var j=0;j<cur.length;j++) cur[j].classList.add('speaking');
    if(scroll) scrollSentIntoView(i);
  }
  updateVoiceButtons();
}
function readingParts(indices){
  var fs=flatSentences(S.article);
  var multi=!!(window.DSShared && DSShared.get().multiVoice);
  var out=[];
  indices.forEach(function(i){
    var s=fs[i]; if(!s || !s.en) return;
    if(multi && window.DSVoice && DSVoice.expand){
      var subs=DSVoice.expand(s.en);
      if(subs && subs.length){
        subs.forEach(function(sp){ out.push({ text:sp.text, role:sp.role||'narrator', sent:i, lang:L.speechTag, voice:voiceOf(sp.role||'narrator'), engine:L.voiceEngine||'neural' }); });
        return;
      }
    }
    out.push({ text:s.en, role:'narrator', sent:i, lang:L.speechTag, voice:voiceOf('narrator'), engine:L.voiceEngine||'neural' });
  });
  return out;
}
function playReading(indices){
  if(!S.article) return;
  if(!window.DSVoice){ toast('朗读模块未加载', true); return; }
  var parts=readingParts(indices);
  if(!parts.length) return;
  setSpeakingSentence(-1);
  DSVoice.playParts(parts, {
    lang: L.speechTag, engine: L.voiceEngine||'neural', mini: true,
    onPartStart: function(part){
      if(part && part.sent!==undefined && part.sent!==null) setSpeakingSentence(Number(part.sent), true);
    },
    onFinish: function(){ setSpeakingSentence(-1); updateVoiceButtons(); },
    onStop: function(){ setSpeakingSentence(-1); updateVoiceButtons(); },
    onError: function(e){ toast('朗读失败：'+extractDetail(e), true); setSpeakingSentence(-1); updateVoiceButtons(); }
  });
  updateVoiceButtons();
}
function speakAiReply(text, role){
  var clean=String(text||'').trim(); if(!clean) return;
  if(!window.DSVoice){ speakText(clean); return; }
  var r=String(role||'').toLowerCase();
  if(['a','b','c','d'].indexOf(r)>=0) r=r.toUpperCase();
  else if(['assistant','user','narrator'].indexOf(r)<0) r='narrator';
  window.DSVoice.speak(clean, { role:r, lang:L.speechTag, voice:voiceOf(r), engine:L.voiceEngine||'neural', mini:true });
}
function speakConvMessage(text, conv){
  var clean=String(text||'').trim(); if(!clean) return;
  var lines=parseRoleLines(clean, conv);
  if(!window.DSVoice){ speakText(clean); return; }
  if(lines.length<=1){
    var sc=(conv&&conv.scenario)||{};
    var role=lines[0]?lines[0].role:((conv&&conv.mode==='script'&&sc.ai_role)?sc.ai_role:'A');
    speakAiReply(lines[0]?lines[0].text:clean, role);
    return;
  }
  window.DSVoice.playParts(lines.map(function(l){ return { text:l.text, role:l.role, lang:L.speechTag, voice:voiceOf(l.role), engine:L.voiceEngine||'neural' }; }), { lang:L.speechTag, engine:L.voiceEngine||'neural', mini:true });
}
async function speakText(text, sentIdx, role){
  var clean=String(text||'').trim(); if(!clean) return;
  if(window.DSVoice){
    if(sentIdx!==undefined && sentIdx!==null && sentIdx>=0){ playReading([sentIdx]); return; }
    window.DSVoice.speak(clean, { role:role||'narrator', lang:L.speechTag, voice:voiceOf(role||'narrator'), engine:L.voiceEngine||'neural', mini:true });
    return;
  }
  if(S.speaking){ toast('上一句还在朗读，稍等一下'); return; }
  S.speaking=true; S.speakingIdx=(sentIdx===undefined?-1:sentIdx);
  try{
    var r=await api('/speak',{ method:'POST', body:{ text:clean, lang:L.speechTag, device:S.audioDevice||'' } });
    if(r && r.ok===false) throw new Error(r.error||'朗读失败');
  }catch(e){
    toast('朗读失败：'+extractDetail(e), true);
    try{
      if('speechSynthesis' in window){ var u=new SpeechSynthesisUtterance(clean); u.lang=L.speechTag; window.speechSynthesis.speak(u); }
    }catch(_){}
  }finally{
    S.speaking=false; S.speakingIdx=-1;
    var el=document.querySelector('.sent.speaking'); if(el) el.classList.remove('speaking');
  }
}
function toggleSentence(i){
  if(!S.article) return;
  var fs=flatSentences(S.article);
  var sent=fs[i]; if(!sent) return;
  var at=S.sel.indexOf(i);
  if(at>=0){
    S.sel.splice(at,1);
    if(S.activeSent===i){ S.activeSent=-1; S.explainFor=-1; S.explain=null; S.explainBusy=false; S.explainErr=''; S.exSeq++; }
  }else{
    S.sel.push(i);
    S.activeSent=i;
    loadExplain(i);
  }
  S._scrollSent=true;
  render();
  if(at<0) playReading([i]);
}
function openSentence(i){
  if(!S.article) return;
  var fs=flatSentences(S.article), sent=fs[i]; if(!sent) return;
  S.activeSent=i;
  if(window.closeWordPop) closeWordPop();
  loadExplain(i);
  S._scrollSent=true;
  render();
  playReading([i]);
}
function speakSelected(){
  if(!S.article || !S.sel.length) return;
  var sorted=S.sel.slice().sort(function(a,b){return a-b;});
  playReading(sorted);
}
function speakArticle(){
  if(!S.article) return;
  var fs=flatSentences(S.article);
  var all=[];
  for(var i=0;i<fs.length;i++) if(fs[i] && fs[i].en) all.push(i);
  if(!all.length) return;
  playReading(all);
}
async function startVoiceInput(){
  if(S.recording || S.sending || !S.conv) return;
  if(window.DSVoice && DSVoice.state()!=='idle') DSVoice.stop();
  S.recording=true; S.recPartial=''; S.recErr=''; S.recPoll++; S.spkEvidence=null;
  render();
  var dev='auto';
  try{ if(window.DSShared) dev=DSShared.get().inputDevice||'auto'; }catch(_){}
  try{
    var r=await api('/api/voice/listen/start',{ method:'POST', body:{ device:dev, auto_stop:true, lang:L.code, record:true } });
    if(r && r.error) throw new Error(r.error);
    pollVoiceListen(++S.recPoll);
  }catch(e){
    S.recording=false; S.recPartial=''; S.recErr=extractDetail(e); render();
  }
}
async function pollVoiceListen(token){
  if(!S.recording || token!==S.recPoll) return;
  try{
    var r=await api('/api/voice/listen/status');
    if(!S.recording || token!==S.recPoll) return;
    if(r && r.partial){
      S.recPartial=r.partial;
      var pel=document.querySelector('.recline .partial'); if(pel) pel.textContent=r.partial;
    }
    if(r && r.done){
      S.recording=false; S.recPartial='';
      if(r.error){ S.recErr=r.error; render(); return; }
      var text=String(r.text||'').trim();
      if(!text){ S.recErr=T.listenFail; render(); return; }
      var ev=(r.recording_id||r.words&&r.words.length)?{ recording_id:r.recording_id||'', duration:r.duration||0, words:r.words||[] } : null;
      render();
      sendChat(text, ev);
      return;
    }
  }catch(e){
    if(token!==S.recPoll) return;
    S.recording=false; S.recPartial=''; S.recErr=extractDetail(e); render(); return;
  }
  setTimeout(function(){ pollVoiceListen(token); }, 260);
}
async function stopVoiceInput(){
  if(!S.recording) return;
  var token=++S.recPoll;
  S.recording=false; S.recPartial=''; render();
  try{
    var r=await api('/api/voice/listen/stop',{ method:'POST' });
    if(r && r.error){ S.recErr=r.error; render(); return; }
    var text=String((r && r.text)||'').trim();
    if(!text){ S.recErr=T.listenFail; render(); return; }
    var ev=(r&&r.recording_id||r&&r.words&&r.words.length)?{ recording_id:(r&&r.recording_id)||'', duration:(r&&r.duration)||0, words:(r&&r.words)||[] } : null;
    sendChat(text, ev);
  }catch(e){ S.recErr=extractDetail(e); render(); }
}
function copySelected(){
  if(!S.article || !S.sel.length) return;
  var fs=flatSentences(S.article);
  var picked=S.sel.slice().sort(function(a,b){return a-b;}).map(function(i){return fs[i]?fs[i].en:'';}).filter(Boolean).join(' ');
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(picked).then(function(){ toast('已复制选中的句子'); }, function(){ toast('复制失败，请手动选择文字', true); });
  }else{ toast('当前环境不支持一键复制', true); }
}

/* ---------- 弹层 ---------- */
function cfgPresets(){ return (S.cfg&&Array.isArray(S.cfg.presets))?S.cfg.presets:[]; }
function cfgFindPreset(id){ var ps=cfgPresets(); for(var i=0;i<ps.length;i++){ if(ps[i].id===id) return ps[i]; } return null; }
function cfgFormFrom(r){
  r=r||{};
  return { provider:r.provider||'deepseek', base_url:r.base_url||'', model:r.model||'', api_key:'', temperature:(r.temperature==null?0.7:r.temperature), system_prompt:r.system_prompt||'' };
}
function cfgPayload(){
  var f=S.cfgForm||{};
  var temp=parseFloat(f.temperature); if(isNaN(temp)) temp=0.7; temp=Math.max(0,Math.min(2,temp));
  var out={ provider:f.provider||'custom', base_url:String(f.base_url||'').trim(), model:String(f.model||'').trim(), temperature:temp, system_prompt:String(f.system_prompt||'') };
  var k=String(f.api_key||'').trim();
  if(k) out.api_key=k;
  return out;
}
function renderAiConfigModal(root){
  var f=S.cfgForm||{provider:'deepseek',base_url:'',model:'',api_key:'',temperature:0.7,system_prompt:''};
  var data=S.cfg||{};
  var presets=cfgPresets();
  var cur=cfgFindPreset(f.provider);
  var channel=data.channel||(data.ready?'user':'none');
  var chLabel=channel==='user'?'用户自配 Key（OpenAI 兼容接口）':(channel==='test'?'测试通道（仅开发/测试环境可用）':'未接入');
  var h='<div class="modal" role="dialog" aria-modal="true" aria-label="AI 接入设置" data-modal-card="1">';
  h+='<div class="modal__head"><h3>AI 接入设置</h3><button class="iconbtn" data-act="cfg-close" type="button" aria-label="关闭">×</button></div>';
  h+='<div class="cfgstatus '+(data.ready?'ok':'bad')+'"><span class="dot"></span><div><b>当前通道：'+esc(chLabel)+'</b><small>'+(data.ready?('可用 · 模型 '+esc(data.model||'')):esc(data.error||S.statusErr||'尚未配置'))+'</small></div></div>';
  h+='<p class="hint">填写你自己的大模型 API Key 即可在发行版中使用全部 AI 功能。Key 只保存在本机 data/aichat.json；页面与接口只回显脱敏信息，完整 Key 不会回传，也不会写入日志或进入仓库。</p>';
  if(!data.release && channel==='test') h+='<p class="hint">当前是开发/测试环境，检测到可用的测试通道；发行版不会读取任何开发者凭据或环境变量，必须由你在这里自行配置。</p>';
  h+='<div class="field"><label class="label" for="cfgProvider">服务商</label><select class="input" id="cfgProvider">'+presets.map(function(p){ return '<option value="'+escAttr(p.id)+'"'+(p.id===f.provider?' selected':'')+'>'+esc(p.name)+'</option>'; }).join('')+'</select></div>';
  h+='<div class="field"><label class="label" for="cfgBaseUrl">Base URL（OpenAI 兼容接口）</label><input class="input" id="cfgBaseUrl" type="url" autocomplete="off" spellcheck="false" placeholder="例如 https://api.deepseek.com/v1" value="'+escAttr(f.base_url||'')+'"></div>';
  h+='<div class="field"><label class="label" for="cfgModel">模型</label><input class="input" id="cfgModel" list="cfgModelList" autocomplete="off" spellcheck="false" placeholder="例如 deepseek-chat" value="'+escAttr(f.model||'')+'"><datalist id="cfgModelList">'+(cur&&Array.isArray(cur.models)?cur.models:[]).map(function(m){ return '<option value="'+escAttr(m)+'"></option>'; }).join('')+'</datalist>';
  if(cur&&Array.isArray(cur.models)&&cur.models.length) h+='<span class="hint">推荐模型（点击填入，也可手填其他模型）：'+cur.models.map(function(m){ return '<button type="button" class="btnlink" data-act="cfg-model" data-model="'+escAttr(m)+'">'+esc(m)+'</button>'; }).join(' · ')+'</span>';
  h+='</div>';
  h+='<div class="field"><label class="label" for="cfgKey">API Key</label><div class="cfgkey"><input class="input" id="cfgKey" type="'+(S.cfgShowKey?'text':'password')+'" autocomplete="new-password" spellcheck="false" placeholder="'+(data.api_key_set?('已保存 '+(data.api_key_mask||'')+'，更换请输入新 Key，留空保持不变'):'请输入你自己的 API Key（必填）')+'" value="'+escAttr(f.api_key||'')+'"><button type="button" class="btn btn--sm btn--ghost" data-act="cfg-toggle-key">'+(S.cfgShowKey?'隐藏':'显示')+'</button></div>';
  h+='<span class="hint">'+(data.api_key_set?('已保存 Key：<b>'+esc(data.api_key_mask||'••••')+'</b>（脱敏显示）。'):'尚未保存 API Key。')+'更换 Key：输入新的 Key 后保存；清除 Key：点下方「清除 Key」。</span></div>';
  h+='<details class="cfgadv"><summary>高级选项（温度 / 系统提示词）</summary><div class="field"><label class="label" for="cfgTemp">温度 temperature（0–2，越高越发散）</label><input class="input" id="cfgTemp" type="number" min="0" max="2" step="0.1" value="'+escAttr(String(f.temperature==null?0.7:f.temperature))+'"></div><div class="field"><label class="label" for="cfgSys">系统提示词（可选，留空使用默认）</label><textarea class="input" id="cfgSys" rows="2">'+esc(f.system_prompt||'')+'</textarea></div></details>';
  if(S.cfgTest){
    var t=S.cfgTest;
    h+='<div class="cfgtresult '+(t.ok?'ok':'bad')+'" role="status"><b>'+(t.ok?'✓ 连接成功':'✗ 连接失败')+'</b><span>'+esc(t.message||'')+'</span>'+(t.ok&&t.latency_ms?'<small>耗时 '+Number(t.latency_ms)+' ms · 模型 '+esc(t.model||'')+'</small>':'')+'</div>';
  }
  if(S.cfgError) h+='<div class="cfgtresult bad" role="alert"><b>操作未成功</b><span>'+esc(S.cfgError)+'</span></div>';
  h+='<div class="modal__acts cfgacts"><button class="btn btn--ghost" data-act="cfg-clear" type="button"'+(S.cfgBusy?' disabled':'')+'>清除 Key</button><span class="cfgspacer"></span><button class="btn" data-act="cfg-test" type="button"'+(S.cfgBusy||S.cfgTesting?' disabled':'')+'>'+(S.cfgTesting?'<span class="spinner"></span> 测试中…':'测试连接')+'</button><button class="btn btn--gold" data-act="cfg-save" type="button"'+(S.cfgBusy?' disabled':'')+'>'+(S.cfgBusy?'处理中…':'保存到本机')+'</button></div>';
  h+='<p class="hint">保存后立即对本语种 AI 助手的全部功能生效（对话、情景对话、对话工坊、阅读生成与句式讲解等）；其他语种使用同一份本机配置。测试连接只探测当前表单，不会自动保存。未配置或调用失败时，阅读、查词、复习、拼写等非 AI 功能仍然可用。</p>';
  h+='</div>';
  root.innerHTML=h;
}
function renderModal(){
  var root=$('#modalRoot'); if(!root) return;
  if(S.modal==='ai-config'){ root.hidden=false; renderAiConfigModal(root); return; }
  root.innerHTML=''; root.hidden=true;
}
async function cfgFetch(applyForm){
  try{
    var r=await api('/api/aichat/config');
    S.cfg=r; if(applyForm) S.cfgForm=cfgFormFrom(r);
    return r;
  }catch(e){ S.cfgError='读取配置失败：'+extractDetail(e); return null; }
}
function openAiConfig(){
  S.modal='ai-config'; S.cfgTest=null; S.cfgError=''; S.cfgSaved=false; S.cfgBusy=true; S.cfgForm=null; S.cfgShowKey=false;
  render();
  (async function(){
    await cfgFetch(true);
    S.cfgBusy=false;
    if(S.modal==='ai-config') renderModal();
  })();
}
function cfgApplyPreset(id){
  var p=cfgFindPreset(id);
  if(!S.cfgForm || !p) return;
  S.cfgForm.provider=p.id;
  if(p.base_url){ S.cfgForm.base_url=p.base_url; }
  if(Array.isArray(p.models)&&p.models.length){ S.cfgForm.model=p.models[0]; }
}
async function cfgSave(){
  if(S.cfgBusy) return;
  var f=S.cfgForm||{};
  var hasSaved=!!(S.cfg && S.cfg.api_key_set);
  var newKey=String(f.api_key||'').trim();
  if(!String(f.base_url||'').trim() || !String(f.model||'').trim()){ S.cfgError='Base URL 和模型名称还没填完整，请补全后再保存。'; renderModal(); return; }
  if(!hasSaved && !newKey){ S.cfgError='还没有填写 API Key。请输入你自己的 API Key（仅保存在本机）后再保存。'; renderModal(); return; }
  S.cfgBusy=true; S.cfgError=''; S.cfgSaved=false; renderModal();
  try{
    var r=await api('/api/aichat/config',{ method:'PUT', body:cfgPayload() });
    S.cfg=r; S.cfgForm=cfgFormFrom(r); S.cfgSaved=true; S.cfgTest=null; S.cfgShowKey=false;
    await checkStatus();
    toast('已保存到本机（仅保存在本机 data/aichat.json）');
  }catch(e){ S.cfgError=extractDetail(e); }
  S.cfgBusy=false; if(S.modal==='ai-config') renderModal();
}
async function cfgTest(){
  if(S.cfgBusy||S.cfgTesting) return;
  var f=S.cfgForm||{};
  var hasSaved=!!(S.cfg && S.cfg.api_key_set);
  var typed=String(f.api_key||'').trim();
  if(!typed && !hasSaved){ S.cfgTest={ok:false,code:'no_key',message:'还没有填写 API Key。请填写你自己的 API Key（仅保存在本机），再点「测试连接」。'}; renderModal(); return; }
  if(!String(f.base_url||'').trim() || !String(f.model||'').trim()){ S.cfgTest={ok:false,code:'config',message:'请先把 Base URL 和模型名称填写完整，再测试连接。'}; renderModal(); return; }
  S.cfgTesting=true; S.cfgError=''; S.cfgTest=null; renderModal();
  try{
    var r=await api('/api/aichat/config/test',{ method:'POST', body:cfgPayload() });
    S.cfgTest=r;
    if(r&&r.ok) toast('连接成功，可以开始使用 AI 了');
  }catch(e){ S.cfgTest={ok:false,code:'request_failed',message:extractDetail(e)}; }
  S.cfgTesting=false; if(S.modal==='ai-config') renderModal();
}
async function cfgClear(){
  if(S.cfgBusy) return;
  if(S.cfg && S.cfg.api_key_set){
    S.cfgBusy=true; S.cfgError=''; renderModal();
    try{
      var p=cfgPayload(); p.clear_key=true;
      var r=await api('/api/aichat/config',{ method:'PUT', body:p });
      S.cfg=r; if(S.cfgForm) S.cfgForm.api_key=''; S.cfgTest=null; S.cfgShowKey=false;
      await checkStatus();
      toast('已清除保存在本机的 API Key');
    }catch(e){ S.cfgError=extractDetail(e); }
    S.cfgBusy=false;
  }else if(S.cfgForm){
    S.cfgForm.api_key=''; S.cfgTest=null; toast('已清空输入框，尚未保存过 API Key');
  }
  if(S.modal==='ai-config') renderModal();
}
function openSettings(){
  if(window.DSShared) DSShared.open();
}
/* 全局设置里的「AI 接入配置」入口直接打开本页已有的配置弹窗；仅 AI 页面注册。 */
window.DSAIConfig={open:openAiConfig};
function saveSettings(){
  saveUI();
}

/* ---------- 事件 ---------- */
function go(view){
  if(view==='chat'||view==='read'){
    S.view=view; S.configNeed=false; if(window.innerWidth<=720) S.sideCollapsed=true; saveUI(); render();
    if(view==='read'){ if(!S.rdCatalog) loadReadingCatalog().then(function(){ if(S.view==='read') render(); }); loadReadingHistory(true).then(function(){ if(S.view==='read') render(); }); }
  }
}
async function handleAct(el, e){
  var act=el.dataset.act;
  if(act==='lookup-word'){ await openWordPop(el.dataset.w||'', el); return; }
  if(act==='wordpop-close'){ closeWordPop(); return; }
  if(act==='menu-toggle' || act==='side-close'){ S.sideCollapsed=!S.sideCollapsed; saveUI(); renderChrome(); return; }
  if(act==='chat-tab'){ S.chatTab=el.dataset.tab==='workshop'?'workshop':'chat'; S.configNeed=false; saveUI(); render(); return; }
  if(act==='chat-mode'){ S.chatMode=el.dataset.mode==='roleplay'?'roleplay':'free'; saveUI(); render(); return; }
  if(act==='new-conv'){ await createConversation(); return; }
  if(act==='open-conv'){ await openConversation(el.dataset.id); return; }
  if(act==='del-conv'){ await deleteConversation(el.dataset.id); return; }
  if(act==='send-chat'){ await sendChat(); return; }
  if(act==='finish-speaking'){ await finishSpeaking(); return; }
  if(act==='speak-hint'){ await requestSpeakingHint(); return; }
  if(act==='use-hint'){
    if(S.spkHint && S.spkHint.suggestion){
      S.chatInput=S.spkHint.suggestion; S.spkHint=null; S.spkHintErr=''; S._focusChat=true; render();
      toast('已填入输入框，可以改成你自己的说法再发送');
    }
    return;
  }
  if(act==='dismiss-hint'){ S.spkHint=null; S.spkHintErr=''; render(); return; }
  if(act==='gen-dialogue'){ await generateDialogue(); return; }
  if(act==='clear-dialogue'){ S.dlgScript=''; S.dlgMeta=null; S.dlgEval=null; render(); return; }
  if(act==='eval-dialogue'){ await evaluateDialogue(); return; }
  if(act==='dlg-role'){ S.dlgMyRole=(['A','B','C','D'].indexOf(el.dataset.role)>=0)?el.dataset.role:'B'; saveUI(); render(); return; }
  if(act==='script-practice'){ await startScriptPractice(); return; }
  if(act==='gen-reading'){ await generateReading(); return; }
  if(act==='rd-settings'){ S.rdSettings=!S.rdSettings; render(); return; }
  if(act==='rd-cancel-settings'){ if(S.article){ S.rdSettings=false; render(); } return; }
  if(act==='rd-new'){ S.rdSettings=true; S.configNeed=false; render(); var ti=$('#rdTopic'); if(ti) ti.focus(); return; }
  if(act==='rd-topic'){ S.rdTopic=el.dataset.topic||''; saveUI(); render(); var si=$('#rdLevel'); if(si) si.focus(); return; }
  if(act==='rd-length'){ var lk=el.dataset.key||'long'; S.rdLength=lk; saveUI(); render(); return; }
  if(act==='rd-web'){ S.rdWeb=(el.dataset.val==='1'); saveUI(); render(); return; }
  if(act==='rd-open'){ await openReading(el.dataset.id); return; }
  if(act==='rd-delete'){
    var did=String(el.dataset.id||'');
    if(!did) return;
    if(String(S.rdDelId)!==did){
      S.rdDelId=did; render();
      clearTimeout(deleteReading._timer);
      deleteReading._timer=setTimeout(function(){ if(String(S.rdDelId)===did){ S.rdDelId=''; if(S.view==='read') render(); } },4000);
      return;
    }
    clearTimeout(deleteReading._timer);
    await deleteReading(did); return;
  }
  if(act==='rd-section'){ goReadSection(Number(el.dataset.index)); return; }
  if(act==='rd-step'){ e.preventDefault(); goReadSection(S.rdSection+Number(el.dataset.step||0)); return; }
  if(act==='speak-section'){ speakCurrentSection(); return; }
  if(act==='read-mode'){ var m=el.dataset.mode; S.readMode=(m==='en'||m==='zh')?m:'bi'; S.showZh=S.readMode!=='en'; saveUI(); render(); return; }
  if(act==='rd-font'){ S.rdFontPanel=!S.rdFontPanel; render(); return; }
  if(act==='rd-fs'){ var fsv=Math.round(Number(el.dataset.v)); S.rdFs=(fsv>=1&&fsv<=4)?fsv:2; saveUI(); render(); return; }
  if(act==='rd-lh'){ var lhv=Math.round(Number(el.dataset.v)); S.rdLh=(lhv>=1&&lhv<=3)?lhv:2; saveUI(); render(); return; }
  if(act==='toggle-zh'){ S.readMode=(S.readMode==='en')?'bi':'en'; S.showZh=S.readMode!=='en'; saveUI(); render(); return; }
  if(act==='speak-article'){ speakArticle(); return; }
  if(act==='voice-pause'){
    if(window.DSVoice){ if(DSVoice.state()==='paused') DSVoice.resume(); else DSVoice.pause(); updateVoiceButtons(); }
    return;
  }
  if(act==='voice-stop'){ if(window.DSVoice) DSVoice.stop(); setSpeakingSentence(-1); return; }
  if(act==='sent'){ toggleSentence(Number(el.dataset.i)); return; }
  if(act==='parse-sentence'){ openSentence(Number(el.dataset.i)); return; }
  if(act==='speak-sentence'){ e.stopPropagation(); var fs=flatSentences(S.article); var s=fs[Number(el.dataset.i)]; if(s) speakText(s.en, Number(el.dataset.i)); return; }
  if(act==='speak-selected'){ speakSelected(); return; }
  if(act==='copy-selected'){ copySelected(); return; }
  if(act==='clear-selected'){ S.sel=[]; S.activeSent=-1; S.explainFor=-1; S.explain=null; S.explainBusy=false; S.explainErr=''; S.explainHover=''; S.pinnedPoint=''; S.exSeq++; if(window.closeWordPop) closeWordPop(); render(); return; }
  if(act==='explain-current'){ if(S.activeSent>=0){ loadExplain(S.activeSent); S._scrollSent=true; render(); } return; }
  if(act==='speak-ai-msg'){ speakConvMessage(el.dataset.text||'', S.conv); return; }
  if(act==='speak-ai-line'){ speakAiReply(el.dataset.text||'', el.dataset.role||'A'); return; }
  if(act==='speak-text'){ speakText(el.dataset.text||'', undefined, el.dataset.role||'narrator'); return; }
  if(act==='start-listen'){ await startVoiceInput(); return; }
  if(act==='stop-listen'){ await stopVoiceInput(); return; }
  if(act==='clear-rec-err'){ S.recErr=''; render(); return; }
  if(act==='explain-close'){ S.explainFor=-1; S.activeSent=-1; S.explainBusy=false; S.explainErr=''; S.explain=null; S.explainHover=''; S.pinnedPoint=''; S.exSeq++; render(); return; }
  if(act==='explain-retry'){ if(S.explainFor>=0){ loadExplain(S.explainFor,true); render(); } return; }
  if(act==='explain-collapse'){ S.explainCollapsed=!S.explainCollapsed; render(); return; }
  if(act==='explain-point'){ toggleExplainPin(el.dataset.pid||''); return; }
  if(act==='open-settings'){ if(window.DSShared){ DSShared.open(); } else { toast('设置模块未加载', true); } return; }
  if(act==='open-ai-config'){ openAiConfig(); return; }
  if(act==='cfg-close'){ S.modal=null; renderModal(); return; }
  if(act==='cfg-save'){ await cfgSave(); return; }
  if(act==='cfg-test'){ await cfgTest(); return; }
  if(act==='cfg-clear'){ await cfgClear(); return; }
  if(act==='cfg-toggle-key'){ S.cfgShowKey=!S.cfgShowKey; renderModal(); return; }
  if(act==='cfg-model'){ if(S.cfgForm){ S.cfgForm.model=el.dataset.model||''; } renderModal(); return; }
  if(act==='retry-status'){ toast('正在重新检查模型连接…'); S.statusErr=''; checkStatus(); return; }
}

function bind(){
  document.addEventListener('click', function(e){
    var t=e.target;
    if(!t || !t.closest) return;
    var modalRoot=$('#modalRoot');
    if(!modalRoot.hidden && t===modalRoot){ S.modal=null; render(); return; }
    var navEl=t.closest('[data-nav]');
    if(navEl){ go(navEl.dataset.nav); return; }
    var actEl=t.closest('[data-act]');
    if(actEl){
      handleAct(actEl, e);
      if(actEl.dataset.act!=='lookup-word' && !actEl.closest('#aiWordPop')) closeWordPop();
      return;
    }
    var pop=document.getElementById('aiWordPop');
    if(pop && !pop.contains(t)) closeWordPop();
  });
  document.addEventListener('input', function(e){
    var t=e.target; if(!t||!t.id) return;
    if(t.id==='chatInput') S.chatInput=t.value;
    else if(t.id==='dlgText'){
      S.dlgScript=t.value;
      var eb=document.querySelector('[data-act="eval-dialogue"]');
      if(eb) eb.disabled = S.dlgBusy || !S.dlgScript.trim();
      var sb=document.querySelector('[data-act="script-practice"]');
      if(sb) sb.disabled = S.dlgBusy || !S.dlgScript.trim();
      var cnt=document.querySelector('.dlgmain .panel__title .cnt');
      if(cnt){ var ln=S.dlgScript.split('\n').filter(function(x){return x.trim();}).length; cnt.textContent = ln? ln+' 行' : '空'; }
    }
    else if(t.id==='chatTopic'){ S.chatTopic=t.value; }
    else if(t.id==='chatScene'){ S.chatScene=t.value; }
    else if(t.id==='dlgTopic'){ S.dlgTopic=t.value; }
    else if(t.id==='rdTopic'){ S.rdTopic=t.value; }
    else if(t.id==='rdWords'){ S.rdWords=t.value; }
    else if(S.cfgForm && t.id==='cfgBaseUrl'){ S.cfgForm.base_url=t.value; }
    else if(S.cfgForm && t.id==='cfgModel'){ S.cfgForm.model=t.value; }
    else if(S.cfgForm && t.id==='cfgKey'){ S.cfgForm.api_key=t.value; }
    else if(S.cfgForm && t.id==='cfgTemp'){ S.cfgForm.temperature=t.value; }
    else if(S.cfgForm && t.id==='cfgSys'){ S.cfgForm.system_prompt=t.value; }
  });
  document.addEventListener('change', function(e){
    var t=e.target; if(!t||!t.id) return;
    if(t.id==='chatLevel'){ S.chatLevel=t.value; applyCourseLevels(); saveUI(); }
    else if(t.id==='chatWordSource'){ S.chatWordSource=t.value; saveUI(); }
    else if(t.id==='chatCast'){ S.chatCast=Math.max(2,Math.min(4,parseInt(t.value,10)||2)); saveUI(); render(); }
    else if(t.id==='dlgLevel'){ S.dlgLevel=t.value; applyCourseLevels(); saveUI(); }
    else if(t.id==='dlgWordSource'){ S.dlgWordSource=t.value; saveUI(); }
    else if(t.id==='dlgTurns'){ S.dlgTurns=Number(t.value)||8; saveUI(); }
    else if(t.id==='dlgSpeakers'){ S.dlgSpeakers=Math.max(2,Math.min(4,parseInt(t.value,10)||2)); var sp=['A','B','C','D'].slice(0,S.dlgSpeakers); if(sp.indexOf(S.dlgMyRole)<0) S.dlgMyRole='B'; saveUI(); render(); }
    else if(t.id==='rdLevel'){ S.rdLevel=t.value; applyCourseLevels(); saveUI(); }
    else if(t.id==='rdWordSource'){ S.rdWordSource=t.value; saveUI(); }
    else if(t.id==='rdGenre'){ S.rdGenre=t.value; saveUI(); }
    else if(t.id==='rdLength'){ S.rdLength=t.value; saveUI(); }
    else if(t.id==='autoSpeak'){ S.autoSpeak=!!t.checked; saveUI(); }
    else if(t.id==='setAudioDevice'){ /* 点保存才写入 */ }
    else if(t.id==='cfgProvider'){ cfgApplyPreset(t.value); renderModal(); }
  });
  document.addEventListener('dblclick', function(e){
    var t=e.target;
    if(!t || !t.closest || S.view!=='read') return;
    if(t.closest('.sentparse')) return;
    var s=t.closest('.sent');
    if(!s || s.dataset.i===undefined) return;
    e.preventDefault();
    openSentence(Number(s.dataset.i));
  });
  document.addEventListener('keydown', function(e){
    var t=e.target;
    if(t && t.id==='chatInput' && e.key==='Enter' && !e.shiftKey){ e.preventDefault(); sendChat(); return; }
    if(t && t.id==='dlgText' && e.key==='Enter' && (e.ctrlKey||e.metaKey)){ e.preventDefault(); evaluateDialogue(); return; }
    if(t && (t.classList && t.classList.contains('sent')) && (e.key==='Enter'||e.key===' ')){ e.preventDefault(); toggleSentence(Number(t.dataset.i)); return; }
    if(e.key==='Enter'||e.key===' '){
      var exp=t && t.closest && t.closest('.expoint');
      if(exp){ e.preventDefault(); toggleExplainPin(exp.dataset.pid||''); return; }
    }
    if(e.key==='Escape'){
      if(document.getElementById('aiWordPop')){ closeWordPop(); return; }
      if(S.modal){ S.modal=null; render(); return; }
      if(S.view==='read' && S.explainFor>=0){ S.explainFor=-1; S.activeSent=-1; S.explainBusy=false; S.explainErr=''; S.explain=null; S.explainHover=''; S.pinnedPoint=''; S.exSeq++; render(); return; }
    }
  });
  document.addEventListener('pointerover', function(e){
    var pt=e.target && e.target.closest && e.target.closest('.expoint');
    if(pt) hoverExplainPoint(pt.dataset.pid||'');
    else if(S.explainHover) hoverExplainPoint('');
    setHoverSentence(hoverSentenceIndex(e.target));
  });
  document.addEventListener('pointerout', function(e){
    var pt=e.target && e.target.closest && e.target.closest('.expoint');
    if(pt){
      var to=e.relatedTarget;
      if(!(to && pt.contains(to))) hoverExplainPoint('');
    }
    var cur=hoverSentenceIndex(e.target), to2=e.relatedTarget, nxt=hoverSentenceIndex(to2);
    if(cur>=0 && nxt!==cur) setHoverSentence(-1);
  });
  document.addEventListener('focusin', function(e){
    var pt=e.target && e.target.closest && e.target.closest('.expoint');
    if(pt) hoverExplainPoint(pt.dataset.pid||'');
  });
  document.addEventListener('focusout', function(e){
    var pt=e.target && e.target.closest && e.target.closest('.expoint');
    if(pt) hoverExplainPoint('');
  });
}

function onCourseChange(ev){
  var d=(ev&&ev.detail)||{};
  if(d.lang && L.code && d.lang!==L.code) return;
  var C=window.DSLearningCourse;
  if(!C) return;
  if(d.courseId && !C.get(L.code)) return;
  if(d.courseId) C.set(L.code,d.courseId,{silent:true,active:false});
  var before=(S.conv&&S.conv.id)||'';
  var p=applyCourseLevels();
  if(!p) return;
  /* Drop results that were generated for another course. The history list is
     kept, but no old conversation/article is presented as current-course
     output and the next request always carries the new course_id. */
  S.convId=''; S.conv=null; S.pendingMsg='';
  S.article=null; S.explain=null; S.explainFor=-1; S.explainErr=''; S.explainBusy=false; S.explainCache={}; S.sel=[];
  S.rdSettings=true; S.rdSection=0; S.rdBusy=false; S.rdDelId=''; S.spkReport=null; S.spkReportErr=''; ++S.rdLoadSeq;
  S.dlgScript=''; S.dlgMeta=null; S.dlgLines=[]; S.dlgEval=null; S.dlgBusy=false;
  try{ localStorage.removeItem(LS_ART); localStorage.removeItem(LS_EXPLAIN); }catch(_){}
  saveUI();
  render();
  try{ toast('已切换到「'+p.course.name+'」：AI 级别锁定 '+p.level+'，将按该课程要求生成与评分'); }catch(_){}
}
async function boot(){
  if(L && L.unsupported){ S.loading=false; render(); return; }
  try{
    var q=new URLSearchParams(location.search).get('course');
    if(q && window.DSLearningCourse){
      var initial=window.DSLearningCourse.resolve(L.code,'ai',q);
      if(initial) window.DSLearningCourse.set(L.code,initial.id,{silent:true,active:false});
    }
  }catch(_){}
  loadUI();
  if(window.innerWidth<=720) S.sideCollapsed=true;
  try{ var qv=new URLSearchParams(location.search).get('view'); if(qv==='read'||qv==='chat') S.view=qv; }catch(_){}
  if(window.DSShared){
    try{ S.theme=DSShared.get().theme; S.audioDevice=DSShared.legacyDeviceValue(); }catch(_){}
  }
  applyTheme();
  bind();
  renderChrome();
  var tb=$('#themeBtn'); if(tb) tb.addEventListener('click', function(){ toggleTheme(); renderChrome(); });
  var mb=$('#menuBtn'); if(mb) mb.addEventListener('click', function(){ S.sideCollapsed=!S.sideCollapsed; saveUI(); renderChrome(); });
  var sc=$('#sideClose'); if(sc) sc.addEventListener('click', function(){ S.sideCollapsed=true; saveUI(); renderChrome(); });
  var st=await Promise.allSettled([checkStatus(), refreshConvList(), loadReadingCatalog(), loadReadingHistory(true)]);
  if(!S.convId && S.convList.length) S.convId=S.convList[0].id;
  if(S.convId){
    var bootSeq=(S.convSeq||0), bootId=S.convId;
    try{
      var restored=await api('/conversations/'+encodeURIComponent(bootId));
      if((S.convSeq||0)===bootSeq && S.convId===bootId){ S.conv=restored; S._threadBottom=true; }
    }
    catch(_){ if((S.convSeq||0)===bootSeq && S.convId===bootId){ S.convId=''; S.conv=null; } }
  }
  S.loading=false;
  saveUI();
  render();
  S._threadBottom=false;
  if(S.view==='chat' && S.chatTab==='chat' && S.conv) S._threadBottom=true;
  afterRender();
}

function onVoiceState(ev){
  var d=(ev&&ev.detail)||{};
  if(d.state==='loading' || d.state==='idle' || d.state==='paused'){
    if(d.state==='idle' || d.state==='loading'){
      var part=d.part;
      if(!part || part.sent===undefined || part.sent===null){
        var els=document.querySelectorAll('.sent.speaking');
        for(var k=0;k<els.length;k++) els[k].classList.remove('speaking');
        S.speaking=false; S.speakingIdx=-1;
      }
    }
  }else if(d.state==='playing'){
    var p=d.part;
    if(p && p.sent!==undefined && p.sent!==null) setSpeakingSentence(Number(p.sent), false);
  }
  updateVoiceButtons();
}
function setHoverSentence(i){
  if(S.hoverSent===i) return;
  S.hoverSent=i;
  var els=document.querySelectorAll('.sent');
  for(var k=0;k<els.length;k++){
    var el=els[k];
    if(i>=0 && Number(el.dataset.i)===i) el.classList.add('sent--hover');
    else el.classList.remove('sent--hover');
  }
}
function hoverSentenceIndex(target){
  if(!target || !target.closest) return -1;
  var sp=target.closest('.sentparse');
  if(sp && sp.dataset.hoverSent!==undefined) return Number(sp.dataset.hoverSent);
  var s=target.closest('.sent');
  if(s && s.dataset.i!==undefined && !s.closest('.expoint')) return Number(s.dataset.i);
  return -1;
}
window.addEventListener('ds-voice-state', onVoiceState);
window.addEventListener('ds-shared-change', function(ev){
  if(!window.DSShared) return;
  var sh=DSShared.get();
  if(sh.theme!==S.theme){ S.theme=sh.theme; applyTheme(); }
  S.audioDevice=DSShared.legacyDeviceValue();
});
function notifyShellReady(error){
  try{
    if(window.parent && window.parent!==window){
      var view='ai';
      try{ if(L.code==='en' && new URLSearchParams(location.search).get('view')==='read') view='reading'; }catch(_){}
      window.parent.postMessage({type:'ds-page-ready',lang:L.code||'en',module:view,error:error?String(error.message||error):null},location.origin);
    }
  }catch(_){}
}
if(window.DSAIStudio && window.DSAIStudio.active){
  window.DSAIConfig={open:function(){try{window.DSAIStudio.openConfig();}catch(_){}}};
}else{
  /* Legacy UI only. The studio handles ds-course-change itself; letting this
     old renderer listen in studio mode replaces the studio with its stale
     "正在加载…" screen on every course switch. */
  window.addEventListener('ds-course-change',onCourseChange);
  boot().then(function(){setTimeout(notifyShellReady,0);},function(err){
    console.error('AI page boot failed',err);
    notifyShellReady(err);
  });
}
})();
