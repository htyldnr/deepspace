/* Shared AI module language profile. UI copy stays Chinese; the studied language is data. */
(function(root){
  'use strict';
  var packs={
    en:{
      code:'en', textKey:'en', lookup:'api', script:'latin', speechTag:'en-US', voiceEngine:'neural', voiceByRole:null,
      storage:{ui:'ds-ai-ui',article:'ds-ai-article',explain:'ds-ai-explain'},
      wordSources:[['learned','已学单词（尽量复用）'],['today','今日单词（用今天学的词）'],['none','不使用单词表']],
      defaults:{chatWordSource:'learned',dlgWordSource:'learned',rdWordSource:'learned',rdTopic:'A weekend in the city',chatTopicPlaceholder:'例如：周末计划 / 在咖啡馆点单',chatScenePlaceholder:'你是咖啡店店员',dlgTopicPlaceholder:'例如：在咖啡馆点单 / 机场问路',dlgDefaultTopic:'日常英语对话',rdTopicPlaceholder:'例如：A weekend in the city',rdDefaultTopic:'日常英语',dlgPlaceholder:"A: Hi, how are you?\nB: I'm fine, thank you. And you?",rdWordsPlaceholder:'逗号分隔'},
      t:{
        navTitle:'AI 英语',navChat:'英语对话',navRead:'英语阅读',crumbLang:'AI 英语',statusSmall:'可以开始英语对话与阅读',rdTitle:'AI 阅读',
        brandTitle:'AI 英语',brandCap:'AI ENGLISH',
        chatSub:'和 AI 用英语对话（每句话都会被评分与修改），也可以自己写剧本或让 AI 生成剧本练习；阅读页可逐句朗读、查词与详细解析。',
        chatEmptyTitle:'开始一段英语对话',chatEmptyBody:'选好模式和级别，点左侧「新建对话」。<br>每说一句英语，AI 都会回复你，并给出评分、修改说法与提示。',
        chatWordHint:'选「今日单词」会优先用今天词卡里的词；内容会匹配你当前的级别与学习进度。',
        scriptInputPlaceholder:'你扮演 {role}，用英语说你的台词，或自由发挥…（Enter 发送，Shift+Enter 换行）',chatInputPlaceholder:'用英语说点什么…（Enter 发送，Shift+Enter 换行）',
        listening:'正在听你说英语…',listenFail:'没听清你的英语，请靠近麦克风再说一次',topicEmptyToast:'先写一句英语吧',
        dlgWordHint:'选「今日单词」会尽量用上你今天学的词。',
        rdSub:'按你的级别生成英语短文，按文章段落连续阅读并可切换原文 / 双语 / 译文；点击任意单词查词，点击句子选中并朗读（支持多选连读），下方给出这句话的语法与词形讲解。',
        rdWordHint:'选「今日单词」会用今天词卡里学过的词来生成文章。',
        rdFallbackTitle:'Untitled',lookupReading:'英 / 美音标',
        legend:['金色 = 目标词（含词形变化）','悬停中/英任一句 = 两边同步高亮','点击单词 = 查词','蓝色 = 选中的句子（可多选连读）','橙色 = 正在解析的句子；绿色 = 正在朗读的句子','点句末「解析」或双击句子 = 朗读 + 详细讲解'],
        lookupMissing:'未收录（待补）',lookupSource:'词条来源：开放许可英语词库',scriptFallbackTitle:'剧本对话'
      }
    },
    ja:{
      code:'ja', textKey:'ja', lookup:'local', script:'cjk', speechTag:'ja-JP', voiceEngine:'neural', voiceByRole:null,
      storage:{ui:'ds-ai-ja-ui',article:'ds-ai-ja-article',explain:'ds-ai-ja-explain'},
      wordSources:[['none','不使用单词表（AI 日语生成暂不读取英语词表）']],
      defaults:{chatWordSource:'none',dlgWordSource:'none',rdWordSource:'none',rdTopic:'',chatTopicPlaceholder:'例：週末の予定 / カフェで注文',chatScenePlaceholder:'あなたはカフェの店員です',dlgTopicPlaceholder:'例：カフェで注文 / 空港で道を尋ねる',dlgDefaultTopic:'日常の日本語会話',rdTopicPlaceholder:'例：週末の過ごし方',rdDefaultTopic:'日常の日本語',dlgPlaceholder:'A: こんにちは、お元気ですか。\nB: はい、元気です。ありがとうございます。',rdWordsPlaceholder:'逗号或空格分隔'},
      t:{
        navTitle:'AI 日语',navChat:'日语对话',navRead:'日语阅读',crumbLang:'AI 日语',statusSmall:'可以开始日语对话与阅读',rdTitle:'日语阅读',
        brandTitle:'AI 日语',brandCap:'AI JAPANESE',
        chatSub:'和 AI 用日语对话（每句话都会被评分与修改），也可以自己写剧本或让 AI 生成日语剧本练习；阅读页可逐句朗读、查词与详细解析。',
        chatEmptyTitle:'开始一段日语对话',chatEmptyBody:'选好模式和级别，点左侧「新建对话」。<br>每说一句日语，AI 都会回复你，并给出评分、修改说法与提示。',
        chatWordHint:'日语生成目前不使用英语词表，也不会读取英语学习进度；内容按所选级别生成。',
        scriptInputPlaceholder:'你扮演 {role}，用日语说你的台词，或自由发挥…（Enter 发送，Shift+Enter 换行）',chatInputPlaceholder:'用日语说点什么…（Enter 发送，Shift+Enter 换行）',
        listening:'正在听你说日语…',listenFail:'没听清你的日语，请靠近麦克风再说一次',topicEmptyToast:'先写一句日语吧',
        dlgWordHint:'日语生成目前不使用英语词表；内容按所选级别与话题生成。',
        rdSub:'按你的级别生成日语短文，按文章段落连续阅读并可切换原文 / 双语 / 译文；点击任意词语查词，点击句子选中并朗读（支持多选连读），下方给出这句话的语法与词语讲解。',
        rdWordHint:'日语生成目前不使用英语词表；可在上方填写想练的词。',
        rdFallbackTitle:'无标题文章',lookupReading:'罗马字读音（假名读音待补）',
        legend:['金色 = 目标词','悬停中/日任一句 = 两边同步高亮','点击词语 = 查词（未收录会明确标注）','蓝色 = 选中的句子（可多选连读）','橙色 = 正在解析的句子；绿色 = 正在朗读的句子','点句末「解析」或双击句子 = 朗读 + 详细讲解'],
        lookupMissing:'未收录（待补）',lookupSource:'词条来源：开放许可日语词库说明与许可注记',scriptFallbackTitle:'日语剧本对话'
      }
    },
    ko:{
      code:'ko', zhName:'韩语', textKey:'ko', lookup:'none', script:'ko', speechTag:'ko-KR', voiceEngine:'neural', voiceByRole:null,
      storage:{ui:'ds-ai-ko-ui',article:'ds-ai-ko-article',explain:'ds-ai-ko-explain'},
      wordSources:[['none','不使用单词表（AI 韩语生成暂不读取英语词表）']],
      defaults:{chatWordSource:'none',dlgWordSource:'none',rdWordSource:'none',rdTopic:'',chatTopicPlaceholder:'例：주말 계획 / 카페에서 주문하기',chatScenePlaceholder:'당신은 카페 점원입니다',dlgTopicPlaceholder:'例：카페에서 주문 / 공항에서 길 묻기',dlgDefaultTopic:'日常韩语对话',rdTopicPlaceholder:'例：주말을 보내는 방법',rdDefaultTopic:'일상생활',dlgPlaceholder:'A: 안녕하세요, 잘 지내세요?\nB: 네, 잘 지내요. 감사합니다.',rdWordsPlaceholder:'逗号或空格分隔'},
      t:{
        navTitle:'AI 韩语',navChat:'韩语对话',navRead:'韩语阅读',crumbLang:'AI 韩语',statusSmall:'可以开始韩语对话与阅读',rdTitle:'韩语阅读',
        brandTitle:'AI 韩语',brandCap:'AI KOREAN',
        chatSub:'和 AI 用韩语对话（每句话都会被评分与修改），也可以自己写剧本或让 AI 生成韩语剧本练习；阅读页可逐句朗读、查词与详细解析。',
        chatEmptyTitle:'开始一段韩语对话',chatEmptyBody:'选好模式和级别，点左侧「新建对话」。<br>每说一句韩语，AI 都会用韩语回复你，并给出评分、修改说法与提示。',
        chatWordHint:'韩语生成目前不使用英语词表，也不会读取英语学习进度；内容按所选级别与当前学习语种生成。',
        scriptInputPlaceholder:'你扮演 {role}，用韩语说你的台词，或自由发挥…（Enter 发送，Shift+Enter 换行）',chatInputPlaceholder:'用韩语说点什么…（Enter 发送，Shift+Enter 换行）',
        listening:'正在听你说韩语…',listenFail:'没听清你的韩语，请靠近麦克风再说一次',topicEmptyToast:'先写一句韩语吧',
        dlgWordHint:'韩语生成目前不使用英语词表；内容按所选级别与话题生成。',
        rdSub:'按你的级别生成韩语短文，按文章段落连续阅读并可切换原文 / 双语 / 译文；点击句子选中并朗读（支持多选连读），下方给出这句话的语法与词语讲解。',
        rdWordHint:'韩语生成目前不使用英语词表；可在上方填写想练的词。',
        rdFallbackTitle:'无标题文章',lookupReading:'罗马字读音',
        legend:['金色 = 目标词','悬停中/韩任一句 = 两边同步高亮','词典查词：韩语词典暂未接入，点击句子「解析」可用 AI 讲解','蓝色 = 选中的句子（可多选连读）','橙色 = 正在解析的句子；绿色 = 正在朗读的句子','点句末「解析」或双击句子 = 朗读 + 详细讲解'],
        lookupMissing:'暂未接入',lookupSource:'韩语词典暂未接入',scriptFallbackTitle:'韩语剧本对话'
      }
    },
    fr:{
      code:'fr', zhName:'法语', textKey:'fr', lookup:'none', script:'latin', speechTag:'fr-FR', voiceEngine:'neural', voiceByRole:null,
      storage:{ui:'ds-ai-fr-ui',article:'ds-ai-fr-article',explain:'ds-ai-fr-explain'},
      wordSources:[['none','不使用单词表（AI 法语生成暂不读取英语词表）']],
      defaults:{chatWordSource:'none',dlgWordSource:'none',rdWordSource:'none',rdTopic:'',chatTopicPlaceholder:'例：Le week-end prochain / Commander au café',chatScenePlaceholder:'Vous êtes serveur dans un café',dlgTopicPlaceholder:'例：Commander au café / Demander son chemin',dlgDefaultTopic:'日常法语对话',rdTopicPlaceholder:'例：Un week-end à la campagne',rdDefaultTopic:'Vie quotidienne',dlgPlaceholder:"A: Bonjour, comment allez-vous ?\nB: Très bien, merci. Et vous ?",rdWordsPlaceholder:'逗号或空格分隔'},
      t:{
        navTitle:'AI 法语',navChat:'法语对话',navRead:'法语阅读',crumbLang:'AI 法语',statusSmall:'可以开始法语对话与阅读',rdTitle:'法语阅读',
        brandTitle:'AI 法语',brandCap:'AI FRENCH',
        chatSub:'和 AI 用法语对话（每句话都会被评分与修改），也可以自己写剧本或让 AI 生成法语剧本练习；阅读页可逐句朗读、查词与详细解析。',
        chatEmptyTitle:'开始一段法语对话',chatEmptyBody:'选好模式和级别，点左侧「新建对话」。<br>每说一句法语，AI 都会用法语回复你，并给出评分、修改说法与提示。',
        chatWordHint:'法语生成目前不使用英语词表，也不会读取英语学习进度；内容按所选级别与当前学习语种生成。',
        scriptInputPlaceholder:'你扮演 {role}，用法语说你的台词，或自由发挥…（Enter 发送，Shift+Enter 换行）',chatInputPlaceholder:'用法语说点什么…（Enter 发送，Shift+Enter 换行）',
        listening:'正在听你说法语…',listenFail:'没听清你的法语，请靠近麦克风再说一次',topicEmptyToast:'先写一句法语吧',
        dlgWordHint:'法语生成目前不使用英语词表；内容按所选级别与话题生成。',
        rdSub:'按你的级别生成法语短文，按文章段落连续阅读并可切换原文 / 双语 / 译文；点击句子选中并朗读（支持多选连读），下方给出这句话的语法与词语讲解。',
        rdWordHint:'法语生成目前不使用英语词表；可在上方填写想练的词。',
        rdFallbackTitle:'无标题文章',lookupReading:'音标',
        legend:['金色 = 目标词','悬停中/法任一句 = 两边同步高亮','词典查词：法语词典暂未接入，点击句子「解析」可用 AI 讲解','蓝色 = 选中的句子（可多选连读）','橙色 = 正在解析的句子；绿色 = 正在朗读的句子','点句末「解析」或双击句子 = 朗读 + 详细讲解'],
        lookupMissing:'暂未接入',lookupSource:'法语词典暂未接入',scriptFallbackTitle:'法语剧本对话'
      }
    },
    de:{
      code:'de', zhName:'德语', textKey:'de', lookup:'none', script:'latin', speechTag:'de-DE', voiceEngine:'neural', voiceByRole:null,
      storage:{ui:'ds-ai-de-ui',article:'ds-ai-de-article',explain:'ds-ai-de-explain'},
      wordSources:[['none','不使用单词表（AI 德语生成暂不读取英语词表）']],
      defaults:{chatWordSource:'none',dlgWordSource:'none',rdWordSource:'none',rdTopic:'',chatTopicPlaceholder:'例：Mein Wochenende / Im Café bestellen',chatScenePlaceholder:'Du bist Kellner/in in einem Café',dlgTopicPlaceholder:'例：Im Café bestellen / Nach dem Weg fragen',dlgDefaultTopic:'日常德语对话',rdTopicPlaceholder:'例：Ein Wochenende in Berlin',rdDefaultTopic:'Alltag',dlgPlaceholder:'A: Hallo, wie geht es dir?\nB: Mir geht es gut, danke. Und dir?',rdWordsPlaceholder:'逗号或空格分隔'},
      t:{
        navTitle:'AI 德语',navChat:'德语对话',navRead:'德语阅读',crumbLang:'AI 德语',statusSmall:'可以开始德语对话与阅读',rdTitle:'德语阅读',
        brandTitle:'AI 德语',brandCap:'AI GERMAN',
        chatSub:'和 AI 用德语对话（每句话都会被评分与修改），也可以自己写剧本或让 AI 生成德语剧本练习；阅读页可逐句朗读、查词与详细解析。',
        chatEmptyTitle:'开始一段德语对话',chatEmptyBody:'选好模式和级别，点左侧「新建对话」。<br>每说一句德语，AI 都会用德语回复你，并给出评分、修改说法与提示。',
        chatWordHint:'德语生成目前不使用英语词表，也不会读取英语学习进度；内容按所选级别与当前学习语种生成。',
        scriptInputPlaceholder:'你扮演 {role}，用德语说你的台词，或自由发挥…（Enter 发送，Shift+Enter 换行）',chatInputPlaceholder:'用德语说点什么…（Enter 发送，Shift+Enter 换行）',
        listening:'正在听你说德语…',listenFail:'没听清你的德语，请靠近麦克风再说一次',topicEmptyToast:'先写一句德语吧',
        dlgWordHint:'德语生成目前不使用英语词表；内容按所选级别与话题生成。',
        rdSub:'按你的级别生成德语短文，按文章段落连续阅读并可切换原文 / 双语 / 译文；点击句子选中并朗读（支持多选连读），下方给出这句话的语法与词语讲解。',
        rdWordHint:'德语生成目前不使用英语词表；可在上方填写想练的词。',
        rdFallbackTitle:'无标题文章',lookupReading:'音标',
        legend:['金色 = 目标词','悬停中/德任一句 = 两边同步高亮','词典查词：德语词典暂未接入，点击句子「解析」可用 AI 讲解','蓝色 = 选中的句子（可多选连读）','橙色 = 正在解析的句子；绿色 = 正在朗读的句子','点句末「解析」或双击句子 = 朗读 + 详细讲解'],
        lookupMissing:'暂未接入',lookupSource:'德语词典暂未接入',scriptFallbackTitle:'德语剧本对话'
      }
    },
    es:{
      code:'es', zhName:'西班牙语', textKey:'es', lookup:'none', script:'latin', speechTag:'es-ES', voiceEngine:'neural', voiceByRole:null,
      storage:{ui:'ds-ai-es-ui',article:'ds-ai-es-article',explain:'ds-ai-es-explain'},
      wordSources:[['none','不使用单词表（AI 西班牙语生成暂不读取英语词表）']],
      defaults:{chatWordSource:'none',dlgWordSource:'none',rdWordSource:'none',rdTopic:'',chatTopicPlaceholder:'例：Mi fin de semana / Pedir en una cafetería',chatScenePlaceholder:'Eres camarero/a en una cafetería',dlgTopicPlaceholder:'例：Pedir en una cafetería / Preguntar cómo llegar',dlgDefaultTopic:'日常西班牙语对话',rdTopicPlaceholder:'例：Un fin de semana en la ciudad',rdDefaultTopic:'La vida cotidiana',dlgPlaceholder:'A: Hola, ¿cómo estás?\nB: Muy bien, gracias. ¿Y tú?',rdWordsPlaceholder:'逗号或空格分隔'},
      t:{
        navTitle:'AI 西班牙语',navChat:'西班牙语对话',navRead:'西班牙语阅读',crumbLang:'AI 西班牙语',statusSmall:'可以开始西班牙语对话与阅读',rdTitle:'西班牙语阅读',
        brandTitle:'AI 西班牙语',brandCap:'AI SPANISH',
        chatSub:'和 AI 用西班牙语对话（每句话都会被评分与修改），也可以自己写剧本或让 AI 生成西班牙语剧本练习；阅读页可逐句朗读、查词与详细解析。',
        chatEmptyTitle:'开始一段西班牙语对话',chatEmptyBody:'选好模式和级别，点左侧「新建对话」。<br>每说一句西班牙语，AI 都会用西班牙语回复你，并给出评分、修改说法与提示。',
        chatWordHint:'西班牙语生成目前不使用英语词表，也不会读取英语学习进度；内容按所选级别与当前学习语种生成。',
        scriptInputPlaceholder:'你扮演 {role}，用西班牙语说你的台词，或自由发挥…（Enter 发送，Shift+Enter 换行）',chatInputPlaceholder:'用西班牙语说点什么…（Enter 发送，Shift+Enter 换行）',
        listening:'正在听你说西班牙语…',listenFail:'没听清你的西班牙语，请靠近麦克风再说一次',topicEmptyToast:'先写一句西班牙语吧',
        dlgWordHint:'西班牙语生成目前不使用英语词表；内容按所选级别与话题生成。',
        rdSub:'按你的级别生成西班牙语短文，按文章段落连续阅读并可切换原文 / 双语 / 译文；点击句子选中并朗读（支持多选连读），下方给出这句话的语法与词语讲解。',
        rdWordHint:'西班牙语生成目前不使用英语词表；可在上方填写想练的词。',
        rdFallbackTitle:'无标题文章',lookupReading:'音标',
        legend:['金色 = 目标词','悬停中/西任一句 = 两边同步高亮','词典查词：西班牙语词典暂未接入，点击句子「解析」可用 AI 讲解','蓝色 = 选中的句子（可多选连读）','橙色 = 正在解析的句子；绿色 = 正在朗读的句子','点句末「解析」或双击句子 = 朗读 + 详细讲解'],
        lookupMissing:'暂未接入',lookupSource:'西班牙语词典暂未接入',scriptFallbackTitle:'西班牙语剧本对话'
      }
    }
  };
  // Each dedicated AI shell owns exactly the language it declares. The current
  // interface is the source of truth for this window: the saved learning profile
  // must never rewrite it or bounce the user to another language. Switching via
  // the global picker saves the profile and then opens that language's own shell.
  var _supported=['en','ja','ko','fr','de','es'];
  var _rawDeclared=String(root.DSAI_PAGE&&root.DSAI_PAGE.lang||'').trim().toLowerCase();
  var _declared=_supported.indexOf(_rawDeclared)>=0?_rawDeclared:'';
  var _code=_declared, _resolved=false, _reason='';
  if(!_declared){
    _reason='当前 AI 页面未声明受支持的语种（en / ja / ko / fr / de / es），不会回退到英语或日语。';
  }else if(packs[_code]){
    _resolved=true;
  }else{
    _reason='当前语种的 AI 配置暂不可用，不会回退到英语或日语。';
  }
  root.DSAI_PAGE=root.DSAI_PAGE||{};
  root.DSAI_PAGE.lang=_code; root.DSAI_PAGE.declaredLang=_declared||_rawDeclared;
  root.DSAI_PAGE.resolved=_resolved;
  root.DSAI_PAGE.profileLanguage=_code;
  root.DSAI_PAGE.redirectTo='';
  if(_resolved && packs[_code]){
    root.DSAIProfile=packs[_code];
    root.DSAIProfile.declaredLang=_code;
    root.DSAIProfile.langMismatch=false;
    root.DSAIProfile.unsupported=false;
  }else{
    root.DSAIProfile={code:_code,textKey:_code||'en',name:_code,unsupported:true,reason:_reason||'暂不支持当前学习语种的 AI 功能。',declaredLang:_declared||_rawDeclared,langMismatch:false,redirectTo:''};
  }
})(window);
