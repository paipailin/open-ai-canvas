import assert from "node:assert/strict";
import test from "node:test";

import type { AiConfig } from "@/stores/use-config-store";

import { audioFormatOptionsForConfig, audioVoiceOptionsForConfig, doubaoDefaultAudioVoice, isMassAIAudioConfig, massaiAudioVoiceNamespace, normalizeAudioVoiceForConfig } from "./audio-generation";

function massaiConfig(model: string): AiConfig {
    return {
        channels: [
            {
                id: "massai",
                name: "MassAI",
                baseUrl: "https://api.vv666.ai",
                apiKey: "test-key",
                apiFormat: "openai",
                models: [model],
                modelCosts: [{ model, capability: "audio", protocol: "massai-audio", billingMode: "fixed_request", unitPriceMicrocredits: 0 }],
            },
        ],
        model,
        audioModel: model,
        audioVoice: "alloy",
        audioFormat: "mp3",
        audioSpeed: "1",
        audioInstructions: "",
    } as unknown as AiConfig;
}

test("MassAI TTS 音色命名空间按厂商拆分", () => {
    assert.equal(massaiAudioVoiceNamespace("doubao-seed-tts-3.0"), "doubao");
    assert.equal(massaiAudioVoiceNamespace("doubao-tts-2.0"), "doubao");
    assert.equal(massaiAudioVoiceNamespace("speech-2.8"), "minimax");
});

test("豆包模型用 speaker 目录，跨命名空间音色回落默认，手填 speaker 透传", () => {
    const config = massaiConfig("doubao-seed-tts-3.0");
    assert.equal(isMassAIAudioConfig(config), true);
    assert.ok(audioVoiceOptionsForConfig(config).some((item) => item.value === doubaoDefaultAudioVoice));
    assert.equal(normalizeAudioVoiceForConfig(config, "alloy"), doubaoDefaultAudioVoice);
    assert.equal(normalizeAudioVoiceForConfig(config, "male-qn-qingse"), doubaoDefaultAudioVoice);
    assert.equal(normalizeAudioVoiceForConfig(config, "custom_speaker_id"), "custom_speaker_id");
    assert.ok(audioFormatOptionsForConfig(config).some((item) => item.value === "ogg_opus"));
});

test("speech-2.8 用 MiniMax voice_id 目录，克隆 voice_id 透传", () => {
    const config = massaiConfig("speech-2.8");
    assert.ok(audioVoiceOptionsForConfig(config).some((item) => item.value === "male-qn-qingse"));
    assert.equal(normalizeAudioVoiceForConfig(config, "alloy"), "male-qn-qingse");
    assert.equal(normalizeAudioVoiceForConfig(config, doubaoDefaultAudioVoice), "male-qn-qingse");
    assert.equal(normalizeAudioVoiceForConfig(config, "cloned-voice-123"), "cloned-voice-123");
    assert.ok(!audioFormatOptionsForConfig(config).some((item) => item.value === "ogg_opus"));
});
