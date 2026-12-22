# R5 全语种修复记录：滚动乱跳与自动读音（2026-12-21）

## 原因

- **滚动跳顶**：词页、语法页在答对/答错/标记已学/下一题时重绘 `#content`；旧的重绘逻辑只恢复外层，或直接 `scrollTop = 0`，没有区分“同一题原地刷新”与“真正切换到新题/新文章”。侧栏目录（`.pside`、`#dirList`、`.gtopics__list`、`.gside__topics`、`.rside__list`）的滚动位置也在整块 DOM 替换后回到 0。
- **进入页面没有声音**：拼写练习原先只在手动点击“听发音”时调用 `DSVoice.speak`；进入练习或自动切到下一题不会开口。英语音标页的 `playPhoneme` 只绑定在按钮点击上，进入 `/ɪ/` 或切到 `/dz/` 时不会自动播放 `ipa-*.mp3`。
- **打完字才听到单词**：若把朗读绑在输入完成/判定之后，用户会先拼完再听，失去“先听音写词”的效果；进入题目应只读一次词面，输入、揭晓答案和纠错都不应重播新词。

## 修复范围（共享层，全语种生效）

| 共享文件/页面 | 修复 |
| --- | --- |
| `web/framework/pages/word-page.js` | 当前共享版本已有 `autoVoiceSpec/syncAutoVoice` 与 `steady` 重绘保位：拼写练习、今日学习、复习、自由练习进入或切到新词时自动读一次新词（朗读工具条隐藏答案文本）；输入过程中不重读，Tab 揭晓答案不读新词，作答后仅错词作纠错重读。`steady` 重绘保存并恢复侧栏 `.pside/.study-side` 与上方词卡栏滚动位置。六语种共用。 |
| `web/grammar-module.html`（英语语法/音标） | 新增 `autoPhoneticKey/playPhoneme(auto)/syncAutoPhonetic`：进入音标自动播放该音标音频；切换音标自动播放新音标；点“标记学会”或纯重绘不重复播放、不因朗读自动切换题目；目录 `#dirList` 滚动位置按状态恢复。 |
| `web/framework/pages/grammar-page.js`（非英语语法） | 新增 `scrollMemo`、`scrollIdentities/captureRenderedScroll/restoreRenderedScroll`：按“视图+教材+知识点/题目身份”记忆 `#content`、`.gtopics__list`、`.gside__topics` 的滚动位置；同一题揭晓反馈保位；换知识点、下一题、换书/summary 正文从顶部开始，目录列表保留。 |
| `web/framework/pages/reading-page.js` | 已有共享修复：同篇内切换原文/双语/翻译保留正文与侧栏列表滚动；打开/切换文章时正文与侧栏归零。本轮仅回归验证，未发现需要补改。 |

## 真实浏览器验证

- 浏览器：系统 Microsoft Edge `159.0.4402.55`（Playwright 自动化）；浅色主题。
- 独立临时数据目录启动 `uvicorn main:app`（端口 8746 / 8747），未触碰真实 `data/`。
- **桌面 1440×920**：`.lang-dev/ko/r5-qa.mjs` → `ALL PASS (86 checkpoints), shots=27`，日志 `r5-qa.log`、报告 `r5-qa-report.json`。
  - 六语种 `en/ko/ja/de/fr/es` 拼写自由练习：进入自动读第一个词一次；侧栏滚到 592 底部后跳到第 38/39 行仍 592；输入首字符不重读、不报错；Tab 揭晓静音保位；Enter 下一题侧栏仍 592、新词自动读一次且 `hideText=true`；各语种无控制台/页面错误。
  - 英语音标：`/ɪ/` 自动播放 `ipa-i-short.mp3` 并 `ended`（0.167s）；目录滚底 1068 点 `/dz/` 后仍 1068、正文回顶、自动播 `ipa-dz.mp3` 并 `ended`；点“标记学会”不重播、不跳顶。
  - 英语语法：目录 147 保位，换知识点正文 0；标记已学正文 80/目录 147 保位；作答正文 105/目录 147 保位；下一题目录 147、新题正文 0。
  - 韩语语法：两侧目录 73/126 在换课、标记已学（正文 100）、答题保位；12 题自由练习第 1 题答完侧栏 73 保位，下一题自动切到第 2 题且正文 0、侧栏 73 保位。
  - 共享阅读（韩语）：同篇切换译文正文 120/侧栏 50 保位；切换文章正文 606/侧栏 50 → 新文章 0/0。
- **手机 390×844**：`.lang-dev/ko/r5-mobile.mjs` → `MOBILE ALL PASS (9 checkpoints), shots=3`，日志 `r5-mobile.log`、报告 `r5-mobile-report.json`。
  - 英语拼写：进入读 `the` 一次（隐藏答案），输入不重读；页面 `scrollWidth=390`。
  - 英语音标：进入自动播 `ipa-i-short.mp3` 并 `ended`，页面无横向溢出。
  - 韩语共享语法：正常渲染且有标记按钮，页面无横向溢出。
- 截图：`.lang-dev/ko/shots/r5-*.png`（共 30 张）。关键：`r5-en-word-spell-entry.png`、`r5-ko-word-spell-next.png`、`r5-en-phonetic-autoplay.png`、`r5-en-phonetic-next-kept.png`、`r5-ko-grammar-next-question-kept.png`、`r5-ko-reading-next-article.png`、`r5-mobile-en-word-spell.png`。

## 未验证与残余风险

- 自动读音使用共享本地语音运行时与 `--autoplay-policy=no-user-gesture-required` 的无头自动化环境；已验证真实音频元素 `play-call → play-ok → ended`，但未做人工听音，也未在打包后的 Windows EXE 中复测。
- 手机 390 截图可见共享壳层底栏模块变多后“学习日历”等标签在窄屏受挤压，以及全局设置/朗读浮条与内容局部重叠；这是共享壳层窄屏布局问题，非本次滚动保位/自动朗读逻辑引入，本轮未修改。
- 未跑全量回归与打包；未回归实时 AI。
