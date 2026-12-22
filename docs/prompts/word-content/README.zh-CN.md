# 六语种单词内容生产总则（内容制作者版）

本说明和同目录的 `en.md`、`ja.md`、`ko.md`、`fr.md`、`de.md`、`es.md` 是交付给外部内容制作者的提示语。每个语种文件都是**一份完整、可单独复制的提示语**：复制对应语种全文发给制作者即可，不需要同时粘贴本说明。本说明用于项目内沟通、验收口径和命令行校验。

## 1. 交付目标

为 DeepSpace 六语种学习应用生产可直接导入的单词内容，语言代码为 `en`（英语）、`ja`（日语）、`ko`（韩语）、`fr`（法语）、`de`（德语）、`es`（西班牙语）。每条词条必须同时具备：

- 目标语词头、主词性与词性代码、难度级别、目标词书和词书内顺序号；
- 简短中文核心释义，以及 1–6 条按常用度排序的中文义项（`means`）；
- 项目规定的音标或读音字段（各语种不同，见第 3 节）；
- 1–2 个真实自然的目标语例句及其中文译文；
- 1–6 个真实自然的短语/搭配及其中文释义，短语必须实际包含该词头；
- 0–6 组近义词辨析（每组含词性标签、中文辨析、斜线分隔的目标语近义词）；没有合适近义词时写空数组 `[]`。

**真实内容要求**：只生产词典、教材或可靠语料中真实存在的词条、搭配和例句。不得编造拼写、音标、假名、罗马字、例句或释义；不得把中文词或英语解释塞进目标语字段；不得用机器翻译腔、占位符、重复句凑数。校验脚本只能检查形式与可解释的规则，不能代替人工核对语义与真实性，制作者仍须逐条自校。

## 2. 最终交付格式

本项目要求的交付单元是 **UTF-8 编码的 JSONL 文件**（首选，`.jsonl`）：每行一个完整 JSON 对象，行内不能换行；也接受根为 JSON 数组的 `.json` 文件。推荐无 BOM；脚本兼容 UTF-8 BOM。禁止 GBK/UTF-16、Markdown 代码围栏、注释、单引号、尾逗号、`NaN`、重复键、同一对象重复字段，以及数字/布尔值冒充字符串。

### 2.1 字段契约（顶层扁平对象，无嵌套包装）

| 字段 | 类型/长度 | 必填 | 规则 |
| --- | --- | --- | --- |
| `lang` | 字符串 | 是 | 仅 `en/ja/ko/fr/de/es` 小写代码，必须与文件实际语种和目标词书一致 |
| `word` | 字符串，≤80 | 是 | 目标语词头（单词、词组、常见缩写或专名，见 §2.2）；不能有首尾空白、换行、制表符；同语种规范化后必须唯一 |
| `accepted_variants` | 字符串数组，1–8 项 | 否 | 可省略；词条的等价写法（如 `colour` 对应 `color`），每项 ≤80 字符，须符合该语种词头字形；不能与词头相同或彼此重复；匹配例句/短语/近义词时视同词头出现 |
| `pos` | 字符串，≤20 | 是 | 主词性代码，仅用各语种允许的代码（见各语种提示语） |
| `level` | 字符串，≤20 | 是 | 仅用各语种级别值（见第 3 节） |
| `book_id` | 字符串，≤40 | 是 | 目标词书 ID，小写字母开头，仅小写字母/数字/连字符；必须是项目已有或负责人分配的 ID |
| `seq` | 整数 | 是 | 1–1000000 的正整数，不能用字符串、浮点数或布尔值；同一词书内唯一并按最终教学顺序从 1 连续 |
| `translation` | 字符串，≤240 | 是 | 简明中文核心释义，必须有汉字；不是目标语释义 |
| `means` | 数组，1–6 项 | 是 | 每项是 `[词性中文标签, 中文释义]` 两元素数组；首项标签必须与 `pos` 一致；中文释义 ≤200 字符，同词条内不得重复（忽略标点/大小写） |
| `examples` | 数组，1–2 项 | 是 | 每项是 `[目标语例句, 中文译文]`；各自 ≤300 字符；目标语须使用词头，译句须为自然中文；同词条内例句不得重复 |
| `phrases` | 数组，1–6 项 | 是 | 每项是 `[目标语短语/搭配, 中文释义]`；各自 ≤160 字符；短语必须包含词头（或其 `accepted_variants`，按规则允许的屈折），不得只重复词头；不得重复 |
| `synonyms` | 数组，0–6 项 | 是 | 无近义词必须写 `[]`。每项是 `[词性中文标签, 中文辨析, "近义词1 / 近义词2"]` 三元素数组；辨析 ≤120 字符且为中文；第三项 ≤160 字符，用半角 ` / ` 分隔 1–6 个目标语近义词（建议 2–4 个）；不能含空项、不能是词头自身、同一词条内每个近义词只能出现一次、整组不能重复 |
| 读音字段 | 字符串，≤120 | 按语种 | 仅见第 3 节；不可写空串，不需要的可选字段应省略而不是写 null/空串 |

除各语种读音字段和可选 `accepted_variants` 外，任何未列出的字段（例如 `phonetic`、`antonyms`、`audio`、`note`、`id`、`unit`、`word_id`、拼错的 `synonym`）都会被当作未知字段拒绝。**当前 schema 不支持反义词字段**；近义词放在 `synonyms`，不要自创 `antonyms` 键，也不要把反义词塞进近义词串。

### 2.2 文本规范

- 所有字符串先做 Unicode NFC 规范化，去除首尾空白，不含换行、制表符或不可见控制字符。
- **词头通用口径**：拉丁字母语种（`en/de/fr/es`）的 `word` 可以是单词、2–4 个词的词组（词间只用一个空格）、词内连字符/撇号复合词、常见带点缩写（如 `a.m.`、`z.B.`）或首字母大写/全大写专名；不允许数字、标点开头、斜杠、括号等符号。`en` 仅允许 ASCII。德语名词按正字法大写、其他词按规范小写，并保留 `ä/ö/ü/ß`；法语/西语保留重音符号；日、韩仍按下表原词形口径。只收词典、教材或可靠语料中真实、常用的词条，不用词组/缩写名义收完整句子或生造搭配。
- 中文释义、译文、短语释义、近义词辨析必须使用简体中文并含汉字；不能是纯目标语/拼音/符号，不能混入假名、谚文、西里尔字母。中文里只允许 2–6 位全大写拉丁缩写（如 `CBD`、`IELTS`），小写外文词会被拒绝。
- 目标语例句和短语中不得夹入中文、其他语种文字或拉丁转写（例如日语例句不能出现罗马字，韩语例句不能出现拉丁字母/汉字；拉丁语种不能混入假名、谚文、汉字、西里尔字母）。各语种标点与字符见其提示语。
- 例句和短语优先使用词头的原形或 `accepted_variants` 中的等价写法（如 `colour` 与 `color`），确保词头逐字出现。匹配允许有限屈折：英语常见 `-s/-es/-ed/-ing` 等；德语词尾变化及部分前缀屈折；法语/西班牙语动词变位和名词复数使用规则前缀/词干；日语只检查词头原文是否为子串；韩语检查原词，或以 `다` 结尾的谓词可用去掉 `다` 的词干匹配。**不符合规则的自然屈折可能被误报，最稳妥的做法是让例句直接包含词典形词头或已登记的等价写法；日语/韩语的活用形若改变词干，请调整例句使其包含词头本身。**
- 例句必须是真实、完整、自然、符合语法的句子，突出词头典型用法；两条例句应语境不同，不能只换标点。中文译文准确通顺，不保留外文原句或“机翻：”等字样。
- 短语不是任意造句：写词典化、高频、可直接记忆的固定搭配或短语，且每条都实际包含词头。仅写词头本身、只加标点、同义反复或重复搭配都会失败。

### 2.3 批量、唯一性、ID 与排序

- **文件与批次**：每个交付文件应是一个有明确语义的批次，建议命名为 `{lang}_{book_id}_{批次说明}.jsonl`。一个文件建议放一本词书的完整批次；词书很大时可按项目负责人指定的批次切分，但同一词书的全部批次必须一起交给校验，`seq` 仍按整本连续编号，不提供续号/偏移参数。空文件或空数组不合格。
- **词条唯一性**：同一语种内，`word` 在本次提交的全部文件中规范化后必须唯一（拉丁语种忽略大小写，日语/韩语按 NFC 原文）。同一个词不能因属于不同词书而重复提交；不得用大小写、多余空格、标点制造重复词条。
- **唯一 ID**：没有单独的记录 ID，业务主键就是 `(lang, word)`；词书引用由 `book_id` 表示。提交前按词书词表逐词核对，不增词、不漏词、不擅自改词头。
- **排序约定**：`seq` 是词书内最终展示/教学顺序，从 1 开始逐条加 1，直到该词书本次提交的总条数 N，不能重复、跳号、从 0 开始或按字母序重排（除非负责人明确要求字母序）。多本词书各自从 1 开始。每本词书的完整交付应有确定的 N；漏词造成的空号会被判为不连续。
- **格式示例**：推荐一条记录占一行，字段顺序稳定（`lang, word, pos, level, book_id, seq,` 读音字段, `translation, means, examples, phrases, synonyms`），数组内用双引号字符串。

## 3. 六语种字段差异总表

| 语种 | 读音字段（额外于公共字段） | `pos` 允许代码 | `level` 允许值 | 项目已有/课程目录中的目标词书 ID（最终以负责人分配为准） |
| --- | --- | --- | --- | --- |
| `en` 英语 | **必填** `phonetic_uk`, `phonetic_us`：英/美式 IPA，均须 `/.../` 包裹 | `noun, verb, adj, adv, num, art, prep, conj, pron, interj, aux, phrase, abbr` | `A1, A2, B1, B2, C1, C2` | `primary, cet4, cet6, kaoyan, ielts, toefl, gre, zhongkao, gaokao, nce1, nce2` |
| `ja` 日语 | **必填** `roman`（Hepburn 罗马字，小写 ASCII，可词间单空格）、`kana`（纯假名读音） | `noun, verb, adj, adv, exp, interj, pron, num, conj, aux, particle, prefix, suffix, counter, copula` | `入门, N5, N4, N3, N2, N1` | `ja-starter, ja-foundation, ja-practical, ja-all, ja-n5-core, ja-n4-core, ja-n3-core, ja-n2-core, ja-n1-core` |
| `ko` 韩语 | **必填** `roman`（韩语罗马字拼写，小写 ASCII）；**可选** `pron`（仅标准发音与拼写不同时填标准发音谚文） | `noun, verb, adj, adv, pron, num, interj, det` | `入门, 初级, 中级, 高级` | `ko-starter, ko-foundation, ko-practical, ko-all`（其他专项书 ID 须项目确认） |
| `fr` 法语 | **必填** `ipa`：法语 IPA，须 `/.../` 包裹 | `noun, verb, adj, adv, exp, pron, num, conj, prep, interj, intj, det, aux, article, phrase, name, participle, abbr` | `入门, 基础, 进阶, 综合` | `fr-starter, fr-foundation, fr-practical, fr-all` |
| `de` 德语 | **必填** `ipa`：德语 IPA，须 `/.../` 包裹 | `noun, verb, adj, adv, prep, conj, pron, num, part, interj, phrase, abbr` | `入门, 基础, 进阶` | `de-a1, de-alltag, de-b1, de-g1, de-g2, de-g3, de-g4, de-g5` |
| `es` 西班牙语 | **必填** `ipa`：西班牙地区标准 IPA，须 `/.../` 包裹 | `noun, verb, adj, adv, pron, num, interj, conj, prep, art, phrase, other, abbr` | `入门, 基础, 进阶, 拓展一, 拓展二` | `es-starter, es-foundation, es-practical, es-all`（其他专项书 ID 须项目确认） |

读音规则要点：

- `phonetic_uk/phonetic_us/ipa`：完整的正斜线包裹字符串，斜线内不能为空、不能含空白；写实际 IPA 音素、重音符号等，不写方括号 `[ ]`、中文、数字、注释或“英/美”说明；必须含元音音素，不能只抄拼写。`en` 的英式和美式如确实相同可写相同音标，但有差异须分别按各自标准标注。
- 日语 `roman` 只允许小写 `a-z` 和词内单空格，不写大写、声调数字、长音符、撇号、连字符或标点；`kana` 只允许平假名/片假名和长音符 `ー`，不写汉字、罗马字、空格或标点。例：`ありがとう` → `roman: "arigatou"`, `kana: "ありがとう"`。
- 韩语 `roman` 只允许小写 `a-z`，词内可用单空格或连字符，不写大写、声调、谚文、标点；`pron` 只允许标准韩语发音的谚文，且不能与 `word` 拼写完全相同；拼写与读音一致时必须省略 `pron`，不能写空串。例：`좋다` → `roman: "jota"`, `pron: "조타"`（确实发生音变才写 `pron`）；`감사합니다` → `roman: "gamsahamnida"`，省略 `pron`。

各语种 `means`/`synonyms` 允许的中文词性标签必须与 `pos` 代码对应；例如 `en` 的 `pos: "noun"` 对应首条标签 `名词`，`pos: "verb"` 对应 `动词`，`interj` 对应 `感叹词`。法语 `interj` 与 `intj` 都显示为 `感叹词`；英语除中文标签外兼容旧词库缩写 `n./v./adj.` 等，但推荐统一用中文标签。完整标签表在六份语种提示语内。

## 4. 语种自动检测与提交前自检

校验器不会只相信 `lang` 声明。它从每条记录的目标语证据（`word`、`kana`、`examples` 的目标语句子、`phrases` 的目标语短语、`synonyms` 的第三项）自动识别语种：

- 出现假名判为 `ja`，出现谚文判为 `ko`，二者或与其他文字混用会报错；纯汉字（没有假名）无法证明是日语，会报 `lang_undetectable` 或声明冲突；所以日语词条的例句/短语必须有自然假名，不能只写汉字句。
- 拉丁语种（`en/fr/de/es`）依据高频功能词、问候/常用词及特征字母（如 `ñ/¿/¡`、`ß/ä/ö`、法语变音符）打分判别。过于短或中性的内容可能证据不足；写完整自然句，保留正确的词头拼写和变音符号。整句明显是另一语种会被拒绝，近义词串里混入其他语种高频词也会被拒绝。
- `lang` 声明必须与自动检测相容；同时要与命令行的 `--lang` 一致。不要把英语内容改个 `lang: "fr"` 提交。

## 5. 与项目数据结构的关系（只读核对）

本项目迁移 `migrations/001_init.sql`、`002_word_module.sql`、`003_word_module_tidy.sql`、`004_word_module_business.sql` 中最终有效的单词相关表为：

- `words`：`word`（唯一）、`translation`、`pos`、`level` 等基础字段；`word_extras`：`phonetic_uk`、`phonetic_us`、`means_json`、`sentences_json`、`phrases_json`、`synos_json` 等扩展字段。
- `wordbooks`：`id`、`name`、`category`、`description`、`length`、`language`、`translate_language`、`sort`。
- `wordbook_entries`：`book_id`、`word_id`、`seq`；`(book_id, word_id)` 主键，`(book_id, seq)` 唯一（迁移 003 把原索引升级为唯一索引）。

**本提示语的 JSONL 就是交给校验脚本、供后续导入程序转换的内容交付格式，不是直接写 SQLite。** 结构对应关系：公共字段 `word/translation/pos/level` 对应 `words` 的基础列；`lang` 决定目标语及词书 `wordbooks.language` 的归属；`book_id` 对应 `wordbooks.id`/`wordbook_entries.book_id`；`seq` 对应 `wordbook_entries.seq`；`phonetic_uk/phonetic_us` 对应 `word_extras` 的音标列；`means/examples/phrases/synonyms` 分别序列化进 `means_json/sentences_json/phrases_json/synos_json`，形状与本契约一致；日语 `roman/kana`、韩语 `roman/pron`、法/德/西语 `ipa` 是各语种读音扩展，最终由项目语种内容导入/适配层消费（具体导入映射以实际导入程序为准）。制作者只按本契约交 JSONL，不需要也不允许自行改数据库。

## 6. 校验命令与验收

在项目根目录运行（Windows PowerShell / cmd / Git Bash 均可；以下为可复制的单行示例，把路径换成实际交付路径）：

```bash
.venv/Scripts/python.exe scripts/content_pipeline/validate_word_content.py --lang en path/to/en_primary_batch.jsonl
```

```bash
.venv/Scripts/python.exe scripts/content_pipeline/validate_word_content.py --lang all path/to/delivery_directory
```

```bash
.venv/Scripts/python.exe scripts/content_pipeline/validate_word_content.py --lang ja path/to/part1.jsonl path/to/part2.json path/to/more_directory
```

- 位置参数：一个或多个 `.jsonl`/`.json` 文件或目录；目录会递归收集其中的 `.jsonl`/`.json` 并按路径排序。至少给出一个输入。
- `--lang en|ja|ko|fr|de|es|all`：期望语种，默认 `all`。指定单语种时每条声明的 `lang` 必须一致；任何情况下都会将自动检测与该语种的规范比对。`all` 表示允许多语种，但仍逐条校验声明与内容是否一致。
- 退出码：`0` 全部通过；`1` 存在内容/格式/重复/排序等校验错误；`2` 没有可校验的输入文件或命令行用法错误。
- 输出：每个问题一行，格式为 `文件:行号: word=词头: field=字段: 问题描述。修复：可操作建议 [错误代码]`；`.json` 数组没有行号时用 `文件: 条目[0基下标]`。最后输出按语种统计（条目/通过/失败/错误数）、失败词条列表和问题总数。存在任何错误时退出码为 `1`，必须修复后重跑至 `0`。
- 脚本只读文件，不连接数据库、不写入、不运行导入，仅依赖 Python 标准库。它会检查未知/缺失字段、类型、空值、长度、NFC/空白/控制字符、词头正字法、词性/级别/读音格式、中文有效性、目标语字符与语种检测、例句/短语是否含词头、释义/例句/短语/近义词重复、跨文件词条唯一、同词书 `seq` 唯一与连续等。它无法可靠判断释义是否语义正确、例句是否最自然、音标是否逐音准确；这些仍需人工抽检和作者责任。

## 7. 合法示例（英语；其余五语种见各自提示语末尾）

下面是一行完整合法的英语 JSONL 示例（`primary` 是项目现有英语词书 ID）：

```jsonl
{"lang":"en","word":"hello","pos":"interj","level":"A1","book_id":"primary","seq":1,"phonetic_uk":"/həˈləʊ/","phonetic_us":"/həˈloʊ/","translation":"你好；喂","means":[["感叹词","你好；喂"],["名词","问候；打招呼"]],"examples":[["Hello, how are you today?","你好，你今天怎么样？"],["She said hello to her new teacher.","她向新老师打了招呼。"]],"phrases":[["say hello to","向……问好"],["hello there","你好呀"]],"synonyms":[["感叹词","用于熟人见面时打招呼","hi / hiya"]]}
```

六份可直接发送的完整语种提示语：

- `en.md`：英语单词内容生产提示语
- `ja.md`：日语单词内容生产提示语
- `ko.md`：韩语单词内容生产提示语
- `fr.md`：法语单词内容生产提示语
- `de.md`：德语单词内容生产提示语
- `es.md`：西班牙语单词内容生产提示语
