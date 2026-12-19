# NOTICE — 日 / 韩分级书库的第三方来源、许可与修改说明

本文件连同同目录 `licenses/` 中的许可证据、`attribution/` 中的署名表一起，适用于本流水线生成的：

- `app/modules/learning/data_ja_books.json`
- `app/modules/learning/data_ko_books.json`
- `app/modules/learning/content_books_ja_ko.py`（集成代码）
- `attribution/tatoeba_ja_attribution.tsv`、`attribution/tatoeba_ja_attribution_summary.json`

**快照日期：2026-12-17。** 本文件是工程署名与许可记录，不是法律意见；许可证以原始链接文本为准。

## 1. 总体许可结论

- 两个数据产物均包含 **CC BY-SA 4.0** 的改编内容（JMdict、yomitan-jlpt-vocab、Krdict）以及 **CC BY 2.0 FR** 的 Tatoeba 例句。
  为满足相同方式共享要求，**两个数据文件及其改编（清洗、筛选、分级、重新编排、增加原创短语/语法/阅读）整体按
  [Creative Commons Attribution-ShareAlike 4.0 International（CC BY-SA 4.0）](https://creativecommons.org/licenses/by-sa/4.0/) 提供**。
  再分发时请保留本 NOTICE、指明修改，并沿用同一许可（或经许可的兼容许可）。
- Tatoeba 例句保留 **CC BY 2.0 FR** 的原许可署名；在 CC BY-SA 4.0 的衍生汇编中同时标注其原作者与来源句链接。
- 项目自写的短语、语法、阅读（`authored/ja_*.py`、`authored/ko_*.py`）由本项目撰写；`legacy/` 中保留原有内置内容，来自项目旧版数据。
- 许可元数据也写入各数据文件顶层的 `licenses` 字段；各来源的机器可读登记见 `../sources.json`。

## 2. 来源逐项说明

### 2.1 JMdict（日语英文释义）

- **署名**：Electronic Dictionary Research and Development Group（EDRDG），JMdict 项目及贡献者。
- **来源**：https://www.edrdg.org/ ；下载文件 https://www.edrdg.org/pub/Nihongo/JMdict_e.gz （快照 10,645,111 B，SHA-256 见 README）。
- **许可**：CC BY-SA 4.0（EDRDG 自 2021 年起以 CC BY-SA 4.0 发布 JMdict）；条款见 https://www.edrdg.org/edrdg/licence.html 与 https://creativecommons.org/licenses/by-sa/4.0/ 。
- **本项目的使用与修改**：仅从 XML 中提取 `k_ele/keb`、`r_ele/reb` 与英文 `gloss`；按 JLPT 词形/读音匹配、清理括号补注并截短、筛选；未使用音频、例句或其他字段；不是 EDRDG 官方产品，也不代表其认可。

### 2.2 yomitan-jlpt-vocab（JLPT 等级标签）

- **署名**：Stephen Kraus（stephenmk）的 `yomitan-jlpt-vocab` 项目；该项目 README 注明 JLPT 数据来源于 Jonathan Waller 的 JLPT Resources（http://www.tanos.co.uk/jlpt/ ），在 Creative Commons BY 条款下提供，并由 stephenmk 增补 JMDict entry ID、将部分罕见拼写替换为更常见写法。
- **来源**：https://github.com/stephenmk/yomitan-jlpt-vocab ；本次快照为 GitHub `main` 分支归档 https://github.com/stephenmk/yomitan-jlpt-vocab/archive/refs/heads/main.zip （333,475 B）。
- **许可**：仓库及归档中的 `LICENSE.txt` 为 CC BY-SA 4.0（GitHub API 识别为 `CC-BY-SA-4.0`）；上游 JLPT Resources 按其 README 为 Creative Commons BY。许可全文见 `licenses/yomitan_LICENSE.txt`，来源与说明见 `licenses/yomitan_README.md`、`licenses/yomitan_repo_api.json`。
- **本项目的使用与修改**：仅读取各等级词条文件中的词形、读音与等级标签（`displayValue`）；同一词形取最低等级，作为日语音序表的等级来源；再映射为本项目的 starter/foundation/practical 阶段。JLPT 官方并不公布词汇表，此等级属于第三方整理资料，仅作学习分级参考。

### 2.3 Japanese-Chinese-thesaurus（日语中文释义）

- **署名**：lxl66566 的 `Japanese-Chinese-thesaurus` 项目（“日语词库整合，中日词典”，12,716 条释义）。
- **来源**：https://github.com/lxl66566/Japanese-Chinese-thesaurus ；本次读取 https://raw.githubusercontent.com/lxl66566/Japanese-Chinese-thesaurus/main/final.json （876,962 B，SHA-256 见 README）。
- **许可**：仓库 LICENSE 为 **The Unlicense**（GitHub API `license.spdx_id = "Unlicense"`，见 `licenses/zh_ja_repo_api.json`、`licenses/zh_ja_license_api.json`）；README（`licenses/zh_ja_README.md`）说明 `final.json` 是该项目的整合词库，`source.7z` 收集自 GitHub 上其他开源项目，**各上游中间产物有各自许可**。因此不能把整个项目简写成“只有 CC BY-SA”或“所有上游内容都已进入公有领域”：Unlicense 仅是该仓库自身 LICENSE 所声明的条款，整合数据仍可能包含受上游条款约束的部分。本项目只读取 `final.json`（不下载 `source.7z`），并按 CC BY-SA 4.0 发布含其改编的整体数据，以与同一产物中其他 ShareAlike 来源保持一致。
- **本项目的使用与修改**：按词形提取中文释义字符串，校验括号内读音与 JLPT 读音一致；去掉读音、声调数字、词性/文体标记与括号、分隔符，丢弃残留波浪号/无语义项；将清洗后的简体中文释义嵌入词条 `zh` 字段。仅使用其释义部分（占输入很小比例）。

### 2.4 Tatoeba（日语例句与中文对译）

- **署名**：Tatoeba 项目及贡献句子的匿名/注册成员（Tatoeba contributors）；未由本项目署名任何未参与句子的个人。同目录 `attribution/tatoeba_ja_attribution.tsv` 为逐词条、逐句署名表（句 ID、永久链接、原句、中文句 ID/链接/文本）。
- **来源**：https://tatoeba.org ；本次下载日语、中文句子与句对导出（CC BY 2.0 FR 公开导出）：
  - https://downloads.tatoeba.org/exports/per_language/jpn/jpn_sentences.tsv.bz2 （249,022 句）
  - https://downloads.tatoeba.org/exports/per_language/cmn/cmn_sentences.tsv.bz2 （89,397 句）
  - https://downloads.tatoeba.org/exports/per_language/jpn/jpn-cmn_links.tsv.bz2 （16,340 对句对）
- **许可**：Creative Commons Attribution 2.0 France（CC BY 2.0 FR），https://creativecommons.org/licenses/by/2.0/fr/ ；Tatoeba 使用条款 https://tatoeba.org/en/terms_of_use 。许可说明见各导出目录页及 Tatoeba 网站。
- **本项目的使用与修改**：从 249,022 个日语句中筛选出 4,413 句作为 5,070 个新日语词条的例句；由 16,340 个句对选出 2,798 个中文对译（2,241 个去重中文句），保留繁体原文，未机器翻译、未改写原句；相同句子文本的多 ID 取最小 ID。已提供逐句链接的署名表；本次未把 detailed 导出中的用户名写入数据/署名表（`author_usernames_included: false`），使用者可按句永久链接访问 Tatoeba 作者信息；如需完整用户名，可运行 `fetch_sources.py --with-attribution` 后重新运行 `attribution.py` 生成带 `jpn_authors`/`cmn_authors` 列的版本。
- 韩语部分**没有使用** Tatoeba（`kor_sentences`、`kor-cmn_links` 仅调研缓存，不在输入清单）。

### 2.5 Krdict 한국어기초사전（韩语词条、释义、例句）

- **署名 / 版权**：© 국립국어원（National Institute of Korean Language，韩国国立国语院），한국어기초사전（Korean Basic Dictionary，Krdict），https://krdict.korean.go.kr/ ；版权与许可政策页 https://krdict.korean.go.kr/kboardPolicy/copyRightTermsInfo 。
- **许可**：Krdict 开放数据按 **CC BY-SA 2.0 대한민국（Korea）** 提供，https://creativecommons.org/licenses/by-sa/2.0/kr/ 。本数据文件整体按 CC BY-SA 4.0（相同许可要素的后续版本）共享。
- **实际取得渠道**：本次未能稳定从官网批量包下载完整压缩包，实际使用 Hugging Face 开源镜像 `hac541309/basic_korean_dict`（https://hf-mirror.com/datasets/hac541309/basic_korean_dict ），文件 `data/train-00000-of-00001-5af3bc601874131d.parquet`（88,466,367 B，SHA-256 `ea7fc8a2fba3d5d4b3f2e561371e72543300c08a2e54f8acd3e27878bbb29e78`），74,936 行，单列 `text`，由该镜像从 Krdict `xls_20230601` 转换为“字段: 值”文本。镜像数据卡片（`licenses/krdict_hf_README.md`）的 YAML 元数据写 `license: cc-by-sa-3.0`，正文同时声明“It follows the original copyright policy (cc-by-sa-2.0)”并链接 Krdict 版权政策页；本项目按上游 Krdict 的政策 CC BY-SA 2.0 记录，并如实保留镜像卡片的差异。
- **不是 KOGL Type 1**：t6 调研阶段曾把 Krdict 与 KOGL Type 1 混写；KOGL Type 1（공공누리 제1유형）是 NIKL《한국어 학습용 어휘 목록》的开放条款，不是 Krdict 的许可，且该 NIKL 表**未被本流水线使用**。详见 `../sources.json` 中的澄清字段与 `../../../docs/多语种词汇来源与许可.md` §11。
- **本项目的使用与修改**：解析单列文本为字段字典；筛选 `구분=단어` 且词性属于 명사/동사/형용사/부사/대명사/수사/감탄사/관형사、带 초급/중급/고급 等级、纯 Hangul 1–8 音节的词形；每个词形按完整度/等级/行号取一条；清理/合并 `중국어 대역어`、`영어 대역어` 并以 Krdict 的初/中/高三级标签映射到本书三阶段；从 `용례` 的 `<문장>` 行取例句；由 `발음` 生成 Revised Romanization；重新分组编排并转为 JSON。未收录 Krdict 的图片、音频、多媒体或完整例句对译（韩语新词 `example_zh` 为空）。

## 3. 未消费的参考来源（仅调研，不在本产物中）

- **NIKL 한국어 학습용 어휘 목록**：KOGL Type 1（공공누리 제1유형，须注明来源）——t6 调研缓存（5,965 行，A/B/C 等级），本流水线未读取，产物不含其内容。
- **FrequencyWords**（OpenSubtitles 词频，MIT）：仅调研缓存（ja/ko），本流水线未读取。
- **Kaikki（Wiktionary 提取）、Tatoeba kor 句子**：仅调研，未下载/未消费。
以上来源的状态见 `../sources.json`，避免把“已登记”误读为“已使用”。

## 4. 使用与再分发提示

1. 保留本 NOTICE 与 `licenses/` 证据文件；在衍生作品中注明本项目所做的清洗、分级与重组修改。
2. 数据文件（含改编）按 CC BY-SA 4.0 分发；若与其他许可作品合并，请逐组件核对兼容性（Tatoeba 的 CC BY 2.0 FR 部分保留署名）。商业使用请自行就各上游最新条款作法律评估。
3. 引用日语例句时请随附 `attribution/tatoeba_ja_attribution.tsv` 中的句链接（或等同署名）；若实际再分发场景要求列作者用户名，请先运行 `fetch_sources.py --with-attribution` 并重跑 `attribution.py` 使用带作者列的 TSV。
4. 不要移除或篡改原始许可文本、商标与署名；不要暗示原作者/EDRDG/Tatoeba/NIKL 对本项目背书。

## Framework edition enrichment

- The framework build reads the same cached open-licensed data: EDRDG `JMdict_e.gz` (CC BY-SA 4.0) supplies part-of-speech labels, kana readings and English gloss senses for 5,141 of 5,142 entries. Other senses shown in the English rows are direct JMdict glosses for the matched spelling/reading, not translations. The one unmatched form (`わかりました`) keeps its `待补` label.
- Japanese-Chinese glosses, romanisations and examples remain the primary licensed catalogue content; no translation or example was invented by this build. Derived conjugation forms follow deterministic JMdict part-of-speech rules and are marked as rule-generated, not manually reviewed. Pitch-accent patterns come from Kanjium accents (CC BY-SA 4.0, https://github.com/mifunetoshiro/kanjium); synonyms come from SudachiDict synonym groups (Apache-2.0, https://github.com/WorksApplications/SudachiDict); short phrases fall back to bilingual Tatoeba sentences (CC BY 2.0 FR, https://tatoeba.org). Fields not covered by these sources stay explicitly marked `待补`.
- The added JLPT N5–N1 core books and the two daily-theme books are re-groupings of the existing 5,142 licensed words (429 / 482 / 1,255 / 1,153 / 1,751 words and 24 / 48 words respectively). They add no new lexical claims.
- All derived content remains CC BY-SA 4.0, with upstream terms recorded in this NOTICE and the original attribution table.
