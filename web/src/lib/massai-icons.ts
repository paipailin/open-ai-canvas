/**
 * MassAI 模型图标本地化：目录接口返回的 icon 是外部 CDN 外链，部署环境未必可达，
 * 已知图标随仓库打包在 web/public/massai-icons/，广场优先用本地文件。
 * 未知图标（动态目录新增模型）先尝试外链，加载失败由页面兜底为字母头像。
 */
const LOCAL_ICON_BY_URL: Record<string, string> = {
    "https://cc-hk-1472653204.cos.ap-hongkong.myqcloud.com/claude.svg": "claude.svg",
    "https://cc-hk-1472653204.cos.ap-hongkong.myqcloud.com/gemini.svg": "gemini.svg",
    "https://cc-hk-1472653204.cos.ap-hongkong.myqcloud.com/grok.svg": "grok.svg",
    "https://cc-hk-1472653204.cos.ap-hongkong.myqcloud.com/muse-ai.svg": "muse-ai.svg",
    "https://cc-hk-1472653204.cos.ap-hongkong.myqcloud.com/openai.svg": "openai.svg",
    "https://cos.lingkeai.vip/Mj.svg": "mj.svg",
    "https://cos.lingkeai.vip/PixVerse.svg": "pixverse.svg",
    "https://cos.lingkeai.vip/banana.svg": "banana.svg",
    "https://cos.lingkeai.vip/coze.svg": "coze.svg",
    "https://cos.lingkeai.vip/deepseek.svg": "deepseek.svg",
    "https://cos.lingkeai.vip/doubao.svg": "doubao.svg",
    "https://cos.lingkeai.vip/glm.svg": "glm.svg",
    "https://cos.lingkeai.vip/happyhorse-official.png": "happyhorse-official.png",
    "https://cos.lingkeai.vip/happywan.svg": "happywan.svg",
    "https://cos.lingkeai.vip/hunyuan.svg": "hunyuan.svg",
    "https://cos.lingkeai.vip/jimeng.svg": "jimeng.svg",
    "https://cos.lingkeai.vip/kimi.svg": "kimi.svg",
    "https://cos.lingkeai.vip/kling.svg": "kling.svg",
    "https://cos.lingkeai.vip/magi.svg": "magi.svg",
    "https://cos.lingkeai.vip/mimo_bai.svg": "mimo_bai.svg",
    "https://cos.lingkeai.vip/minimax.svg": "minimax.svg",
    "https://cos.lingkeai.vip/qwen.svg": "qwen.svg",
    "https://cos.lingkeai.vip/step.svg": "step.svg",
    "https://cos.lingkeai.vip/uploads/2026.07/23/20260723022627_afed8e9e83001476.svg": "suno.svg",
    "https://cos.lingkeai.vip/video-enhance.svg": "video-enhance.svg",
    "https://cos.lingkeai.vip/vidu-icon.svg": "vidu-icon.svg",
    "https://os.cc888.ai/claude.svg": "claude-alt.svg",
    "https://os.cc888.ai/gemini.svg": "gemini-alt.svg",
};

const LOCAL_ICON_FILES = new Set(Object.values(LOCAL_ICON_BY_URL));

/** 纯白色字形的图标，在浅色卡片上需反色才可见。 */
const WHITE_GLYPH_ICONS = new Set(["openai.svg", "grok.svg", "mj.svg", "mimo_bai.svg", "step.svg", "vidu-icon.svg"]);

export type MassaiIconSource = { src: string; invert: boolean } | null;

/** 解析模型图标：已知外链 -> 本地打包文件；同名文件换域名也命中本地；未知 -> 原外链尝试加载。 */
export function massaiIconSource(iconUrl: string | undefined): MassaiIconSource {
    const url = (iconUrl || "").trim();
    if (!url) return null;
    const mapped = LOCAL_ICON_BY_URL[url];
    if (mapped) return { src: `/massai-icons/${mapped}`, invert: WHITE_GLYPH_ICONS.has(mapped) };
    const basename = url.split(/[?#]/)[0].split("/").pop()?.toLowerCase() || "";
    if (LOCAL_ICON_FILES.has(basename)) return { src: `/massai-icons/${basename}`, invert: WHITE_GLYPH_ICONS.has(basename) };
    return { src: url, invert: false };
}

const FALLBACK_GRADIENTS = [
    ["#6366f1", "#8b5cf6"],
    ["#0ea5e9", "#2563eb"],
    ["#f59e0b", "#ef4444"],
    ["#10b981", "#059669"],
    ["#ec4899", "#8b5cf6"],
    ["#f97316", "#db2777"],
    ["#06b6d4", "#3b82f6"],
    ["#84cc16", "#16a34a"],
] as const;

/** 兜底头像：按模型名哈希选品牌色渐变 + 首字母，图标缺失/加载失败时使用，绝不留空白。 */
export function massaiFallbackAvatar(modelName: string, displayName: string): { letter: string; background: string } {
    let hash = 0;
    for (let index = 0; index < modelName.length; index += 1) hash = (hash * 31 + modelName.charCodeAt(index)) | 0;
    const [from, to] = FALLBACK_GRADIENTS[Math.abs(hash) % FALLBACK_GRADIENTS.length];
    const letter = (displayName.trim().slice(0, 1) || modelName.slice(0, 1) || "M").toUpperCase();
    return { letter, background: `linear-gradient(135deg, ${from}, ${to})` };
}
