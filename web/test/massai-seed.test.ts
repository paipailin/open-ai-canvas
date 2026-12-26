import { expect, test } from "bun:test";

import { MASSAI_STATIC_CATALOG } from "../src/lib/massai-catalog";
import { createMassaiSeedChannel, massaiCandidate, MASSAI_CANDIDATES, MASSAI_CHANNEL_ID, MASSAI_DEFAULT_MODELS } from "../src/lib/massai-preset";
import { applyMassaiSeed, createModelChannel, defaultConfig, encodeChannelModel, normalizeConfigSnapshot, selectableModelsByCapability, type AiConfig } from "../src/stores/use-config-store";

function massaiChannel(config: AiConfig) {
    return config.channels.find((channel) => channel.id === MASSAI_CHANNEL_ID);
}

test("static catalog has 220 models across four categories", () => {
    expect(MASSAI_STATIC_CATALOG).toHaveLength(220);
    const counts = { chat: 0, image: 0, video: 0, audio: 0 };
    for (const model of MASSAI_STATIC_CATALOG) counts[model.type] += 1;
    expect(counts).toEqual({ chat: 87, image: 27, video: 93, audio: 13 });
});

test("seed channel carries candidates with capability/protocol/billing and no key", () => {
    const channel = createMassaiSeedChannel();
    expect(channel.id).toBe("massai");
    expect(channel.baseUrl).toBe("https://api.vv666.ai");
    expect(channel.apiKey).toBe("");
    expect(channel.scope).toBe("user");
    expect(channel.models).toEqual(MASSAI_CANDIDATES.map((item) => item.model));
    for (const candidate of MASSAI_CANDIDATES) {
        const cost = channel.modelCosts?.find((item) => item.model === candidate.model);
        expect(cost?.capability).toBe(candidate.capability);
        expect(cost?.protocol).toBe(candidate.protocol);
        expect(cost?.billingMode).toBe(candidate.billingMode);
        expect(cost?.displayName).toBeTruthy();
    }
    expect(massaiCandidate(MASSAI_DEFAULT_MODELS.video)?.billingMode).toBe("fixed_request");
    expect(massaiCandidate("minimax-h3")?.billingMode).toBe("per_second");
    expect(massaiCandidate("gemini-nano-banana-3")?.protocol).toBe("openai-image");
    expect(massaiCandidate("seedance-2.6-flash-anci")?.protocol).toBe("massai-video");
    expect(massaiCandidate("doubao-seed-tts-3.0")?.protocol).toBe("massai-audio");
    const banana = channel.modelCosts?.find((item) => item.model === "gemini-nano-banana-3");
    expect(banana?.capabilityConfig?.image?.size.parameter).toBe("aspect_ratio");
});

test("new user gets seed channel and massai defaults", () => {
    const config = applyMassaiSeed({ ...defaultConfig, channels: [] });
    expect(massaiChannel(config)).toBeTruthy();
    expect(config.massaiSeedVersion).toBe(1);
    expect(config.textModel).toBe(encodeChannelModel("massai", MASSAI_DEFAULT_MODELS.text));
    expect(config.imageModel).toBe(encodeChannelModel("massai", MASSAI_DEFAULT_MODELS.image));
    expect(config.videoModel).toBe(encodeChannelModel("massai", MASSAI_DEFAULT_MODELS.video));
    expect(config.audioModel).toBe(encodeChannelModel("massai", MASSAI_DEFAULT_MODELS.audio));
    // 候选按 capability 进入各下拉（协议不做 capability 映射时靠 modelCosts.capability）。
    expect(selectableModelsByCapability(config, "video")).toContain(encodeChannelModel("massai", "kling-v4.5-preview"));
    expect(selectableModelsByCapability(config, "audio")).toContain(encodeChannelModel("massai", "doubao-seed-tts-3.0"));
    expect(selectableModelsByCapability(config, "text")).not.toContain(encodeChannelModel("massai", "doubao-seed-tts-3.0"));
});

test("old user keeps chosen defaults and gains seed channel", () => {
    const own = createModelChannel({
        id: "mine",
        name: "我的渠道",
        baseUrl: "https://example.com",
        apiKey: "sk-test",
        models: ["my-text", "my-image"],
        modelCosts: [
            { model: "my-text", capability: "text", protocol: "chat-completion", billingMode: "token", unitPriceMicrocredits: 0 },
            { model: "my-image", capability: "image", protocol: "openai-image", billingMode: "fixed_request", unitPriceMicrocredits: 0 },
        ],
    });
    const config = applyMassaiSeed({
        ...defaultConfig,
        channels: [own],
        textModel: "mine::my-text",
        imageModel: "mine::my-image",
        videoModel: "",
        audioModel: "gone::missing",
    });
    expect(massaiChannel(config)).toBeTruthy();
    expect(config.textModel).toBe("mine::my-text");
    expect(config.imageModel).toBe("mine::my-image");
    // 空/失效默认才落到 massai 默认。
    expect(config.videoModel).toBe(encodeChannelModel("massai", MASSAI_DEFAULT_MODELS.video));
    expect(config.audioModel).toBe(encodeChannelModel("massai", MASSAI_DEFAULT_MODELS.audio));
});

test("existing massai channel is patched without overwriting key or edits", () => {
    const existing = createModelChannel({
        id: "massai",
        name: "我改过的名字",
        baseUrl: "https://api.vv666.ai",
        apiKey: "sk-user-own",
        models: ["gemini-3.8-flash", "custom-model"],
        modelCosts: [{ model: "gemini-3.8-flash", displayName: "用户改名", capability: "text", protocol: "chat-completion", billingMode: "token", unitPriceMicrocredits: 123 }],
    });
    const config = applyMassaiSeed({ ...defaultConfig, channels: [existing], massaiSeedVersion: 1 });
    const channel = massaiChannel(config)!;
    expect(channel.apiKey).toBe("sk-user-own");
    expect(channel.name).toBe("我改过的名字");
    for (const candidate of MASSAI_CANDIDATES) expect(channel.models).toContain(candidate.model);
    expect(channel.models).toContain("custom-model");
    const edited = channel.modelCosts?.find((item) => item.model === "gemini-3.8-flash");
    expect(edited?.displayName).toBe("用户改名");
    expect(edited?.unitPriceMicrocredits).toBe(123);
    expect(channel.modelCosts?.some((item) => item.model === "gpt-image-2.5")).toBe(true);
});

test("deleted seed channel does not resurrect", () => {
    const seeded = applyMassaiSeed({ ...defaultConfig, channels: [] });
    const deleted: AiConfig = { ...seeded, channels: seeded.channels.filter((channel) => channel.id !== MASSAI_CHANNEL_ID) };
    const after = applyMassaiSeed(deleted);
    expect(massaiChannel(after)).toBeUndefined();
    expect(after.massaiSeedDismissed).toBe(true);
    // dismissed 后反复 normalize/注入都不复活。
    const again = applyMassaiSeed(normalizeConfigSnapshot({ config: after }).config);
    expect(massaiChannel(again)).toBeUndefined();
    const dismissed = applyMassaiSeed({ ...defaultConfig, channels: [], massaiSeedDismissed: true });
    expect(massaiChannel(dismissed)).toBeUndefined();
});

test("seed survives normalize round-trip with defaults intact", () => {
    const seeded = applyMassaiSeed({ ...defaultConfig, channels: [] });
    const normalized = normalizeConfigSnapshot({ config: seeded }).config;
    expect(massaiChannel(normalized)?.models).toHaveLength(MASSAI_CANDIDATES.length);
    expect(normalized.imageModel).toBe(encodeChannelModel("massai", MASSAI_DEFAULT_MODELS.image));
    expect(normalized.massaiSeedVersion).toBe(1);
    // normalize 本身不注入：无种子标记的配置保持原样（团队/过滤视图不带回种子）。
    const plain = normalizeConfigSnapshot({ config: { ...defaultConfig, channels: [] } }).config;
    expect(massaiChannel(plain)).toBeUndefined();
});

test("createModelChannel preserves capabilities and modelCosts", () => {
    const channel = createModelChannel({
        id: "x",
        capabilities: ["text", "image"],
        modelAliases: { old: "new" },
        models: ["m1"],
        modelCosts: [{ model: "m1", capability: "text", protocol: "massai-video", billingMode: "token", unitPriceMicrocredits: 0 }],
    });
    expect(channel.capabilities).toEqual(["text", "image"]);
    expect(channel.modelAliases).toEqual({ old: "new" });
    expect(channel.modelCosts?.[0].protocol).toBe("massai-video");
});
