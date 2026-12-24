
(function(){
  'use strict';
  /* Shared framework + active language pack. This page controller only renders
     the English word-study page; reusable state/rules live in DSFramework. */
  const FW = window.DSFramework;
  if(!FW) throw new Error('DSFramework core is not loaded');
  // The entry shell selects its language pack with <html data-lang="…">.
  // Default to English for the legacy word-module.html entry.
  const LANG = FW.languages.get(document.documentElement.dataset.lang || 'en');
  const U = FW.util;
  // Shared runtime services. Language differences come from adapter data and
  // theme resources; no controller branch is keyed on a language code.
  const RT = FW.runtime;
  const JUDGE = RT.createInputJudge(LANG);
  const EXPERIENCE = RT.createExperience(LANG);
  const TXT = Object.assign({
    posMissing: '词性待补', posShort: '待补',
    missingExt: '该词暂无例句 / 短语 / 近义词。',
    missingEx: '例句：未收录（待补）',
    missingPh: '短语：未收录（待补）',
    missingSyn: '近义词：未收录（待补）',
    missingMeaning: '释义未收录（待补）',
    spellingInputAria: '拼写输入框，请用真实键盘与系统输入法输入',
    composingHint: '输入法合成中…确认转换后自动判定，合成期间不会判错',
    spellInputHint: '请用真实键盘与系统输入法输入，确认转换后自动判定',
    audioUnavailable: '发音服务暂不可用，请稍后再试',
    audioUnsupported: '当前浏览器不支持语音播放',
    audioBrowserTts: '浏览器语音（系统语音可用时）',
    bookNote: '词书与词条来自本地离线词库；学习进度保存在本机。',
    grammarFocusTitle: '语法焦点',
    phoneticNote: '每个词都有音标 + 点读；英 / 美两套音标与发音，可在词条右上切换。',
    spellingNoPhonHint: '按读音节奏输入，无需输入空格或罗马字',
    correct: '拼写正确', wrong: '拼写有误',
    source: '来源', translationMissing: '翻译：未收录（待补）',
    translateBadge: '英 → 中', spellBadge: '中 → 英',
    translatePrompt: '英 → 中 · 选中后立即显示对错与答案',
    spellPrompt: '中 → 英 · 逐字母拼写，错了就退格',
    spellPromptLong: '听音 + 看中文，用真实键盘或系统输入法写出英文',
    translateDesc: '看英文单词，从 4 个中文释义里选出正确的一个；选中后立即显示对错与答案。',
    spellDesc: '看中文释义（可听发音），逐字母写出英文单词；拼错就退格重来。',
    translateShort: '英 → 中，4 选 1，选中即显示答案。',
    spellShort: '中 → 英，逐字母拼写。',
    spellingTarget: '英文',
    wrongHint: '红色下划线处有误，请按 Backspace 修改',
    spellTooLongHint: '多出了字符：请按 Backspace 删掉右侧红色标出的多余部分',
    searchPlaceholder: '搜索英文、音标或中文…',
    bookLibraryNote: '词书与词条来自本地离线词库（CET-4/6、考研、IELTS、中考词汇）；学习进度保存在本机。',
    wordCardPhonNote: '每个词都有音标 + 点读；英 / 美两套音标与发音，可在词条右上切换「英美 / 仅英 / 仅美」。',
    wordCardPhonTitle: '每个词都有音标 + 点读',
    spellWrong: '红色下划线处有误，请按 Backspace 修改'
  }, LANG.labels || {});
  /* ============================================================
     后端落点（Mock 结构，1:1 可替换）
     GET  /api/wordbooks                       -> BOOKS
     GET  /api/wordbooks/{id}/words            -> WORDS[id]
     GET  /api/wordbooks/{id}/state            -> books[id]（startIndex/perDay/reviewTotal/learned/learnedAt/wrong/fsrs）
     PATCH /api/wordbooks/{id}/state           -> 更新 books[id]
     GET  /api/wordbooks/{id}/daily            -> books[id].daily（words/viewed/transOk/spellOk/phase/reviewWords）
     POST /api/sessions                        -> session（kind/mode/words/i/answers/opts）
     PATCH /api/sessions/{id}                  -> 进度/答案/结算
     ============================================================ */
  const STORE_KEY = (LANG.runtime && LANG.runtime.storageKey) || 'ds-word-module-v6';
  let serverMode = false;
  let apiSaveTimer = 0;
  let wmToastTimer = 0;
  function toast(msg, isErr){
    let el = document.getElementById('wmToast');
    if(!el){ el = document.createElement('div'); el.id = 'wmToast'; el.className = 'wm-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.toggle('err', !!isErr);
    el.classList.add('on');
    clearTimeout(wmToastTimer);
    wmToastTimer = setTimeout(() => el.classList.remove('on'), 2600);
  }
  let BOOKS = [
    { id:'cet4',  name:'CET-4',        cat:'中国考试', desc:'大学英语四级词库',        total:2607 },
    { id:'cet6',  name:'CET-6',        cat:'中国考试', desc:'大学英语六级词库',        total:2345 },
    { id:'kaoyan',name:'考研',          cat:'中国考试', desc:'考研英语（一/二）大纲词',  total:3728 },
    { id:'ielts', name:'IELTS',        cat:'国际考试', desc:'雅思核心词汇',            total:3575 },
    { id:'pep7',  name:'人教版 七年级上', cat:'中学教材', desc:'初中教材同步词汇',        total:392  },
  ];
  let RAW = {
    cet4: [
      ['habit','/ˈhæbɪt/','习惯；习性','noun','A2'],
      ['gentle','/ˈdʒentl/','温和的；轻柔的','adj','A2'],
      ['economy','/ɪˈkɒnəmi/','经济；节约','noun','B1'],
      ['abandon','/əˈbændən/','放弃；抛弃','verb','B1'],
      ['acute','/əˈkjuːt/','敏锐的；急性的','adj','B2'],
      ['resilience','/rɪˈzɪliəns/','韧性；恢复力','noun','B2'],
      ['warrant','/ˈwɒrənt/','令状；正当理由；使有必要','noun','C1'],
      ['negotiate','/nɪˈɡəʊʃieɪt/','谈判；磋商','verb','B1'],
      ['fragile','/ˈfrædʒaɪl/','脆弱的；易碎的','adj','B1'],
      ['vivid','/ˈvɪvɪd/','生动的；鲜明的','adj','A2'],
      ['thorough','/ˈθʌrə/','彻底的；仔细的','adj','B1'],
      ['deliberate','/dɪˈlɪbərət/','故意的；深思熟虑的','adj','B2'],
      ['intricate','/ˈɪntrɪkət/','复杂的；精细的','adj','B1'],
      ['cancel','/ˈkænsl/','取消；废除','verb','A2'],
      ['absorb','/əbˈzɔːb/','吸收；使专心','verb','A2'],
      ['achieve','/əˈtʃiːv/','实现；达到','verb','A2'],
      ['apply','/əˈplaɪ/','申请；应用','verb','A2'],
      ['avoid','/əˈvɔɪd/','避免','verb','A2'],
      ['abstract','/ˈæbstrækt/','抽象的','adj','B1'],
      ['accompany','/əˈkʌmpəni/','陪伴；伴随','verb','B1'],
      ['accurate','/ˈækjərət/','准确的','adj','B1'],
      ['acquire','/əˈkwaɪə/','获得；习得','verb','B1'],
      ['adapt','/əˈdæpt/','适应；改编','verb','B1'],
      ['adequate','/ˈædɪkwət/','足够的','adj','B1'],
      ['adjust','/əˈdʒʌst/','调整','verb','B1'],
      ['annual','/ˈænjuəl/','每年的','adj','B1'],
      ['apparent','/əˈpærənt/','明显的','adj','B1'],
      ['appreciate','/əˈpriːʃieɪt/','欣赏；感激','verb','B1'],
      ['approach','/əˈprəʊtʃ/','方法；接近','noun','B1'],
      ['appropriate','/əˈprəʊpriət/','合适的','adj','B1'],
      ['assume','/əˈsjuːm/','假定；承担','verb','B1'],
      ['attitude','/ˈætɪtjuːd/','态度','noun','B1'],
      ['available','/əˈveɪləbl/','可获得的','adj','B1'],
      ['balance','/ˈbæləns/','平衡','noun','B1'],
      ['benefit','/ˈbenɪfɪt/','好处；益处','noun','B1'],
      ['brief','/briːf/','简短的','adj','B1'],
      ['capable','/ˈkeɪpəbl/','有能力的','adj','B1'],
      ['accumulate','/əˈkjuːmjəleɪt/','积累','verb','B2'],
      ['advocate','/ˈædvəkeɪt/','提倡；拥护','verb','B2'],
      ['anticipate','/ænˈtɪsɪpeɪt/','预料；期望','verb','B2'],
    ],
    cet6: [
      ['compulsory','/kəmˈpʌlsəri/','必修的；义务的','adj','B1'],
      ['deteriorate','/dɪˈtɪəriəreɪt/','恶化','verb','B2'],
      ['ambiguous','/æmˈbɪɡjuəs/','模棱两可的','adj','B2'],
      ['coherent','/kəʊˈhɪərənt/','连贯的','adj','B2'],
      ['profound','/prəˈfaʊnd/','深远的','adj','B2'],
      ['scrutinize','/ˈskruːtənaɪz/','仔细检查','verb','B2'],
    ],
    kaoyan: [
      ['discourse','/ˈdɪskɔːs/','论述；话语','noun','B2'],
      ['empirical','/ɪmˈpɪrɪkl/','经验主义的','adj','B2'],
      ['paradigm','/ˈpærədaɪm/','范式；范例','noun','B2'],
      ['ubiquitous','/juːˈbɪkwɪtəs/','无处不在的','adj','B2'],
      ['viable','/ˈvaɪəbl/','可行的','adj','B1'],
      ['reconcile','/ˈrekənsaɪl/','调和；和解','verb','B2'],
    ],
    ielts: [
      ['accommodation','/əˌkɒməˈdeɪʃn/','住宿','noun','B1'],
      ['itinerary','/aɪˈtɪnərəri/','行程','noun','B2'],
      ['cuisine','/kwɪˈziːn/','菜肴；烹饪','noun','B1'],
      ['metropolitan','/ˌmetrəˈpɒlɪtən/','大都市的','adj','B2'],
      ['sustainable','/səˈsteɪnəbl/','可持续的','adj','B1'],
      ['fluctuate','/ˈflʌktʃueɪt/','波动','verb','B2'],
    ],
    pep7: [
      ['library','/ˈlaɪbrəri/','图书馆','noun','A1'],
      ['museum','/mjuˈziːəm/','博物馆','noun','A2'],
      ['practice','/ˈpræktɪs/','练习；实践','noun','A1'],
      ['weekend','/ˈwiːkend/','周末','noun','A1'],
      ['different','/ˈdɪfrənt/','不同的','adj','A1'],
      ['delicious','/dɪˈlɪʃəs/','美味的','adj','A1'],
    ],
  };
  let EXTRAS = {
    warrant: {
      uk:'/ˈwɒrənt/', us:'/ˈwɔːrənt/',
      means:[['n.','（法院授予警方采取行动的）令状，授权令；（思考、决定或做某事的）正当理由，依据；（接受款项、服务等的）凭单，许可证'],['v.','使有必要，使正当；需要，值得；允诺，保证']],
      ex:[
        ['There is no warrant for such criticism.','这种批评毫无根据。'],
        ['They issued a warrant for her arrest.','当局发出了逮捕她的令状。'],
        ['The President signed the death warrant.','总统签署了死刑执行令。']
      ],
      ph:[['arrest warrant','逮捕证'],['search warrant','[法] 搜查证']],
      syn:[['n.','根据；证明；正当理由；委任状','authentication / certification / demonstration / foundation / proof'],['vt.','保证；担保；批准；辩解','assure / undertake / confirm']]
    },
    abandon: {
      ex:[['They had to abandon the plan because of the storm.','由于暴风雨，他们不得不放弃计划。'],['The crew abandoned the sinking ship.','船员们弃船逃生。']],
      ph:[['abandon hope','放弃希望']],
      syn:[['v.','放弃；抛弃','desert / forsake / give up']]
    },
    habit: {
      ex:[['Reading before bed is a good habit.','睡前阅读是个好习惯。']],
      ph:[['break a habit','改掉习惯']],
      syn:[['n.','习惯；习性','custom / practice / routine']]
    },
    economy: {
      ex:[['The local economy depends on tourism.','当地经济依赖旅游业。']],
      ph:[['market economy','市场经济']],
      syn:[['n.','经济；节约','finance / thrift']]
    }
  };
  if(LANG.content && Array.isArray(LANG.content.books) && LANG.content.books.length) BOOKS = LANG.content.books.slice();
  const POS_CN = LANG.pos.labels;
  const POS_COLOR = LANG.pos.colors;
  const LEVEL_ORDER = LANG.levels;

  function allWords(id){
    if(LANG.content && LANG.content.words && Array.isArray(LANG.content.words[id])) return LANG.content.words[id];
    return (RAW[id] || []).map(r => { const ex = EXTRAS[r[0]] || null; return { w:r[0], uk:(ex && ex.uk) || r[1], us:(ex && ex.us) || usPhon(r[1]), m:r[2], pos:r[3], lv:r[4], extra: ex }; });
  }
  function usPhon(p){ return LANG.phonetics.toUS ? LANG.phonetics.toUS(p) : p; }
  function wordOf(id, w){ return allWords(id).find(x => x.w === w) || (LANG.content && LANG.content.words ? null : { w, uk:'', us:'', m:'', pos:'noun', lv:'' }) || { w, uk:'', us:'', m:'', pos:'', lv:'' }; }
  function bookOf(id){ return BOOKS.find(b => b.id === id) || BOOKS[0]; }

  /* ---------- 工具 ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const SPK = '<svg class="ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';
  function esc(s){ return U.esc(s); }
  function pad2(n){ return U.pad2(n); }
  function dateKey(d){ return U.dateKey(d); }
  function today(){ return dateKey(new Date()); }
  function dayShift(k, n){ return U.dayShift(k, n); }
  function shuffle(a){ return U.shuffle(a); }
  function reduceMotion(){ return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  // 开包动效由全局设置统一控制（完整 / 轻量 / 关闭），所有语种共用。
  // DSShared 不可用时保留旧的本地布尔回退，但正常页面不再维护独立开关。
  function packAnimMode(){
    const sh = (window.DSShared && typeof window.DSShared.get === 'function') ? window.DSShared.get() : null;
    const v = sh ? sh.packAnim : store.ui.packAnim;
    if(v === 'off' || v === false) return 'off';
    if(v === 'light' || v === 'pack') return 'light';
    return 'full';
  }
  function fallbackSpeak(text, lang){
    try{
      if(!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const sh = (window.DSShared && typeof window.DSShared.get === 'function') ? window.DSShared.get() : null;
      const speed = Math.max(0.5, Math.min(1.6, Number(sh && sh.speed) || 1));
      u.lang = lang || LANG.speech.defaultTag; u.rate = speed;
      window.speechSynthesis.speak(u);
    }catch(e){}
  }
  function speak(text, lang, opts){
    text = String(text || ''); if(!text) return;
    lang = lang || LANG.speech.defaultTag;
    opts = opts || {};
    // 拼写题未揭晓时，迷你播放器不显示单词，避免暴露答案
    const hideText = !!opts.hideText || (store.view === 'practice' && store.session && store.session.mode === 'spell' && !store.session.revealed);
    if(window.DSVoice){
      window.DSVoice.speak(text, {
        lang, role: 'narrator', engine: 'local', hideText,
        onError: () => fallbackSpeak(text, lang)
      });
      return;
    }
    if(serverMode){
      fetch('/api/word-module/speak', { method:'POST', headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify({ text, lang, device: (window.DSShared ? window.DSShared.legacyDeviceValue() : (store.ui.audioOutput || '')) }) })
        .then(r => r.json()).then(d => { if(!d || !d.ok) fallbackSpeak(text, lang); })
        .catch(() => fallbackSpeak(text, lang));
      return;
    }
    fallbackSpeak(text, lang);
  }
  let autoVoiceKey = null;
  let autoVoiceHold = false;
  function stopSpeech(){
    try{
      if(window.DSVoice) window.DSVoice.stop();
      else if('speechSynthesis' in window) window.speechSynthesis.cancel();
    }catch(e){}
  }
  // 自动朗读的唯一判定入口：每次页面渲染后以及答题揭晓后调用。
  // key 描述“当前实际展示的词 + 场景 + 阶段”，同一展示被异步重绘多次只读一次；
  // 切到另一个词/揭晓答案/进入新场景时 key 变化，才会重新朗读。
  function autoVoiceSpec(){
    if(openingActive || autoVoiceHold || !store) return null;
    const tag = LANG.speech.defaultTag;
    if(store.view === 'detail'){
      const w = store.detailWord;
      if(!w) return null;
      return { key: 'detail|' + store.book + '|' + w, text: w, lang: tag };
    }
    if(store.view === 'today'){
      const p = curProg(), d = p && p.daily;
      // 只有真正展示逐词学习卡时才读；卡包页、巩固页、完成页不读。
      if(!d || !d.words || !d.words.length || !d.torn || !$('.study-main')) return null;
      const w = d.words[d.i];
      if(!w) return null;
      return { key: 'study|' + store.book + '|' + w, text: w, lang: tag };
    }
    if(store.view === 'practice'){
      const s = store.session;
      if(!s || s.done || !s.words || !s.words.length) return null;
      const w = curWord();
      if(!w) return null;
      const base = 'practice|' + store.book + '|' + s.i + '|' + w + '|';
      if(s.mode === 'study') return { key: base + 'study', text: w, lang: tag };
      if(s.mode === 'translate'){
        // 英→中：题面本来就是英文，进入即读；揭晓时再读一次强化记忆。
        return { key: base + (s.revealed ? 'translate-revealed' : 'translate-ask'), text: w, lang: tag };
      }
      if(s.mode === 'spell'){
        // 中→英拼写：进入每个词（含自动恢复的当前题）立即读一遍，不等打完字；
        // 同一题的重绘/输入不重复读，拼错时再读一次作纠错提示。
        // 答对/跳过后的状态只收口 key，不再延迟补读或在播报中途停声。
        if(s.revealed) return { key: base + 'spell-done', text: w, lang: tag, silent: true };
        if(s.spellError && !s.composing) return { key: base + 'spell-wrong|' + (s._spellMistakes || 0), text: w, lang: tag };
        return { key: base + 'spell-prompt', text: w, lang: tag };
      }
    }
    return null;
  }
  function syncAutoVoice(){
    const spec = autoVoiceSpec();
    if(!spec){
      // 离开自动朗读页面（例如进入练习结果页/词表/巩固页）时收掉可能仍在播的自动读音。
      if(autoVoiceKey){ autoVoiceKey = null; stopSpeech(); }
      return;
    }
    if(spec.key === autoVoiceKey) return;
    autoVoiceKey = spec.key;
    if(spec.silent) return;
    speak(spec.text, spec.lang);
  }
  function applyTheme(){
    const sh = window.DSShared ? window.DSShared.get() : null;
    if(sh) store.ui.theme = sh.theme === 'dark' ? 'dark' : 'light';
    const th = store.ui.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', th);
    const b = $('#themeBtn');
    if(b){
      b.innerHTML = th === 'dark'
        ? '<svg class="ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6"/></svg>'
        : '<svg class="ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.2A8.6 8.6 0 1 1 9.8 3.5a7 7 0 0 0 10.7 10.7Z"/></svg>';
      b.title = th === 'dark' ? '切换到浅色模式' : '切换到深色模式';
    }
    try{ localStorage.setItem('ds-word-theme', th); }catch(e){}
  }
  function toggleTheme(){
    const cur = (window.DSShared && window.DSShared.get) ? window.DSShared.get().theme : store.ui.theme;
    const next = cur === 'dark' ? 'light' : 'dark';
    store.ui.theme = next;
    if(window.DSShared && window.DSShared.save) window.DSShared.save({ theme: next });
    applyTheme(); save(); pushSettings();
  }

  /* ---------- 状态 ---------- */
  const WORD_ENGINE = FW.wordEngine.create({ words: allWords, today: () => today(), dayShift: (k, n) => dayShift(k, n) });
  function defaultProg(){
    const p = FW.wordEngine.defaultProg(), r = LANG.runtime || {};
    if(r.perDay) p.perDay = r.perDay;
    if(r.reviewTotal) p.reviewTotal = r.reviewTotal;
    return p;
  }
  function defaultStore(){
    const s = FW.wordEngine.defaultStore(), r = LANG.runtime || {};
    if(r.defaultBook) s.book = r.defaultBook;
    return s;
  }
  let store = loadStore();
  let narrowSideDefault = false;
  let navStack = [];
  let popOpen = false;
  let openingActive = false, openingScheduled = false, openingEl = null, openingTimers = [], openingAnims = [];
  const OPEN_TIER_DEFAULTS = {
    a: { charge:480, burst:650, stagger:190, pop:480, hold:760, fly:1350, land:520, rings:2, sparks:16, c1:'#ff4757', c2:'#ff8a5c', c3:'#ffd58a', rim:'#ffd58a', rgb:'255,71,87' },
    b: { charge:400, burst:560, stagger:165, pop:470, hold:650, fly:1200, land:470, rings:1, sparks:10, c1:'#ffb531', c2:'#ffe08a', c3:'#fff3c4', rim:'#ffe9a8', rgb:'255,181,49' },
    c: { charge:320, burst:480, stagger:140, pop:460, hold:560, fly:1050, land:420, rings:1, sparks:6,  c1:'#a85eff', c2:'#d8b4ff', c3:'#f2e4ff', rim:'#e6d4ff', rgb:'168,94,255' }
  };
  // Theme packs may override only colors for a tier. Merge per tier so timing,
  // rings and sparks stay inherited from the shared English animation contract.
  const OPEN_TIERS = {};
  ['a', 'b', 'c'].forEach(function (k) {
    OPEN_TIERS[k] = Object.assign({}, OPEN_TIER_DEFAULTS[k], (LANG.theme && LANG.theme.openingTiers && LANG.theme.openingTiers[k]) || {});
  });
  const OPEN_RANK = { c:1, b:2, a:3 };
  function openTierOf(lv){
    const u = String(lv || '').toUpperCase();
    if(u === 'C1' || u === 'C2') return 'a';
    if(u === 'B1' || u === 'B2') return 'b';
    if(u === 'A1' || u === 'A2') return 'c';
    return 'c';
  }
  function mergeStore(s){
    const out = FW.wordEngine.mergeStore(s);
    if(!s || !out.book || !BOOKS.some(b => b.id === out.book)) out.book = defaultStore().book;
    return out;
  }
  function loadStore(){
    return mergeStore(FW.storage.readJson(STORE_KEY, null));
  }
  function save(){
    FW.storage.writeJson(STORE_KEY, store);
    if(serverMode){
      clearTimeout(apiSaveTimer);
      apiSaveTimer = setTimeout(() => {
        // 快照只保存 UI 偏好与当前词书；学习进度走各业务接口，不再整包覆盖数据库。
        fetch('/api/word-module/state', {
          method:'PUT', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ book: store.book, ui: store.ui })
        }).catch(() => {});
      }, 500);
    }
  }
  async function api(method, path, body){
    if(!serverMode) return null;
    try{
      const opt = { method, headers: {} };
      if(body !== undefined){ opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
      const r = await fetch(path, opt);
      let data = null;
      try{ data = await r.json(); }catch(e){}
      return { ok: r.ok, status: r.status, data };
    }catch(e){ return null; }
  }
  function dailyFromServer(t){
    const viewed = {}, transOk = {}, spellOk = {};
    (t.words || []).forEach(w => {
      viewed[w] = !!((t.viewed || {})[w]);
      transOk[w] = !!((t.trans_ok || {})[w]);
      spellOk[w] = !!((t.spell_ok || {})[w]);
    });
    const d = {
      date: t.date, words: (t.words || []).slice(), viewed, transOk, spellOk,
      phase: t.phase || 'new', torn: !!t.torn, reviewWords: null, randomWords: null,
      i: 0, _server: true, _sentViewed: {}
    };
    d.words.forEach(w => { if(viewed[w]) d._sentViewed[w] = true; });
    return d;
  }
  function progFromServer(id, settings, todayData, states){
    const p = defaultProg();
    if(settings){
      p.perDay = Number(settings.per_day) || 10;
      p.reviewTotal = Number(settings.review_total) || 30;
      p.startIndex = Number(settings.start_index) || 0;
    }
    Object.keys(states || {}).forEach(w => {
      const st = states[w] || {};
      if(st.learned){ p.learned[w] = true; p.learnedAt[w] = st.learnedAt || ''; p.learnedBy[w] = st.learnedBy || 'auto'; }
      if(st.wrong){ p.wrong[w] = st.wrong; p.wrongAt[w] = st.wrongAt || ''; }
      if(st.fsrs) p.fsrs[w] = st.fsrs;
    });
    if(todayData){
      p.daily = dailyFromServer(todayData);
    } else {
      p.daily = {
        date: today(), words: [], viewed: {}, transOk: {}, spellOk: {},
        phase: 'done', torn: false, reviewWords: null, randomWords: null,
        i: 0, _server: true, _sentViewed: {}, _missing: true
      };
    }
    p._serverLoaded = true;
    return p;
  }
  function applyServerPrefs(settings){
    if(!settings) return;
    // Theme is a single global preference owned by DSShared. Older word-module
    // rows may still carry a per-book theme; never let that stale value
    // overwrite the learner's current global choice on boot/navigation.
    const sharedTheme = (window.DSShared && window.DSShared.get) ? window.DSShared.get().theme : '';
    const preferredTheme = sharedTheme === 'dark' || sharedTheme === 'light'
      ? sharedTheme
      : (settings.theme === 'dark' ? 'dark' : 'light');
    store.ui.phonetic = settings.phonetic_pref || 'both';
    store.ui.spellPhon = !!settings.spell_phonetic;
    store.ui.theme = preferredTheme;
    store.ui.audioOutput = settings.audio_output || '';
    applyTheme();
  }
  function applyDailyFromServer(id, t){
    const p = store.books[id]; if(!p || !t) return;
    const old = p.daily || {};
    const nd = dailyFromServer(t);
    const oldWord = (old.words && old.words[old.i]) || null;
    const keepI = oldWord ? nd.words.indexOf(oldWord) : -1;
    nd.i = keepI >= 0 ? keepI : 0;
    nd.reviewWords = old.reviewWords || null;
    nd.randomWords = old.randomWords || null;
    nd._sentViewed = Object.assign({}, old._sentViewed || {});
    nd.words.forEach(w => { if(nd.viewed[w]) nd._sentViewed[w] = true; });
    p.daily = nd;
    p._serverLoaded = true;
  }
  // 今日任务与复习池是两种缓存。学会/取消学会或答题改变到期时间后，
  // 必须让旧的「本次复习词 / 随机复习词」失效，否则从详情返回时仍会先画出旧名单。
  function invalidateReviewCache(p){
    if(!p || !p.daily) return;
    p.daily.reviewWords = null;
    p.daily.randomWords = null;
  }
  async function loadServerBook(id){
    if(!serverMode) return;
    const [wr, sr, tr] = await Promise.all([
      api('GET', '/api/word-module/books/' + encodeURIComponent(id) + '/words'),
      api('GET', '/api/word-module/settings?book_id=' + encodeURIComponent(id)),
      api('GET', '/api/word-module/books/' + encodeURIComponent(id) + '/today')
    ]);
    if(!wr || !wr.ok) return;
    const wd = wr.data || {};
    RAW[id] = wd.words || [];
    Object.assign(EXTRAS, wd.extras || {});
    const settings = (sr && sr.ok) ? sr.data : null;
    const todayData = (tr && tr.ok) ? tr.data : null;
    store.books[id] = progFromServer(id, settings, todayData, wd.states || {});
    if(id === store.book && settings) applyServerPrefs(settings);
  }
  async function pushSettings(){
    if(!serverMode) return null;
    const id = store.book;
    const p = store.books[id] || defaultProg();
    const body = {
      book_id: id,
      per_day: p.perDay, review_total: p.reviewTotal, start_index: p.startIndex,
      phonetic_pref: store.ui.phonetic || 'both',
      spell_phonetic: !!store.ui.spellPhon,
      theme: store.ui.theme === 'dark' ? 'dark' : 'light',
      audio_output: store.ui.audioOutput || ''
    };
    const res = await api('PUT', '/api/word-module/settings', body);
    if(res && res.ok && res.data){
      const d = res.data;
      if(store.books[id]){
        store.books[id].perDay = d.per_day;
        store.books[id].reviewTotal = d.review_total;
        store.books[id].startIndex = d.start_index;
      }
      store.ui.phonetic = d.phonetic_pref;
      store.ui.spellPhon = !!d.spell_phonetic;
      store.ui.theme = d.theme === 'dark' ? 'dark' : 'light';
      store.ui.audioOutput = d.audio_output || '';
      applyTheme();
    }
    return res;
  }
  function syncAnswerToStore(id, w, resp, ok, skipped){
    if(!resp || !store.books[id]) return;
    const p = store.books[id];
    if(typeof resp.learned === 'boolean'){
      if(resp.learned){
        p.learned[w] = true; p.learnedAt[w] = resp.learned_at || today(); p.learnedBy[w] = resp.learned_by || 'auto';
      } else {
        delete p.learned[w]; delete p.learnedAt[w]; delete p.learnedBy[w];
      }
    }
    if(typeof resp.wrong_times === 'number'){
      p.wrong[w] = resp.wrong_times;
      if(resp.wrong_times > 0 && (!ok || skipped)) p.wrongAt[w] = today();
    }
    if(resp.fsrs) p.fsrs[w] = resp.fsrs;
    if(typeof resp.learned === 'boolean' || typeof resp.wrong_times === 'number' || resp.fsrs){
      invalidateReviewCache(p);
    }
    if(resp.daily) applyDailyFromServer(id, resp.daily);
    save();
  }
  async function restoreActiveSession(bookId, goPractice){
    const res = await api('GET', '/api/word-module/sessions/active?book_id=' + encodeURIComponent(bookId));
    if(!res || !res.ok || !res.data || !res.data.session) return false;
    const sd = res.data.session;
    if(sd.done) return false;
    const s = {
      id: sd.id, _server: true, kind: sd.kind, mode: sd.mode, label: sd.label || '练习',
      back: sd.back || 'wordlist', words: (sd.words || []).slice(), i: 0,
      answers: {}, sel: null, revealed: false, typed: '', wrongThis: 0,
      skipped: false, done: false, startedAt: Date.now() - (sd.duration_ms || 0),
      elapsedMs: 0, _optWord: null, _opts: null, _answered: {}
    };
    s.words.forEach(w => {
      const a = sd.answers && sd.answers[w];
      if(a){ s.answers[w] = { ok: a === 'correct', wrong: a === 'skipped' ? 1 : 0 }; s._answered[w] = true; }
    });
    const nextIdx = s.words.findIndex(w => !s.answers[w]);
    s.i = nextIdx >= 0 ? nextIdx : Math.max(0, s.words.length - 1);
    store.session = s;
    if(goPractice) store.view = 'practice';
    return true;
  }
  async function ensureBookData(id){
    if(RAW[id] || !serverMode) return !!RAW[id];
    try{
      const r = await fetch('/api/word-module/books/' + encodeURIComponent(id) + '/words');
      if(!r.ok) return false;
      const d = await r.json();
      RAW[id] = d.words || [];
      Object.assign(EXTRAS, d.extras || {});
      return true;
    }catch(e){ return false; }
  }
  async function bootServer(){
    // Offline language packs ship immutable content with the shell and keep
    // their own isolated storage namespace; never replace them with English server data.
    if(LANG.runtime && LANG.runtime.standalone) return false;
    if(!/^https?:$/.test(location.protocol)) return false;
    try{
      const r = await fetch('/api/word-module/bootstrap');
      if(!r.ok) return false;
      const d = await r.json();
      if(!d.books || !d.books.length) return false;
      BOOKS = d.books.map(b => ({ id:b.id, name:b.name, cat:b.cat, desc:b.desc, total:b.total }));
      RAW = d.words || {};
      EXTRAS = Object.assign({}, d.extras || {});
      serverMode = true;
      const prevLocal = loadStore();
      const snap = (d.state && typeof d.state === 'object') ? d.state : {};
      store = defaultStore();
      store.ui = Object.assign(store.ui, snap.ui || prevLocal.ui || {});
      let book = (snap.book && BOOKS.some(b => b.id === snap.book)) ? snap.book : (d.book || BOOKS[0].id);
      store.book = book;
      store.books = {};
      const metaBook = d.book || BOOKS[0].id;
      if(metaBook === book){
        RAW[book] = (d.words || {})[book] || [];
        Object.assign(EXTRAS, d.extras || {});
      }
      let settings = null, todayData = null, states = (metaBook === book) ? (d.states || {}) : null;
      const [sr, tr] = await Promise.all([
        api('GET', '/api/word-module/settings?book_id=' + encodeURIComponent(book)),
        api('GET', '/api/word-module/books/' + encodeURIComponent(book) + '/today')
      ]);
      if(sr && sr.ok) settings = sr.data;
      if(tr && tr.ok) todayData = tr.data;
      if(!states){
        const wr = await api('GET', '/api/word-module/books/' + encodeURIComponent(book) + '/words');
        if(wr && wr.ok){
          RAW[book] = (wr.data.words || []);
          Object.assign(EXTRAS, wr.data.extras || {});
          states = wr.data.states || {};
        }
      }
      store.books[book] = progFromServer(book, settings, todayData, states || {});
      applyServerPrefs(settings);
      const allowedViews = ['wordlist','pool','books','today','review','recent','random','free'];
      const restored = await restoreActiveSession(book, prevLocal.view === 'practice');
      if(restored && prevLocal.view === 'practice') store.view = 'practice';
      else if(allowedViews.includes(prevLocal.view)) store.view = prevLocal.view;
      document.querySelectorAll('.badge').forEach(b => { b.textContent = '本地词库 · 已连接'; });
      const sh = document.getElementById('sideHint');
      if(sh) sh.innerHTML = '数据来自本地离线词库<br>学习进度已保存在本机';
      return true;
    }catch(e){ return false; }
  }

  function getProg(id){
    if(!store.books[id]){
      store.books[id] = defaultProg();
      if(id === 'cet4' && !serverMode){
        const p = store.books[id];
        p.startIndex = 3;
        p.learned = { habit:true, gentle:true, economy:true };
        const y = dayShift(today(), -2), y2 = dayShift(today(), -1);
        p.learnedAt = { habit:y, gentle:y2, economy:y2 };
        p.learnedBy = { habit:'auto', gentle:'auto', economy:'auto' };
        p.wrong = { economy:2 };
        p.wrongAt = { economy:y2 };
        p.fsrs = { habit:{due:y, stability:1}, gentle:{due:today(), stability:1}, economy:{due:today(), stability:2} };
      }
    }
    const p = FW.wordEngine.normalizeProg(store.books[id]);
    if(serverMode && p._serverLoaded){
      const d = p.daily;
      if(d){
        d.viewed = d.viewed || {}; d.transOk = d.transOk || {}; d.spellOk = d.spellOk || {};
        if(typeof d.i !== 'number') d.i = 0;
        d._sentViewed = d._sentViewed || Object.assign({}, d.viewed);
      }
      return p;
    }
    ensureDaily(id, p);
    return p;
  }
  function curBook(){ return store.book; }
  function curProg(){ return getProg(store.book); }
  /* The rules below are shared by every language/book; see core/deepspace-core.js. */
  function pickNew(id, p){ return WORD_ENGINE.pickNew(id, p); }
  function ensureDaily(id, p){ return WORD_ENGINE.ensureDaily(id, p); }
  function reconcileToday(p){ return WORD_ENGINE.reconcileToday(p); }
  function todayLabel(){ return WORD_ENGINE.todayLabel(curProg()); }
  function markLearned(p, w, by){ return WORD_ENGINE.markLearned(p, w, by); }
  function markWrong(p, w){ return WORD_ENGINE.markWrong(p, w); }
  function reportWordActivity(kind, ref, title, detail, extra){
    if(!LANG.activity || !RT || typeof RT.reportActivity !== 'function') return;
    RT.reportActivity(Object.assign({ language: LANG.activity.language, module: 'word', kind: kind, ref: ref, title: title || '', detail: detail || '', amount: 1 }, extra || {}));
  }
  function autoLearnToday(p, d, w){ return WORD_ENGINE.autoLearnToday(p, d, w); }
  function stateOf(p, w){ return WORD_ENGINE.stateOf(p, w); }

  /* ---------- 显示辅助 ---------- */
  function prefPhon(){ return store.ui.phonetic || 'both'; }
  function phonModes(){ return (LANG.phonetics && LANG.phonetics.modes) || ['both','en','us']; }
  function phonVariants(){ return (LANG.phonetics && LANG.phonetics.variants) || []; }
  function activePhonMode(){ const m = prefPhon(); return phonModes().includes(m) ? m : phonModes()[0]; }
  function variantShown(v){ const m = activePhonMode(); return m === 'both' || m === v.key || (m === 'reading' && v.key === 'reading'); }
  function phonValue(o, v){ return o[v.key] || ''; }
  function phonLabel(v){ return LANG.phonetics.variantLabels ? (LANG.phonetics.variantLabels[v.key] || v.short) : v.short; }
  // 短语、缩略词等没有人工校订音标时，语音合成仍可正常点读。
  // 不伪造 IPA，也不把“缺少音标”误写成“不能发音”。
  function phonPairHTMLForText(text, o){
    let h = '';
    phonVariants().forEach(v => {
      if(!variantShown(v)) return;
      const val = phonValue(o, v);
      if(val){
        h += '<button class="ph" data-act="speak" data-text="'+esc(text)+'" data-lang="'+esc(v.tag)+'">'+phonTag(v)+esc(val)+'<span class="spk">'+SPK+'</span></button>';
      } else {
        h += '<button class="ph ph--voice" data-act="speak" data-text="'+esc(text)+'" data-lang="'+esc(v.tag)+'" aria-label="'+esc(phonLabel(v))+'朗读 '+esc(text)+'">'+phonTag(v)+'<span class="ph__voice">朗读</span><span class="spk">'+SPK+'</span></button>';
      }
    });
    return h;
  }
  function phonBtn(id, w){
    const o = wordOf(id, w);
    const v = phonVariants().find(x => variantShown(x)) || phonVariants()[0];
    if(!v) return '';
    const val = phonValue(o, v);
    return '<button class="phon'+(val ? '' : ' phon--voice')+'" data-act="speak" data-text="'+esc(o.w)+'" data-lang="'+esc(v.tag)+'">'+(val ? esc(val) : '<span class="ph__voice">点读</span>')+' <span class="spk">'+SPK+'</span></button>';
  }
  function speakBtn(text, lang){
    return '<button class="speak" data-act="speak" data-text="'+esc(text)+'" data-lang="'+esc(lang || LANG.speech.defaultTag)+'" aria-label="播放发音">'+SPK+'</button>';
  }
  function phonTag(v){ return '<span class="ph__tag">'+esc(LANG.phonetics.variantLabels ? (LANG.phonetics.variantLabels[v.key] || v.short) : v.short)+'</span>'; }
  function phonPairHTML(id, w){
    const o = wordOf(id, w);
    return phonPairHTMLForText(o.w, o);
  }
  function phonSeg(){
    if(phonModes().length < 2) return '';
    const v = activePhonMode();
    const labels = (LANG.phonetics && LANG.phonetics.modeLabels) || { both:'英美', en:'仅英', us:'仅美' };
    return '<span class="seg seg--dark">'+phonModes().map(mode => '<button data-act="set-phonetic-ui" data-val="'+esc(mode)+'" aria-pressed="'+(v===mode)+'">'+esc(labels[mode]||mode)+'</button>').join('')+'</span>';
  }
  function hl(text, w){
    const re = new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
    return esc(text).replace(re, '<mark>$1</mark>');
  }
  const FORM_LABELS = LANG.forms.labels;
  function formEntries(forms){
    const src = forms || {};
    const out = [];
    FORM_LABELS.forEach(([k, label]) => { if(src[k]) out.push([label, String(src[k])]); });
    return out;
  }
  function formValues(forms){
    return FORM_LABELS.map(([k]) => forms && forms[k]).filter(Boolean);
  }
  // Optional information is only rendered when a licensed source supplied it.
  // For words that inflect in no form, keep one short factual note instead of
  // listing every uncovered extension field as a pending row.
  function formsHint(extra){
    const kind = (extra && extra.formsKind) || '';
    const note = (extra && extra.formsNote) || '';
    if(kind === 'noun' || /名词无活用/.test(note)) return '名词无活用（不作词形变化）';
    if(kind === 'other' || /该词性无活用/.test(note)) return '该词性无活用';
    if(kind === 'pending' || /规则未覆盖|活用：未收录/.test(note)) return '';
    return '';
  }
  // 词形匹配：只把单个词形值（以及所点原文）规范化后做全等比较，
  // 忽略大小写、Unicode 组合与直/弯撇号；不做子串匹配，也不比较整行文本。
  function normFormValue(s){
    return String(s == null ? '' : s).normalize('NFC')
      .replace(/[\u2018\u2019\u02bc\uff07`\u00b4]/g, "'")
      .trim().toLowerCase();
  }
  function formHits(forms, clicked){
    const key = normFormValue(clicked);
    if(!key || !forms || typeof forms !== 'object') return [];
    // 原形本身不属于词形变化项；词库给出 forms.base 时优先据此排除（同形异读也不高亮）。
    if(forms.base && normFormValue(forms.base) === key) return [];
    return formEntries(forms).filter(([, val]) => normFormValue(val) === key).map(([label]) => label);
  }
  function formsBlockHTML(forms, title, clicked){
    const entries = formEntries(forms);
    if(!entries.length) return '';
    const hits = formHits(forms, clicked);
    let h = '<div class="wpop__sec" data-forms-block><div class="sec__t">' + (title || '词形变化') + '</div><div class="wforms">';
    entries.forEach(([label, val]) => {
      const hit = hits.indexOf(label) >= 0;
      h += '<span class="wf' + (hit ? ' wf--hit' : '') + '"><i>' + esc(label) + '</i><b>' + esc(val) + '</b></span>';
    });
    return h + '</div></div>';
  }
  function generatedForms(word){ return LANG.forms.generated(word); }
  function wordVariants(headword, forms){ return LANG.tokens.variants(headword, forms); }
  function wordTokens(text, headword, extraForms){
    const phraseHead = String(headword || '').trim();
    const phraseVariants = (/\s/.test(phraseHead) && typeof LANG.tokens.phraseForms === 'function')
      ? LANG.tokens.phraseForms(phraseHead, extraForms)
      : [];
    const segs = LANG.tokens.tokenize(text, headword, extraForms);
    if(!phraseVariants.length){
      return segs.map(seg => {
        if(!seg.word) return esc(seg.text);
        return '<span class="w-tok' + (seg.matched ? ' w-tok--hl' : '') + '" data-act="lookup-word" data-w="' + esc(seg.text) + '">' + esc(seg.text) + '</span>';
      }).join('');
    }
    // 词组按连续词元整段着色（如 break down / broke down），不把孤立的
    // break 或 down 当成命中；点击仍查整条词组。
    const phraseKey = typeof LANG.tokens.phraseKey === 'function'
      ? LANG.tokens.phraseKey
      : (text => String(text || '').trim().toLowerCase().replace(/\s+/g, ' '));
    const byParts = new Map();
    phraseVariants.forEach(value => {
      const key = phraseKey(value);
      const count = key.split(' ').filter(Boolean).length;
      if(count < 2) return;
      if(!byParts.has(count)) byParts.set(count, new Set());
      byParts.get(count).add(key);
    });
    const maxParts = Math.max(0, ...byParts.keys());
    if(!maxParts){
      return segs.map(seg => {
        if(!seg.word) return esc(seg.text);
        return '<span class="w-tok' + (seg.matched ? ' w-tok--hl' : '') + '" data-act="lookup-word" data-w="' + esc(seg.text) + '">' + esc(seg.text) + '</span>';
      }).join('');
    }
    let out = '', i = 0;
    while(i < segs.length){
      if(segs[i].word){
        const wordIdx = [];
        for(let j = i; j < segs.length && wordIdx.length < maxParts; j++){
          if(segs[j].word) wordIdx.push(j);
          else if(!/^[\s'’\-\u2010-\u2015]+$/.test(segs[j].text)) break;
        }
        let hitParts = 0;
        for(let n = Math.min(wordIdx.length, maxParts); n >= 2; n--){
          const key = wordIdx.slice(0, n).map(j => phraseKey(segs[j].text)).join(' ');
          if(byParts.get(n) && byParts.get(n).has(key)){ hitParts = n; break; }
        }
        if(hitParts){
          const last = wordIdx[hitParts - 1];
          const raw = segs.slice(wordIdx[0], last + 1).map(seg => seg.text).join('');
          out += '<span class="w-tok w-tok--hl" data-act="lookup-word" data-w="' + esc(phraseHead) + '">' + esc(raw) + '</span>';
          i = last + 1;
          continue;
        }
      }
      const seg = segs[i];
      if(!seg.word){ out += esc(seg.text); i++; continue; }
      out += '<span class="w-tok' + (seg.matched ? ' w-tok--hl' : '') + '" data-act="lookup-word" data-w="' + esc(seg.text) + '">' + esc(seg.text) + '</span>';
      i++;
    }
    return out;
  }
  function synTokensHTML(text){
    return String(text || '').split(/\s*\/\s*/).filter(Boolean).map(t =>
      '<span class="w-tok" data-act="lookup-word" data-w="' + esc(t) + '">' + esc(t) + '</span>'
    ).join('<span class="syn-sep"> / </span>');
  }
  function wordCardHTML(id, w, opts){
    opts = opts || {};
    const p = getProg(id);
    const o = wordOf(id, w);
    const ex = (o.extra && o.extra.ex) || [];
    const ph = (o.extra && o.extra.ph) || [];
    const syn = (o.extra && o.extra.syn) || [];
    const forms = (o.extra && o.extra.forms) || {};
    const fEntries = formEntries(forms);
    const pitch = (o.extra && o.extra.pitch) || [];
    const phTitle = TXT.phrasesTitle || '短语';
    const means = (o.extra && o.extra.means) || [[POS_CN[o.pos] || TXT.posShort || '待补', o.m]];
    const learned = !!p.learned[w];
    const level = String(o.lv || '').trim();
    let h = '<article class="wcard" data-card-word="'+esc(w)+'" style="--pos:'+(POS_COLOR[o.pos]||'var(--brand)')+'">';
    h += '<div class="wcard__top">'+
      (level ? '<span class="vchip on">'+esc(level)+'</span>' : '')+
      '<span class="vchip vchip--book">'+esc(bookOf(id).name)+'</span>'+
      '<span class="vchip vchip--pos" style="--pos:'+(POS_COLOR[o.pos]||'var(--brand)')+'">'+esc(POS_CN[o.pos]||TXT.posMissing)+'</span>'+
      '<span class="wcard__sp"></span>'+
      (opts.actions === false ? '' : '<button class="btn btn--line btn--sm" data-act="toggle-learn" data-w="'+esc(w)+'">'+(learned ? '✓ 已学（点击取消）' : '记作已学')+'</button>')+
      '</div>';
    h += '<h2 class="wcard__word">'+esc(o.w)+'</h2>';
    h += '<div class="phonbar">'+phonPairHTML(id, w)+((o.extra && o.extra.kana) ? '<span class="ph ph--static" title="假名读音（EDRDG JMdict）">假名 '+esc(o.extra.kana)+'</span>' : '')+'<span class="wcard__sp"></span>'+phonSeg()+'</div>';
    h += '<div class="sec" style="border-top:0;padding-top:2px">';
    means.forEach(m => { h += '<div class="mean"><span class="mean__pos">'+esc(m[0])+'</span><span class="mean__txt">'+esc(m[1])+'</span></div>'; });
    h += '</div>';
    if(fEntries.length){
      h += '<div class="sec"><div class="sec__t">'+esc(LANG.labels.formsTitle || '活用')+'</div><div class="wforms">'+fEntries.map(([label,val]) => '<span class="wf"><i>'+esc(label)+'</i><b>'+esc(val)+'</b></span>').join('')+'</div>';
      h += '</div>';
    } else {
      h += '<div class="sec" data-forms-for="'+esc(o.w)+'" hidden><div class="sec__t">词形变化</div><div class="wforms" data-forms-list></div></div>';
      const hint = formsHint(o.extra);
      if(hint) h += '<div class="sec"><div class="sec__t">'+esc(LANG.labels.formsTitle || '活用')+'</div><div class="syn" data-forms-note>'+esc(hint)+'</div></div>';
    }
    if(pitch.length){
      h += '<div class="sec"><div class="sec__t">'+esc(LANG.labels.pitch || '音调')+'</div><div class="syn"><b>'+esc(pitch.join(' / '))+'</b></div></div>';
    }
    if(ex.length){
      h += '<div class="sec"><div class="sec__t">例句</div>';
      ex.forEach(e => { const sub = e[1] || (e[2] ? ('英文释义：' + e[2]) : (TXT.translationMissing || '翻译：未收录（待补）')); h += '<div class="ex"><div class="ex__n"><div class="ex__en" data-tok-src="'+esc(e[0])+'" data-tok-head="'+esc(o.w)+'">'+wordTokens(e[0], o.w)+'</div><div class="ex__c">'+esc(sub)+'</div></div>'+speakBtn(e[0], LANG.speech.sentenceTag || LANG.speech.defaultTag)+'</div>'; });
      h += '</div>';
    } else if(TXT.explicitMissing) h += '<div class="sec"><div class="sec__t">例句</div><div class="syn">'+esc(TXT.missingEx)+'</div></div>';
    if(ph.length){
      h += '<div class="sec"><div class="sec__t">'+esc(phTitle)+'</div>';
      ph.forEach(x => { h += '<div class="phr"><span class="phr__en" data-tok-src="'+esc(x[0])+'" data-tok-head="'+esc(o.w)+'">'+wordTokens(x[0], o.w)+'</span>'+speakBtn(x[0], LANG.speech.sentenceTag || LANG.speech.defaultTag)+'<span class="phr__cn">'+esc(x[1] || TXT.translationMissing || '未收录')+'</span></div>'; });
      h += '</div>';
    }
    if(syn.length){
      h += '<div class="sec"><div class="sec__t">'+esc(o.pos === 'phrase' && syn.some(x => /^[A-Za-z]/.test(String(x[1] || ''))) ? '英文释义 / 近义词' : (LANG.labels.synonyms || '近义词'))+'</div>';
      syn.forEach(x => { h += '<div class="syn"><b>'+esc(x[0])+'</b>'+esc(x[1])+(x[2] ? '<br><span class="wsyn" style="margin-left:36px">'+synTokensHTML(x[2])+'</span>' : '')+'</div>'; });
      h += '</div>';
    }
    if(!ex.length && !ph.length && !syn.length){
      if(!TXT.explicitMissing) h += '<div class="sec"><div class="sec__t">扩展</div><div class="syn">'+esc(o.pos === 'phrase' ? '该词组暂未收录拓展词条，可点上方「朗读」听发音。' : TXT.missingExt)+'</div></div>';
    }
    h += '</article>';
    return h;
  }

  /* ---------- 任意词速查浮层（例句 / 短语点词） ---------- */
  const wordLookupCache = new Map();
  let wordPopOpen = false;
  let wordPopToken = 0;
  /* 已点词的持续高亮（只在浮层打开期间存在）：
     - selectedTok：当前带 .w-tok--sel 的词元节点，同一时间至多一个；
     - popSelectedKey：所点词元位于浮层内时，重绘会销毁锚点，故记下其规范化原文，
       等新浮层渲染后再定位；主页面词元的选中类不依赖 :hover，触屏轻点后也能保持。 */
  let selectedTok = null;
  let popSelectedKey = '';
  function clearSelectedTok(){
    if(selectedTok && selectedTok.classList) selectedTok.classList.remove('w-tok--sel');
    if(selectedTok && selectedTok.removeAttribute) selectedTok.removeAttribute('aria-current');
    selectedTok = null;
  }
  function markSelectedTok(el){
    clearSelectedTok();
    if(!el || !el.classList) return;
    selectedTok = el;
    el.classList.add('w-tok--sel');
    if(el.setAttribute) el.setAttribute('aria-current', 'true');
  }
  function applyWordPopSelection(el){
    if(!popSelectedKey || !el || !el.querySelectorAll) return;
    const key = popSelectedKey;
    const hit = Array.prototype.slice.call(el.querySelectorAll('.w-tok[data-w]'))
      .find(t => normFormValue(t.dataset && t.dataset.w) === key);
    if(hit) markSelectedTok(hit); else clearSelectedTok();
  }
  function closeWordPop(){
    clearSelectedTok();
    popSelectedKey = '';
    const el = $('#wordPop');
    if(!el) return;
    el.hidden = true; el.innerHTML = '';
    wordPopOpen = false;
    wordPopToken++;
  }
  function isWordPopScroll(target){
    return !!(target && typeof target.closest === 'function' && target.closest('#wordPop'));
  }
  function lookupLocalWord(raw){
    const q = String(raw || '').trim().toLowerCase();
    if(!q) return null;
    let found = null;
    for(const x of allWords(store.book)){ if(x.w.toLowerCase() === q){ found = x; break; } }
    if(!found) return null;
    const ex = (found.extra && found.extra.ex) || [];
    const ph = (found.extra && found.extra.ph) || [];
    const syn = (found.extra && found.extra.syn) || [];
      const means = (found.extra && found.extra.means) || [[POS_CN[found.pos] || TXT.posShort || '待补', found.m]];
    return {
      word: found.w,
      uk: (found.extra && found.extra.uk) || found.uk || '',
      us: (found.extra && found.extra.us) || found.us || '',
      kana: (found.extra && found.extra.kana) || '',
      pos: found.pos || '', lv: found.lv || '',
      means: means, ex: ex, ph: ph, syn: syn, forms: (found.extra && found.extra.forms) || {}, formsKind: (found.extra && found.extra.formsKind) || '', formsNote: (found.extra && found.extra.formsNote) || '', formsProvenance: (found.extra && found.extra.formsProvenance) || '', pitch: (found.extra && found.extra.pitch) || [], pitchSource: (found.extra && found.extra.pitchSource) || '', _local: true
    };
  }
  function fetchLookup(word){
    const key = String(word || '').toLowerCase();
    if(wordLookupCache.has(key)) return Promise.resolve(wordLookupCache.get(key));
    const local = lookupLocalWord(word);
    if(!serverMode){
      if(local) wordLookupCache.set(key, local);
      return Promise.resolve(local);
    }
    return api('GET', '/api/word-module/lookup?word=' + encodeURIComponent(word)).then(res => {
      if(res && res.ok && res.data){ wordLookupCache.set(key, res.data); return res.data; }
      if(local){ wordLookupCache.set(key, local); return local; }
      return null;
    }).catch(() => local);
  }
  function hydrateWordForms(){
    $$('.wcard[data-card-word]').forEach(card => {
      const w = card.dataset.cardWord;
      const apply = data => {
        const forms = (data && data.forms) || {};
        const entries = formEntries(forms);
        const section = card.querySelector('[data-forms-for]');
        if(section){
          if(entries.length){
            section.hidden = false;
            const list = section.querySelector('[data-forms-list]');
            if(list) list.innerHTML = entries.map(([label, val]) => '<span class="wf"><i>' + esc(label) + '</i><b>' + esc(val) + '</b></span>').join('');
          } else {
            section.hidden = true;
          }
        }
        const vals = formValues(forms);
        card.querySelectorAll('[data-tok-src]').forEach(el => {
          el.innerHTML = wordTokens(el.dataset.tokSrc, el.dataset.tokHead || w, vals);
        });
      };
      fetchLookup(w).then(data => { if(data) apply(data); });
    });
  }
  function wordPopHTML(d, clicked){
    const w = d.word || '';
    const fvs = formValues(d.forms);
    const clickedKey = normFormValue(clicked);
    const fromBase = !clickedKey || clickedKey === normFormValue(w);
    let h = '<button class="iconbtn wpop__x" data-act="wordpop-close" aria-label="关闭">✕</button>';
    h += '<div class="wpop__w">' + esc(w) + '</div>';
    if(clicked && !fromBase){
      h += '<div class="wpop__from">' + esc(clicked) + ' → 原形 ' + esc(w) + '</div>';
    }
    let phs = phonPairHTMLForText(w, d);
    if(!phs) phs = speakBtn(w, LANG.speech.defaultTag);
    if(d.kana) phs += '<span class="ph ph--static" title="假名读音（EDRDG JMdict）">假名 ' + esc(d.kana) + '</span>';
    h += '<div class="wpop__phon">' + phs + '</div>';
    const means = d.means || [];
    h += '<div class="wpop__sec">';
    if(means.length) means.slice(0,4).forEach(m => { h += '<div class="mean"><span class="mean__pos">'+esc(m[0])+'</span><span class="mean__txt">'+esc(m[1])+'</span></div>'; });
    else h += '<div class="wpop__empty">'+esc(TXT.missingMeaning)+'</div>';
    h += '</div>';
    h += formsBlockHTML(d.forms, null, fromBase ? '' : clicked);
    if(d.formsNote && !formEntries(d.forms).length){
      const hint = formsHint(d);
      if(hint) h += '<div class="wpop__sec"><div class="sec__t">'+esc(LANG.labels.formsTitle || '活用')+'</div><div class="wpop__empty">'+esc(hint)+'</div></div>';
    }
    if(d.pitch && d.pitch.length) h += '<div class="wpop__sec"><div class="sec__t">'+esc(LANG.labels.pitch || '音调')+'</div><div class="wpop__empty"><b>'+esc(d.pitch.join(' / '))+'</b> '+(d.pitchSource ? esc(d.pitchSource) : '')+'</div></div>';
    const ex = d.ex || [];
    if(ex.length){
      h += '<div class="wpop__sec"><div class="sec__t">例句</div>';
      ex.slice(0,2).forEach(e => {
        const en = Array.isArray(e) ? e[0] : e;
        const cn = Array.isArray(e) ? (e[1] || '') : '';
        h += '<div class="wpop__ex"><div>' + wordTokens(en, w, fvs) + '</div>' + (cn ? '<div class="wpop__excn">' + esc(cn) + '</div>' : '') + '</div>';
      });
      h += '</div>';
    }
    const ph = d.ph || [];
    if(ph.length){
      h += '<div class="wpop__sec"><div class="sec__t">'+esc(TXT.phrasesTitle || '短语')+'</div>';
      ph.slice(0,3).forEach(x => {
        const en = Array.isArray(x) ? x[0] : x;
        const cn = Array.isArray(x) ? (x[1] || '') : '';
        h += '<div class="wpop__ex"><div>' + wordTokens(en, w, fvs) + '</div>' + (cn ? '<div class="wpop__excn">' + esc(cn) + '</div>' : '') + '</div>';
      });
      h += '</div>';
    }
    const syn = d.syn || [];
    if(syn.length){
      h += '<div class="wpop__sec"><div class="sec__t">'+esc(LANG.labels.synonyms || '近义词')+'</div>';
      syn.slice(0,2).forEach(x => {
        if(Array.isArray(x)) h += '<div class="wpop__syn"><b>' + esc(x[0] || '') + '</b> ' + esc(x[1] || '') + (x[2] ? '<br>' + synTokensHTML(x[2]) : '') + '</div>';
        else h += '<div class="wpop__syn">' + wordTokens(String(x), w, fvs) + '</div>';
      });
      h += '</div>';
    }
    return h;
  }
  function placeWordPop(el, anchor){
    if(!anchor || !anchor.getBoundingClientRect) return;
    const r = anchor.getBoundingClientRect();
    const vw = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0);
    const vh = Math.max(document.documentElement.clientHeight || 0, window.innerHeight || 0);
    el.style.visibility = 'hidden';
    el.style.left = '0px'; el.style.top = '0px';
    const pw = el.offsetWidth, ph = el.offsetHeight;
    let left = Math.max(10, Math.min(vw - pw - 10, r.left + r.width / 2 - pw / 2));
    let top = r.bottom + 8;
    if(top + ph > vh - 10) top = Math.max(10, r.top - ph - 8);
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(top) + 'px';
    el.style.visibility = '';
  }
  function renderWordPop(d, anchor, clicked){
    const el = $('#wordPop'); if(!el) return;
    el.innerHTML = wordPopHTML(d, clicked);
    el.hidden = false;
    wordPopOpen = true;
    applyWordPopSelection(el);
    placeWordPop(el, anchor);
  }
  function openWordPop(raw, anchor){
    const word = LANG.tokens.cleanLookupWord ? LANG.tokens.cleanLookupWord(raw) : String(raw || '').replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
    if(!word || !anchor) return;
    const el = $('#wordPop'); if(!el) return;
    const token = ++wordPopToken;
    const key = word.toLowerCase();
    // 同一时间只选中一个词元；在浮层内再点新词时旧内容马上被替换，选中态等新内容渲染后恢复。
    const fromPop = !!(anchor.closest && anchor.closest('#wordPop'));
    let posAnchor = anchor;
    if(fromPop){
      const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
      if(r) posAnchor = { getBoundingClientRect: function(){ return r; } };
      clearSelectedTok();
      popSelectedKey = normFormValue(word);
    } else {
      popSelectedKey = '';
      markSelectedTok(anchor);
    }
    el.style.left = '0px'; el.style.top = '0px';
    el.innerHTML = '<div class="wpop__loading">查询中…</div>';
    el.hidden = false;
    wordPopOpen = true;
    placeWordPop(el, posAnchor);
    const done = data => {
      if(token !== wordPopToken) return;
      renderWordPop(data, posAnchor, word);
    };
    const cached = wordLookupCache.get(key);
    if(cached){ done(cached); return; }
    if(serverMode){
      api('GET', '/api/word-module/lookup?word=' + encodeURIComponent(word)).then(res => {
        if(token !== wordPopToken) return;
        if(res && res.ok && res.data){
          wordLookupCache.set(key, res.data);
          done(res.data);
        } else {
          const local = lookupLocalWord(word);
          if(local){ wordLookupCache.set(key, local); done(local); }
          else done({ word: word, means: [], ex: [], ph: [], syn: [] });
        }
      });
    } else {
      const local = lookupLocalWord(word);
      if(local){ wordLookupCache.set(key, local); done(local); }
      else done({ word: word, means: [], ex: [], ph: [], syn: [] });
    }
  }

  /* ---------- 词书切换（统一从左下? 不，左侧语言/教材选择器触发） ---------- */
  function syncBookQuery(id){
    try{
      if(!window.history || !window.history.replaceState) return;
      const u = new URL(window.location.href);
      if(id) u.searchParams.set('book', id); else u.searchParams.delete('book');
      window.history.replaceState(null, '', u.pathname + u.search + u.hash);
    }catch(e){}
  }
  function hasUnifiedCourse(id){
    const C = window.DSLearningCourse;
    return !!(C && id && C.list(LANG.code).some(c => c.books && c.books.word === id));
  }
  function syncShellBook(id){
    if(hasUnifiedCourse(id)) return;
    try{
      const shell = window.parent && window.parent !== window && window.parent.DSLangShell;
      if(shell && typeof shell.noteBook === 'function') shell.noteBook(LANG.code, 'word', id);
    }catch(e){}
  }
  function routeUnifiedCourse(id){
    const C = window.DSLearningCourse;
    if(!C || !id) return false;
    const current = C.get(LANG.code);
    if(current && current.books && current.books.word === id) return false;
    const matches = C.list(LANG.code).filter(c => c.books && c.books.word === id);
    if(!matches.length) return false;
    if(matches.length > 1){
      if(window.DSLanguageSwitch && typeof window.DSLanguageSwitch.open === 'function') window.DSLanguageSwitch.open();
      return true;
    }
    const c = matches[0];
    if(window.DSLanguageSwitch && typeof window.DSLanguageSwitch.applyCourse === 'function'){
      window.DSLanguageSwitch.applyCourse(LANG.code, c.id);
      return true;
    }
    C.set(LANG.code, c.id, { silent:true, active:true });
    let shell = null;
    try { if(window.parent && window.parent !== window && window.parent.DSLangShell) shell = window.parent.DSLangShell; } catch(e){}
    if(shell && typeof shell.applyCourse === 'function'){ shell.applyCourse(LANG.code, c.id); return true; }
    window.dispatchEvent(new CustomEvent('ds-course-change', { detail:{ lang:LANG.code, module:'word', courseId:c.id, course:c, bookId:id, available:true } }));
    return true;
  }
  async function switchBook(id, fromCourse){
    if(!id || !BOOKS.some(b => b.id === id)) return false;
    if(!fromCourse && routeUnifiedCourse(id)) return true;
    if(serverMode){
      if(store.book !== id){
        if(openingActive || openingScheduled) openingCancel();
        store.book = id; store.session = null; navStack.length = 0;
        await loadServerBook(id);
        // A detail/today/practice screen may belong to a word or pack that is not
        // in the newly chosen book. Land on the new book's list instead of a stale card.
        store.view = 'wordlist';
      } else if(store.view === 'books') store.view = 'wordlist';
      // 同语种内切换词书是局部列表更新：保留当前阅读位置，避免闪回顶部。
      save(); render({ steady: true });
      syncBookQuery(store.book);
      if(window.DSLanguageSwitch && window.DSLanguageSwitch.refreshEntry) window.DSLanguageSwitch.refreshEntry();
      // 常用词组是补充词书，不属于共享课程目录；让父壳记住它，避免沿用旧课程地址。
      syncShellBook(store.book);
    } else {
      if(!RAW[id]) await ensureBookData(id);
      if(store.book !== id){
        if(openingActive || openingScheduled) openingCancel();
        store.book = id; store.session = null; navStack.length = 0;
        ensureDaily(id, getProg(id));
        store.view = 'wordlist';
      }
      if(store.view === 'books' || store.view === 'practice') store.view = 'wordlist';
      // 同语种内切换词书是局部列表更新：保留当前阅读位置，避免闪回顶部。
      save(); render({ steady: true });
      syncBookQuery(store.book);
      if(window.DSLanguageSwitch && window.DSLanguageSwitch.refreshEntry) window.DSLanguageSwitch.refreshEntry();
    }
    return true;
  }

  /* ---------- 壳渲染 ---------- */
  function render(opts){
    opts = opts || {};
    const app = $('#app');
    if(wordPopOpen) closeWordPop();
    const content = $('#content');
    // 单词页的练习侧栏/学习侧栏与横向分组条都是独立滚动容器；
    // steady 重绘只换内容，必须同时还原这些容器，不能只记最外层 #content。
    const innerScroll = {};
    if(opts.steady){
      ['pside', 'study-side'].forEach(cls => {
        const el = $('.' + cls, content);
        if(el) innerScroll[cls] = el.scrollTop;
      });
      const tabs = $('#wlTabs', content);
      if(tabs) innerScroll.wlTabs = tabs.scrollLeft;
    }
    // steady: 原地刷新当前页，保留当前位置。
    // restoreScroll: 返回上一页，恢复离开该页时记录的位置。
    const restoreScroll = typeof opts.restoreScroll === 'number' ? opts.restoreScroll : null;
    const keepScroll = restoreScroll !== null ? restoreScroll : (opts.steady ? content.scrollTop : 0);
    const sideClosed = !!store.ui.sideCollapsed || narrowSideDefault;
    app.classList.toggle('side-off', sideClosed);
    $('#sideOpen').hidden = !sideClosed;
    $('#sideClose').hidden = sideClosed;
    const p = curProg();
    $('#navBook').textContent = bookOf(store.book).shortName || bookOf(store.book).name;
    $('#navPool').textContent = Object.keys(p.learned).filter(w => p.learned[w]).length;
    $('#navToday').textContent = todayLabel();
    $$('.nav__item').forEach(b => {
      const n = b.dataset.nav; if(!n) return;
      b.classList.toggle('nav__item--active', n === store.view || (store.view === 'practice' && store.session && sessionSourceView(store.session) === n) || (store.view === 'detail' && store.detailWord && n === store.returnView));
    });
    $('#backBtn').disabled = navStack.length === 0;
    $('#backBtn').style.opacity = navStack.length ? '1' : '.35';
    $('#crumb').innerHTML = crumbHTML();
    content.innerHTML = viewHTML();
    if(opts.steady){
      const pg = $('.page', content);
      if(pg) pg.classList.add('page--steady');
    }
    renderPop();
    postRender();
    syncAutoVoice();
    // 列表正文是在 postRender 里才填充的；必须等内容撑开滚动高度后再还原位置，
    // 否则浏览器会把过早设置的 scrollTop 截断为 0（切教材又闪回顶部）。
    content.scrollTop = keepScroll;
    if(EXPERIENCE.theme) EXPERIENCE.hydrateIcons(content);
    if(opts.steady){
      ['pside', 'study-side'].forEach(cls => {
        const el = $('.' + cls, content);
        if(el && typeof innerScroll[cls] === 'number') el.scrollTop = innerScroll[cls];
      });
      const tabs = $('#wlTabs', content);
      if(tabs && typeof innerScroll.wlTabs === 'number') tabs.scrollLeft = innerScroll.wlTabs;
    }
  }
  function crumbHTML(){
    const b = bookOf(store.book).name;
    const view = store.view;
    const parts = [];
    parts.push('<span>学习</span>', '<span class="csep">/</span>', '<span>单词</span>', '<span class="csep">/</span>');
    if(view === 'books') parts.push('<b>切换词书</b>');
    else if(view === 'detail') parts.push('<span>'+esc(b)+'</span>', '<span class="csep">/</span>', '<b>'+esc(store.detailWord || '')+'</b>');
    else if(view === 'practice') parts.push('<span>'+esc(b)+'</span>', '<span class="csep">/</span>', '<b>'+esc(store.session ? store.session.label : '练习')+'</b>');
    else {
      parts.push('<span>'+esc(b)+'</span>', '<span class="csep">/</span>');
      const names = { wordlist:'总词表', pool:'已学词', today:'今日学习', review:'复习', random:'随机复习', recent:'近期复习', free:'自由练习' };
      parts.push('<b>'+esc(names[view] || '单词')+'</b>');
    }
    return parts.join('');
  }
  function sessionSourceView(s){
    if(!s) return '';
    if(s.kind === 'today') return 'today';
    if(s.kind === 'review') return 'review';
    if(s.kind === 'recent') return 'recent';
    if(s.kind === 'random') return 'random';
    if(s.kind === 'free') return 'free';
    return '';
  }
  function viewHTML(){
    switch(store.view){
      case 'wordlist': return viewWordlist();
      case 'detail': return viewDetail();
      case 'pool': return viewPool();
      case 'books': return viewBooks();
      case 'today': return viewToday();
      case 'practice': return viewPractice();
      case 'review': return viewReview();
      case 'recent': return viewRecent();
      case 'random': return viewRandom();
      case 'free': return viewFree();
      default: return viewWordlist();
    }
  }
  function nav(view, optsNoResume){
    if(window.innerWidth <= 720) narrowSideDefault = true;
    if(openingActive || openingScheduled) openingCancel();
    if(['today','review','recent','random'].includes(view)) { /* handled below */ }
    // 切回来源页时，如果该页还有未完成的练习，直接回到练习现场（不丢进度、不刷新）
    const s = store.session;
    if(!optsNoResume && s && !s.done && s.kind === view && ['today','review','recent','random','free'].includes(view)){
      view = 'practice';
    }
    if(store.view !== view){
      // 记录来源页的滚动位置。列表/详情是整页重绘，不记录的话返回时会落回顶部。
      const listContent = $('#content');
      navStack.push({view:store.view, scrollTop: listContent ? listContent.scrollTop : 0});
      if(navStack.length > 30) navStack.shift();
    }
    if(view === 'today') enterToday();
    if(view === 'detail' && store.view !== 'wordlist' && !['pool','wordlist'].includes(store.view)) store.returnView = 'wordlist';
    store.view = view; popOpen = false; store.ui.popOpen = false; save(); render();
    if(serverMode){
      const bid = store.book;
      if(view === 'review'){
        api('GET', '/api/word-module/books/' + encodeURIComponent(bid) + '/review/plan').then(res => {
          if(res && res.ok && res.data){
            const pp = store.books[bid];
            if(pp && pp.daily) pp.daily.reviewWords = (res.data.words || []).slice();
            if(store.view === 'review' && store.book === bid) render({ steady: true });
          }
        });
      } else if(view === 'random'){
        api('GET', '/api/word-module/books/' + encodeURIComponent(bid) + '/random/plan').then(res => {
          if(res && res.ok && res.data){
            const pp = store.books[bid];
            if(pp && pp.daily) pp.daily.randomWords = (res.data.words || []).slice();
            if(store.view === 'random' && store.book === bid) render({ steady: true });
          }
        });
      }
    }
  }
  function back(){
    if(openingActive || openingScheduled) openingCancel();
    const prev = navStack.pop();
    let restoreScroll = 0;
    if(prev) store.view = prev.view;
    else store.view = 'wordlist';
    if(prev && typeof prev.scrollTop === 'number') restoreScroll = prev.scrollTop;
    if(store.view === 'today') enterToday();
    popOpen = false; store.ui.popOpen = false; save(); render({ restoreScroll });
  }
  function enterToday(){
    const p = curProg();
    reconcileToday(p);
    if(p.daily.words.length === 0) p.daily.phase = 'done';
    autoSkipPackIfOff(p);
    save();
  }
  function autoSkipPackIfOff(p){
    const d = p.daily;
    if((packAnimMode() !== 'off' && !reduceMotion()) || !d || !d.words || !d.words.length || d.torn) return;
    if(d.phase && d.phase !== 'new') return;
    // 关闭开包动效，或系统要求减少动态效果：不展示卡包页，直接进入逐词学习；同样持久化今日已开包状态。
    d.torn = true; d.i = 0;
    if(serverMode){
      const bid = store.book;
      api('POST', '/api/word-module/books/' + encodeURIComponent(bid) + '/today/tear').then(res => {
        if(res && res.ok && res.data) applyDailyFromServer(bid, res.data);
      });
    }
  }
  function openDetail(w, from){
    store.detailWord = w; store.returnView = from || store.view;
    nav('detail');
    // 进入词条详情的自动朗读统一由 render() → syncAutoVoice() 触发。
  }
  function openSession(s){
    if(store.view !== 'practice') navStack.push({view:store.view});
    store.session = s; store.view = 'practice'; save(); render();
  }

  /* ---------- 总词表 ---------- */
  function viewWordlist(){
    const id = store.book, p = getProg(id), list = allWords(id);
    const totalL = list.filter(x => p.learned[x.w]).length;
    const hasPhrasebook = id !== 'phrases' && BOOKS.some(b => b.id === 'phrases');
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>总词表 <span class="cap">TOTAL LIST</span></h2>'+
      '<p class="sub">'+esc(bookOf(id).name)+' · '+list.length+' / '+bookOf(id).total+' 词 · 按词书顺序学</p></div>'+
      '<div class="head-actions">'+(hasPhrasebook?'<button class="btn btn--sm" data-act="open-phrasebook" type="button">常用词组 →</button>':'')+'<span class="chip">已学 '+totalL+' / '+list.length+'</span></div></div>'+
      '<div class="panel">'+
        '<div class="panel__bar"><div class="panel__title">词表</div><div class="head-actions">'+
        '<button class="btn btn--sm" data-nav="today">今日学习</button>'+
        '<button class="btn btn--sm" data-nav="review">复习</button>'+
        '<button class="btn btn--sm" data-nav="random">随机复习</button>'+
        '<button class="btn btn--sm" data-nav="free">自由练习</button></div></div>'+
        '<div class="tabs" id="wlTabs">'+wlTabsHTML()+'</div>'+
        '<div class="wtools">'+
          '<label class="search"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'+
          '<input id="wlSearch" type="search" placeholder="'+esc(TXT.searchPlaceholder)+'" aria-label="搜索单词" value="'+esc(store.ui.search || '')+'"></label>'+
          '<button class="gearbtn" id="gearList" data-act="gear-list" aria-expanded="'+!!popOpen+'"><i>⚙</i> '+wlGearLabel()+'</button>'+
        '</div>'+
        '<div class="wmeta"><span id="wlMeta"></span><span>'+esc(displayLabel())+'</span></div>'+
        '<div id="wlBody" class="wbody"></div>'+
      '</div></div>';
  }
  function wlGroups(){
    const gs = Math.max(5, Number(store.ui.groupSize) || 20);
    return gs;
  }
  function posCellHTML(o){
    const label = POS_CN[o.pos] || '';
    if(!label && LANG.labels.explicitMissing){
      return '<span class="wrow__pos wrow__pos--missing" title="'+esc(TXT.posMissing || '词性未收录')+'">待补</span>';
    }
    return '<span class="wrow__pos" style="--pos:'+(POS_COLOR[o.pos]||'var(--brand)')+'">'+esc(label)+'</span>';
  }
  function wlFiltered(){
    const id = store.book, p = getProg(id);
    const list = allWords(id).map((o, i) => ({ o, idx: i }));
    const q = (store.ui.search || '').trim().toLowerCase();
    let arr = list.filter(x => {
      if(q && !(x.o.w.toLowerCase().includes(q) || x.o.m.toLowerCase().includes(q) || x.o.uk.toLowerCase().includes(q))) return false;
      const st = stateOf(p, x.o.w)[1];
      if(store.ui.display === 'learned' && st !== 'st--ok') return false;
      if(store.ui.display === 'unlearned' && st === 'st--ok') return false;
      return true;
    });
    if(store.ui.sort === 'alpha') arr.sort((a,b) => a.o.w.localeCompare(b.o.w));
    else arr.sort((a,b) => (LEVEL_ORDER[a.o.lv]||9) - (LEVEL_ORDER[b.o.lv]||9) || a.idx - b.idx);
    return arr;
  }
  function wlTabsHTML(){
    const id = store.book, list = allWords(id);
    const gs = wlGroups(), bs = Math.max(1, Number(store.ui.bigGroups) || 10);
    const perPage = gs * bs;
    const bigCount = Math.max(1, Math.ceil(list.length / perPage));
    let h = '<button class="tab" data-act="wl-tab" data-tab="0" role="tab" aria-selected="'+(Number(store.ui.listTab)===0)+'">总词表</button>';
    for(let i = 0; i < bigCount; i++) h += '<button class="tab" data-act="wl-tab" data-tab="'+(i+1)+'" role="tab" aria-selected="'+(Number(store.ui.listTab)===i+1)+'">第 '+(i+1)+' 大组</button>';
    if(Number(store.ui.listTab) > bigCount) store.ui.listTab = 0;
    return h;
  }
  function wlRenderBody(){
    const id = store.book, p = getProg(id);
    const body = $('#wlBody'), meta = $('#wlMeta');
    if(!body) return;
    const gs = wlGroups(), bs = Math.max(1, Number(store.ui.bigGroups) || 10);
    const all = allWords(id);
    let arr = wlFiltered();
    const tab = Number(store.ui.listTab) || 0;
    if(tab > 0){
      const perPage = gs * bs;
      const from = (tab-1)*perPage, to = from + perPage;
      arr = arr.slice(from, to);
    }
    if(meta) meta.textContent = arr.length + ' 词 · 已学 ' + all.filter(x => p.learned[x.w]).length;
    if(!arr.length){
      const q = (store.ui.search || '').trim();
      const canTryPhrases = q && id !== 'phrases' && BOOKS.some(b => b.id === 'phrases');
      body.innerHTML = '<div class="empty"><b>没有匹配的词</b>换一个关键词，或在 ⚙ 里把“显示”改成“全部”。'+
        (canTryPhrases ? '<div style="margin-top:12px"><button class="btn btn--sm" data-act="open-phrasebook" type="button">去“常用词组”里查找 “'+esc(q)+'” →</button></div>' : '')+
        '</div>';
      return;
    }
    const two = store.ui.layout === 'two';
    const groups = new Map();
    arr.forEach((x, pos) => {
      const gi = Math.floor(pos / gs) + 1;
      if(!groups.has(gi)) groups.set(gi, []);
      groups.get(gi).push({ x, pos });
    });
    const gsArr = Array.from(groups.entries()).sort((a,b) => a[0]-b[0]);
    body.className = 'wbody' + (two ? ' words--two' : '');
    let h = '';
    gsArr.forEach(([gi, rows]) => {
      const from = (gi - 1) * gs + 1, to = Math.min(gi * gs, arr.length);
      h += '<div class="wgroup"><div class="group">第 '+gi+' 组 · '+from+'–'+to+'</div>';
      rows.forEach(r => {
        const x = r.x, o = x.o, st = stateOf(p, o.w), pos = r.pos;
        h += '<div class="wrow'+(two?' wrow--two':'')+'" role="button" tabindex="0" data-act="open-detail" data-w="'+esc(o.w)+'">'+
          '<span class="wrow__idx">'+pad2(pos+1)+'</span>'+
          '<span class="wrow__main"><b>'+esc(o.w)+'</b>'+(two ? '' : phonBtn(id, o.w))+'</span>'+
          posCellHTML(o)+
          '<span class="wrow__mean">'+esc(o.m)+'</span>'+
          '<span class="wrow__state '+st[1]+'">'+st[0]+'</span>'+
          '</div>';
      });
      h += '</div>';
    });
    body.innerHTML = h;
  }
  function wlGearLabel(){
    const m = { all:'全部', learned:'已学', unlearned:'未学' };
    return '显示：' + (m[store.ui.display] || '全部');
  }
  function displayLabel(){
    const s = store.ui.sort === 'alpha' ? '首字母' : '难易';
    const lay = store.ui.layout === 'two' ? '左右两栏' : '单列';
    return '排序：' + s + ' · 每组 ' + wlGroups() + ' 词 · ' + lay;
  }
  function renderPop(){
    const el = $('#pop');
    if(!popOpen || store.view !== 'wordlist'){ el.hidden = true; return; }
    el.hidden = false;
    const u = store.ui;
    el.innerHTML = '<div class="pop__row"><span>显示</span><span class="seg"><button data-act="ui-display" data-v="all" aria-pressed="'+(u.display==='all')+'">全部</button><button data-act="ui-display" data-v="learned" aria-pressed="'+(u.display==='learned')+'">已学</button><button data-act="ui-display" data-v="unlearned" aria-pressed="'+(u.display==='unlearned')+'">未学</button></span></div>'+
      '<div class="pop__row"><span>排序</span><span class="seg"><button data-act="ui-sort" data-v="level" aria-pressed="'+(u.sort==='level')+'">难易</button><button data-act="ui-sort" data-v="alpha" aria-pressed="'+(u.sort==='alpha')+'">首字母</button></span></div>'+
      '<div class="pop__row"><span>每组词数</span><input type="number" min="5" max="50" step="5" value="'+wlGroups()+'" data-act="ui-group-size" aria-label="每组词数"></div>'+
      '<div class="pop__row"><span>大组（每组小组数）</span><input type="number" min="1" max="20" value="'+(Number(u.bigGroups)||10)+'" data-act="ui-big-groups" aria-label="每大组小组数"></div>'+
      '<div class="pop__row"><span>排版</span><span class="seg"><button data-act="ui-layout" data-v="single" aria-pressed="'+(u.layout==='single')+'">单列</button><button data-act="ui-layout" data-v="two" aria-pressed="'+(u.layout==='two')+'">左右两栏</button></span></div>'+
      '<div class="pop__note">小组默认 20 词一组、组间留白，10 小组为一大组；这些也可以在 ⚙ 里随时改，不丢进度。</div>';
  }

  /* ---------- 已学词 ---------- */
  function poolUi(key, fallback){
    const v = store.ui ? store.ui[key] : undefined;
    return (v === undefined || v === null || v === '') ? fallback : v;
  }
  function poolSearchText(v){
    return String(v == null ? '' : v).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function poolTypeOf(o){
    const pos = String(o && o.pos || '').toLowerCase();
    if(pos === 'phrase' || pos === 'phr') return 'phrase';
    if(pos === 'abbr' || pos === 'abbrev') return 'abbr';
    return 'word';
  }
  // 已学词表：默认沿用词书原始顺序，再按筛选条件过滤和用户选择的排序展示。
  // 返回条目保留 idx（原词书位置），供默认排序和详情定位复用。
  function poolFiltered(){
    const id = store.book, p = getProg(id);
    const q = poolSearchText(poolUi('poolSearch', '').trim());
    const time = poolUi('poolTime', 'all');
    const type = poolUi('poolType', 'all');
    const wrongMode = poolUi('poolWrong', 'all');
    const now = today(), d7 = dayShift(now, -6), d30 = dayShift(now, -29);
    let arr = allWords(id).map((o, idx) => ({ o, idx })).filter(x => !!p.learned[x.o.w]);
    if(q){
      arr = arr.filter(x => {
        const o = x.o;
        return poolSearchText([o.w, o.m, o.uk, o.us].join(' ')).includes(q);
      });
    }
    if(time !== 'all'){
      arr = arr.filter(x => {
        const d = p.learnedAt[x.o.w] || '';
        if(time === 'today') return d === now;
        if(time === '7') return !!d && d >= d7;
        if(time === '30') return !!d && d >= d30;
        return true;
      });
    }
    if(type !== 'all') arr = arr.filter(x => poolTypeOf(x.o) === type);
    if(wrongMode !== 'all'){
      arr = arr.filter(x => {
        const wrong = (p.wrong[x.o.w] || 0) > 0;
        return wrongMode === 'wrong' ? wrong : !wrong;
      });
    }
    const sort = poolUi('poolSort', 'book');
    if(sort === 'alpha'){
      arr.sort((a,b) => a.o.w.localeCompare(b.o.w, undefined, { sensitivity: 'base' }) || a.idx - b.idx);
    } else if(sort === 'recent'){
      arr.sort((a,b) => (p.learnedAt[b.o.w] || '').localeCompare(p.learnedAt[a.o.w] || '') || a.idx - b.idx);
    } else if(sort === 'oldest'){
      arr.sort((a,b) => (p.learnedAt[a.o.w] || '9999-12-31').localeCompare(p.learnedAt[b.o.w] || '9999-12-31') || a.idx - b.idx);
    } else {
      arr.sort((a,b) => a.idx - b.idx);
    }
    return arr;
  }
  function poolFilteredCount(){ return poolFiltered().length; }
  function poolSortLabel(){
    const map = { book:'词书顺序', alpha:'首字母', recent:'最近学会', oldest:'最早学会' };
    return '排序：' + (map[poolUi('poolSort', 'book')] || map.book) + ' · 每组 ' + wlGroups() + ' 词';
  }
  function poolBigCount(count){
    const gs = wlGroups(), bs = Math.max(1, Number(store.ui.bigGroups) || 10);
    return Math.ceil(Math.max(0, Number(count) || 0) / (gs * bs));
  }
  function poolActiveTab(count){
    const n = poolBigCount(count), tab = Math.max(0, Number(store.ui.poolTab) || 0);
    return (n && tab >= 1 && tab <= n) ? tab : 0;
  }
  function poolTabsHTML(count){
    const bigCount = poolBigCount(count), tab = poolActiveTab(count);
    let h = '<button class="tab" data-act="pool-tab" data-tab="0" role="tab" aria-selected="'+(tab===0)+'">全部已学</button>';
    for(let i = 0; i < bigCount; i++) h += '<button class="tab" data-act="pool-tab" data-tab="'+(i+1)+'" role="tab" aria-selected="'+(tab===i+1)+'">第 '+(i+1)+' 大组</button>';
    return h;
  }
  function poolBodyHTML(){
    const id = store.book, p = getProg(id), arr = poolFiltered();
    const gs = wlGroups(), bs = Math.max(1, Number(store.ui.bigGroups) || 10), perPage = gs * bs;
    const tab = poolActiveTab(arr.length);
    store.ui.poolTab = tab;
    let shown = arr;
    if(tab > 0) shown = arr.slice((tab-1)*perPage, tab*perPage);
    if(!shown.length) return '';
    const groups = new Map();
    shown.forEach((x, pos) => {
      const gi = Math.floor(pos / gs) + 1;
      if(!groups.has(gi)) groups.set(gi, []);
      groups.get(gi).push({ x, pos });
    });
    let h = '';
    Array.from(groups.entries()).sort((a,b) => a[0]-b[0]).forEach(([gi, rows]) => {
      const from = (gi-1)*gs + 1, to = Math.min(gi*gs, shown.length);
      h += '<div class="wgroup"><div class="group">第 '+gi+' 组 · '+from+'–'+to+'</div>';
      rows.forEach(r => {
        const o = r.x.o, wrongN = p.wrong[o.w] || 0;
        h += '<div class="wrow wrow--pool" role="button" tabindex="0" data-act="open-detail" data-w="'+esc(o.w)+'" data-from="pool">'+
          '<span class="wrow__idx">'+pad2(r.pos+1)+'</span>'+
          '<span class="wrow__main"><b>'+esc(o.w)+'</b>'+phonBtn(id, o.w)+'</span>'+
          posCellHTML(o)+
          '<span class="wrow__mean">'+esc(o.m)+'</span>'+
          '<span class="wrow__state '+(wrongN>0?'st--wrong':'st--none')+'">'+esc(p.learnedAt[o.w]||'—')+' · 错 '+wrongN+'</span>'+
          '</div>';
      });
      h += '</div>';
    });
    return h;
  }
  function poolRenderBody(){
    const id = store.book, p = getProg(id), body = $('#poolBody'), meta = $('#poolMeta');
    if(!body) return;
    const total = allWords(id).filter(x => p.learned[x.w]).length;
    const arr = poolFiltered(), shown = poolBodyHTML();
    if(meta){
      const count = arr.length === total ? total + ' 词 · 已学 ' + total : '筛选后 ' + arr.length + ' / ' + total + ' 词';
      meta.innerHTML = '<span>'+esc(count)+'</span><span>'+esc(poolSortLabel())+'</span>';
    }
    body.className = 'wbody';
    if(shown){ body.innerHTML = shown; return; }
    if(!total){
      body.innerHTML = '<div class="empty"><b>还没有已学的词</b>做完今日学习（翻译 + 拼写都答对）就会自动进来；也可以在学习页点「记作已学」。</div>';
    } else {
      body.innerHTML = '<div class="empty"><b>没有符合条件的已学词</b>可以换个关键词，或清空搜索和筛选再看全部已学词。<div style="margin-top:12px"><button class="btn btn--sm" data-act="pool-reset" type="button">清空搜索与筛选</button></div></div>';
    }
  }
  function poolRefresh(resetTab){
    if(resetTab) store.ui.poolTab = 0;
    save();
    const tabs = $('#poolTabs');
    if(tabs){
      const sl = tabs.scrollLeft;
      tabs.innerHTML = poolTabsHTML(poolFilteredCount());
      tabs.scrollLeft = sl;
    }
    poolRenderBody();
  }
  function viewPool(){
    const id = store.book, p = getProg(id), list = allWords(id);
    const learned = list.filter(x => p.learned[x.w]);
    const recent7 = learned.filter(x => p.learnedAt[x.w] && p.learnedAt[x.w] >= dayShift(today(), -6)).length;
    const wrongN = learned.filter(x => (p.wrong[x.w] || 0) > 0).length;
    const opt = (val, cur, label) => '<option value="'+val+'"'+(cur===val?' selected':'')+'>'+label+'</option>';
    const sort = poolUi('poolSort', 'book'), time = poolUi('poolTime', 'all'), type = poolUi('poolType', 'all'), wrong = poolUi('poolWrong', 'all');
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>已学词 <span class="cap">LEARNED WORDS</span></h2><p class="sub">'+esc(bookOf(id).name)+' · 已经记下的词都在这里，可随时点开复习或点 '+SPK+' 听发音</p></div>'+
      '<div class="head-actions"><button class="btn btn--sm" data-nav="review">去复习</button></div></div>'+
      '<div class="statrow"><div class="stat"><b>'+learned.length+'</b><span>已学</span></div><div class="stat"><b>'+recent7+'</b><span>近七天学过</span></div><div class="stat"><b>'+wrongN+'</b><span>曾答错</span></div><div class="stat"><b>'+(list.length-learned.length)+'</b><span>还没学</span></div></div>'+
      '<div class="panel"><div class="panel__bar"><div class="panel__title">已学词表 <span class="cnt">按大组、小组分开查看</span></div></div>'+
      '<div class="tabs" id="poolTabs">'+poolTabsHTML(poolFilteredCount())+'</div>'+
      '<div class="wtools"><label class="search"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'+
      '<input id="poolSearch" type="search" placeholder="搜索已学词的英文、音标或中文…" aria-label="搜索已学词" value="'+esc(poolUi('poolSearch', ''))+'"></label></div>'+
      '<div class="pfilters" aria-label="已学词筛选与排序">'+
        '<label class="pfilter">排序<select id="poolSort">'+opt('book',sort,'词书顺序')+opt('alpha',sort,'首字母 A–Z')+opt('recent',sort,'最近学会')+opt('oldest',sort,'最早学会')+'</select></label>'+
        '<label class="pfilter">时间<select id="poolTime">'+opt('all',time,'全部时间')+opt('today',time,'今天')+opt('7',time,'近 7 天')+opt('30',time,'近 30 天')+'</select></label>'+
        '<label class="pfilter">类型<select id="poolType">'+opt('all',type,'全部类型')+opt('word',type,'单词')+opt('phrase',type,'词组')+opt('abbr',type,'缩写')+'</select></label>'+
        '<label class="pfilter">错题<select id="poolWrong">'+opt('all',wrong,'全部')+opt('wrong',wrong,'曾答错')+opt('clean',wrong,'没有答错')+'</select></label>'+
      '</div>'+
      '<div class="wmeta" id="poolMeta"></div>'+
      '<div id="poolBody" class="wbody"></div>'+
      '</div></div>';
  }

  /* ---------- 词条详情 ---------- */
  function viewDetail(){
    const id = store.book, w = store.detailWord;
    if(!w) return '<div class="empty">没有选中的词</div>';
    const o = wordOf(id, w), ex = (o.extra && o.extra.ex) || [], ph = (o.extra && o.extra.ph) || [], syn = (o.extra && o.extra.syn) || [];
    const hasPhon = phonVariants().some(v => variantShown(v) && phonValue(o, v));
    const caps = [o.pos === 'phrase' ? '词组' : (o.pos === 'abbr' ? '缩写' : '单词')];
    caps.push(hasPhon ? '读音' : '点读');
    caps.push('释义');
    if(ex.length) caps.push('例句');
    if(ph.length) caps.push(TXT.phrasesTitle || '短语');
    if(syn.length) caps.push(LANG.labels.synonyms || '近义词');
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>词条详情 <span class="cap">'+esc(w)+'</span></h2><p class="sub">'+esc(bookOf(id).name)+' · '+esc(caps.join(' + '))+'</p></div>'+
      '<div class="head-actions"><button class="btn btn--sm" data-act="back">← 返回上一页</button></div></div>'+
      wordCardHTML(id, w, {actions:true})+
      '</div>';
  }

  /* ---------- 切换词书 ---------- */
  function viewBooks(){
    let cards = '';
    BOOKS.forEach(b => {
      const p = getProg(b.id);
      const list = allWords(b.id);
      const totalN = Number(b.total) || list.length;
      const learned = list.length
        ? list.filter(x => p.learned[x.w]).length
        : Object.keys(p.learned || {}).filter(w => p.learned[w]).length;
      const on = b.id === store.book;
      cards += '<button class="book'+(on?' book--on':'')+'" data-act="select-book" data-id="'+b.id+'">'+
        '<h3>'+esc(b.name)+'</h3>'+
        '<div class="bmeta">'+esc(b.desc)+'</div>'+
        '<div class="bstat"><span><b>'+learned+'</b>已学</span><span><b>'+Math.max(0, totalN-learned)+'</b>未学</span><span><b>'+p.perDay+'</b>每日新词</span></div>'+
        '<div class="bcta">'+(on?'当前词书 · 点击进入总词表':'点击切换到这本词书 →')+'</div>'+
        '</button>';
    });
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>切换词书 <span class="cap">WORD BOOKS</span></h2><p class="sub">每本书各自独立：进度、每日新词、今日状态都分别计算</p></div></div>'+
      '<div class="books">'+cards+'</div>'+
      '<div class="panel sidebox"><b>词书说明</b>'+esc(TXT.bookLibraryNote)+'</div>'+
      '<details class="danger-zone" id="dangerZone">'+
        '<summary>学习数据管理</summary>'+
        '<div class="danger-zone__body"><div><b>重置当前词书进度</b><p>仅清除《'+esc(bookOf(store.book).name)+'》的学习记录、复习计划和今日状态，其他词书的进度不受影响。此操作无法撤销。</p></div>'+
        '<button class="btn btn--sm danger-zone__btn" type="button" data-act="ask-reset">重置当前词书进度…</button></div>'+
      '</details>'+
      '</div>';
  }

  /* ---------- 今日学习 ---------- */
  function viewToday(){
    const id = store.book, p = getProg(id), d = p.daily;
    reconcileToday(p);
    autoSkipPackIfOff(p);
    if(!d.words.length){
      return viewDone(id, p, d, '这本书的词已全部学会', '换一本词书，或去自由练习复习。');
    }
    if(d.phase === 'done') return viewTodayDone(p, d);
    if(d.phase === 'learned') return viewConsolidate(p, d);
    if(!d.torn) return viewPack(p, d);
    return viewStudy(p, d);
  }
  function viewPack(p, d){
    const savedTear = (store.ui.packTear && store.ui.packTear.book === store.book && store.ui.packTear.date === d.date) ? Number(store.ui.packTear.px) || 0 : 0;
    const initTear = Math.max(0, Math.min(252, savedTear));
    const initP = Math.max(0, Math.min(1, initTear / 252));
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>今日学习 <span class="cap">'+esc(bookOf(store.book).name)+'</span></h2><p class="sub">按住封口向右撕开今日词卡包，撕开后就进入学习页（今天 '+d.words.length+' 个新词）</p></div>'+
      '<div class="head-actions"><button class="btn btn--sm" data-nav="wordlist">回总词表</button></div></div>'+
      '<div class="packstage"><div class="packwrap">'+
        '<button class="pack" id="pack" type="button" aria-label="今日词卡包，按住向右拖动撕开" data-tear-px="'+initTear+'" style="--tear:'+initTear+'px;--tearP:'+initP+'">'+
          '<span class="pack__tear-guide" aria-hidden="true">按住封口向右撕开 <b>→</b></span>'+
          '<span class="pack__foil"></span>'+
          '<span class="pack__seal pack__seal--bottom"></span>'+
          '<span class="pack__tear"></span>'+
          '<span class="pack__seal pack__seal--top"><span class="seal__peel"></span><span class="seal__rest"></span></span>'+
          '<span class="pack__body">'+
            '<span class="pack__word">'+(LANG.theme ? '<span class="pack__mon" data-theme-icon="pack"></span>' : 'DEEPSPACE')+'</span>'+
            '<span class="pack__title">今日词卡</span>'+
            '<span class="pack__star"></span>'+
            '<span class="pack__meta">'+d.words.length+' 个新词</span>'+
            '<span class="pack__meta-sub">拖多少撕多少 · 撕开不可逆</span>'+
          '</span>'+
          '<span class="pack__pull" id="packPull" data-state="ready">按住拖动</span>'+
        '</button>'+
      '</div></div>'+
      '<p class="hint"><span class="kbd">按住拖动</span> 按住封口向右撕开 <span class="kbd">空格</span> 或 点击也可直接撕开</p>'+
      '</div>';
  }
  function viewStudy(p, d){
    const id = store.book, list = d.words;
    if(d.i < 0) d.i = 0; if(d.i > list.length-1) d.i = list.length-1;
    const w = list[d.i];
    // 开包动画播放期间只渲染学习页作背景，不提前标记「已看」
    if(!openingActive){
      if(!d.viewed[w]){
        d.viewed[w] = true;
        if(list.filter(x => d.viewed[x]).length === list.length && d.phase !== 'done') d.phase = 'learned';
        save();
      }
      if(serverMode){
        d._sentViewed = d._sentViewed || {};
        if(!d._sentViewed[w]){
          d._sentViewed[w] = true;
          const bid = store.book;
          api('POST', '/api/word-module/books/' + encodeURIComponent(bid) + '/today/view', { word: w }).then(res => {
            if(res && res.ok && res.data){
              applyDailyFromServer(bid, res.data);
              if(store.view === 'today' && !openingActive) render({ steady: true });
            }
          });
        }
      }
    }
    const viewedN = list.filter(x => d.viewed[x]).length;
    const allViewed = viewedN === list.length;
    let side = '';
    list.forEach((x, i) => {
      const o = wordOf(id, x);
      side += '<div class="srow'+(i===d.i?' cur':'')+(d.viewed[x]?' done':'')+'" data-act="study-jump" data-i="'+i+'" role="button" tabindex="0">'+
        '<span class="sidx">'+(i+1)+'</span><b>'+esc(x)+'</b><span class="sph">'+esc((phonVariants().filter(variantShown)[0] && phonValue(o, phonVariants().filter(variantShown)[0])) || o.uk || '')+'</span>'+
        '<button class="speak sspk" data-act="speak" data-text="'+esc(x)+'" data-lang="'+esc(LANG.speech.defaultTag)+'" aria-label="播放发音">'+SPK+'</button></div>';
    });
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>今日学习 <span class="cap">'+esc(bookOf(id).name)+' · 学习</span></h2><p class="sub">按学习流程逐词过一遍，全部看完才能进巩固阶段；中途切走再回来会停在这一词</p></div>'+
      '<div class="head-actions"><span class="chip">第 '+(d.i+1)+' / '+list.length+'</span><button class="btn btn--sm" data-nav="wordlist">返回总词表</button></div></div>'+
      '<div class="study-grid">'+
        '<div class="study-main">'+
          wordCardHTML(id, w, {actions:true})+
          '<div class="study-foot">'+
            '<button class="btn" data-act="study-prev" '+(d.i<=0?'disabled':'')+'>← 上一个</button>'+
            '<span class="prog">已看 '+viewedN+' / '+list.length+'</span>'+
            '<span class="sp"></span>'+
            '<button class="btn" data-act="study-next" '+(d.i>=list.length-1?'disabled':'')+'>下一个 →</button>'+
            '<button class="btn btn--gold" data-act="finish-study" '+(allViewed?'':'disabled')+'>完成学习，去巩固 →</button>'+
          '</div>'+
          '<p class="hint"><span class="kbd">←</span> <span class="kbd">→</span> 切换词条 <span class="kbd">Esc</span> 回总词表</p>'+
        '</div>'+
        '<aside class="study-side panel">'+
          '<div class="side-title">今日词 <span class="cnt">'+list.length+' 个</span></div>'+
          '<div class="side-sub">已看 '+viewedN+' / '+list.length+' · 点词条可跳转</div>'+
          '<div class="slist">'+side+'</div>'+
          '<div class="sidebox"><b>'+esc(TXT.wordCardPhonTitle)+'</b>'+esc(TXT.wordCardPhonNote)+'</div>'+
        '</aside>'+
      '</div></div>';
  }
  function viewConsolidate(p, d){
    const id = store.book;
    const n = d.words.length;
    const tn = d.words.filter(w => d.transOk[w]).length;
    const sn = d.words.filter(w => d.spellOk[w]).length;
    const learnedN = d.words.filter(w => p.learned[w]).length;
    let rows = '';
    d.words.forEach(w => {
      const o = wordOf(id, w);
      rows += '<div class="srow" data-act="open-detail" data-w="'+esc(w)+'" role="button" tabindex="0">'+
        '<b>'+esc(w)+'</b><span class="sph">'+esc(o.uk)+'</span>'+
        '<button class="speak sspk" data-act="speak" data-text="'+esc(w)+'" data-lang="'+esc(LANG.speech.defaultTag)+'" aria-label="播放发音">'+SPK+'</button>'+
        '<span class="pstate">'+(p.learned[w] ? '已学' : (d.transOk[w]?'翻译✓ ':'')+(d.spellOk[w]?'拼写✓':''))+'</span></div>';
    });
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>今日学习 <span class="cap">'+esc(bookOf(id).name)+' · 巩固</span></h2><p class="sub">翻译（'+esc(TXT.translateBadge)+'）和拼写（'+esc(TXT.spellBadge)+'）都要过；两个都答对才自动判定为「学会」；可随意切换，中途离开会停在原处</p></div>'+
      '<div class="head-actions"><span class="chip">学会 '+learnedN+' / '+n+'</span>'+(resumeHTML('today')||'')+'<button class="btn btn--sm" data-nav="wordlist">回总词表</button></div></div>'+
      '<div class="cards2">'+
        '<div class="modecard"><div class="mcard"><span class="mcard__ic">译</span><span class="modecard__t">翻译</span><span class="mbadge">'+esc(TXT.translateBadge)+'</span></div>'+
          '<div class="modecard__d">'+esc(TXT.translateDesc)+'</div>'+
          '<div class="progbar"><i style="width:'+(n?Math.round(tn/n*100):0)+'%"></i></div>'+
          '<div class="modecard__m">已答对 '+tn+' / '+n+'</div>'+
          '<button class="btn btn--gold go" data-act="start-consolidate" data-mode="translate">'+(tn?'继续翻译 →':'开始翻译 →')+'</button></div>'+
        '<div class="modecard"><div class="mcard"><span class="mcard__ic">拼</span><span class="modecard__t">拼写</span><span class="mbadge">'+esc(TXT.spellBadge)+'</span></div>'+
          '<div class="modecard__d">'+esc(TXT.spellDesc)+'</div>'+
          '<div class="progbar"><i style="width:'+(n?Math.round(sn/n*100):0)+'%"></i></div>'+
          '<div class="modecard__m">已答对 '+sn+' / '+n+'</div>'+
          '<button class="btn btn--gold go" data-act="start-consolidate" data-mode="spell">'+(sn?'继续拼写 →':'开始拼写 →')+'</button></div>'+
      '</div>'+
      '<div class="panel"><div class="panel__bar"><div class="panel__title">今日词 <span class="cnt">'+n+' 词 · 点开可看详情</span></div></div><div class="slist">'+rows+'</div></div>'+
      '<p class="hint"><span class="kbd">提示</span> 手动标记「学会 / 取消」是最高权限，一定会覆盖自动判定，下次进入重新计算。</p>'+
      '</div>';
  }
  function viewTodayDone(p, d){
    const id = store.book, n = d.words.length;
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>今日学习 <span class="cap">'+esc(bookOf(id).name)+' · 完成</span></h2></div></div>'+
      '<div class="panel donehero">'+
        '<div class="ring">✓</div>'+
        '<h3>今日学习完成</h3>'+
        '<p>今天 '+n+' 个新词已全部学会，明天会自动从下一个位置继续出词。也可以现在去复习巩固，或者回总词表看看。</p>'+
        '<div class="head-actions"><button class="btn btn--gold" data-nav="review">去复习</button><button class="btn" data-nav="wordlist">回总词表</button><button class="btn" data-nav="pool">看已学词</button></div>'+
      '</div>'+
      '<div class="panel"><div class="panel__bar"><div class="panel__title">今日新词 <span class="cnt">'+n+' 词</span></div></div><div class="chips">'+d.words.map(w => '<span class="chtag ok">'+esc(w)+'</span>').join('')+'</div></div>'+
      '</div>';
  }
  function viewDone(id, p, d, title, sub){
    return '<div class="page"><div class="panel donehero"><div class="ring">✓</div><h3>'+esc(title)+'</h3><p>'+esc(sub)+'</p>'+
      '<div class="head-actions"><button class="btn btn--gold" data-nav="review">去复习</button><button class="btn" data-nav="wordlist">回总词表</button></div></div></div>';
  }

  /* ---------- 复习组合 ---------- */
  function learnedList(id, p){
    return allWords(id).map(x => x.w).filter(w => p.learned[w]);
  }
  function composeReview(id, p){
    const total = Math.max(5, Math.min(100, Number(p.reviewTotal) || 30));
    const pool = learnedList(id, p);
    if(!pool.length) return [];
    const set = new Set(pool), picked = [];
    const push = w => { if(w && !picked.includes(w) && set.has(w) && picked.length < total) picked.push(w); };
    const t = today();
    const todayLearned = pool.filter(w => p.learnedAt[w] === t);
    const q1 = Math.round(total * 0.2);
    todayLearned.slice(0, q1).forEach(push);
    const wrongPool = pool.filter(w => (p.wrong[w] || 0) > 0).sort((a,b) => (p.wrong[b]||0) - (p.wrong[a]||0));
    const q2 = Math.round(total * 0.2);
    let took2 = 0;
    for(const w of wrongPool){ if(took2 >= q2) break; if(!picked.includes(w)){ push(w); took2++; } }
    const y = dayShift(t, -1);
    const v1 = pool.slice().sort((a,b) => {
      const ay = (p.wrongAt[a] === y) ? 0 : 1, by = (p.wrongAt[b] === y) ? 0 : 1;
      if(ay !== by) return ay - by;
      return (p.learnedAt[a] || '').localeCompare(p.learnedAt[b] || '');
    });
    v1.forEach(push);
    pool.forEach(push);
    return picked;
  }
  function ensureReviewWords(id, p){
    if(!p.daily.reviewWords){ p.daily.reviewWords = composeReview(id, p); save(); }
    return p.daily.reviewWords;
  }
  function mixStats(id, p){
    const total = Math.max(5, Math.min(100, Number(p.reviewTotal) || 30));
    const words = ensureReviewWords(id, p);
    const t = today();
    const nToday = words.filter(w => p.learnedAt[w] === t).length;
    const nWrong = words.filter(w => (p.wrong[w] || 0) > 0).length;
    const nV1 = words.length - nToday - nWrong;
    return { total, words, nToday, nWrong, nV1: Math.max(0, nV1) };
  }
  function reviewCardsHTML(kind, label){
    return '<div class="cards2" style="grid-template-columns:repeat(4,minmax(0,1fr))">'+
        card(kind,'study','学习','按学习流程逐词过：中文直接显示；认识/不认识自评可点可不点','学习')+
      card(kind,'translate','翻译','英 → 中：看英文单词，4 个中文选项，选中立即显示对错与答案','翻译')+
      card(kind,'spell','拼写','中 → 英：看中文释义（可听音），逐字母写出单词','拼写')+
      (kind === 'review' ? '<button class="modecard" data-nav="recent"><div class="mcard"><span class="mcard__ic">时</span><span class="modecard__t">近期复习</span><span class="mbadge">近 7 天</span></div><div class="modecard__d">最近七天学会的词单独成组，与复习、随机复习区分开。</div><div class="modecard__m">自然日 · 含今天</div><span class="btn go">进入近期复习 →</span></button>' : '')+
      '</div>';
    function card(k, mode, title, desc, btn){
      return '<button class="modecard" data-act="start-'+k+'" data-mode="'+mode+'"><div class="mcard"><span class="mcard__ic">'+(mode==='study'?'读':mode==='translate'?'译':'拼')+'</span><span class="modecard__t">'+title+'</span><span class="mbadge">'+label+'</span></div><div class="modecard__d">'+desc+'</div><span class="btn go">'+btn+' →</span></button>';
    }
  }
  function viewReview(){
    const id = store.book, p = getProg(id);
    const pool = learnedList(id, p);
    const m = mixStats(id, p);
    const recent7 = pool.filter(w => p.learnedAt[w] && p.learnedAt[w] >= dayShift(today(), -6)).length;
    let list = '';
    m.words.forEach((w, i) => {
      const o = wordOf(id, w);
      const tags = (p.learnedAt[w]===today()?'今日学会 ':'') + ((p.wrong[w]||0)>0?'错 '+(p.wrong[w]||0)+' 次':'');
      list += '<div class="srow" data-act="open-detail" data-w="'+esc(w)+'" role="button" tabindex="0"><span class="sidx">'+(i+1)+'</span><b>'+esc(w)+'</b><span class="sph">'+esc(o.uk || '点读')+'</span>'+
        '<button class="speak sspk" data-act="speak" data-text="'+esc(w)+'" data-lang="'+esc(LANG.speech.defaultTag)+'" aria-label="朗读 '+esc(w)+'">'+SPK+'</button>'+
        '<span class="pstate">'+esc(tags)+'</span></div>';
    });
    const resume = resumeHTML('review');
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>复习 <span class="cap">'+esc(bookOf(id).name)+'</span></h2><p class="sub">复习池 = 学会的词（'+pool.length+' 个）；今天复习 '+m.total+' 个字：20% 今日学会 + 20% 错词 + 60% V1 算法</p></div>'+
      '<div class="head-actions">'+(resume||'')+'<button class="btn btn--sm" data-nav="wordlist">回总词表</button></div></div>'+
      '<div class="statrow">'+
        '<div class="stat"><b>'+pool.length+'</b><span>已学词</span></div>'+
        '<div class="stat"><b>'+m.words.length+'</b><span>今日复习词</span></div>'+
        '<div class="stat"><b>'+recent7+'</b><span>近七天学会</span></div>'+
        '<div class="stat"><b>'+m.total+'</b><span>今日复习总数</span></div>'+
      '</div>'+
      '<div class="panel" style="padding:14px 18px">'+
        '<div class="panel__bar"><div class="panel__title">今日复习构成 <span class="cnt">学习 / 翻译 / 拼写共用同一批词</span></div>'+
        '<div style="display:flex;align-items:center;gap:8px"><span style="font-size:11.5px;color:var(--ink-3)">今日复习总数</span><span class="stepctl"><button data-act="review-total" data-d="-5">−</button><b>'+m.total+'</b><button data-act="review-total" data-d="5">+</button></span></div></div>'+
        '<div class="mixbar"><span class="m1">20% 今日学会 · '+m.nToday+'</span><span class="m2">20% 错词 · '+m.nWrong+'</span><span class="m3">60% V1 算法 · '+m.nV1+'</span></div>'+
        '<div style="font-size:11px;color:var(--ink-4);line-height:1.7;margin-top:8px">今日已学不足或用完时自动用其余词补足；错词多的优先；按学习顺序从前往后，昨天复习错的优先。随机复习会用智能间隔安排。</div>'+
      '</div>'+
      reviewCardsHTML('review', '同批词')+
      '<div class="panel"><div class="panel__bar"><div class="panel__title">本次复习词 <span class="cnt">'+m.words.length+' 词</span></div></div>'+
        (m.words.length ? '<div class="slist">'+list+'</div>' : '<div class="empty"><b>还没有可复习的词</b>复习池只收录「已学会」的词。先去今日学习学会一些词，再回来复习。<div style="margin-top:12px"><button class="btn btn--gold btn--sm" data-nav="today">去今日学习 →</button></div></div>')+
      '</div>'+
      '</div>';
  }
  function resumeHTML(kind){
    const s = store.session;
    if(!s || s.done || s.kind !== kind) return '';
    return '<button class="btn btn--sm" data-act="resume-session">继续上次：'+esc(s.label)+'</button>';
  }
  function viewRecent(){
    const id = store.book, p = getProg(id);
    const from = dayShift(today(), -6);
    const words = learnedList(id, p).filter(w => p.learnedAt[w] && p.learnedAt[w] >= from)
      .sort((a,b) => (p.learnedAt[b]||'').localeCompare(p.learnedAt[a]||''));
    let list = '';
    words.forEach(w => {
      const o = wordOf(id, w);
      list += '<div class="srow" data-act="open-detail" data-w="'+esc(w)+'" role="button" tabindex="0"><b>'+esc(w)+'</b><span class="sph">'+esc(o.uk || '点读')+'</span>'+
        '<button class="speak sspk" data-act="speak" data-text="'+esc(w)+'" data-lang="'+esc(LANG.speech.defaultTag)+'" aria-label="朗读 '+esc(w)+'">'+SPK+'</button><span class="pstate">'+esc(p.learnedAt[w]||'')+'</span></div>';
    });
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>近期复习 <span class="cap">近 7 天</span></h2><p class="sub">'+esc(bookOf(id).name)+' · 最近七天学会的词（自然日，含今天），与复习、随机复习分开统计</p></div>'+
      '<div class="head-actions">'+(resumeHTML('recent')||'')+'<button class="btn btn--sm" data-nav="review">回复习</button></div></div>'+
      '<div class="statrow"><div class="stat"><b>'+words.length+'</b><span>近七天学会</span></div><div class="stat"><b>'+esc(from)+'</b><span>起始日</span></div><div class="stat"><b>'+esc(today())+'</b><span>今天</span></div><div class="stat"><b>7</b><span>天窗口</span></div></div>'+
      '<div class="cards2" style="grid-template-columns:repeat(3,minmax(0,1fr))">'+
        '<button class="modecard" data-act="start-recent" data-mode="study"><div class="mcard"><span class="mcard__ic">读</span><span class="modecard__t">学习</span><span class="mbadge">近 7 天</span></div><div class="modecard__d">按学习流程逐词看一遍。</div><span class="btn go">开始学习 →</span></button>'+
        '<button class="modecard" data-act="start-recent" data-mode="translate"><div class="mcard"><span class="mcard__ic">译</span><span class="modecard__t">翻译</span><span class="mbadge">近 7 天</span></div><div class="modecard__d">'+esc(TXT.translateShort)+'</div><span class="btn go">开始翻译 →</span></button>'+
        '<button class="modecard" data-act="start-recent" data-mode="spell"><div class="mcard"><span class="mcard__ic">拼</span><span class="modecard__t">拼写</span><span class="mbadge">近 7 天</span></div><div class="modecard__d">'+esc(TXT.spellShort)+'</div><span class="btn go">开始拼写 →</span></button></div>'+
      '<div class="panel"><div class="panel__bar"><div class="panel__title">近七天学会的词 <span class="cnt">'+words.length+' 词</span></div></div>'+
        (words.length ? '<div class="slist">'+list+'</div>' : '<div class="empty"><b>近七天还没有学会的词</b>去今日学习拿几个新词。</div>')+
      '</div></div>';
  }

  /* ---------- 随机复习（智能间隔） ---------- */
  function ensureRandomWords(id, p){
    const pool = learnedList(id, p);
    const cached = p.daily.randomWords;
    if(!Array.isArray(cached) || cached.some(w => !pool.includes(w))){
      const t = today();
      const due = pool.filter(w => !p.fsrs[w] || p.fsrs[w].due <= t)
        .sort((a,b) => ((p.fsrs[a]&&p.fsrs[a].due)||'').localeCompare((p.fsrs[b]&&p.fsrs[b].due)||''));
      let sel = due.length ? due : shuffle(pool);
      p.daily.randomWords = sel.slice(0, Math.max(5, Math.min(100, Number(p.reviewTotal) || 30)));
      save();
    }
    return p.daily.randomWords;
  }
  function fsrsDueCount(id, p){
    const t = today();
    return learnedList(id, p).filter(w => p.fsrs[w] && p.fsrs[w].due <= t).length;
  }
  function viewRandom(){
    const id = store.book, p = getProg(id);
    const pool = learnedList(id, p);
    const words = ensureRandomWords(id, p);
    let list = '';
    words.forEach(w => {
      const o = wordOf(id, w); const f = p.fsrs[w];
      list += '<div class="srow" data-act="open-detail" data-w="'+esc(w)+'" role="button" tabindex="0"><b>'+esc(w)+'</b><span class="sph">'+esc(o.uk || '点读')+'</span>'+
        '<button class="speak sspk" data-act="speak" data-text="'+esc(w)+'" data-lang="'+esc(LANG.speech.defaultTag)+'" aria-label="朗读 '+esc(w)+'">'+SPK+'</button>'+
        '<span class="pstate">下次复习 '+esc(f?f.due:'-')+'</span></div>';
    });
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>随机复习 <span class="cap">智能安排</span></h2><p class="sub">'+esc(bookOf(id).name)+' · 从已学词里抽取：到期越早越先，抽完后随机打乱；答对延长间隔、答错缩短</p></div>'+
      '<div class="head-actions">'+(resumeHTML('random')||'')+'<button class="btn btn--sm" data-act="random-shuffle">换一批</button><button class="btn btn--sm" data-nav="wordlist">回总词表</button></div></div>'+
      '<div class="statrow"><div class="stat"><b>'+pool.length+'</b><span>已学词</span></div><div class="stat"><b>'+fsrsDueCount(id,p)+'</b><span>待复习</span></div><div class="stat"><b>'+words.length+'</b><span>本批词数</span></div><div class="stat"><b>智能</b><span>复习节奏</span></div></div>'+
      '<div class="cards2" style="grid-template-columns:repeat(3,minmax(0,1fr))">'+
        '<button class="modecard" data-act="start-random" data-mode="study"><div class="mcard"><span class="mcard__ic">读</span><span class="modecard__t">学习</span><span class="mbadge">智能</span></div><div class="modecard__d">按学习流程逐词看一遍。</div><span class="btn go">开始学习 →</span></button>'+
        '<button class="modecard" data-act="start-random" data-mode="translate"><div class="mcard"><span class="mcard__ic">译</span><span class="modecard__t">翻译</span><span class="mbadge">智能</span></div><div class="modecard__d">'+esc(TXT.translateShort)+'</div><span class="btn go">开始翻译 →</span></button>'+
        '<button class="modecard" data-act="start-random" data-mode="spell"><div class="mcard"><span class="mcard__ic">拼</span><span class="modecard__t">拼写</span><span class="mbadge">智能</span></div><div class="modecard__d">'+esc(TXT.spellShort)+'</div><span class="btn go">开始拼写 →</span></button></div>'+
      '<div class="panel"><div class="panel__bar"><div class="panel__title">本批词 <span class="cnt">'+words.length+' 词</span></div></div>'+
        (words.length ? '<div class="slist">'+list+'</div>' : '<div class="empty"><b>还没有已学的词</b>先去今日学习记下几个词。</div>')+
      '</div></div>';
  }

  /* ---------- 自由练习 ---------- */
  function viewFree(){
    const id = store.book, p = getProg(id);
    const list = allWords(id);
    const gs = wlGroups();
    const groups = [];
    for(let i = 0; i < list.length; i += gs){
      const chunk = list.slice(i, i+gs);
      groups.push({ idx: groups.length, from: i+1, to: Math.min(i+gs, list.length), words: chunk.map(x => x.w) });
    }
    if(!store.ui.freeGroups || !store.ui.freeGroups.length) store.ui.freeGroups = [0];
    let rows = '';
    groups.forEach(g => {
      const on = store.ui.freeGroups.includes(g.idx);
      rows += '<label class="checkrow"><span>第 '+(g.idx+1)+' 组 · '+g.from+'–'+g.to+'（'+g.words.length+' 词）</span><input type="checkbox" data-free-group="'+g.idx+'" '+(on?'checked':'')+'></label>';
    });
    const mode = store.ui.freeMode || 'spell';
    return '<div class="page">'+
      '<div class="pagehead"><div><h2>自由练习 <span class="cap">FREE PRACTICE</span></h2><p class="sub">'+esc(bookOf(id).name)+' · 按总词表的组选词，自选学习/拼写/翻译；不计入今日进度</p></div>'+
      '<div class="head-actions">'+(resumeHTML('free')||'')+'<button class="btn btn--sm" data-nav="wordlist">回总词表</button></div></div>'+
      '<div class="panel"><div class="panel__bar"><div class="panel__title">选择分组 <span class="cnt">每组 '+gs+' 词</span></div><span style="font-size:11px;color:var(--ink-4)">已选 '+store.ui.freeGroups.length+' / '+groups.length+' 组</span></div>'+
        rows+
        '<div class="panel__bar" style="margin-top:12px;margin-bottom:4px"><div class="panel__title">练习方式</div><span class="seg seg--dark"><button data-act="free-mode" data-mode="study" aria-pressed="'+(mode==='study')+'">学习</button><button data-act="free-mode" data-mode="translate" aria-pressed="'+(mode==='translate')+'">翻译</button><button data-act="free-mode" data-mode="spell" aria-pressed="'+(mode==='spell')+'">拼写</button></span></div>'+
        '<div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn btn--gold" data-act="start-free">开始自由练习 →</button></div>'+
      '</div>'+
      '<div class="panel sidebox"><b>选组规则</b>自由练习按总词表的小组（'+gs+' 词/组）选择任意组，可多选；结束后只记错词次数（供复习参考），不写今日新词与已学词。</div>'+
      '</div>';
  }

  /* ---------- 练习 / 会话 ---------- */
  function sessionOpts(s){
    const id = store.book;
    const cur = s.words[s.i];
    if(s._optWord === cur && s._opts) return s._opts;
    const o = wordOf(id, cur);
    // 干扰项按释义去重：不少词条共享同一个中文释义，甚至同词性仍完全相同。
    // 先取同词性、再跨词性补足；正确答案和已选干扰项的规范化释义都不再重复出现。
    const all = allWords(id);
    const meaningKey = x => String((x && x.m) || '').replace(/\s+/g, ' ').trim();
    const usedMeanings = new Set([meaningKey(o)]);
    const pickMeanings = (list, max) => {
      const out = [];
      for(const x of shuffle(list)){
        const key = meaningKey(x);
        if(!key || usedMeanings.has(key)) continue;
        usedMeanings.add(key);
        out.push(x.m);
        if(out.length >= max) break;
      }
      return out;
    };
    const samePos = all.filter(x => x.w !== cur && x.pos === o.pos);
    let others = pickMeanings(samePos, 3);
    if(others.length < 3){
      const rest = all.filter(x => x.w !== cur && x.pos !== o.pos);
      others = others.concat(pickMeanings(rest, 3 - others.length));
    }
    s._opts = shuffle([o.m].concat(others));
    s._optWord = cur;
    return s._opts;
  }
  async function startSession(o){
    const s = Object.assign({
      id:null, _server:false, localOnly:false, groups:null, group_size:null, _answered:{},
      kind:'today', mode:'translate', words:[], label:'练习', back:'wordlist',
      i:0, answers:{}, sel:null, revealed:false, typed:'', wrongThis:0, skipped:false, done:false, startedAt:Date.now(), elapsedMs:0, _optWord:null, _opts:null,
      _spellMistakes:0, _spokeWrong:false
    }, o);
    s.elapsedMs = 0;
    if(serverMode && !s.localOnly){
      const id = store.book;
      const payload = { book_id: id, kind: s.kind, mode: s.mode, label: s.label, back: s.back };
      if(s.kind === 'free'){
        payload.groups = s.groups || store.ui.freeGroups || [0];
        payload.group_size = s.group_size || wlGroups();
      }
      const res = await api('POST', '/api/word-module/sessions', payload);
      if(res && res.ok && res.data){
        const sd = res.data;
        s.id = sd.id; s._server = true;
        if(Array.isArray(sd.words) && sd.words.length) s.words = sd.words;
        if(sd.label) s.label = sd.label;
        if(sd.back) s.back = sd.back;
      }
    }
    openSession(s);
  }
  function answerRecord(s, w, ok){
    if(s.answers[w]) return;
    s.answers[w] = { ok: !!ok, wrong: s.wrongThis || 0 };
  }
  function applyAnswer(s, w, ok){
    s._answered = s._answered || {};
    if(s._answered[w]) return;
    s._answered[w] = true;
    const id = store.book, p = getProg(id);
    const wasLearned = !!p.learned[w];
    if(ok) {
      if(s.kind === 'today'){
        if(s.mode === 'translate') p.daily.transOk[w] = true;
        if(s.mode === 'spell') p.daily.spellOk[w] = true;
        autoLearnToday(p, p.daily, w);
      }
      if(s.mode === 'translate' || s.mode === 'spell'){
        const f = p.fsrs[w];
        if(s.kind === 'random' || s.kind === 'review' || s.kind === 'recent'){
          const st = f ? (f.stability || 1) + 1 : 2;
          const days = [1,3,7,15,30,60][Math.min(st-1, 5)] || 1;
          p.fsrs[w] = { due: dayShift(today(), days), stability: st };
        }
      }
    } else {
      if(s.kind === 'today'){
        if(s.mode === 'translate') p.daily.transOk[w] = false;
        if(s.mode === 'spell') p.daily.spellOk[w] = false;
        markWrong(p, w);
      } else if(s.kind !== 'free'){
        markWrong(p, w);
        if(s.kind === 'random' || s.kind === 'review' || s.kind === 'recent'){
          p.fsrs[w] = { due: dayShift(today(), 1), stability: 1 };
        }
      } else {
        markWrong(p, w);
      }
    }
    if(s.kind === 'today' && p.daily.words.length && p.daily.words.every(x => p.learned[x])) p.daily.phase = 'done';
    const bookName = bookOf(id).name || id;
    const modeLabel = s.mode === 'spell' ? '拼写' : (s.mode === 'translate' ? '翻译' : s.mode || '练习');
    if(ok && s.kind === 'today' && !wasLearned && p.learned[w]){
      reportWordActivity('word_learned', 'word:' + id + ':' + w, w, bookName + ' · ' + modeLabel);
    } else {
      reportWordActivity(ok ? 'word_reviewed' : 'word_wrong', 'word:' + id + ':' + w + ':' + Date.now() + ':' + Math.random().toString(36).slice(2, 7), w, bookName + ' · ' + modeLabel);
    }
    if(serverMode){
      const skipped = !!s.skipped;
      if(s._server && s.id){
        api('POST', '/api/word-module/sessions/' + encodeURIComponent(s.id) + '/answers',
          { word: w, correct: !!ok, skipped })
          .then(res => {
            if(res && res.ok && res.data){
              const d = res.data;
              syncAnswerToStore(id, w, {
                learned: d.learned, learned_by: d.learned_by, learned_at: d.learned_at,
                wrong_times: d.wrong_times, fsrs: d.fsrs, daily: d.daily
              }, !!ok, skipped);
            } else if(res && res.data && res.data.detail){
              console.warn('session answer failed:', res.data.detail);
            }
          });
      } else {
        api('POST', '/api/word-module/books/' + encodeURIComponent(id) + '/answers',
          { word: w, kind: s.kind, mode: s.mode, correct: !!ok, skipped })
          .then(res => {
            if(res && res.ok && res.data) syncAnswerToStore(id, w, res.data, !!ok, skipped);
          });
      }
    }
    save();
  }
  function curWord(){
    const s = store.session; if(!s) return null;
    return s.words[s.i];
  }
  function practiceSideRow(id, s, x, i){
    const oo = wordOf(id, x);
    const ans = s.answers[x];
    const hide = s.mode === 'spell' && !ans && !(i === s.i && s.revealed);
    const cls = 'srow' + (i === s.i ? ' cur' : '') + (ans ? (ans.ok ? ' done' : '') : '');
    if(hide){
      return '<div class="'+cls+'" data-act="jump-q" data-i="'+i+'" role="button" tabindex="0">'+
        '<span class="sidx">'+(i+1)+'</span><b>第 '+(i+1)+' 词</b><span class="sph">•••</span>'+
        '<span class="pside__mask">待拼写</span></div>';
    }
    return '<div class="'+cls+'" data-act="jump-q" data-i="'+i+'" role="button" tabindex="0">'+
        '<span class="sidx">'+(i+1)+'</span><b>'+esc(x)+'</b><span class="sph">'+esc(oo.uk || '点读')+'</span>'+
        '<button class="speak sspk" data-act="speak" data-text="'+esc(x)+'" data-lang="'+esc(LANG.speech.defaultTag)+'" aria-label="朗读 '+esc(x)+'">'+SPK+'</button>'+
      (ans ? '<span class="pstate">'+(ans.ok?'✓':'✗')+'</span>' : '')+'</div>';
  }
  function spellCharEquals(a, b){ return JUDGE.equal(a, b); }
  // 词组拼写只练字母：答案里的分隔空格不占槽位、不要求输入，也不参与判错。
  // 原始输入仍完整保留在 s.typed；展示槽位单独记下词首偏移，保留词组间距。
  function spellPracticeText(value){ return String(value == null ? '' : value).normalize('NFC').replace(/\s+/g, ''); }
  // 2026-12-24：输入超过目标长度时，多打的字符直接忽略，只保留前 target 个单位。
  // 输入框的值同步截断，退格永远删最后一个有效字符，输入 / 显示 / 删除三者一致，不再出现无限增多的红色虚线框。
  function spellClipTyped(value, target){
    const rawText = spellPracticeText(value);
    const targetUnits = JUDGE.units(spellPracticeText(target));
    const typedUnits = JUDGE.units(rawText);
    if(typedUnits.length <= targetUnits.length) return String(value == null ? '' : value);
    return typedUnits.slice(0, targetUnits.length).join('');
  }
  function spellSlotWordStarts(target){
    const out = []; let gap = false;
    for(const ch of String(target == null ? '' : target).normalize('NFC')){
      if(/\s/.test(ch)){ gap = true; continue; }
      out.push(gap && out.length > 0); gap = false;
    }
    return out;
  }
  function spellAnalyze(s, target){
    return JUDGE.analyze(spellPracticeText(s.typed || ''), spellPracticeText(target), { composing: !!s.composing });
  }
  function spellHasError(s, target){
    if(s.revealed) return false;
    return spellAnalyze(s, target).error;
  }
  function spellEntryHTML(s, target){
    const analysis = spellAnalyze(s, target);
    const units = analysis.units, typedUnits = analysis.typedUnits || JUDGE.units(analysis.typed);
    const wordStarts = spellSlotWordStarts(target);
    let slots = '';
    for(let i = 0; i < units.length; i++){
      let cls = 'slot' + (wordStarts[i] ? ' slot--word-start' : '');
      const shown = i < typedUnits.length ? typedUnits[i] : (s.revealed && s.skipped ? units[i] : '');
      const wrong = i < typedUnits.length && !s.revealed && !s.composing && !spellCharEquals(typedUnits[i], units[i]);
      if(shown) cls += ' filled';
      if(wrong) cls += ' bad';
      if(!shown && !s.revealed && i === typedUnits.length) cls += ' cur';
      slots += '<span class="'+cls+'">'+esc(shown)+'</span>';
    }
    // 2026-12-24：超长输入已在 commitSpellInput 里截断到目标长度，这里不再追加多余字符槽。
    const bad = spellHasError(s, target);
    const wrapCls = 'slots' + (s.revealed && !s.skipped ? ' ok' : (s.revealed && s.skipped ? ' skip' : (bad ? ' bad' : '')));
    return '<div class="spell-entry'+(s.composing ? ' is-composing' : '')+'"><input id="spellInput" class="spell-input" type="text" inputmode="text" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" value="'+esc(s.typed || '')+'"'+(s.revealed ? ' readonly' : '')+' aria-label="'+esc(TXT.spellingInputAria)+'" />'+
      '<div class="'+wrapCls+'">'+slots+'</div></div>';
  }
  function spellHintText(s, target){
    if(s.composing && !s.revealed) return TXT.composingHint;
    if(s.revealed) return s.skipped ? '已跳过，正确答案：'+target : '✓ '+TXT.correct;
    if(spellHasError(s, target)){
      const analysis = spellAnalyze(s, target);
      if(analysis.tooLong) return TXT.spellTooLongHint || '多出了字符：请按 Backspace 删掉右侧红色标出的多余部分';
      return TXT.wrongHint || '红色下划线处有误，请按 Backspace 修改';
    }
    return TXT.spellInputHint;
  }
  function viewPractice(){
    const s = store.session;
    if(!s) return '<div class="empty">没有正在进行的练习</div>';
    if(s.done) return viewResult(s);
    const id = store.book;
    const w = s.words[s.i];
    const o = wordOf(id, w);
    const n = s.words.length;
    const labelMap = { study:'学习', translate:'翻译', spell:'拼写' };
    const step = labelMap[s.mode] || '';
    const progress = Math.round((s.i) / n * 100);
    let main = '';
    if(s.mode === 'translate'){
      const opts = sessionOpts(s);
      const correct = o.m;
      let optsHTML = '';
      opts.forEach((m, i) => {
        let cls = 'opt';
        if(s.revealed){
          if(m === correct) cls += ' ok';
          else if(s.sel === i) cls += ' bad';
          else cls += ' dim';
        }
        optsHTML += '<button class="'+cls+'" data-act="pick" data-i="'+i+'" '+(s.revealed?'disabled':'')+'><b>'+(i+1)+'</b>'+esc(m)+'</button>';
      });
      const ok = s.revealed && s.sel !== null && opts[s.sel] === correct;
      main = '<div class="opt-wrap"><div class="opts">'+optsHTML+'</div>'+
        (s.revealed ? '<div class="fb '+(ok?'fb--ok':'fb--bad')+'"><b>'+(ok?'✓ 正确：'+esc(correct):(s.skipped?'已跳过，正确答案：'+esc(correct):'✗ 选错了，正确答案：'+esc(correct)))+'</b>'+(ok?'这词答对后，会在拼写也答对时自动标记「学会」。':'已记为错词，下一次复习会再遇到它。')+'</div>' : '')+
        '</div>'+
        '<div class="pcard__foot">'+
          '<button class="btn btn--line btn--sm" data-act="exit-session">退出练习</button>'+
          (s.revealed ? '<button class="btn btn--gold" data-act="next-q">'+(s.i >= n-1 ? '完成本轮 →' : '下一题 →')+'</button>' : '<span style="font-size:11.5px;color:var(--paper-ink-4)">点击选项 1–4，选完立即显示对错</span>')+
          '<span class="pcard__keys"><span class="kbd">1–4</span> 选择 <span class="kbd">Tab</span> 跳过 <span class="kbd">Enter</span> 继续</span>'+
        '</div>';
    } else if(s.mode === 'spell'){
      const target = w;
      const showPhon = store.ui.spellPhon;
      const bad = spellHasError(s, target);
      main = '<div class="opts" style="display:none"></div>'+
        '<div style="margin-top:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">'+
          '<button class="pph" data-act="speak" data-text="'+esc(w)+'" data-lang="'+esc(LANG.speech.defaultTag)+'">'+SPK+' 听发音</button>'+
          (showPhon ? phonVariants().filter(variantShown).map(v => phonValue(o, v) ? '<span class="pph" style="cursor:default">'+esc(phonLabel(v))+' '+esc(phonValue(o, v))+'</span>' : '').join('') : '')+
          '<span style="font-size:11.5px;color:var(--paper-ink-4)">'+esc(TXT.spellPromptLong || '听音 + 看中文，用真实键盘或系统输入法写出目标词')+'</span>'+
        '</div>'+
        spellEntryHTML(s, target)+
        '<div class="spellhint'+(s.revealed ? (s.skipped ? ' is-bad' : ' is-ok') : (bad ? ' is-bad' : ''))+'">'+esc(spellHintText(s, target))+'</div>'+
        '<div class="pcard__foot">'+
          '<button class="btn btn--line btn--sm" data-act="exit-session">退出练习</button>'+
          (s.revealed ? '<button class="btn btn--gold" data-act="next-q">'+(s.i >= n-1 ? '完成本轮 →' : '下一题 →')+'</button>' : '')+
          '<span class="pcard__keys"><span class="kbd">Tab</span> 跳过 <span class="kbd">Enter</span> 继续</span>'+
        '</div>';
    } else {
      main = wordCardHTML(id, w, {actions:true});
    }
    const isStudy = s.mode === 'study';
    let side = '';
    s.words.forEach((x, i) => {
      side += practiceSideRow(id, s, x, i);
    });
    let headTitle = s.label;
    let cardTop = '';
    if(s.mode === 'translate'){
      cardTop = '<div class="pcard__top"><span class="vchip">'+esc(o.lv)+'</span><span class="vchip">'+esc(POS_CN[o.pos]||TXT.posMissing)+'</span><span class="pcard__skip">跳过 Tab</span></div>'+
        '<h2 class="pword">'+esc(o.w)+'</h2><div class="pphons">'+
        phonVariants().filter(variantShown).map(v => { const pv = phonValue(o, v); return '<button class="pph" data-act="speak" data-text="'+esc(o.w)+'" data-lang="'+esc(v.tag)+'" aria-label="'+esc(phonLabel(v))+'朗读"><span style="font-family:var(--font-mono);font-size:10px">'+esc(phonLabel(v))+'</span> '+(pv ? esc(pv) : '<span class="ph__voice">朗读</span>')+' '+SPK+'</button>'; }).join('')+
        '</div>';
    } else if(s.mode === 'spell'){
      cardTop = '<div class="pcard__top"><span class="vchip">'+esc(o.lv)+'</span><span class="vchip">'+esc(POS_CN[o.pos]||TXT.posMissing)+'</span><span class="pcard__skip">跳过 Tab</span></div>'+
        '<h2 class="pword" style="font-size:22px;line-height:1.5;color:var(--paper-ink-2)">'+esc(o.m)+'</h2>';
    } else {
      cardTop = '';
    }
    const body = '<div class="page">'+
      '<div class="pagehead"><div><h2>'+esc(headTitle)+' <span class="cap">'+esc(bookOf(id).name)+'</span></h2><p class="sub">'+(s.mode==='study'?'逐词看一遍，自评可点可不点，点「下一个」继续':(s.mode==='translate'?(TXT.translatePrompt || '英 → 中 · 选中后立即显示对错与答案'):(TXT.spellPrompt || '中 → 英 · 逐字母拼写，错了就退格')))+'</p></div>'+
      '<div class="head-actions"><span class="chip">第 '+Math.min(s.i+1,n)+' / '+n+'</span><button class="btn btn--sm" data-act="exit-session">退出练习</button></div></div>'+
      '<div class="'+(isStudy?'':'pgrid')+'">'+
        '<div class="'+(isStudy?'study-main':'pmain')+'">'+
          '<div class="pbar"><span class="lbl">'+esc(step)+'</span><span class="line"><i style="width:'+progress+'%"></i></span><span>'+Math.min(s.i+1,n)+' / '+n+'</span></div>'+
          (isStudy ? main : '<div class="pcard" style="--pos:'+(POS_COLOR[o.pos]||'var(--brand)')+'">'+cardTop+main+'</div>')+
          (isStudy ? '<div class="study-foot"><button class="btn" data-act="prev-q" '+(s.i<=0?'disabled':'')+'>← 上一个</button><span class="sp"></span><button class="btn btn--gold" data-act="next-q">'+(s.i>=n-1?'完成本轮 →':'下一个 →')+'</button></div>'+
            '<div class="selfbar"><b>自评（可选，不强制）</b><button class="btn" data-act="self-yes">认识</button><button class="btn" data-act="self-no">不认识</button><span style="font-size:11px;color:var(--ink-4)">点「下一个」也可以直接继续</span></div>' : '')+
        '</div>'+
        '<aside class="'+(isStudy?'study-side':'pside')+' panel">'+
          '<div class="side-title">'+(s.kind==='today'?'今日词':(s.kind==='review'?'本次复习':'本次词'))+' <span class="cnt">'+n+' 个</span></div>'+
          '<div class="side-sub">第 '+Math.min(s.i+1,n)+' / '+n+' · 点词条可跳转</div>'+
          '<div class="slist">'+side+'</div>'+
        '</aside>'+
      '</div></div>';
    return body;
  }
  function finishSession(s){
    if(s && s.done) return;
    s.done = true;
    s.elapsedMs = Date.now() - (s.startedAt || Date.now());
    s.i = s.words.length;
    const id = store.book, p = getProg(id);
    const sessionLabel = { today: '今日学习', review: '到期复习', random: '随机复习', free: '自由练习', recent: '近期复习', wrong: '错词重练' }[s.kind] || '练习会话';
    reportWordActivity('practice_session', 'session:' + (s.id || (s.startedAt || Date.now()) + ':' + Math.random().toString(36).slice(2, 7)), sessionLabel, (bookOf(id).name || id) + ' · ' + (s.words ? s.words.length : 0) + ' 词', { amount: 1, duration_ms: Math.max(0, s.elapsedMs || 0) });
    if(s.kind === 'today'){
      const d = p.daily;
      if(d.words.every(x => p.learned[x])) d.phase = 'done';
      else d.phase = d.words.every(x => d.viewed[x]) ? (d.words.every(x => p.learned[x]) ? 'done' : 'learned') : 'new';
    }
    if(serverMode && s._server && s.id){
      const sid = s.id;
      api('POST', '/api/word-module/sessions/' + encodeURIComponent(sid) + '/finish').then(res => {
        if(res && res.ok && res.data && res.data.session){
          s.elapsedMs = res.data.session.duration_ms || s.elapsedMs;
          if(store.session === s && store.view === 'practice') render({ steady: true });
        }
      });
    }
    save();
    render();
  }
  function viewResult(s){
    const id = store.book, n = s.words.length;
    const ansList = s.words.map(w => ({ w, ans: s.answers[w] }));
    const okN = ansList.filter(x => x.ans && x.ans.ok).length;
    const wrong = ansList.filter(x => !x.ans || !x.ans.ok).map(x => x.w);
    const pct = n ? Math.round(okN / n * 100) : 0;
    const sec = Math.max(1, Math.round((s.elapsedMs || 0) / 1000));
    const mins = Math.floor(sec / 60), secs = sec % 60;
    let wrongRows = '';
    wrong.forEach(w => {
      const o = wordOf(id, w);
      wrongRows += '<div class="resrow"><b>'+esc(w)+'</b><button class="speak" data-act="speak" data-text="'+esc(w)+'" data-lang="'+esc(LANG.speech.defaultTag)+'" aria-label="播放发音">'+SPK+'</button><span style="font:500 10.5px/1 var(--font-mono);color:var(--ink-4)">'+esc(o.uk)+'</span><span class="rm">'+esc(o.m)+'</span><span class="rc">×'+((p_wrong(id,w))||0)+'</span></div>';
    });
    function p_wrong(id, w){ return (getProg(id).wrong[w] || 0); }
    const isToday = s.kind === 'today';
    return '<div class="page"><div class="rescard">'+
      '<div class="reshead"><h3>'+esc(s.label)+'完成</h3><span style="font:500 10.5px/1 var(--font-mono);color:var(--ink-4)">'+esc(bookOf(id).name)+' · '+n+' 词</span></div>'+
      '<div class="resgrid"><div><b>'+n+'</b><span>练到词数</span></div><div><b>'+pct+'%</b><span>一次通过</span></div><div><b>'+wrong.length+'</b><span>错词</span></div><div><b>'+pad2(mins)+':'+pad2(secs)+'</b><span>用时</span></div></div>'+
      (wrong.length ? '<div style="font:600 11px/1 var(--font-mono);color:var(--ink-4);margin-bottom:6px">错词（下一轮会再回炉）</div><div class="reslist">'+wrongRows+'</div>' : '<div class="fb fb--ok" style="border-radius:9px"><b>全部答对</b>这一轮没有错词。</div>')+
      '<div class="resfoot">'+
        '<button class="btn" data-act="result-back">'+(isToday?'回今日学习':'回上一页')+'</button>'+
        (wrong.length ? '<button class="btn" data-act="result-retry-wrong">再练错词</button>' : '')+
        '<button class="btn btn--gold" data-act="result-again">再练一轮</button>'+
      '</div></div></div>';
  }
  function nextQuestion(s){
    if(s.i >= s.words.length - 1){ finishSession(s); return; }
    s.i++; s.sel = null; s.revealed = false; s.typed = ''; s.wrongThis = 0; s.skipped = false; s.spellError = false; s.composing = false; s._optWord = null; s._opts = null;
    s._spellMistakes = 0; s._spokeWrong = false;
    save(); render({ steady: true });
  }
  function setSel(i){
    const s = store.session; if(!s || s.done || s.revealed) return;
    if(s.mode === 'translate'){
      const opts = sessionOpts(s);
      if(i < 0 || i >= opts.length) return;
      s.sel = i;
      s.revealed = true;
      const ok = opts[i] === wordOf(store.book, curWord()).m;
      answerRecord(s, curWord(), ok);
      applyAnswer(s, curWord(), ok);
      save(); refreshPracticeAnswer();
    }
  }
  function commitSpellInput(raw){
    const s = store.session; if(!s || s.mode !== 'spell' || s.done || s.revealed) return;
    const w = curWord();
    const normalized = JUDGE.normalize(raw, { trim: false });
    const practiceTarget = spellPracticeText(w);
    // 2026-12-24：超过目标长度的输入直接截断（多打的字符不再写进 s.typed 或显示成多余槽位）。
    const limited = spellClipTyped(normalized, w);
    s.typed = limited;
    if(limited !== normalized){
      const inpEl = $('#spellInput');
      if(inpEl){
        try{ inpEl.value = limited; inpEl.setSelectionRange(limited.length, limited.length); }catch(e){}
      }
    }
    s.composing = false;
    s.wrongThis = s.wrongThis || 0;
    const wasError = !!s.spellError;
    const practiceInput = spellPracticeText(limited);
    const analysis = JUDGE.analyze(practiceInput, practiceTarget);
    s.spellError = analysis.error;
    // 拼错时自动读一遍正确读音；同一次连续错误只读一次，退格修正后再次
    // 拼错才重新提示，避免每敲一个字母都反复打断。
    if(s.spellError && !wasError && !s.revealed){
      s._spellMistakes = (s._spellMistakes || 0) + 1;
      s._spokeWrong = true;
    }
    if(analysis.complete && JUDGE.matches(practiceInput, practiceTarget)){
      s.revealed = true;
      s.skipped = false;
      s.spellError = false;
      answerRecord(s, w, true);
      applyAnswer(s, w, true);
    }
    save();
    refreshPracticeAnswer();
  }
  function bindSpellInput(){
    const inp = $('#spellInput');
    const s = store.session;
    if(!inp || !s || s.mode !== 'spell' || s.done) return;
    if(document.activeElement !== inp) inp.focus({ preventScroll: true });
    const end = inp.value.length;
    try{ inp.setSelectionRange(end, end); }catch(e){}
    // IME contract: preedit belongs to the platform. While a composition is open
    // we never mark the slot or word wrong and never consume Enter/Tab/Escape.
    inp.addEventListener('compositionstart', () => {
      s.composing = true;
      const entry = inp.closest('.spell-entry'), hint = $('.spellhint');
      if(entry){ entry.classList.add('is-composing'); const sw = $('.slots', entry); if(sw) sw.classList.remove('bad'); }
      if(hint){ hint.classList.remove('is-bad'); hint.textContent = TXT.composingHint; }
    });
    inp.addEventListener('compositionend', () => {
      s.composing = false;
      const entry = inp.closest('.spell-entry');
      if(entry) entry.classList.remove('is-composing');
      commitSpellInput(inp.value);
    });
    inp.addEventListener('input', e => {
      if(e.isComposing || s.composing || e.inputType === 'insertCompositionText') return;
      commitSpellInput(inp.value);
    });
    inp.addEventListener('keydown', e => {
      const cur = store.session;
      if(!cur || cur !== s) return;
      if(e.isComposing || s.composing || e.keyCode === 229) return;
      if(e.key === 'Enter'){
        e.preventDefault();
        if(cur.revealed) nextQuestion(cur);
      } else if(e.key === 'Tab'){
        e.preventDefault();
        if(!cur.revealed) skipQuestion();
      } else if(e.key === 'Escape'){
        e.preventDefault();
        nav(cur.back || 'wordlist');
      }
    });
  }
  function skipQuestion(){
    const s = store.session; if(!s || s.done || s.revealed) return;
    const w = curWord();
    s.revealed = true; s.skipped = true;
    answerRecord(s, w, false);
    applyAnswer(s, w, false);
    save(); refreshPracticeAnswer();
  }
  function refreshPracticeAnswer(){
    const s = store.session; if(!s || s.done) return;
    const id = store.book, w = curWord(), o = wordOf(id, w);
    const card = $('.pcard'); if(!card){ render(); return; }
    const n = s.words.length;
    const nextBtn = s.revealed ? '<button class="btn btn--gold" data-act="next-q">'+(s.i >= n-1 ? '完成本轮 →' : '下一题 →')+'</button>' : '';
    if(s.mode === 'translate'){
      const opts = sessionOpts(s);
      const correct = o.m;
      const ok = s.revealed && s.sel !== null && opts[s.sel] === correct;
      $$('.opt', card).forEach((btn, i) => {
        const m = opts[i];
        btn.disabled = true;
        btn.classList.remove('ok', 'bad', 'dim');
        if(s.revealed){
          if(m === correct) btn.classList.add('ok');
          else if(s.sel === i) btn.classList.add('bad');
          else btn.classList.add('dim');
        }
      });
      const wrap = $('.opt-wrap', card);
      let fb = wrap ? $('.fb', wrap) : null;
      if(s.revealed && wrap && !fb){
        fb = document.createElement('div');
        fb.className = 'fb ' + (ok ? 'fb--ok' : 'fb--bad');
        wrap.appendChild(fb);
      }
      if(s.revealed && fb){
        const title = ok ? '✓ 正确：'+esc(correct) : (s.skipped ? '已跳过，正确答案：'+esc(correct) : '✗ 选错了，正确答案：'+esc(correct));
        const note = ok ? '这词答对后，会在拼写也答对时自动标记「学会」。' : '已记为错词，下一次复习会再遇到它。';
        fb.innerHTML = '<b>'+title+'</b>'+note;
      }
      const foot = $('.pcard__foot', card);
      if(foot){
        foot.innerHTML = '<button class="btn btn--line btn--sm" data-act="exit-session">退出练习</button>'+
          nextBtn +
          '<span class="pcard__keys"><span class="kbd">1–4</span> 选择 <span class="kbd">Tab</span> 跳过 <span class="kbd">Enter</span> 继续</span>';
      }
    } else if(s.mode === 'spell'){
      const slotsWrap = $('.slots', card);
      const slots = $$('.slot', card);
      const analysis = spellAnalyze(s, w);
      const units = analysis.units;
      const typedUnits = analysis.typedUnits || JUDGE.units(analysis.typed);
      if(slots.length !== units.length){ render(); return; }
      const bad = spellHasError(s, w);
      slots.forEach((el, i) => {
        let ch = i < typedUnits.length ? typedUnits[i] : '';
        if(s.revealed && s.skipped && i >= typedUnits.length) ch = units[i] || '';
        if(ch && el.textContent !== ch){
          el.textContent = ch;
          if(i === typedUnits.length - 1 && !s.revealed){
            el.classList.add('sp-pop');
            setTimeout(() => { try{ el.classList.remove('sp-pop'); }catch(e){} }, 200);
          }
        }
        if(!ch && el.textContent) el.textContent = '';
        const wrong = i < typedUnits.length && !s.revealed && !s.composing && !spellCharEquals(typedUnits[i], units[i]);
        el.classList.toggle('filled', !!ch);
        el.classList.toggle('bad', wrong);
        el.classList.toggle('cur', !ch && !s.revealed && i === typedUnits.length);
      });
      if(slotsWrap){
        slotsWrap.querySelectorAll('.xchar').forEach(el => el.remove());
        slotsWrap.classList.toggle('ok', !!(s.revealed && !s.skipped));
        slotsWrap.classList.toggle('skip', !!(s.revealed && s.skipped));
        slotsWrap.classList.toggle('bad', !!(bad && !s.revealed && !s.composing));
      }
      const entry = $('.spell-entry', card); if(entry) entry.classList.toggle('is-composing', !!s.composing);
      const hint = $('.spellhint', card);
      if(hint){
        hint.textContent = spellHintText(s, w);
        hint.classList.toggle('is-bad', !!(s.revealed ? s.skipped : bad));
        hint.classList.toggle('is-ok', !!(s.revealed && !s.skipped));
      }
      const oldFb = $('.fb', card); if(oldFb) oldFb.remove();
      const inp = $('#spellInput', card);
      if(inp){ inp.readOnly = !!s.revealed; if(document.activeElement !== inp && !s.revealed) inp.focus({ preventScroll: true }); }
      const foot = $('.pcard__foot', card);
      if(foot){
        foot.innerHTML = '<button class="btn btn--line btn--sm" data-act="exit-session">退出练习</button>'+
          nextBtn +
          '<span class="pcard__keys"><span class="kbd">Tab</span> 跳过 <span class="kbd">Enter</span> 继续</span>';
      }
    }
    const row = $('.pside .srow[data-i="'+s.i+'"]');
    if(row) row.outerHTML = practiceSideRow(id, s, w, s.i);
    syncAutoVoice();
  }

  /* ---------- 启动 / 事件 ---------- */
  const hasActive = (kind, mode) => { const s = store.session; return !!(s && !s.done && s.kind === kind && (!mode || s.mode === mode)); };
  function startConsolidate(mode){
    const p = curProg(); const d = p.daily;
    if(!d.words.length) return;
    if(hasActive('today', mode)){ nav('practice'); return; }
    startSession({ kind:'today', mode, words:d.words.slice(), label:'今日学习 · ' + (mode==='translate'?'翻译':'拼写'), back:'today' });
  }
  function postRender(){
    if(EXPERIENCE.theme) EXPERIENCE.hydrateIcons($('#content') || document);
    if(store.view === 'wordlist'){
      wlRenderBody();
      const inp = $('#wlSearch');
      if(inp){
        inp.addEventListener('input', () => { store.ui.search = inp.value; save(); wlRenderBody(); });
        const tabs = $('#wlTabs');
        if(tabs) tabs.onclick = e => { const b = e.target.closest('[data-tab]'); if(!b) return; store.ui.listTab = Number(b.dataset.tab)||0; save(); const nb = $('#wlTabs'); if(nb) nb.innerHTML = wlTabsHTML(); wlRenderBody(); };
      }
    }
    if(store.view === 'pool'){
      poolRenderBody();
      const inp = $('#poolSearch');
      if(inp) inp.addEventListener('input', () => { store.ui.poolSearch = inp.value; poolRefresh(true); });
      [['poolSort','poolSort'],['poolTime','poolTime'],['poolType','poolType'],['poolWrong','poolWrong']].forEach(([id,key]) => {
        const sel = $('#' + id);
        if(sel) sel.addEventListener('change', () => { store.ui[key] = sel.value; poolRefresh(true); });
      });
      const tabs = $('#poolTabs');
      if(tabs) tabs.onclick = e => {
        const b = e.target.closest('[data-tab]'); if(!b) return;
        store.ui.poolTab = Number(b.dataset.tab) || 0; save();
        const nb = $('#poolTabs'); if(nb){ const sl = nb.scrollLeft; nb.innerHTML = poolTabsHTML(poolFilteredCount()); nb.scrollLeft = sl; }
        poolRenderBody();
      };
    }
    if(store.view === 'free'){
      $$('[data-free-group]').forEach(cb => cb.addEventListener('change', () => {
        const i = Number(cb.dataset.freeGroup);
        let arr = store.ui.freeGroups || [];
        if(cb.checked){ if(!arr.includes(i)) arr.push(i); } else arr = arr.filter(x => x !== i);
        store.ui.freeGroups = arr; save(); render();
      }));
    }
    if(store.view === 'today' && $('#pack')) bindPack();
    if(store.view === 'practice' && store.session && store.session.mode === 'spell' && !store.session.done) bindSpellInput();
    hydrateWordForms();
  }
  function paintTear(px){
    const pack = $('#pack'); if(!pack) return;
    const w = pack.getBoundingClientRect().width || 252;
    const p = Math.max(0, Math.min(px, w));
    let tearPx = p;
    // 不可逆：只增不减
    const cur = parseFloat(pack.dataset.tearPx || '0');
    if(tearPx < cur) tearPx = cur;
    pack.dataset.tearPx = tearPx;
    pack.style.setProperty('--tear', tearPx + 'px');
    const tp = Math.max(0, Math.min(1, tearPx / w));
    pack.style.setProperty('--tearP', String(tp));
    const pill = $('#packPull');
    if(pill) pill.textContent = tp >= 0.86 ? '松手撕开' : (tearPx > 2 ? '继续撕' : '按住拖动');
  }
  function bindPack(){
    const pack = $('#pack'); if(!pack) return;
    let dragging = false, startX = 0, moved = false, suppressClick = false;
    const w = () => pack.getBoundingClientRect().width || 252;
    paintTear(parseFloat(pack.dataset.tearPx || '0'));
    function finish(){
      const p = curProg();
      pack.dataset.tear = '1';
      pack.dataset.open = 'true';
      pack.style.pointerEvents = 'none';
      store.ui.packTear = null;
      if(!p.daily.torn){
        p.daily.torn = true; p.daily.i = 0; save();
        if(serverMode){
          const bid = store.book;
          api('POST', '/api/word-module/books/' + encodeURIComponent(bid) + '/today/tear').then(res => {
            if(res && res.ok && res.data) applyDailyFromServer(bid, res.data);
          });
        }
      }
      if(reduceMotion() || packAnimMode() !== 'full'){ render(); return; }
      if(openingScheduled || openingActive) return;
      openingScheduled = true;
      setTimeout(() => {
        openingScheduled = false;
        if(store.view !== 'today') return;
        startOpeningFromPack();
      }, 430);
    }
    function onDown(e){
      if(e.button !== undefined && e.button !== 0) return;
      dragging = true; moved = false; startX = e.clientX;
      pack.classList.add('is-dragging');
      const cur = parseFloat(pack.dataset.tearPx || '0');
      pack.dataset.base = String(cur);
      try{ pack.setPointerCapture(e.pointerId); }catch(err){}
    }
    function onMove(e){
      if(!dragging) return;
      const dx = e.clientX - startX;
      if(Math.abs(dx) > 4) moved = true;
      if(!moved) return;
      const base = parseFloat(pack.dataset.base || '0');
      paintTear(base + Math.max(0, dx));
      const tw = w();
      const tp = Math.min(1, (parseFloat(pack.dataset.tearPx || '0')) / tw);
      if(tp >= 0.999) { dragging = false; suppressClick = true; setTimeout(() => { suppressClick = false; }, 400); finish(); }
    }
    function onUp(e){
      if(!dragging) return;
      dragging = false; pack.classList.remove('is-dragging');
      const tw = w();
      const cur = parseFloat(pack.dataset.tearPx || '0');
      if(!moved || cur <= 0){ return; }
      if(cur >= tw * 0.86){ suppressClick = true; setTimeout(() => { suppressClick = false; }, 400); finish(); }
      else {
        suppressClick = true; setTimeout(() => { suppressClick = false; }, 620);
        const p = curProg();
        if(p.daily) { p.daily.halfTorn = true; }
        store.ui.packTear = { book: store.book, date: p.daily.date, px: Math.round(cur) };
        save();
        paintTear(cur);
      }
    }
    pack.addEventListener('pointerdown', onDown);
    pack.addEventListener('pointermove', onMove);
    pack.addEventListener('pointerup', onUp);
    pack.addEventListener('pointercancel', onUp);
    pack.addEventListener('click', () => { if(suppressClick) return; finish(); });
    pack.addEventListener('keydown', e => { if(e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); finish(); } });
  }
  /* ---------- 开包动画（撕开后演出：蓄光 → 爆光 → 逐张蹦出 → 飞入今日词栏 → 进入学习页） ---------- */
  function oT(fn, ms){ openingTimers.push(setTimeout(fn, ms)); }
  function oA(el, frames, opts){ const a = el.animate(frames, opts); openingAnims.push(a); return a; }
  function openingClear(){
    openingTimers.forEach(t => clearTimeout(t)); openingTimers = [];
    openingAnims.forEach(a => { try{ a.cancel(); }catch(err){} }); openingAnims = [];
    const old = document.getElementById('opening'); if(old) old.remove();
    openingEl = null;
  }
  function finishOpening(){
    openingClear();
    openingActive = false;
    openingScheduled = false;
    document.body.classList.remove('opening-on');
    render();
  }
  function openingCancel(){
    openingClear();
    openingActive = false;
    openingScheduled = false;
    document.body.classList.remove('opening-on');
  }
  function skipOpening(){ if(openingActive) finishOpening(); }
  function startOpeningFromPack(){
    if(openingActive || store.view !== 'today') return;
    const p = curProg(), d = p.daily;
    if(!d || !d.words || !d.words.length){ render(); return; }
    d.torn = true; d.i = 0; save();
    if(reduceMotion() || packAnimMode() !== 'full'){ render(); return; }
    // 先把学习页渲染成最终状态（标记第 1 个词已看），随后纯色幕布盖住它
    // 背景渲染期间不自动朗读：等开包动画结束、真正露出学习卡时再读第一个词。
    autoVoiceHold = true;
    try{ render(); } finally { autoVoiceHold = false; }
    openingActive = true;
    document.body.classList.add('opening-on');
    mountOpening();
  }
  function mountOpening(){
    const id = store.book;
    const p = curProg(), d = p.daily;
    const list = (d.words || []).slice();
    const n = list.length;
    const grid = $('.study-grid');
    if(!n || !grid){ finishOpening(); return; }
    const mainBoxEl = $('.main');
    const mainBox = mainBoxEl ? mainBoxEl.getBoundingClientRect() : { left:0, top:0, width:window.innerWidth, height:window.innerHeight };
    const topBar = $('.top') ? $('.top').getBoundingClientRect().height : 56;
    const ox = mainBox.left, oy = mainBox.top + topBar;
    const W = Math.max(320, mainBox.width), H = Math.max(320, mainBox.height - topBar);
    const mainEl = $('.study-main'), sideEl = $('.study-side');
    const mr = mainEl ? mainEl.getBoundingClientRect() : null;
    const sr = sideEl ? sideEl.getBoundingClientRect() : null;
    let left = mr ? Math.max(16, mr.left - ox) : 32;
    let right = (sr && (sr.left - ox) > left + 320) ? (sr.left - ox - 18) : (W - 32);
    if(right - left < 360){ left = 20; right = W - 20; }
    const cx = (left + right) / 2;
    const cy = Math.max(200, Math.min(H - 200, Math.round(H * 0.47)));
    const halfW = (right - left) / 2;
    const scale = n > 16 ? Math.max(.64, 1 - (n - 16) * .03) : 1;
    const rx = Math.max(130, Math.min(320, halfW - 142 / 2 - 12));
    const ry = Math.max(120, Math.min(205, H * .5 - 135));
    const ringCount = n > 26 ? 3 : (n > 12 ? 2 : 1);
    const tiers = list.map(w => openTierOf((wordOf(id, w) || {}).lv));
    const batch = tiers.reduce((m, t) => OPEN_RANK[t] > OPEN_RANK[m] ? t : m, 'c');
    const T = OPEN_TIERS[batch];
    const popStart = T.charge + T.burst;
    const popDur = T.pop;
    const stagger = n > 1 ? Math.min(T.stagger, Math.max(95, Math.round(1800 / (n - 1)))) : T.stagger;
    const lastPopEnd = popStart + Math.max(0, n - 1) * stagger + popDur;
    const flyStart = lastPopEnd + T.hold;
    const flyDur = Math.max(300, Math.round(T.fly * .64));
    const flySpan = Math.max(0, T.fly - flyDur);
    const flyStep = n > 1 ? flySpan / (n - 1) : 0;
    const slots = list.map((w, i) => {
      const ri = i % ringCount;
      const rf = ringCount === 1 ? 1 : (ringCount === 2 ? (ri === 0 ? 1 : .56) : (ri === 0 ? 1 : (ri === 1 ? .68 : .36)));
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return { x: cx + Math.cos(ang) * rx * rf, y: cy + Math.sin(ang) * ry * rf };
    });
    const cardsHTML = list.map((w, i) => {
      const o = wordOf(id, w) || { w, uk:'', us:'', m:'', pos:'' };
      const P = OPEN_TIERS[tiers[i]];
      const ph = prefPhon() === 'us' ? (o.us || o.uk || '') : (o.uk || o.us || '');
      const firstMean = (o.extra && o.extra.means && o.extra.means[0] && o.extra.means[0][1]) ? o.extra.means[0][1] : (o.m || '');
      return '<div class="o-card" data-i="'+i+'" style="left:'+slots[i].x.toFixed(1)+'px;top:'+slots[i].y.toFixed(1)+'px;'+
        '--o1:'+P.c1+';--o2:'+P.c2+';--o3:'+P.c3+';--o-rim:'+P.rim+';--o-rgb:'+P.rgb+'">'+
        '<span class="o-card__halo"></span>'+
        '<span class="o-card__w">'+esc(w)+'</span>'+
        '<span class="o-card__p">'+esc(ph)+'</span>'+
        '<span class="o-card__m">'+esc(firstMean)+'</span>'+
        '</div>';
    }).join('');
    const el = document.createElement('div');
    el.className = 'opening'; el.id = 'opening'; el.setAttribute('role', 'presentation');
    el.style.cssText = '--o1:'+T.c1+';--o2:'+T.c2+';--o3:'+T.c3+';--o-rgb:'+T.rgb;
    el.innerHTML =
      '<button class="opening__skip" id="oSkip" type="button" aria-label="关闭开包动画">✕ 关闭</button>'+
      '<div class="opening__stage">'+
        '<div class="opening__glow" id="oGlow"></div>'+
        '<div class="opening__rays" id="oRays"></div>'+
        '<div class="opening__slit" id="oSlit"></div>'+
        '<div class="pack opening__pack" id="oPack" style="left:'+cx+'px;top:'+cy+'px">'+
          '<span class="pack__foil"></span>'+
          '<span class="pack__seal pack__seal--bottom"></span>'+
          '<span class="pack__tear"></span>'+
          '<span class="pack__seal pack__seal--top"><span class="seal__peel"></span><span class="seal__rest"></span></span>'+
          '<span class="pack__body">'+
            '<span class="pack__word">DEEPSPACE</span>'+
            '<span class="pack__title">今日词卡</span>'+
            '<span class="pack__star"></span>'+
            '<span class="pack__meta">'+n+' 个新词</span>'+
          '</span>'+
        '</div>'+
        '<div class="opening__cards" id="oCards">'+cardsHTML+'</div>'+
        '<div class="opening__hint"><span class="kbd">空格</span> / <span class="kbd">Esc</span> 或点击画面也可关闭</div>'+
      '</div>';
    const host = $('.main') || document.body;
    host.appendChild(el);
    openingEl = el;
    el.addEventListener('click', skipOpening);
    const skipBtn = el.querySelector('#oSkip');
    if(skipBtn) skipBtn.addEventListener('click', ev => { ev.stopPropagation(); skipOpening(); });

    const stage = el.querySelector('.opening__stage');
    const pack = el.querySelector('#oPack');
    const glow = el.querySelector('#oGlow');
    const rays = el.querySelector('#oRays');
    const slit = el.querySelector('#oSlit');
    const cardEls = Array.from(el.querySelectorAll('.o-card'));
    glow.style.left = cx + 'px'; glow.style.top = cy + 'px';
    rays.style.left = cx + 'px'; rays.style.top = cy + 'px';
    slit.style.left = cx + 'px'; slit.style.top = (cy - 165) + 'px';
    const ringEls = [];
    for(let r = 0; r < T.rings; r++){
      const rEl = document.createElement('div');
      rEl.className = 'opening__ring';
      const sz = 280 + r * 80;
      rEl.style.cssText = 'left:'+cx+'px;top:'+cy+'px;width:'+sz+'px;height:'+sz+'px;';
      stage.appendChild(rEl); ringEls.push(rEl);
    }
    const sparkEls = [];
    for(let s = 0; s < T.sparks; s++){
      const sEl = document.createElement('i');
      sEl.className = 'opening__spark';
      const sz = 2 + (s % 3);
      sEl.style.cssText = 'left:'+cx+'px;top:'+cy+'px;width:'+sz+'px;height:'+sz+'px;';
      stage.appendChild(sEl); sparkEls.push(sEl);
    }

    // 1) 蓄光：撕口亮线展开 + 微光聚拢 + 卡包微收
    oA(slit, [
      { opacity:0, transform:'translate(-50%,-50%) scaleX(.08)' },
      { opacity:1, transform:'translate(-50%,-50%) scaleX(1)' }
    ], { duration: Math.max(80, T.charge), easing:'ease-out', fill:'both' });
    oA(glow, [
      { opacity:0, transform:'translate(-50%,-50%) scale(.25)' },
      { opacity:.6, transform:'translate(-50%,-50%) scale(.62)' },
      { opacity:.85, transform:'translate(-50%,-50%) scale(.78)' }
    ], { duration: Math.max(80, T.charge), easing:'ease-in', fill:'both' });
    oA(pack, [
      { transform:'translate(-50%,-50%) scale(.92)' },
      { transform:'translate(-50%,-50%) scale(.88)' }
    ], { duration: Math.max(80, T.charge), easing:'ease-in', fill:'both' });

    // 2) 爆光 + 冲击波 + 星屑 + 射线 + 画面轻震（按本批最高难度取强度）
    oT(() => {
      pack.dataset.tear = '1';
      pack.style.setProperty('--tear', '252px');
      pack.style.setProperty('--tearP', '1');
      oA(pack, [
        { transform:'translate(-50%,-50%) scale(.88)', opacity:1, offset:0 },
        { transform:'translate(-50%,-50%) scale(1.14) rotate(-1deg)', opacity:1, offset:.22 },
        { transform:'translate(-50%,-50%) scale(1.22) rotate(.5deg)', opacity:1, offset:.48 },
        { transform:'translate(-50%,-50%) scale(.68) translateY(-16px)', opacity:0, offset:1 }
      ], { duration: T.burst + 200, easing:'cubic-bezier(.2,.8,.2,1)', fill:'both' });
      const fxDur = Math.max(T.burst + 400, flyStart - T.charge + 260);
      const peakOff = Math.min(.42, (T.burst + 380) / fxDur);
      const holdOff = Math.max(peakOff + .12, Math.min(.88, (flyStart - T.charge - 420) / fxDur));
      oA(glow, [
        { opacity:.85, transform:'translate(-50%,-50%) scale(.78)', offset:0 },
        { opacity:1, transform:'translate(-50%,-50%) scale(1.75)', offset:peakOff },
        { opacity:.62, transform:'translate(-50%,-50%) scale(1.5)', offset:holdOff },
        { opacity:0, transform:'translate(-50%,-50%) scale(1.85)', offset:1 }
      ], { duration: fxDur, easing:'cubic-bezier(.16,.8,.3,1)', fill:'both' });
      oA(rays, [
        { opacity:0, transform:'translate(-50%,-50%) scale(.2) rotate(0deg)', offset:0 },
        { opacity:1, transform:'translate(-50%,-50%) scale(1.08) rotate(16deg)', offset:peakOff * .8 },
        { opacity:.55, transform:'translate(-50%,-50%) scale(1.12) rotate(70deg)', offset:holdOff },
        { opacity:0, transform:'translate(-50%,-50%) scale(1.35) rotate(120deg)', offset:1 }
      ], { duration: fxDur, easing:'cubic-bezier(.16,.8,.3,1)', fill:'both' });
      oA(slit, [
        { opacity:1, transform:'translate(-50%,-50%) scaleX(1)' },
        { opacity:0, transform:'translate(-50%,-50%) scaleX(2.4)' }
      ], { duration: 300, easing:'ease-out', fill:'both' });
      ringEls.forEach((rEl, k) => {
        oA(rEl, [
          { opacity:.95, transform:'translate(-50%,-50%) scale(.32)' },
          { opacity:0, transform:'translate(-50%,-50%) scale(2.15)' }
        ], { duration: T.burst + 300 + k * 80, delay: k * 75, easing:'cubic-bezier(.2,.7,.3,1)', fill:'both' });
      });
      sparkEls.forEach((sEl, k) => {
        const ang = k * 2.399963 + (k % 2 ? .35 : 0);
        const dist = (95 + ((k * 47) % 150)) * (T.sparks > 30 ? 1.35 : 1);
        const dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist;
        oA(sEl, [
          { opacity:1, transform:'translate(-50%,-50%) translate(0px,0px) scale(1)' },
          { opacity:0, transform:'translate(-50%,-50%) translate('+dx.toFixed(1)+'px,'+dy.toFixed(1)+'px) scale(.35)' }
        ], { duration: T.burst + 260, delay: (k % 6) * 16, easing:'cubic-bezier(.1,.7,.3,1)', fill:'both' });
      });
    }, T.charge);

    // 3) 逐张蹦出：每张卡按自己的难度带光，从包心散到环绕位置；卡面不显示难度
    cardEls.forEach((cEl, i) => {
      const sl = slots[i];
      const fx = cx - sl.x, fy = cy - sl.y;
      oT(() => {
        oA(cEl, [
          { opacity:0, transform:'translate(-50%,-50%) translate('+fx.toFixed(1)+'px,'+fy.toFixed(1)+'px) scale('+(scale * .14).toFixed(3)+')' },
          { opacity:1, transform:'translate(-50%,-50%) translate(0px,0px) scale('+(scale * 1.08).toFixed(3)+')', offset:.72 },
          { opacity:1, transform:'translate(-50%,-50%) translate(0px,0px) scale('+scale.toFixed(2)+')' }
        ], { duration: popDur, easing:'cubic-bezier(.2,.85,.25,1)', fill:'both' });
      }, popStart + i * stagger);
    });

    // 4) 环绕停顿后逐张飞入右侧「今日词」行，落点行点亮
    const rows = $$('.study-side .srow');
    cardEls.forEach((cEl, i) => {
      const sl = slots[i];
      oT(() => {
        const row = rows[i];
        let tx = W - 130, ty = H - 90;
        if(row){
          const rr = row.getBoundingClientRect();
          tx = rr.left - ox + Math.min(rr.width * .48, 130);
          ty = Math.max(24, Math.min(H - 24, rr.top - oy + rr.height / 2));
        }
        const dx = tx - sl.x, dy = ty - sl.y;
        oA(cEl, [
          { opacity:1, transform:'translate(-50%,-50%) translate(0px,0px) scale('+scale.toFixed(2)+')' },
          { opacity:1, transform:'translate(-50%,-50%) translate('+(dx * .55).toFixed(1)+'px,'+(dy * .55 - 42).toFixed(1)+'px) scale('+(scale * .86).toFixed(3)+')', offset:.5 },
          { opacity:1, transform:'translate(-50%,-50%) translate('+dx.toFixed(1)+'px,'+dy.toFixed(1)+'px) scale(.55)' }
        ], { duration: flyDur, easing:'cubic-bezier(.4,.05,.2,1)', fill:'both' });
        if(row){
          openingTimers.push(setTimeout(() => {
            if(!row.isConnected) return;
            const P = OPEN_TIERS[tiers[i]];
            row.classList.add('lit');
            row.style.setProperty('--o-rgb', P.rgb);
            row.style.setProperty('--o3', P.c3);
          }, Math.round(flyDur * .75)));
        }
      }, flyStart + Math.round(i * flyStep));
    });

    // 5) 全部卡片归位后，再淡出纯色幕布显示学习页（学习页早已渲染为最终状态）
    oT(() => {
      if(!openingEl) return;
      openingEl.classList.add('is-out');
      oT(() => {
        if(!openingEl) return;
        openingClear();
        openingActive = false;
        openingScheduled = false;
        document.body.classList.remove('opening-on');
        window.setTimeout(() => {
          document.querySelectorAll('.study-side .srow.lit').forEach(r => r.classList.remove('lit'));
        }, 900);
      }, 450);
    }, flyStart + T.fly + T.land);
  }
  async function startReview(mode){
    if(hasActive('review', mode)){ nav('practice'); return; }
    const id = store.book, p = getProg(id);
    let words = null;
    if(serverMode){
      const res = await api('GET', '/api/word-module/books/' + encodeURIComponent(id) + '/review/plan');
      if(res && res.ok && res.data){
        words = res.data.words || [];
        if(p.daily) p.daily.reviewWords = words.slice();
      }
    }
    if(!words) words = ensureReviewWords(id, p);
    if(!words.length){ toast('复习池为空：先在今日学习里学会一些词，再回来复习', true); return; }
    startSession({ kind:'review', mode, words: words.slice(), label:'复习 · ' + ({study:'学习',translate:'翻译',spell:'拼写'}[mode]), back:'review' });
  }
  async function startRecent(mode){
    if(hasActive('recent', mode)){ nav('practice'); return; }
    const id = store.book, p = getProg(id);
    let words = null;
    if(serverMode){
      const res = await api('GET', '/api/word-module/books/' + encodeURIComponent(id) + '/recent?days=7');
      if(res && res.ok && res.data) words = res.data.words || [];
    }
    if(!words){
      const from = dayShift(today(), -6);
      words = learnedList(id, p).filter(w => p.learnedAt[w] && p.learnedAt[w] >= from);
    }
    if(!words.length){ toast('近七天还没有学会的词，先去今日学习吧', true); return; }
    startSession({ kind:'recent', mode, words, label:'近期复习 · ' + ({study:'学习',translate:'翻译',spell:'拼写'}[mode]), back:'recent' });
  }
  async function startRandom(mode){
    if(hasActive('random', mode)){ nav('practice'); return; }
    const id = store.book, p = getProg(id);
    let words = null;
    if(serverMode){
      const res = await api('GET', '/api/word-module/books/' + encodeURIComponent(id) + '/random/plan');
      if(res && res.ok && res.data){
        words = res.data.words || [];
        if(p.daily) p.daily.randomWords = words.slice();
      }
    }
    if(!words) words = ensureRandomWords(id, p);
    if(!words.length){ toast('还没有可随机复习的词，先去学会一些词', true); return; }
    startSession({ kind:'random', mode, words: words.slice(), label:'随机复习 · ' + ({study:'学习',translate:'翻译',spell:'拼写'}[mode]), back:'random' });
  }
  function startFree(){
    const id = store.book;
    const gs = wlGroups();
    const list = allWords(id).map(x => x.w);
    const groups = []; for(let i=0;i<list.length;i+=gs) groups.push(list.slice(i,i+gs));
    const sel = (store.ui.freeGroups || []).filter(i => i < groups.length).sort((a,b)=>a-b);
    if(!sel.length){ toast('请先选择至少一个练习分组', true); return; }
    const words = [];
    sel.forEach(i => groups[i].forEach(w => { if(!words.includes(w)) words.push(w); }));
    const mode = store.ui.freeMode || 'spell';
    startSession({ kind:'free', mode, words, groups: sel, group_size: gs, label:'自由练习 · ' + ({study:'学习',translate:'翻译',spell:'拼写'}[mode]), back:'free' });
  }

  /* ---------- 设置弹窗 ---------- */
  let modalCloseTimer = null;
  let resetBusy = false;
  function openResetConfirm(){
    const id = store.book;
    const mw = $('#modalWrap');
    if(!mw) return;
    clearTimeout(modalCloseTimer); modalCloseTimer = null;
    mw.classList.remove('closing');
    mw.hidden = false;
    mw.innerHTML = '<div class="modal modal--danger" role="alertdialog" aria-modal="true" aria-labelledby="resetTitle" aria-describedby="resetDesc">'+
      '<h3 id="resetTitle">重置当前词书进度？ <button class="iconbtn" type="button" data-act="close-modal" aria-label="关闭">✕</button></h3>'+
      '<p class="modal__lead" id="resetDesc">即将清除《<span>'+esc(bookOf(id).name)+'</span>》的以下学习记录，<b>此操作无法撤销</b>：</p>'+
      '<ul class="reset-list"><li>本书的已学词、熟练度与错题记录</li><li>今日学习进度、词卡包与拼写记录</li><li>本书的复习安排与近期学习状态</li></ul>'+
      '<p class="modal__note">只会重置当前这本词书。其他词书的进度，以及主题、设备与个性化偏好不会被清除。</p>'+
      '<div class="modal__err" id="resetError" role="alert"></div>'+
      '<div class="mfoot"><button class="btn" type="button" data-act="cancel-reset">取消，保留进度</button><button class="btn modal__danger" type="button" data-act="confirm-reset" data-book="'+esc(id)+'">确认重置当前词书</button></div>'+
      '</div>';
    const cancel = mw.querySelector('[data-act="cancel-reset"]');
    if(cancel) setTimeout(function(){ try{ cancel.focus({ preventScroll:true }); }catch(err){} }, 30);
  }
  async function confirmReset(bid){
    if(resetBusy) return;
    const target = bid || store.book;
    resetBusy = true;
    const btn = $('[data-act="confirm-reset"]');
    if(btn){ btn.disabled = true; btn.textContent = '正在重置…'; }
    try{
      if(serverMode){
        const res = await api('POST', '/api/word-module/books/' + encodeURIComponent(target) + '/reset');
        if(!res || !res.ok) throw new Error('reset failed');
        const keepUi = Object.assign({}, store.ui);
        store = defaultStore();
        store.ui = Object.assign(store.ui, keepUi);
        store.book = target;
        store.session = null; store.view = 'books'; navStack = [];
        await loadServerBook(target);
        // Resetting a book clears its learning records, not presentation/device preferences.
        // The server deletes that book's settings row too, so restore the kept UI prefs here.
        store.ui.theme = keepUi.theme || store.ui.theme;
        store.ui.phonetic = keepUi.phonetic || store.ui.phonetic;
        store.ui.spellPhon = keepUi.spellPhon;
        store.ui.audioOutput = keepUi.audioOutput || '';
        const keptTheme = store.ui.theme === 'dark' ? 'dark' : 'light';
        if(window.DSShared && window.DSShared.save && window.DSShared.get().theme !== keptTheme){
          window.DSShared.save({ theme: keptTheme });
        }
        applyTheme();
        await pushSettings();
        applyTheme(); save();
        resetBusy = false; closeModal(); render();
        return;
      }
      const keepUi = Object.assign({}, store.ui);
      const keepBooks = {};
      Object.keys(store.books || {}).forEach(function(k){ if(k !== target) keepBooks[k] = store.books[k]; });
      store = defaultStore();
      store.ui = Object.assign(store.ui, keepUi);
      store.book = target;
      store.books = keepBooks;
      store.session = null; store.view = 'books'; navStack = [];
      applyTheme(); save();
      resetBusy = false; closeModal(); render();
    }catch(err){
      resetBusy = false;
      if(btn){ btn.disabled = false; btn.textContent = '确认重置当前词书'; }
      const box = $('#resetError');
      if(box) box.textContent = '重置未能完成，原有进度未被清除。请稍后重试。';
    }
  }
  function openSettings(){
    const id = store.book, p = getProg(id), list = allWords(id);
    const u = store.ui;
    const mw = $('#modalWrap');
    clearTimeout(modalCloseTimer); modalCloseTimer = null;
    mw.classList.remove('closing');
    mw.hidden = false;
    mw.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="学习计划">'+
      '<h3>学习计划 <button class="iconbtn" data-act="close-modal" aria-label="关闭">✕</button></h3>'+
      '<div class="mrow"><label>每日新词</label><input type="number" id="setPerDay" min="1" max="50" value="'+p.perDay+'"></div>'+
      '<div class="mrow"><label>今日复习总数</label><input type="number" id="setReview" min="5" max="100" step="5" value="'+p.reviewTotal+'"></div>'+
      '<div class="mrow"><label>起始位置（第几个词开始）</label><input type="number" id="setStart" min="0" max="'+(list.length-1)+'" value="'+p.startIndex+'"></div>'+
      '<div class="mtip">每本书独立保存这些设置。手动「记作已学 / 取消」会覆盖自动判定，下次进入会重新计算今日任务量。今日进度按自然日 0 点、每本书各自独立重置。界面主题、开包动画（完整 / 轻量 / 关闭）、音量、朗读音色、设备与语气请在左下角「全局设置」统一调整。</div>'+
      '<div class="mfoot"><button class="btn" data-act="close-modal">取消</button><button class="btn btn--gold" data-act="save-settings">保存</button></div>'+
      '</div>';
  }
  async function saveSettings(){
    const id = store.book, p = getProg(id), list = allWords(id);
    const pd = Number($('#setPerDay')?.value) || 10;
    const rv = Number($('#setReview')?.value) || 30;
    const st = Number($('#setStart')?.value) || 0;
    const spEl = $('#setSpellPhon');
    const sp = spEl ? !!spEl.checked : store.ui.spellPhon;
    const oldStart = p.startIndex;
    p.perDay = Math.max(1, Math.min(50, Math.round(pd)));
    p.reviewTotal = Math.max(5, Math.min(100, Math.round(rv)));
    p.startIndex = Math.max(0, Math.min(Math.max(0, list.length - 1), Math.round(st)));
    store.ui.spellPhon = sp;
    if(serverMode){
      const res = await pushSettings();
      if(res && res.ok){
        const tr = await api('GET', '/api/word-module/books/' + encodeURIComponent(id) + '/today');
        if(tr && tr.ok && tr.data) applyDailyFromServer(id, tr.data);
        applyTheme();
        save(); closeModal(); render();
        return;
      }
      if(res && res.data && res.data.detail){ alert(res.data.detail); return; }
      applyTheme(); save(); closeModal(); render();
      return;
    }
    applyTheme();
    if(p.daily && (p.perDay !== undefined || p.startIndex !== oldStart)){
      const keepViewed = p.daily.viewed || {}, keepT = p.daily.transOk || {}, keepS = p.daily.spellOk || {};
      p.daily.words = pickNew(id, p);
      p.daily.viewed = {}; Object.keys(keepViewed).forEach(w => { if(p.daily.words.includes(w)) p.daily.viewed[w] = true; });
      p.daily.transOk = {}; Object.keys(keepT).forEach(w => { if(p.daily.words.includes(w)) p.daily.transOk[w] = keepT[w]; });
      p.daily.spellOk = {}; Object.keys(keepS).forEach(w => { if(p.daily.words.includes(w)) p.daily.spellOk[w] = keepS[w]; });
      p.daily.reviewWords = null; p.daily.randomWords = null;
      if(p.daily.words.length && p.daily.words.every(w => p.learned[w])) p.daily.phase = 'done';
      else if(p.daily.words.length && p.daily.words.every(w => p.daily.viewed[w])) p.daily.phase = 'learned';
      else p.daily.phase = 'new';
    }
    save();
    closeModal();
    render();
  }
  function closeModal(){
    const mw = $('#modalWrap');
    if(!mw || mw.hidden) return;
    if(resetBusy) return;
    mw.classList.add('closing');
    clearTimeout(modalCloseTimer);
    modalCloseTimer = setTimeout(function(){
      modalCloseTimer = null;
      mw.hidden = true;
      mw.innerHTML = '';
      mw.classList.remove('closing');
    }, 180);
  }

  /* ---------- 全局事件 ---------- */
  window.addEventListener('ds-shared-change', function(ev){
    if(!window.DSShared) return;
    const kind = ev && ev.detail ? ev.detail.kind : '';
    if(kind !== 'theme' && kind !== 'motion') return;
    const sh = window.DSShared.get();
    if(store.ui.theme !== sh.theme){
      store.ui.theme = sh.theme;
      applyTheme();
      // Keep the word-module's legacy per-book mirror in step with the one
      // global preference, so another frame's later hydration cannot restore
      // the previous theme.
      save();
      pushSettings();
    }
    if(kind === 'motion' && store.view === 'today'){
      if(openingActive){
        if(reduceMotion() || packAnimMode() !== 'full') finishOpening();
      } else {
        enterToday();
        render();
      }
    }
  });
  document.addEventListener('click', e => {
    if(wordPopOpen && !e.target.closest('#wordPop') && !e.target.closest('.w-tok')) closeWordPop();
    const navBtn = e.target.closest('[data-nav]');
    if(navBtn){ const v = navBtn.dataset.nav; if(v === 'settings'){ openSettings(); } else nav(v); return; }
    const t = e.target.closest('[data-act]');
    if(!t) { if(popOpen && !e.target.closest('#pop') && !e.target.closest('#gearList')){ popOpen = false; store.ui.popOpen = false; renderPop(); } return; }
    const act = t.dataset.act;
    if(act === 'speak'){ e.stopPropagation(); speak(t.dataset.text, t.dataset.lang); return; }
    if(act === 'lookup-word'){ e.stopPropagation(); openWordPop(t.dataset.w, t); return; }
    if(act === 'wordpop-close'){ closeWordPop(); return; }
    if(act === 'open-detail'){ openDetail(t.dataset.w, t.dataset.from || store.view); return; }
    if(act === 'toggle-learn'){
      e.stopPropagation();
      const p = curProg(), w = t.dataset.w;
      const next = !p.learned[w];
      if(serverMode){
        const bid = store.book;
        api('POST', '/api/word-module/books/' + encodeURIComponent(bid) + '/words/' + encodeURIComponent(w) + '/mark', { learned: next }).then(res => {
          if(res && res.ok && res.data){
            const m = res.data;
            if(m.learned){ p.learned[w] = true; p.learnedAt[w] = m.learned_at || today(); p.learnedBy[w] = m.learned_by || 'manual'; }
            else { delete p.learned[w]; delete p.learnedAt[w]; delete p.learnedBy[w]; }
            invalidateReviewCache(p);
            if(p.daily && m.phase) p.daily.phase = m.phase;
            if(m.learned) reportWordActivity('word_learned', 'word:' + bid + ':' + w, w, (bookOf(bid).name || bid) + ' · 手动已学');
            save(); render({ steady: true });
          } else if(res && res.data && res.data.detail){ alert(res.data.detail); }
        });
        return;
      }
      if(p.learned[w]){ p.learned[w] = false; delete p.learnedAt[w]; delete p.learnedBy[w]; }
      else { markLearned(p, w, 'manual'); reportWordActivity('word_learned', 'word:' + store.book + ':' + w, w, (bookOf(store.book).name || store.book) + ' · 手动已学'); }
      invalidateReviewCache(p);
      save(); render({ steady: true }); return;
    }
    if(act === 'set-phonetic-ui'){ store.ui.phonetic = t.dataset.val; save(); pushSettings(); render(); return; }
    if(act === 'back'){ back(); return; }
    if(act === 'gear-list'){ popOpen = !popOpen; store.ui.popOpen = popOpen; renderPop(); return; }
    if(act === 'ui-display'){ store.ui.display = t.dataset.v; save(); renderPop(); wlRenderBody(); return; }
    if(act === 'ui-sort'){ store.ui.sort = t.dataset.v; save(); renderPop(); wlRenderBody(); return; }
    if(act === 'ui-layout'){ store.ui.layout = t.dataset.v; save(); renderPop(); wlRenderBody(); return; }
    if(act === 'wl-tab'){
      store.ui.listTab = Number(t.dataset.tab)||0; save();
      const nb = $('#wlTabs'); if(nb){ const sl = nb.scrollLeft; nb.innerHTML = wlTabsHTML(); nb.scrollLeft = sl; }
      wlRenderBody(); return;
    }
    if(act === 'pool-reset'){
      store.ui.poolSearch = ''; store.ui.poolTime = 'all'; store.ui.poolType = 'all'; store.ui.poolWrong = 'all'; store.ui.poolSort = 'book'; store.ui.poolTab = 0;
      save(); render(); return;
    }
    if(act === 'study-prev' || act === 'study-next'){
      const p = curProg(), d = p.daily; if(!d.words.length) return;
      if(act === 'study-prev' && d.i > 0) d.i--;
      if(act === 'study-next' && d.i < d.words.length-1) d.i++;
      save(); render({ steady: true }); return;
    }
    if(act === 'study-jump'){ const p = curProg(), d = p.daily; const i = Number(t.dataset.i)||0; if(i>=0 && i<d.words.length){ d.i = i; save(); render({ steady: true }); } return; }
    if(act === 'finish-study'){
      const p = curProg(), d = p.daily;
      if(!d || !d.words.length) return;
      const bid = store.book;
      if(serverMode){
        api('POST', '/api/word-module/books/' + encodeURIComponent(bid) + '/today/finish-study').then(res => {
          if(res && res.ok && res.data){
            applyDailyFromServer(bid, res.data);
            save(); render();
          } else if(res && res.data && res.data.detail){ alert(res.data.detail); }
        });
        return;
      }
      d.phase = d.words.every(w => p.learned[w]) ? 'done' : 'learned';
      save(); render(); return;
    }
    if(act === 'start-consolidate'){ startConsolidate(t.dataset.mode); return; }
    if(act === 'review-total'){
      const p = curProg(); const d = Number(t.dataset.d) || 0;
      const next = Math.max(5, Math.min(100, (Number(p.reviewTotal)||30) + d));
      if(serverMode){
        const bid = store.book;
        api('PUT', '/api/word-module/books/' + encodeURIComponent(bid) + '/review/total', { review_total: next }).then(res => {
          if(res && res.ok && res.data){
            p.reviewTotal = res.data.review_total;
            if(p.daily){ p.daily.reviewWords = null; p.daily.randomWords = null; }
            save(); render({ steady: true });
          }
        });
        return;
      }
      p.reviewTotal = next; p.daily.reviewWords = null; p.daily.randomWords = null;
      save(); render({ steady: true }); return;
    }
    if(act === 'start-review'){ startReview(t.dataset.mode); return; }
    if(act === 'start-recent'){ startRecent(t.dataset.mode); return; }
    if(act === 'start-random'){ startRandom(t.dataset.mode); return; }
    if(act === 'random-shuffle'){
      const p = curProg(), bid = store.book;
      if(serverMode){
        api('POST', '/api/word-module/books/' + encodeURIComponent(bid) + '/random/shuffle').then(res => {
          if(res && res.ok && res.data){
            if(p.daily) p.daily.randomWords = (res.data.words || []).slice();
            save(); render({ steady: true });
          }
        });
        return;
      }
      p.daily.randomWords = null; save(); render({ steady: true }); return;
    }
    if(act === 'free-mode'){ store.ui.freeMode = t.dataset.mode; save(); render({ steady: true }); return; }
    if(act === 'start-free'){ startFree(); return; }
    if(act === 'pick'){ setSel(Number(t.dataset.i)); return; }
    if(act === 'next-q'){ const s = store.session; if(!s || s.done) return; if(s.mode !== 'study' && !s.revealed) return; nextQuestion(s); return; }
    if(act === 'prev-q'){ const s = store.session; if(!s || s.done) return; if(s.i > 0){ s.i--; s.sel=null; s.revealed=false; s.typed=''; s.wrongThis=0; s.skipped=false; s.spellError=false; s.composing=false; s._spellMistakes=0; s._spokeWrong=false; s._optWord=null; s._opts=null; save(); render({ steady: true }); } return; }
    if(act === 'jump-q'){ const s = store.session; if(!s || s.done) return; const i = Number(t.dataset.i)||0; if(i>=0 && i<s.words.length){ s.i=i; s.sel=null; s.revealed=false; s.typed=''; s.wrongThis=0; s.skipped=false; s.spellError=false; s.composing=false; s._spellMistakes=0; s._spokeWrong=false; s._optWord=null; s._opts=null; save(); render({ steady: true }); } return; }
    if(act === 'self-yes' || act === 'self-no'){
      const s = store.session; if(!s || s.done) return;
      const w = curWord(); const ok = act === 'self-yes';
      const p = curProg();
      if(ok) markLearned(p, w, 'manual'); else markWrong(p, w);
      s.answers[w] = { ok, wrong: s.wrongThis||0 };
      s._answered = s._answered || {}; s._answered[w] = true;
      if(serverMode){
        const bid = store.book;
        if(s._server && s.id){
          api('POST', '/api/word-module/sessions/' + encodeURIComponent(s.id) + '/answers',
            { word: w, correct: ok, skipped: false }).then(res => {
              if(res && res.ok && res.data){
                const d = res.data;
                syncAnswerToStore(bid, w, { learned: d.learned, learned_by: d.learned_by, learned_at: d.learned_at, wrong_times: d.wrong_times, fsrs: d.fsrs, daily: d.daily }, ok, false);
              }
            });
        } else {
          api('POST', '/api/word-module/books/' + encodeURIComponent(bid) + '/answers',
            { word: w, kind: s.kind, mode: s.mode, correct: ok, skipped: false }).then(res => {
              if(res && res.ok && res.data) syncAnswerToStore(bid, w, res.data, ok, false);
            });
        }
      }
      save(); nextQuestion(s); return;
    }
    if(act === 'exit-session'){ save(); nav(store.session ? store.session.back || 'wordlist' : 'wordlist', true); return; }
    if(act === 'resume-session'){ nav('practice'); return; }
    if(act === 'result-back'){
      const s = store.session;
      if(s && s.kind === 'today'){ nav('today'); } else { nav((s && s.back) || 'wordlist'); }
      return;
    }
    if(act === 'result-retry-wrong' || act === 'result-again'){
      const s = store.session; if(!s) return;
      const id = store.book, p = getProg(id);
      const wrong = s.words.filter(w => !s.answers[w] || !s.answers[w].ok);
      const words = act === 'result-retry-wrong' ? wrong : s.words.slice();
      if(!words.length) return;
      startSession({ kind:s.kind, mode:s.mode, words, label:s.label.replace(/（错词）$/, '') + (act==='result-retry-wrong' ? '（错词）' : ''), back:s.back, localOnly:true });
      return;
    }
    if(act === 'select-book'){
      switchBook(t.dataset.id);
      return;
    }
    if(act === 'open-phrasebook'){
      switchBook('phrases');
      return;
    }
    if(act === 'ask-reset'){ openResetConfirm(); return; }
    if(act === 'cancel-reset'){ closeModal(); return; }
    if(act === 'confirm-reset'){ confirmReset(t.dataset.book); return; }
    if(act === 'close-modal'){ closeModal(); return; }
    if(act === 'save-settings'){ saveSettings(); return; }
    if(act === 'open-settings'){ openSettings(); return; }
    if(act === 'set-theme-ui'){
      store.ui.theme = t.dataset.val === 'dark' ? 'dark' : 'light'; applyTheme(); save(); pushSettings();
      $$('[data-act="set-theme-ui"]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.val === 'dark') === (store.ui.theme === 'dark'))));
      return;
    }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if(!t || !t.dataset) return;
    if(t.dataset.act === 'ui-group-size'){
      const v = Math.max(5, Math.min(50, Number(t.value) || 20));
      store.ui.groupSize = v; store.ui.listTab = 0; save();
      const nb = $('#wlTabs'); if(nb) nb.innerHTML = wlTabsHTML();
      wlRenderBody(); renderPop(); return;
    }
    if(t.dataset.act === 'ui-big-groups'){
      const v = Math.max(1, Math.min(20, Number(t.value) || 10));
      store.ui.bigGroups = v; store.ui.listTab = 0; save();
      const nb = $('#wlTabs'); if(nb) nb.innerHTML = wlTabsHTML();
      wlRenderBody(); return;
    }
  });
  document.addEventListener('keydown', e => {
    if(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if(openingActive){
      if(e.key === ' ' || e.key === 'Enter' || e.key === 'Escape'){ e.preventDefault(); skipOpening(); }
      return;
    }
    if(!$('#modalWrap').hidden){ if(e.key === 'Escape') closeModal(); return; }
    if(wordPopOpen && e.key === 'Escape'){ closeWordPop(); return; }
    if(e.key === 'Escape'){
      if(store.view === 'practice'){ const s = store.session; if(s) nav(s.back || 'wordlist'); else nav('wordlist'); }
      else if(popOpen){ popOpen = false; store.ui.popOpen = false; renderPop(); }
      else if(store.view !== 'wordlist' && store.view !== 'today') back();
      return;
    }
    // Keyboard activation for focusable custom rows (e.g. .wrow[role=button]).
    // Native buttons/links keep their built-in Enter/Space behaviour.
    if((e.key === 'Enter' || e.key === ' ') && e.target && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)){
      const actEl = e.target.closest && e.target.closest('[role="button"][data-act]');
      if(actEl){ e.preventDefault(); if(!e.repeat) actEl.click(); return; }
    }
    if(store.view === 'today'){
      const p = curProg(), d = p.daily;
      const packEl = $('#pack');
      if(packEl && e.key === ' '){ e.preventDefault(); packEl.click(); return; }
      if(!packEl && d.phase === 'new' && d.torn){
        if(e.key === 'ArrowLeft' && d.i > 0){ d.i--; save(); render({ steady: true }); }
        if(e.key === 'ArrowRight' && d.i < d.words.length-1){ d.i++; save(); render({ steady: true }); }
      }
      return;
    }
    if(store.view === 'practice'){
      const s = store.session; if(!s || s.done) return;
      if(e.key === 'Tab'){ e.preventDefault(); if(!s.revealed) skipQuestion(); return; }
      if(e.key === 'Enter'){ if(s.mode === 'study'){ nextQuestion(s); } else if(s.revealed){ nextQuestion(s); } return; }
      if(s.mode === 'translate'){
        if(/^[1-4]$/.test(e.key)){ setSel(Number(e.key)-1); return; }
        if(e.key === 'ArrowLeft' && s.i > 0){ s.i--; s.sel=null; s.revealed=false; s.typed=''; s.wrongThis=0; s.skipped=false; s.spellError=false; s.composing=false; s._spellMistakes=0; s._spokeWrong=false; save(); render({ steady: true }); }
        return;
      }
      if(s.mode === 'spell'){
        if(!s.revealed){ const inp = $('#spellInput'); if(inp) inp.focus({ preventScroll: true }); }
        return;
      }
    }
  });
  // 侧栏收起/展开
  function setSide(collapsed){ narrowSideDefault = false; store.ui.sideCollapsed = collapsed; save(); render(); }
  $('#sideClose').addEventListener('click', () => setSide(true));
  $('#sideOpen').addEventListener('click', () => setSide(false));
  $('#menuBtn').addEventListener('click', () => setSide(!$('#app').classList.contains('side-off')));
  $('#themeBtn').addEventListener('click', () => toggleTheme());
  $('#backBtn').addEventListener('click', () => back());
  $('#modalWrap').addEventListener('click', e => { if(e.target === e.currentTarget) closeModal(); });
  let wasNarrowViewport = window.innerWidth <= 720;
  window.addEventListener('resize', () => {
    if(wordPopOpen) closeWordPop();
    const nowNarrow = window.innerWidth <= 720;
    if(nowNarrow !== wasNarrowViewport){
      wasNarrowViewport = nowNarrow;
      narrowSideDefault = nowNarrow;
      render();
    }
  });
  // 浮层自身可滚动；只有它背后的页面滚动才关闭浮层。
  // 之前这里用捕获监听无条件 closeWordPop，浮层里一滚轮就产生 scroll 事件把自己关掉。
  window.addEventListener('scroll', e => {
    if(!wordPopOpen || isWordPopScroll(e && e.target)) return;
    closeWordPop();
  }, true);
  try{
    const rmQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if(rmQuery && rmQuery.addEventListener) rmQuery.addEventListener('change', () => { if(openingActive && reduceMotion()) finishOpening(); });
  }catch(err){}

  /* ---------- 启动 ---------- */
  function initApp(){
    applyTheme();
    if(EXPERIENCE.theme) EXPERIENCE.mount();
    // 窄屏本次进入默认收起侧栏；只在内存中生效，不覆盖桌面端侧栏偏好。
    narrowSideDefault = !!(window.matchMedia && window.matchMedia('(max-width: 720px)').matches);
    if(!store.books[store.book]) getProg(store.book);
    if(store.view === 'practice' && (!store.session)) store.view = 'wordlist';
    if(!['wordlist','detail','pool','books','today','practice','review','recent','random','free'].includes(store.view)) store.view = 'wordlist';
    if(store.view === 'today') enterToday();
    render();
  }
  function notifyShellReady(error){
    try{
      if(window.parent && window.parent !== window){
        window.parent.postMessage({
          type:'ds-page-ready', lang:LANG.code, module:'word',
          error: error ? String(error.message || error) : null
        }, location.origin);
      }
    }catch(e){}
  }
  (async () => {
    try{
      await bootServer();
      const restoredBook = store.book;
      let queryBook = '';
      try { queryBook = new URLSearchParams(location.search).get('book') || ''; } catch(e) {}
      // 父壳的课程地址可能仍是中考核心，但用户主动选的补充词书（如常用词组）
      // 已保存在服务端。刷新时应保留补充词书；普通课程之间的显式选择仍按地址生效。
      const keepSupplementaryBook = serverMode && !hasUnifiedCourse(restoredBook) && hasUnifiedCourse(queryBook);
      if(queryBook && queryBook !== store.book && BOOKS.some(b => b.id === queryBook) && !keepSupplementaryBook){
        // Initial selection from the shared language/book picker. Keep progress,
        // only switch the active book and show its word list.
        if(serverMode){
          store.book = queryBook; store.session = null; navStack.length = 0;
          await loadServerBook(queryBook);
        } else {
          if(!RAW[queryBook]) await ensureBookData(queryBook);
          store.book = queryBook; store.session = null; navStack.length = 0;
          ensureDaily(queryBook, getProg(queryBook));
        }
        store.view = 'wordlist'; save();
      }
      initApp();
      setTimeout(notifyShellReady, 0);
    }catch(err){
      console.error('word page boot failed', err);
      notifyShellReady(err);
    }
  })();
  window.addEventListener('ds-learning-book', function(ev){
    const d = ev && ev.detail || {};
    if(d.module && d.module !== 'word') return;
    switchBook(d.bookId || d.id, true);
  });
  window.addEventListener('ds-course-change', function(ev){
    const d = ev && ev.detail || {};
    if(d.lang && LANG.code && d.lang !== LANG.code) return;
    const C = window.DSLearningCourse;
    const c = d.course || (C && d.courseId ? C.find(LANG.code, d.courseId) : null);
    const subject = d.bookId || (c && C ? C.bookFor(LANG.code, 'word', c) : '');
    if(!subject || !BOOKS.some(b => b.id === subject)) return;
    // Update the visible course label even when the word list of the new
    // course uses the same shared vocabulary book.
    const badge = document.querySelector('.top .badge');
    if(c && badge) badge.textContent = c.name;
    if(subject !== store.book) switchBook(subject, true);
    else if(window.DSLanguageSwitch && window.DSLanguageSwitch.refreshEntry) window.DSLanguageSwitch.refreshEntry();
  });
})();
