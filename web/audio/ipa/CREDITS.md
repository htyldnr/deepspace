# 音标示范音频

`web/audio/ipa/<slug>.mp3` 共 48 个英式音标（DJ 48，对应 `scripts/grammar_seed/ipa-uk.json` 的 slug），取自开源项目 [sxbdd/english-phonetics](https://github.com/sxbdd/english-phonetics) 的 `public/audio/uk/`。

原项目说明：音频由 Piper 神经 TTS（模型 `en_GB-alan-medium`）合成，每个文件只输入一个音素，不是真人录音；其 `public/audio/CREDITS.md` 提示该模型受 Lessac 训练数据约束，仅适合个人学习使用，公开再分发前应更换为可再分发许可的模型或录音。若缺少本目录音频，界面会回退到本机朗读。
