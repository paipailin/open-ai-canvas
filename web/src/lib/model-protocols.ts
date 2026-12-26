import type { ProtocolUpstreamKind } from "./plugins/protocol-upstream";

export type ModelProtocol = string;
export type ProtocolCapability = "text" | "image" | "video" | "audio";
export type ModelProtocolParameter = { name: string; type: string; required?: boolean; description?: string; values?: string[]; mapping?: string };
export type ModelProtocolWorkflow = { id: string; label: string; providerId: string; capability: ProtocolCapability; parameters: ModelProtocolParameter[]; defaults?: Record<string, string | number | boolean> };
/** 后端按插件 create 路径识别的文本请求格式；识别不出（插件自定义接口）时缺省。 */
export type TextWire = "chat-completion" | "responses" | "claude-api";
export type VideoModelModes = Record<string, Record<string, { maxImages: number; ratios: string[]; inputRoles?: string[] | null }>>;
export type VideoOutputLimit = { resolutions: string[]; minSeconds: number; maxSeconds: number; generateAudio?: boolean };
export type ModelProtocolRelease = {
    pluginId: string;
    version: string;
    sha256: string;
    current: boolean;
    create: string;
    poll?: string;
    parameters?: ModelProtocolParameter[];
    imageParameters?: import("./image-parameters").ImageParameter[] | null;
    workflows?: ModelProtocolWorkflow[];
    videoModes?: VideoModelModes;
    videoOutputs?: Record<string, VideoOutputLimit>;
};
export type ModelProtocolDefinition = {
    value: ModelProtocol;
    label: string;
    vendor?: string;
    upstreamKind?: ProtocolUpstreamKind;
    version?: string;
    releases?: ModelProtocolRelease[];
    videoModes?: VideoModelModes;
    videoOutputs?: Record<string, VideoOutputLimit>;
    capability: ProtocolCapability;
    create: string;
    contentType: string;
    poll?: string;
    media: string;
    enabled?: boolean;
    baseUrl?: string;
    parameters?: ModelProtocolParameter[];
    imageParameters?: import("./image-parameters").ImageParameter[];
    workflows?: ModelProtocolWorkflow[];
    textWire?: TextWire;
    /** 插件 auth 声明了第二把密钥（Secret Key），渠道必须同时填写。 */
    requiresSecretKey?: boolean;
};

export function definitionForRelease(definition: ModelProtocolDefinition | undefined, digest?: string) {
    const release = definition?.releases?.find((item) => item.sha256 === digest);
    if (!definition || !digest) return definition;
    if (!release) return undefined;
    return {
        ...definition,
        version: release.version,
        create: release.create,
        poll: release.poll,
        parameters: release.parameters,
        imageParameters: release.imageParameters ?? undefined,
        workflows: release.workflows,
        videoModes: release.videoModes,
        videoOutputs: release.videoOutputs,
    };
}

export function isTextWire(value: unknown): value is TextWire {
    return value === "chat-completion" || value === "responses" || value === "claude-api";
}

export function protocolGroups(protocols: ModelProtocolDefinition[]) {
    return (["text", "image", "video", "audio"] as ProtocolCapability[]).map((capability) => ({
        label: { text: "文本", image: "图片", video: "视频", audio: "音频" }[capability],
        options: protocols.filter((item) => item.capability === capability && item.enabled !== false).map((item) => ({ label: `${item.label} · ${item.create.replace(/^POST /, "")}`, value: item.value })),
    }));
}
/**
 * MassAI 统一异步媒体协议（POST /v1/media/generate + GET /v1/media/status）。
 * 协议定义只有一个 capability，因此视频与音频拆成两个协议 ID；
 * 两者由同一个后端插件包 `massai-media` 提供（见 plugin-packages/massai-media）。
 * `massai-media` 本身只是插件包名，前端分发时作为兼容别名接受，但模型配置应写拆分后的 ID。
 */
export const MASSAI_VIDEO_PROTOCOL = "massai-video";
export const MASSAI_AUDIO_PROTOCOL = "massai-audio";
export const MASSAI_MEDIA_PLUGIN_ID = "massai-media";
export const MASSAI_API_BASE_URL = "https://api.vv666.ai";

export function isMassAIVideoProtocol(protocol?: string) {
    return protocol === MASSAI_VIDEO_PROTOCOL || protocol === MASSAI_MEDIA_PLUGIN_ID;
}

export function isMassAIAudioProtocol(protocol?: string) {
    return protocol === MASSAI_AUDIO_PROTOCOL || protocol === MASSAI_MEDIA_PLUGIN_ID;
}

export function isMassAIMediaProtocol(protocol?: string) {
    return isMassAIVideoProtocol(protocol) || isMassAIAudioProtocol(protocol);
}

/**
 * 内置兜底定义：正常情况下协议目录来自后端插件（massai-media 包），
 * 这里只保证插件目录尚未加载/未安装时，能力分类与标签仍能识别 MassAI 模型，
 * 避免按模型名嗅探误路由（如 grok-imagine-video-*、seedance-*）。
 */
export const massaiProtocolDefinitions: ModelProtocolDefinition[] = [
    {
        value: MASSAI_VIDEO_PROTOCOL,
        label: "MassAI 视频",
        vendor: "MassAI",
        capability: "video",
        create: "POST /v1/media/generate",
        poll: "GET /v1/media/status?task_id={task_id}",
        contentType: "application/json",
        media: "MassAI 统一异步媒体",
        baseUrl: MASSAI_API_BASE_URL,
    },
    {
        value: MASSAI_AUDIO_PROTOCOL,
        label: "MassAI 语音",
        vendor: "MassAI",
        capability: "audio",
        create: "POST /v1/media/generate",
        poll: "GET /v1/media/status?task_id={task_id}",
        contentType: "application/json",
        media: "MassAI 统一异步媒体",
        baseUrl: MASSAI_API_BASE_URL,
    },
];

export function modelProtocolDefinition(value: string | undefined, definitions: ModelProtocolDefinition[] = []) {
    return definitions.find((item) => item.value === value);
}
export function modelProtocolLabel(value: string | undefined, definitions: ModelProtocolDefinition[] = []) {
    return modelProtocolDefinition(value, definitions)?.label || massaiProtocolDefinitions.find((item) => item.value === value)?.label || (value ? value : "未安装协议");
}
export function modelProtocolCapability(value: string | undefined, definitions: ModelProtocolDefinition[] = []) {
    return modelProtocolDefinition(value, definitions)?.capability || massaiProtocolDefinitions.find((item) => item.value === value)?.capability;
}
export function isVolcengineArkImageProtocol(protocol?: string) {
    return protocol === "volcengine-ark-image" || protocol === "volcengine-ark-agent-plan-image";
}

export function isVolcengineArkVideoProtocol(protocol?: string) {
    return protocol === "volcengine-ark-video" || protocol === "volcengine-ark-seedance-25" || protocol === "volcengine-ark-agent-plan-video";
}

export function modelProtocolSupportsTokenBilling(capability?: string, protocol?: string) {
    return capability === "text" || capability === "video" || (capability === "audio" && protocol === "evolink-qwen-audio-tts");
}

export function protocolForModelCatalog(_endpointTypes: string[] = []): ModelProtocol | undefined {
    // A provider catalog cannot invent a protocol ID. The channel's selected
    // plugin or an explicit model configuration must supply it.
    return undefined;
}
export function modelProtocolSummary(value: string | undefined, definitions: ModelProtocolDefinition[] = []) {
    const protocol = modelProtocolDefinition(value, definitions);
    return protocol ? [protocol.create, protocol.contentType, protocol.poll, protocol.media].filter(Boolean).join(" · ") : "当前协议未安装或尚未选择。";
}
export function normalizeModelProtocol(value: unknown): ModelProtocol | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
