import { modelCapabilityConfigFor, videoResolutionRequest } from "@/lib/model-capabilities";
import { boolConfig } from "@/lib/seedance-video";
import { getResourceInputURL } from "@/services/api/resources";
import { imageToDataUrl } from "@/services/image-storage";
import { modelOptionName } from "@/stores/use-config-store";
import type { ReferenceImage } from "@/types/image";
import type { ReferenceAudio, ReferenceVideo } from "@/types/media";

import { buildMassAIMediaRequest, buildMassAIVideoParams, massAIAspectRatio, massAIResolution, parseMassAIMediaSnapshot, readMassAIError } from "./massai-media";
import type { RequestOptions, ResolvedAiConfig, VideoGenerationTask, VideoGenerationTaskState } from "./video-contracts";
import type { VideoProviderDeps } from "./video-provider-deps";
import { resolveVideoImageReferences } from "./video-reference-roles";
import { isPublicMediaUrl, normalizeVideoSeconds } from "./video-validation";

/**
 * MassAI 统一异步媒体视频分支：只由显式 protocol（massai-video）分发进入，
 * 不做模型名嗅探，避免 grok-imagine-video-* / seedance-* 被误路由到 xAI/Seedance 协议。
 */
export async function createMassAIVideoTask(
    deps: VideoProviderDeps,
    config: ResolvedAiConfig,
    model: string,
    prompt: string,
    references: ReferenceImage[],
    videoReferences: ReferenceVideo[],
    audioReferences: ReferenceAudio[],
    options?: RequestOptions,
): Promise<VideoGenerationTask> {
    const profile = modelCapabilityConfigFor(config, model).video!;
    const imagePlan = resolveVideoImageReferences(references, options, { videoCount: videoReferences.length, audioCount: audioReferences.length });
    const [imageUrls, videoUrls, audioUrls] = await Promise.all([
        Promise.all(references.map((item) => resolveMassAIImageUrl(item))),
        Promise.all(videoReferences.map((item) => resolveMassAIMediaUrl(item.url, item.storageKey, "参考视频"))),
        Promise.all(audioReferences.map((item) => resolveMassAIMediaUrl(item.url, item.storageKey, "参考音频"))),
    ]);
    const firstFrameUrl = imageUrls[imagePlan.findIndex(({ role }) => role === "first_frame")] || undefined;
    const lastFrameUrl = imageUrls[imagePlan.findIndex(({ role }) => role === "last_frame")] || undefined;
    const referenceImageUrls = imageUrls.filter((_, index) => imagePlan[index]?.role === "reference_image");
    const resolution = videoResolutionRequest(profile, config.vquality) || massAIResolution(config.vquality);
    const params = buildMassAIVideoParams({
        durationSeconds: Number(normalizeVideoSeconds(config.videoSeconds)),
        aspectRatio: massAIAspectRatio(config.size),
        resolution,
        generateAudio: boolConfig(config.videoGenerateAudio, profile.generateAudio.default),
        watermark: boolConfig(config.videoWatermark, false),
        imageUrls,
        firstFrameUrl,
        lastFrameUrl,
        referenceImageUrls,
        videoUrls,
        audioUrls,
    });
    try {
        const created = await deps.transport.post<unknown>(deps.transport.apiUrl("/media/generate"), buildMassAIMediaRequest(modelOptionName(model), prompt.trim(), params), options);
        const snapshot = parseMassAIMediaSnapshot(created);
        if (snapshot.state === "failed") throw new Error(readMassAIError(new Error(snapshot.errorMessage), "MassAI 视频任务创建失败"));
        if (!snapshot.taskId && !snapshot.resultUrl) throw new Error("MassAI 视频接口没有返回任务 ID");
        return { id: snapshot.taskId, provider: "massai", model, ...(snapshot.resultUrl && snapshot.isFinal ? { resultUrl: snapshot.resultUrl } : {}) };
    } catch (error) {
        throw new Error(readMassAIError(error, "MassAI 视频任务创建失败"));
    }
}

export async function pollMassAIVideoTask(deps: VideoProviderDeps, task: VideoGenerationTask, options?: RequestOptions): Promise<VideoGenerationTaskState> {
    if (task.resultUrl) return { status: "completed", result: await deps.response.videoResultFromUrl(task.resultUrl, options) };
    try {
        const raw = await deps.transport.get<unknown>(deps.transport.apiUrl(`/media/status?task_id=${encodeURIComponent(task.id)}`), options);
        const snapshot = parseMassAIMediaSnapshot(raw);
        if (snapshot.state === "success" || (snapshot.isFinal && snapshot.resultUrl)) {
            if (!snapshot.resultUrl) return { status: "failed", error: "MassAI 视频任务已完成但没有返回视频地址" };
            return { status: "completed", result: await deps.response.videoResultFromUrl(snapshot.resultUrl, options) };
        }
        if (snapshot.state === "failed" || snapshot.isFinal) {
            return { status: "failed", error: readMassAIError(new Error(snapshot.errorMessage), "MassAI 视频生成失败") };
        }
        return { status: "pending" };
    } catch (error) {
        throw new Error(readMassAIError(error, "MassAI 视频任务查询失败"));
    }
}

async function resolveMassAIImageUrl(image: ReferenceImage) {
    if (image.storageKey?.startsWith("resource:")) return getResourceInputURL(image.storageKey);
    const directUrl = image.url || image.dataUrl;
    if (isPublicMediaUrl(directUrl) || directUrl.startsWith("data:")) return directUrl;
    const dataUrl = await imageToDataUrl(image);
    if (!dataUrl) throw new Error("MassAI 参考图读取失败，请换一张图片或重新上传");
    return dataUrl;
}

async function resolveMassAIMediaUrl(value: string | undefined, storageKey: string | undefined, label: string) {
    if (storageKey?.startsWith("resource:")) return getResourceInputURL(storageKey);
    if (isPublicMediaUrl(value || "")) return String(value);
    throw new Error(`MassAI ${label}需要公网 URL；请先把素材保存到对象存储`);
}
