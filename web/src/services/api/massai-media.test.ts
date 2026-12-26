import assert from "node:assert/strict";
import test from "node:test";

import { isMassAIAudioProtocol, isMassAIVideoProtocol, modelProtocolCapability } from "@/lib/model-protocols";

import { buildMassAIAudioParams, buildMassAIMediaRequest, buildMassAIVideoParams, massAIAspectRatio, massAIResolution, parseMassAIMediaSnapshot, readMassAIError } from "./massai-media";

test("MassAI 协议 ID 拆分视频/音频，能力分类不靠模型名嗅探", () => {
    assert.equal(isMassAIVideoProtocol("massai-video"), true);
    assert.equal(isMassAIVideoProtocol("massai-audio"), false);
    assert.equal(isMassAIAudioProtocol("massai-audio"), true);
    assert.equal(isMassAIVideoProtocol("massai-media"), true);
    assert.equal(isMassAIAudioProtocol("massai-media"), true);
    assert.equal(isMassAIVideoProtocol("newapi"), false);
    assert.equal(modelProtocolCapability("massai-video"), "video");
    assert.equal(modelProtocolCapability("massai-audio"), "audio");
});

test("视频 params 组装：时长/比例/分辨率别名与首尾帧、参考素材", () => {
    const params = buildMassAIVideoParams({
        durationSeconds: 10,
        aspectRatio: "9:16",
        resolution: "1080p",
        generateAudio: true,
        watermark: false,
        imageUrls: ["https://example.com/first.png", "https://example.com/last.png", "https://example.com/ref.png"],
        firstFrameUrl: "https://example.com/first.png",
        lastFrameUrl: "https://example.com/last.png",
        referenceImageUrls: ["https://example.com/ref.png"],
        videoUrls: ["https://example.com/ref.mp4"],
        audioUrls: ["https://example.com/ref.mp3"],
    });
    assert.equal(params.duration, 10);
    assert.equal(params.seconds, 10);
    assert.equal(params.aspect_ratio, "9:16");
    assert.equal(params.ratio, "9:16");
    assert.equal(params.resolution, "1080p");
    assert.equal(params.generate_audio, true);
    assert.equal(params.first_frame_url, "https://example.com/first.png");
    assert.equal(params.last_frame_url, "https://example.com/last.png");
    assert.deepEqual(params.reference_image_urls, ["https://example.com/ref.png"]);
    assert.deepEqual(params.video_urls, ["https://example.com/ref.mp4"]);
    assert.deepEqual(params.audio_urls, ["https://example.com/ref.mp3"]);
    assert.deepEqual(buildMassAIMediaRequest("seedance-2.6-flash-anci", "一只猫", params).model, "seedance-2.6-flash-anci");
});

test("视频 params 空值不发送", () => {
    const params = buildMassAIVideoParams({ durationSeconds: 0, aspectRatio: "", resolution: "", imageUrls: [], referenceImageUrls: [], videoUrls: [], audioUrls: [] });
    assert.deepEqual(params, {});
});

test("画幅与分辨率归一", () => {
    assert.equal(massAIAspectRatio("16:9"), "16:9");
    assert.equal(massAIAspectRatio("1280x720"), "16:9");
    assert.equal(massAIAspectRatio("720x1280"), "9:16");
    assert.equal(massAIAspectRatio("auto"), "");
    assert.equal(massAIAspectRatio(""), "");
    assert.equal(massAIResolution("720"), "720p");
    assert.equal(massAIResolution("1080P"), "1080p");
    assert.equal(massAIResolution("2k"), "2K");
    assert.equal(massAIResolution("auto"), "");
});

test("TTS params：音色三别名同值，格式/语速别名", () => {
    const params = buildMassAIAudioParams({ voice: "zh_female_shuangkuaisisi_moon_bigtts", format: "mp3", speed: 1.25 });
    assert.equal(params.voice, "zh_female_shuangkuaisisi_moon_bigtts");
    assert.equal(params.speaker, params.voice);
    assert.equal(params.voice_id, params.voice);
    assert.equal(params.format, "mp3");
    assert.equal(params.response_format, "mp3");
    assert.equal(params.speed, 1.25);
    assert.equal(params.speech_rate, 1.25);
});

test("状态解析：pending/running/success/failed 与 is_final", () => {
    assert.deepEqual(parseMassAIMediaSnapshot({ task_id: "t1", state: "pending", is_final: false }), { taskId: "t1", state: "pending", isFinal: false, resultUrl: "", errorMessage: "" });
    assert.equal(parseMassAIMediaSnapshot({ task_id: "t1", state: "running", is_final: false }).state, "running");
    const done = parseMassAIMediaSnapshot({ task_id: "t1", state: "success", is_final: true, result_url: "https://example.com/v.mp4" });
    assert.equal(done.state, "success");
    assert.equal(done.isFinal, true);
    assert.equal(done.resultUrl, "https://example.com/v.mp4");
    const failed = parseMassAIMediaSnapshot({ task_id: "t1", state: "failed", is_final: true, error: { message: "boom" } });
    assert.equal(failed.state, "failed");
    assert.equal(failed.errorMessage, "boom");
});

test("结果 URL 容错解析多种形态", () => {
    assert.equal(parseMassAIMediaSnapshot({ data: { task_id: "t", state: "success", is_final: true, video_url: "https://example.com/a.mp4" } }).resultUrl, "https://example.com/a.mp4");
    assert.equal(parseMassAIMediaSnapshot({ code: 0, data: { task_id: "t", status: "completed", output: { url: "https://example.com/b.mp3" } } }).resultUrl, "https://example.com/b.mp3");
    assert.equal(parseMassAIMediaSnapshot({ task_id: "t", state: "success", is_final: true, results: [{ url: "https://example.com/c.mp4" }] }).resultUrl, "https://example.com/c.mp4");
    assert.equal(parseMassAIMediaSnapshot({ task_id: "t", state: "success", is_final: true, output: "https://example.com/d.mp4" }).resultUrl, "https://example.com/d.mp4");
    assert.equal(parseMassAIMediaSnapshot({ task_id: "t", is_final: true, audio_url: "https://example.com/e.mp3" }).state, "success");
});

test("错误说人话：余额/密钥/限流提示去 MassAI 处理", () => {
    assert.match(readMassAIError({ response: { status: 402, data: { msg: "insufficient balance" } } }, "失败"), /余额不足.*MassAI 平台充值/);
    assert.match(readMassAIError({ response: { status: 401, data: { error: { message: "invalid api key" } } } }, "失败"), /密钥无效.*MassAI 平台重新获取密钥/);
    assert.match(readMassAIError(new Error("余额不足"), "失败"), /充值/);
    assert.match(readMassAIError({ response: { status: 429, data: {} } }, "失败"), /限流/);
    assert.equal(readMassAIError(new Error("上游未知错误"), "失败"), "上游未知错误");
});
