# MassAI 统一异步媒体

该插件通过 MassAI 统一异步媒体协议生成视频与语音：一个插件包提供两个协议 ID，`massai-video`（视频）与 `massai-audio`（语音/TTS），共用同一套创建与轮询接口。

后端从生成的 `massai-media.yingce-plugin` 包加载，不依赖系统内置 `host:` 适配器。

完整接口见 [docs/interface.md](docs/interface.md)。
