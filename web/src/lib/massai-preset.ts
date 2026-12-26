import { MASSAI_STATIC_CATALOG, type MassaiCatalogModel, type MassaiCatalogType } from "@/lib/massai-catalog";
import { defaultModelCapabilityConfig, type ModelCapabilityConfig } from "@/lib/model-capabilities";
import { MASSAI_AUDIO_PROTOCOL, MASSAI_VIDEO_PROTOCOL } from "@/lib/model-protocols";
import type { ModelCapability, ModelChannel } from "@/stores/use-config-store";

/**
 * MassAI 聚合站接入预设：用户自部署、填自己的密钥。
 * 注册/充值站点与 API 调用基址是两个不同地址，分别预置，用户只填密钥。
 * 这里不写死任何真实密钥；演示密钥（如有）只存在于后端配置。
 */
export const MASSAI_CHANNEL_ID = "massai";
export const MASSAI_CHANNEL_NAME = "MassAI";
export const MASSAI_SITE_URL = "https://abc.massai.cc/api/";
export const MASSAI_PRICING_URL = "https://abc.massai.cc/api/pricing";
export const MASSAI_API_BASE_URL = "https://api.vv666.ai";
export const MASSAI_SEED_VERSION = 1;

/**
 * 协议 ID：文本走宿主内置 chat-completion（OpenAI 兼容 /v1/chat/completions），
 * 图片走 openai-image（/v1/images/*）；视频与 TTS 走统一异步媒体协议，
 * 因协议定义只有一个 capability，拆为 massai-video / massai-audio 两个 ID
 * （同一插件包 massai-media 提供，定义见 model-protocols.ts）。
 */
export const MASSAI_TEXT_PROTOCOL = "chat-completion";
export const MASSAI_IMAGE_PROTOCOL = "openai-image";
export { MASSAI_AUDIO_PROTOCOL, MASSAI_VIDEO_PROTOCOL };

export type MassaiBillingMode = "fixed_request" | "per_second" | "token";

export type MassaiCandidate = {
    model: string;
    capability: ModelCapability;
    protocol: string;
    billingMode: MassaiBillingMode;
    /** 该能力的默认模型（每类恰好一个）。 */
    isDefault?: boolean;
};

/** 精选候选：每类一个默认 + 若干备选，种子渠道与广场置顶共用这一份清单。 */
export const MASSAI_CANDIDATES: MassaiCandidate[] = [
    // 文本
    { model: "gemini-3.8-flash", capability: "text", protocol: MASSAI_TEXT_PROTOCOL, billingMode: "token", isDefault: true },
    { model: "gpt-6.1-sol", capability: "text", protocol: MASSAI_TEXT_PROTOCOL, billingMode: "token" },
    { model: "claude-sonnet-5-6", capability: "text", protocol: MASSAI_TEXT_PROTOCOL, billingMode: "token" },
    { model: "deepseek-v4.1-flash", capability: "text", protocol: MASSAI_TEXT_PROTOCOL, billingMode: "token" },
    { model: "glm-5.4", capability: "text", protocol: MASSAI_TEXT_PROTOCOL, billingMode: "token" },
    // 图片
    { model: "gpt-image-2.5", capability: "image", protocol: MASSAI_IMAGE_PROTOCOL, billingMode: "fixed_request", isDefault: true },
    { model: "gemini-nano-banana-3", capability: "image", protocol: MASSAI_IMAGE_PROTOCOL, billingMode: "fixed_request" },
    { model: "doubao-seedream-5-5-261028", capability: "image", protocol: MASSAI_IMAGE_PROTOCOL, billingMode: "fixed_request" },
    { model: "wan2.7-image", capability: "image", protocol: MASSAI_IMAGE_PROTOCOL, billingMode: "fixed_request" },
    { model: "kling-image-v4", capability: "image", protocol: MASSAI_IMAGE_PROTOCOL, billingMode: "fixed_request" },
    // 视频
    { model: "seedance-2.6-flash-anci", capability: "video", protocol: MASSAI_VIDEO_PROTOCOL, billingMode: "fixed_request", isDefault: true },
    { model: "minimax-h3", capability: "video", protocol: MASSAI_VIDEO_PROTOCOL, billingMode: "per_second" },
    { model: "seedance-2.6-flash-anmiao", capability: "video", protocol: MASSAI_VIDEO_PROTOCOL, billingMode: "per_second" },
    { model: "kling-v4.5-preview", capability: "video", protocol: MASSAI_VIDEO_PROTOCOL, billingMode: "fixed_request" },
    { model: "grok-imagine-video-1.5-preview", capability: "video", protocol: MASSAI_VIDEO_PROTOCOL, billingMode: "fixed_request" },
    // TTS
    { model: "doubao-seed-tts-3.0", capability: "audio", protocol: MASSAI_AUDIO_PROTOCOL, billingMode: "token", isDefault: true },
    { model: "doubao-tts-2.0", capability: "audio", protocol: MASSAI_AUDIO_PROTOCOL, billingMode: "token" },
    { model: "speech-2.8", capability: "audio", protocol: MASSAI_AUDIO_PROTOCOL, billingMode: "token" },
];

export const MASSAI_DEFAULT_MODELS: Record<ModelCapability, string> = {
    text: "gemini-3.8-flash",
    image: "gpt-image-2.5",
    video: "seedance-2.6-flash-anci",
    audio: "doubao-seed-tts-3.0",
};

const candidateByModel = new Map(MASSAI_CANDIDATES.map((item) => [item.model, item]));
const catalogByName = new Map(MASSAI_STATIC_CATALOG.map((item) => [item.name, item]));

export function massaiCandidate(model: string): MassaiCandidate | undefined {
    return candidateByModel.get(model);
}

export function massaiCatalogEntry(model: string): MassaiCatalogModel | undefined {
    return catalogByName.get(model);
}

export function massaiDisplayName(model: string): string {
    return catalogByName.get(model)?.displayName || model;
}

/** 广场分类 type → 渠道 capability。 */
export function massaiCapabilityForType(type: MassaiCatalogType): ModelCapability {
    return type === "chat" ? "text" : type;
}

/** 非候选模型从广场「添加到我的模型」时的协议/计费推断（按分类）。 */
export function massaiProtocolForType(type: MassaiCatalogType): { protocol: string; billingMode: MassaiBillingMode } {
    if (type === "chat") return { protocol: MASSAI_TEXT_PROTOCOL, billingMode: "token" };
    if (type === "image") return { protocol: MASSAI_IMAGE_PROTOCOL, billingMode: "fixed_request" };
    if (type === "video") return { protocol: MASSAI_VIDEO_PROTOCOL, billingMode: "fixed_request" };
    return { protocol: MASSAI_AUDIO_PROTOCOL, billingMode: "token" };
}

function massaiCapabilityConfig(candidate: MassaiCandidate): ModelCapabilityConfig {
    // Seedream 5.5 的尺寸档位预设挂在火山协议名下；协议仍走 openai-image，只借其 capabilityConfig。
    if (candidate.model === "doubao-seedream-5-5-261028") return defaultModelCapabilityConfig("volcengine-ark-image", candidate.model);
    const config = defaultModelCapabilityConfig(candidate.protocol, candidate.model);
    if (candidate.model.includes("nano-banana") && config.image) {
        // nano-banana 类按宽高比选尺寸，不收像素 size。
        config.image = {
            ...config.image,
            size: { parameter: "aspect_ratio", values: ["auto", "1:1", "2:3", "3:2", "3:4", "4:3", "9:16", "16:9", "21:9"], default: "1:1", allowCustom: false },
            transparentBackground: { supported: false, default: false },
        };
    }
    return config;
}

export type MassaiModelCost = NonNullable<ModelChannel["modelCosts"]>[number];

export function massaiCandidateCost(candidate: MassaiCandidate): MassaiModelCost {
    const entry = catalogByName.get(candidate.model);
    return {
        model: candidate.model,
        displayName: entry?.displayName || candidate.model,
        description: entry?.description || "",
        icon: entry?.icon || "",
        capability: candidate.capability,
        protocol: candidate.protocol,
        billingMode: candidate.billingMode,
        // 用户自备密钥渠道不在平台计费；真实价格在模型广场按密钥实时查询。
        unitPriceMicrocredits: 0,
        capabilityConfig: massaiCapabilityConfig(candidate),
    };
}

/** 广场任意模型加入渠道时的 modelCosts 条目。 */
export function massaiCatalogModelCost(entry: MassaiCatalogModel): MassaiModelCost {
    const candidate = candidateByModel.get(entry.name);
    if (candidate) return massaiCandidateCost(candidate);
    const { protocol, billingMode } = massaiProtocolForType(entry.type);
    return massaiCandidateCost({ model: entry.name, capability: massaiCapabilityForType(entry.type), protocol, billingMode });
}

/**
 * 种子渠道：预置 API 基址与精选候选，apiKey 留空由用户填自己的密钥。
 * scope=user，用户可在渠道设置里改名/删模型/整渠道删除（删除后不再复活，见 use-config-store）。
 */
export function createMassaiSeedChannel(): ModelChannel {
    return {
        id: MASSAI_CHANNEL_ID,
        name: MASSAI_CHANNEL_NAME,
        baseUrl: MASSAI_API_BASE_URL,
        apiKey: "",
        secretKey: "",
        headers: [],
        apiFormat: "openai",
        models: MASSAI_CANDIDATES.map((item) => item.model),
        capabilities: ["text", "image", "video", "audio"],
        scope: "user",
        enabled: true,
        modelCosts: MASSAI_CANDIDATES.map(massaiCandidateCost),
    };
}

export function isMassaiChannel(channel: Pick<ModelChannel, "id" | "scope"> | undefined | null): boolean {
    return Boolean(channel && channel.id === MASSAI_CHANNEL_ID && channel.scope !== "system");
}

/** 当前选中的模型是否落在无密钥的 MassAI 渠道上（生成拦截引导判断）。 */
export function massaiKeyMissingForModel(channels: ModelChannel[], modelValue: string): boolean {
    const separator = modelValue.indexOf("::");
    if (separator <= 0) return false;
    if (modelValue.slice(0, separator) !== MASSAI_CHANNEL_ID) return false;
    const channel = channels.find((item) => isMassaiChannel(item));
    return Boolean(channel && !channel.apiKey.trim());
}

export const MASSAI_KEY_MISSING_MESSAGE = "当前模型来自 MassAI，还没有填入密钥：先到 MassAI 注册充值并创建 API Key，再到「MassAI 模型广场」或渠道设置里填入后即可生成。";
