import { doubaoAudioVoiceOptions, doubaoDefaultAudioVoice } from "@/lib/doubao-audio-voices";
import { isMassAIAudioProtocol } from "@/lib/model-protocols";
import { modelOptionName, resolveModelRequestConfig } from "@/stores/use-config-store";
import type { AiConfig } from "@/stores/use-config-store";

export { doubaoAudioVoiceOptions, doubaoDefaultAudioVoice };

export const openAIAudioVoiceOptions = [
    { value: "alloy", label: "Alloy" },
    { value: "ash", label: "Ash" },
    { value: "ballad", label: "Ballad" },
    { value: "coral", label: "Coral" },
    { value: "echo", label: "Echo" },
    { value: "fable", label: "Fable" },
    { value: "nova", label: "Nova" },
    { value: "onyx", label: "Onyx" },
    { value: "sage", label: "Sage" },
    { value: "shimmer", label: "Shimmer" },
    { value: "verse", label: "Verse" },
    { value: "marin", label: "Marin" },
    { value: "cedar", label: "Cedar" },
];

export const miniMaxAudioVoiceOptions = [
    { value: "male-qn-qingse", label: "青涩青年" },
    { value: "male-qn-jingying", label: "精英青年" },
    { value: "male-qn-badao", label: "霸道青年" },
    { value: "male-qn-daxuesheng", label: "青年大学生" },
    { value: "female-shaonv", label: "少女" },
    { value: "female-yujie", label: "御姐" },
    { value: "female-chengshu", label: "成熟女性" },
    { value: "female-tianmei", label: "甜美女性" },
];

export const qwenAudioVoiceOptions = [
    { value: "longanhuan_v3.1", label: "龙安欢 · 女 · 多语种" },
    { value: "xunanchuan_v3.1", label: "许南川 · 男 · 多语种" },
    { value: "anmingyuan_v3.1", label: "安明远 · 男 · 自然旁白" },
    { value: "yuxiaoyun_v3.1", label: "于小云 · 女 · 亲切自然" },
    { value: "huozhuoshi_v3.1", label: "霍拙石 · 男 · 清亮旁白" },
    { value: "longsanshu_v3.1", label: "龙三叔 · 男 · 沉稳有声书" },
];

export const qwenDefaultAudioVoice = "longanhuan_v3.1";

/**
 * MassAI TTS 音色：按厂商分命名空间，不能混用。
 * - 豆包（doubao-seed-tts-3.0 / doubao-tts-2.0）用 speaker 音色 ID，复用现有豆包音色目录
 *   （来源：火山引擎《音色列表》豆包语音合成模型 1.0，见 doubao-audio-voices.ts）。
 *   待实测：Seed TTS 3.0 宣称 69 个全新音色、2.0 音色集也与 1.0 不完全一致，
 *   拿到 MassAI 侧确切音色清单后应按模型拆目录；在此之前不编造新音色 ID，
 *   用户手填的 speaker 会原样透传。
 * - MiniMax（speech-2.8，语音克隆）用 voice_id，复用现有 MiniMax 系统音色目录；
 *   用户在 MassAI/MiniMax 侧克隆得到的 voice_id 手填后原样透传。
 */
export const massaiDoubaoDefaultAudioVoice = doubaoDefaultAudioVoice;
export const massaiMiniMaxDefaultAudioVoice = "male-qn-qingse";

export type MassAIAudioVoiceNamespace = "doubao" | "minimax";

export function massaiAudioVoiceNamespace(model: string): MassAIAudioVoiceNamespace {
    const name = modelOptionName(model || "").toLowerCase();
    return name.includes("speech-") || name.includes("minimax") || name.includes("hailuo") ? "minimax" : "doubao";
}

export function massaiAudioVoiceOptionsForModel(model: string) {
    return massaiAudioVoiceNamespace(model) === "minimax" ? miniMaxAudioVoiceOptions : doubaoAudioVoiceOptions;
}

export function massaiDefaultAudioVoiceForModel(model: string) {
    return massaiAudioVoiceNamespace(model) === "minimax" ? massaiMiniMaxDefaultAudioVoice : massaiDoubaoDefaultAudioVoice;
}

export const doubaoAudioLanguageOptions = [
    { value: "", label: "自动识别" },
    { value: "zh-cn", label: "中文（普通话）" },
    { value: "en", label: "英语" },
    { value: "ja", label: "日语" },
    { value: "es-mx", label: "西班牙语（墨西哥）" },
    { value: "id", label: "印尼语" },
    { value: "pt-br", label: "葡萄牙语（巴西）" },
    { value: "pt", label: "葡萄牙语" },
    { value: "ko", label: "韩语" },
    { value: "it", label: "意大利语" },
    { value: "de", label: "德语" },
    { value: "fr", label: "法语" },
    { value: "th", label: "泰语" },
    { value: "vi", label: "越南语" },
    { value: "ru", label: "俄语" },
    { value: "fil", label: "菲律宾语" },
    { value: "ms", label: "马来语" },
    { value: "ar", label: "阿拉伯语" },
    { value: "pl", label: "波兰语" },
    { value: "tr", label: "土耳其语" },
    { value: "sv", label: "瑞典语" },
    { value: "nl", label: "荷兰语" },
    { value: "no", label: "挪威语" },
    { value: "uk", label: "乌克兰语" },
    { value: "fi", label: "芬兰语" },
    { value: "da", label: "丹麦语" },
    { value: "cs", label: "捷克语" },
    { value: "hu", label: "匈牙利语" },
    { value: "el", label: "希腊语" },
    { value: "ro", label: "罗马尼亚语" },
    { value: "hi", label: "印地语" },
    { value: "es-es", label: "西班牙语（西班牙）" },
];

export const doubaoAudioDialectOptions = [
    { value: "", label: "自动" },
    { value: "beijing", label: "北京话" },
    { value: "dongbei", label: "东北话" },
    { value: "henan", label: "河南话" },
    { value: "shaanxi", label: "陕西话" },
    { value: "shanghai", label: "上海话" },
    { value: "sichuan", label: "四川话" },
    { value: "tianjin", label: "天津话" },
    { value: "yue", label: "粤语" },
];

export const openAIAudioFormatOptions = [
    { value: "mp3", label: "MP3" },
    { value: "wav", label: "WAV" },
    { value: "opus", label: "Opus" },
    { value: "aac", label: "AAC" },
    { value: "flac", label: "FLAC" },
    { value: "pcm", label: "PCM" },
];

export const doubaoAudioFormatOptions = [
    { value: "mp3", label: "MP3" },
    { value: "wav", label: "WAV" },
    { value: "ogg_opus", label: "OGG Opus" },
    { value: "pcm", label: "PCM" },
];

export const miniMaxAudioFormatOptions = [
    { value: "mp3", label: "MP3" },
    { value: "wav", label: "WAV" },
    { value: "flac", label: "FLAC" },
    { value: "pcm", label: "PCM" },
];

export const qwenAudioFormatOptions = openAIAudioFormatOptions.filter((item) => ["mp3", "wav", "opus"].includes(item.value));

export function isDoubaoAudioConfig(config: AiConfig) {
    return resolveModelRequestConfig(config, config.model || config.audioModel).interfaceType === "doubao-streaming-tts";
}

export function isMiniMaxSpeechConfig(config: AiConfig) {
    return resolveModelRequestConfig(config, config.model || config.audioModel).interfaceType === "minimax-speech";
}

export function isEvoLinkSeedAudioConfig(config: AiConfig) {
    return resolveModelRequestConfig(config, config.model || config.audioModel).interfaceType === "evolink-seed-audio";
}

export function isEvoLinkQwenAudioConfig(config: AiConfig) {
    return resolveModelRequestConfig(config, config.model || config.audioModel).interfaceType === "evolink-qwen-audio-tts";
}

export function isMassAIAudioConfig(config: AiConfig) {
    return isMassAIAudioProtocol(resolveModelRequestConfig(config, config.model || config.audioModel).interfaceType);
}

function massaiAudioModelForConfig(config: AiConfig) {
    return resolveModelRequestConfig(config, config.model || config.audioModel).model;
}

export function audioVoiceOptionsForConfig(config: AiConfig) {
    return isEvoLinkSeedAudioConfig(config)
        ? []
        : isMassAIAudioConfig(config)
          ? massaiAudioVoiceOptionsForModel(massaiAudioModelForConfig(config))
          : isEvoLinkQwenAudioConfig(config)
            ? qwenAudioVoiceOptions
            : isDoubaoAudioConfig(config)
              ? doubaoAudioVoiceOptions
              : isMiniMaxSpeechConfig(config)
                ? miniMaxAudioVoiceOptions
                : openAIAudioVoiceOptions;
}

export function audioFormatOptionsForConfig(config: AiConfig) {
    if (isMassAIAudioConfig(config)) return massaiAudioVoiceNamespace(massaiAudioModelForConfig(config)) === "minimax" ? miniMaxAudioFormatOptions : doubaoAudioFormatOptions;
    return isEvoLinkQwenAudioConfig(config) ? qwenAudioFormatOptions : isDoubaoAudioConfig(config) || isEvoLinkSeedAudioConfig(config) ? doubaoAudioFormatOptions : isMiniMaxSpeechConfig(config) ? miniMaxAudioFormatOptions : openAIAudioFormatOptions;
}

export function normalizeAudioVoiceForConfig(config: AiConfig, value: string) {
    if (isEvoLinkSeedAudioConfig(config)) return "";
    const options = audioVoiceOptionsForConfig(config);
    const normalized = String(value || "").trim();
    if (isMassAIAudioConfig(config)) {
        const model = massaiAudioModelForConfig(config);
        const fallback = massaiDefaultAudioVoiceForModel(model);
        if (!normalized || normalized === "alloy") return fallback;
        // 跨命名空间的已知音色（OpenAI / 另一厂商目录）不能发给当前模型，回落默认；
        // 目录外的手填值视为克隆 voice_id / 自定义 speaker，原样透传。
        const foreignOptions = massaiAudioVoiceNamespace(model) === "minimax" ? doubaoAudioVoiceOptions : miniMaxAudioVoiceOptions;
        if (openAIAudioVoiceOptions.some((item) => item.value === normalized) || qwenAudioVoiceOptions.some((item) => item.value === normalized) || foreignOptions.some((item) => item.value === normalized)) return fallback;
        return normalized;
    }
    if (isDoubaoAudioConfig(config)) {
        if (!normalized || normalized === "alloy") return "";
        return normalized;
    }
    if (isMiniMaxSpeechConfig(config)) return normalized && normalized !== "alloy" ? normalized : "male-qn-qingse";
    if (isEvoLinkQwenAudioConfig(config)) {
        if (!normalized || openAIAudioVoiceOptions.some((item) => item.value === normalized) || miniMaxAudioVoiceOptions.some((item) => item.value === normalized) || doubaoAudioVoiceOptions.some((item) => item.value === normalized))
            return qwenDefaultAudioVoice;
        return normalized;
    }
    if (options.some((item) => item.value === normalized)) return normalized;
    return normalized || "alloy";
}

export function normalizeAudioFormatForConfig(config: AiConfig, value: string) {
    const options = audioFormatOptionsForConfig(config);
    return options.some((item) => item.value === value) ? value : "mp3";
}

export function audioVoiceLabelForConfig(config: AiConfig, value: string) {
    if (isEvoLinkSeedAudioConfig(config)) return "参考音频 / 提示词";
    const normalized = normalizeAudioVoiceForConfig(config, value);
    const options = audioVoiceOptionsForConfig(config);
    return options.find((item) => item.value === normalized)?.label || normalized;
}

export function canvasAudioSource(config: AiConfig, referenceLabels: string[]) {
    const mode = config.audioMode === "tts" || config.audioMode === "unified_edit" ? config.audioMode : referenceLabels.length ? "unified_edit" : "tts";
    if (mode === "unified_edit" && referenceLabels.length) {
        return { mode, label: referenceLabels.length === 1 ? `参考音色：${referenceLabels[0]}` : `参考音色：${referenceLabels.length} 段` };
    }
    const voice = audioVoiceLabelForConfig(config, config.audioVoice);
    return { mode, label: voice ? `音色：${voice}` : mode === "tts" ? "文本朗读" : "配音待选音色" };
}

export function audioFormatLabelForConfig(config: AiConfig, value: string) {
    const normalized = normalizeAudioFormatForConfig(config, value);
    const options = audioFormatOptionsForConfig(config);
    return options.find((item) => item.value === normalized)?.label || normalized;
}

export function normalizeAudioVoiceValue(value: string) {
    const normalized = String(value || "").trim();
    return normalized || "alloy";
}

export function normalizeAudioFormatValue(value: string) {
    return openAIAudioFormatOptions.some((item) => item.value === value) ? value : "mp3";
}

export function normalizeAudioSpeedValue(value: string) {
    if (!String(value ?? "").trim()) return "1";
    const speed = Number(value);
    if (!Number.isFinite(speed)) return "1";
    return String(Math.max(0.25, Math.min(4, Number(speed.toFixed(2)))));
}

export function audioVoiceLabel(value: string) {
    const voice = normalizeAudioVoiceValue(value);
    return openAIAudioVoiceOptions.find((item) => item.value === voice)?.label || voice;
}

export function audioFormatLabel(value: string) {
    const format = normalizeAudioFormatValue(value);
    return openAIAudioFormatOptions.find((item) => item.value === format)?.label || format;
}

export function audioSpeedLabel(value: string) {
    return `${normalizeAudioSpeedValue(value)}x`;
}

export function audioMimeType(format: string) {
    if (format === "wav") return "audio/wav";
    if (format === "opus") return "audio/opus";
    if (format === "aac") return "audio/aac";
    if (format === "flac") return "audio/flac";
    if (format === "pcm") return "audio/pcm";
    return "audio/mpeg";
}
