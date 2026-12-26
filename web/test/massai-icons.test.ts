import { describe, expect, test } from "bun:test";

import { MASSAI_STATIC_CATALOG } from "../src/lib/massai-catalog";
import { massaiFallbackAvatar, massaiIconSource } from "../src/lib/massai-icons";

describe("massaiIconSource", () => {
    test("静态目录 220 个模型的图标全部映射到本地打包文件", () => {
        expect(MASSAI_STATIC_CATALOG.length).toBe(220);
        for (const model of MASSAI_STATIC_CATALOG) {
            const source = massaiIconSource(model.icon);
            expect(source?.src.startsWith("/massai-icons/")).toBe(true);
        }
    });

    test("同名图标换域名仍命中本地，未知图标保留外链，空图标返回 null", () => {
        expect(massaiIconSource("https://example.com/doubao.svg")?.src).toBe("/massai-icons/doubao.svg");
        expect(massaiIconSource("https://example.com/brand-new.svg")?.src).toBe("https://example.com/brand-new.svg");
        expect(massaiIconSource("")).toBeNull();
        expect(massaiIconSource(undefined)).toBeNull();
    });

    test("纯白色字形图标标记反色", () => {
        expect(massaiIconSource("https://cc-hk-1472653204.cos.ap-hongkong.myqcloud.com/openai.svg")?.invert).toBe(true);
        expect(massaiIconSource("https://cos.lingkeai.vip/doubao.svg")?.invert).toBe(false);
    });
});

describe("massaiFallbackAvatar", () => {
    test("生成首字母与渐变背景且结果稳定", () => {
        const avatar = massaiFallbackAvatar("some-new-model", "New Model");
        expect(avatar.letter).toBe("N");
        expect(avatar.background).toContain("linear-gradient");
        expect(massaiFallbackAvatar("some-new-model", "New Model")).toEqual(avatar);
    });
});
