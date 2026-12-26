/**
 * MassAI 统一异步媒体协议的纯函数层（无浏览器/存储依赖，可单测）。
 *
 * 上游契约（API 基址 https://api.vv666.ai，Bearer 用户密钥，经后端 /api/ai/custom 中转）：
 * - 创建：POST /v1/media/generate，body 固定 { model, prompt, params }（另可带 notify_url，本项目不使用）。
 * - 轮询：GET /v1/media/status?task_id={id}，is_final=true 结束，state: pending/running/success/failed。
 *
 * params 的逐模型字段名尚未用真实密钥实测（生成调用扣费），因此这里发送一组
 * 语义等价的常用别名（duration/seconds、aspect_ratio/ratio、image_urls/first_frame_url 等），
 * 由上游各模型适配器取自己认识的字段；实测后应收敛为确切字段并删掉多余别名。
 * 结果 URL 同理容错解析 result_url/video_url/audio_url/url/output/results 等多种形态。
 */

export type MassAIMediaState = "pending" | "running" | "success" | "failed";

export type MassAIMediaTaskSnapshot = {
    taskId: string;
    state: MassAIMediaState | "";
    isFinal: boolean;
    resultUrl: string;
    errorMessage: string;
};

export type MassAIVideoParamsInput = {
    durationSeconds: number;
    /** 画幅比例，如 "16:9"；空字符串表示自适应，不发送。 */
    aspectRatio: string;
    /** 分辨率档位，如 "720p"；空字符串表示不发送，由上游默认。 */
    resolution: string;
    generateAudio?: boolean;
    watermark?: boolean;
    imageUrls: string[];
    firstFrameUrl?: string;
    lastFrameUrl?: string;
    referenceImageUrls: string[];
    videoUrls: string[];
    audioUrls: string[];
};

export function buildMassAIVideoParams(input: MassAIVideoParamsInput): Record<string, unknown> {
    const params: Record<string, unknown> = {};
    if (Number.isFinite(input.durationSeconds) && input.durationSeconds > 0) {
        params.duration = Math.round(input.durationSeconds);
        params.seconds = Math.round(input.durationSeconds);
    }
    if (input.aspectRatio) {
        params.aspect_ratio = input.aspectRatio;
        params.ratio = input.aspectRatio;
    }
    if (input.resolution) params.resolution = input.resolution;
    if (input.generateAudio !== undefined) params.generate_audio = input.generateAudio;
    if (input.watermark !== undefined) params.watermark = input.watermark;
    if (input.imageUrls.length) params.image_urls = input.imageUrls;
    if (input.referenceImageUrls.length) params.reference_image_urls = input.referenceImageUrls;
    if (input.firstFrameUrl) params.first_frame_url = input.firstFrameUrl;
    if (input.lastFrameUrl) params.last_frame_url = input.lastFrameUrl;
    if (input.videoUrls.length) {
        params.video_urls = input.videoUrls;
        params.reference_video_urls = input.videoUrls;
    }
    if (input.audioUrls.length) {
        params.audio_urls = input.audioUrls;
        params.reference_audio_urls = input.audioUrls;
    }
    return params;
}

export type MassAIAudioParamsInput = {
    voice: string;
    format: string;
    speed: number;
    instructions?: string;
};

export function buildMassAIAudioParams(input: MassAIAudioParamsInput): Record<string, unknown> {
    const params: Record<string, unknown> = {};
    if (input.voice) {
        // 豆包 TTS 常用 speaker，MiniMax 常用 voice_id，统一协议也可能只认 voice；三者同值发送。
        params.voice = input.voice;
        params.speaker = input.voice;
        params.voice_id = input.voice;
    }
    if (input.format) {
        params.format = input.format;
        params.response_format = input.format;
    }
    if (Number.isFinite(input.speed) && input.speed > 0) {
        params.speed = input.speed;
        params.speech_rate = input.speed;
    }
    if (input.instructions?.trim()) params.instructions = input.instructions.trim();
    return params;
}

export function buildMassAIMediaRequest(model: string, prompt: string, params: Record<string, unknown>) {
    return { model, prompt, params };
}

const STANDARD_RATIOS: Array<[string, number]> = [
    ["21:9", 21 / 9],
    ["16:9", 16 / 9],
    ["4:3", 4 / 3],
    ["1:1", 1],
    ["3:4", 3 / 4],
    ["9:16", 9 / 16],
];

/** 把画布 size（比例字符串或像素尺寸）归一为 MassAI aspect_ratio；auto/无法识别返回空（不发送）。 */
export function massAIAspectRatio(size: string | undefined): string {
    const value = String(size || "")
        .trim()
        .toLowerCase()
        .replace("×", "x");
    if (!value || value === "auto" || value === "adaptive") return "";
    if (STANDARD_RATIOS.some(([label]) => label === value)) return value;
    const ratio = value.match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/);
    const pixels = value.match(/^(\d+)x(\d+)$/);
    const aspect = ratio ? Number(ratio[1]) / Number(ratio[2]) : pixels ? Number(pixels[1]) / Number(pixels[2]) : NaN;
    if (!Number.isFinite(aspect) || aspect <= 0) return "";
    let nearest = STANDARD_RATIOS[0][0];
    let distance = Infinity;
    for (const [label, candidate] of STANDARD_RATIOS) {
        const next = Math.abs(candidate - aspect);
        if (next < distance) {
            distance = next;
            nearest = label;
        }
    }
    return nearest;
}

/** 把 vquality（720/720p/2k/high 等）归一为分辨率档位；auto/未知返回空（不发送）。 */
export function massAIResolution(value: string | undefined): string {
    const normalized = String(value || "")
        .trim()
        .toLowerCase();
    if (!normalized || normalized === "auto" || normalized === "default") return "";
    if (normalized === "low") return "480p";
    if (normalized === "medium" || normalized === "high") return "720p";
    if (normalized === "2k") return "2K";
    if (normalized === "4k") return "4K";
    if (/^\d+$/.test(normalized)) return `${normalized}p`;
    if (/^\d+p$/.test(normalized)) return normalized;
    return "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** 解开 { code, data, msg } / { success, data } 信封；业务错误直接抛人话。 */
export function unwrapMassAIPayload(payload: unknown): Record<string, unknown> {
    if (!isRecord(payload)) throw new Error("MassAI 接口没有返回有效响应");
    if (typeof payload.code === "number" && payload.code !== 0) {
        throw new Error(massAIErrorMessage(typeof payload.msg === "string" ? payload.msg : typeof payload.message === "string" ? payload.message : "", undefined, "MassAI 请求失败"));
    }
    if (payload.success === false) {
        throw new Error(massAIErrorMessage(typeof payload.message === "string" ? payload.message : typeof payload.msg === "string" ? payload.msg : "", undefined, "MassAI 请求失败"));
    }
    const data = payload.data;
    if (isRecord(data)) return { ...payload, ...data };
    return payload;
}

function firstString(record: Record<string, unknown>, keys: string[]): string {
    for (const key of keys) {
        const value = record[key];
        if (typeof value === "string" && value.trim()) return value.trim();
        if (typeof value === "number" && Number.isFinite(value)) return String(value);
    }
    return "";
}

const RESULT_URL_KEYS = ["result_url", "resultUrl", "video_url", "videoUrl", "audio_url", "audioUrl", "output_url", "outputUrl", "url", "download_url", "file_url"];

function isResultUrl(value: string) {
    return /^https?:\/\//i.test(value) || value.startsWith("data:video/") || value.startsWith("data:audio/");
}

function findResultUrl(value: unknown, depth: number): string {
    if (depth > 4) return "";
    if (typeof value === "string") return isResultUrl(value.trim()) ? value.trim() : "";
    if (Array.isArray(value)) {
        for (const item of value) {
            const found = findResultUrl(item, depth + 1);
            if (found) return found;
        }
        return "";
    }
    if (!isRecord(value)) return "";
    for (const key of RESULT_URL_KEYS) {
        const candidate = value[key];
        if (typeof candidate === "string" && isResultUrl(candidate.trim())) return candidate.trim();
    }
    for (const key of ["result", "output", "data", "results", "outputs", "video", "audio", "file", "media"]) {
        if (key in value) {
            const found = findResultUrl(value[key], depth + 1);
            if (found) return found;
        }
    }
    return "";
}

export function parseMassAIMediaSnapshot(payload: unknown): MassAIMediaTaskSnapshot {
    const record = unwrapMassAIPayload(payload);
    const taskId = firstString(record, ["task_id", "taskId", "id", "request_id", "requestId"]);
    const rawState = firstString(record, ["state", "status"]).toLowerCase();
    const state: MassAIMediaState | "" =
        rawState === "success" || rawState === "succeeded" || rawState === "completed" || rawState === "done"
            ? "success"
            : rawState === "failed" || rawState === "failure" || rawState === "error" || rawState === "cancelled" || rawState === "canceled" || rawState === "expired"
              ? "failed"
              : rawState === "running" || rawState === "processing" || rawState === "in_progress"
                ? "running"
                : rawState === "pending" || rawState === "queued" || rawState === "created" || rawState === "submitted"
                  ? "pending"
                  : "";
    const resultUrl = findResultUrl(record, 0);
    const isFinal = record.is_final === true || record.isFinal === true || record.done === true || state === "success" || state === "failed";
    return {
        taskId,
        state: state || (isFinal && resultUrl ? "success" : ""),
        isFinal,
        resultUrl,
        errorMessage: massAIErrorText(record),
    };
}

function massAIErrorText(record: Record<string, unknown>): string {
    const error = record.error;
    if (typeof error === "string" && error.trim()) return error.trim();
    if (isRecord(error)) {
        const message = firstString(error, ["message", "msg", "detail"]);
        if (message) return message;
    }
    return firstString(record, ["error_message", "errorMessage", "fail_reason", "failure_reason", "message", "msg"]);
}

/**
 * 把上游/传输错误翻译成人话：余额与密钥问题明确提示去 MassAI 处理，
 * 其余保留上游原文方便排查。status 为 HTTP 状态码（能拿到时）。
 */
export function massAIErrorMessage(rawMessage: string, status: number | undefined, fallback: string): string {
    const message = String(rawMessage || "").trim();
    const lower = message.toLowerCase();
    if (status === 402 || /insufficient|balance|quota|余额|欠费|充值/.test(lower)) {
        return `MassAI 余额不足，请到 MassAI 平台充值后重试${message ? `（${message}）` : ""}`;
    }
    if (status === 401 || status === 403 || /unauthorized|invalid api key|invalid_api_key|api key.*invalid|密钥|鉴权|认证失败/.test(lower)) {
        return `MassAI 密钥无效或无权限，请检查 API Key，或到 MassAI 平台重新获取密钥${message ? `（${message}）` : ""}`;
    }
    if (status === 429 || /rate limit|too many requests|限流|频繁/.test(lower)) {
        return `MassAI 请求被限流，请稍后重试${message ? `（${message}）` : ""}`;
    }
    if (/model.*(not found|not exist|unavailable)|模型.*(不存在|未开通|不可用)/.test(lower)) {
        return `MassAI 模型不存在或未开通，请在 MassAI 平台确认模型可用性${message ? `（${message}）` : ""}`;
    }
    if (message) return message;
    return status ? `${fallback}（${status}）` : fallback;
}

/** 从 axios 形态的错误对象里提取状态码与上游消息，再翻译成人话（不直接依赖 axios）。 */
export function readMassAIError(error: unknown, fallback: string): string {
    if (error instanceof DOMException && error.name === "AbortError") return "请求已取消";
    if (isRecord(error)) {
        if ((error as { code?: unknown }).code === "ERR_CANCELED") return "请求已取消";
        const response = isRecord(error.response) ? error.response : undefined;
        const status = typeof response?.status === "number" ? response.status : undefined;
        const data = response?.data;
        if (isRecord(data)) {
            const nested = isRecord(data.error) ? firstString(data.error, ["message", "msg"]) : "";
            const message = nested || firstString(data, ["msg", "message", "error_message", "detail"]);
            if (message || status) return massAIErrorMessage(message, status, fallback);
        }
        if (status) return massAIErrorMessage(error instanceof Error ? error.message : "", status, fallback);
    }
    if (error instanceof Error && error.message) {
        // 已是人话的业务错误（余额/密钥提示）直接透传，避免二次包装。
        if (error.message.startsWith("MassAI ")) return error.message;
        return massAIErrorMessage(error.message, undefined, fallback);
    }
    return fallback;
}
