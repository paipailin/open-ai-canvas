import { useQuery } from "@tanstack/react-query";
import { App, Button, Input, Segmented, Spin, Tag } from "antd";
import { Check, ExternalLink, KeyRound, Plus, Store } from "lucide-react";
import { useMemo, useState } from "react";

import { CollectionGrid, PageHeader, PaginationBar, WorkspacePage } from "@/components/layout/workspace-page";
import { ListSearchInput } from "@/components/ui/base/list-search-input";
import { AppModal } from "@/components/ui/product/app-modal";
import { MASSAI_STATIC_CATALOG, type MassaiCatalogModel, type MassaiCatalogType } from "@/lib/massai-catalog";
import { massaiFallbackAvatar, massaiIconSource } from "@/lib/massai-icons";
import { createMassaiSeedChannel, isMassaiChannel, massaiCandidate, massaiCapabilityForType, massaiCatalogModelCost, MASSAI_API_BASE_URL, MASSAI_CHANNEL_ID, MASSAI_PRICING_URL, MASSAI_SITE_URL } from "@/lib/massai-preset";
import { fetchMassaiAccount, fetchMassaiCatalog, fetchMassaiPricing, type MassaiPricingItem } from "@/services/api/massai";
import { ApiError } from "@/services/api/request";
import { encodeChannelModel, useConfigStore, type AiConfig, type ModelCapability, type ModelChannel } from "@/stores/use-config-store";

const PAGE_SIZE = 24;

type CategoryTab = "all" | MassaiCatalogType;

const CATEGORY_LABELS: Record<MassaiCatalogType, string> = { chat: "聊天", image: "图片", video: "视频", audio: "音频" };
const DEFAULT_FIELD: Record<ModelCapability, "textModel" | "imageModel" | "videoModel" | "audioModel"> = {
    text: "textModel",
    image: "imageModel",
    video: "videoModel",
    audio: "audioModel",
};

/** queryKey 里不放密钥原文，只放不可逆指纹区分不同密钥的缓存。 */
function keyFingerprint(apiKey: string) {
    let hash = 0;
    for (let index = 0; index < apiKey.length; index += 1) hash = (hash * 31 + apiKey.charCodeAt(index)) | 0;
    return apiKey ? `k${hash}` : "anon";
}

/** 模型头像：优先本地打包图标，未知图标尝试外链，缺失/失败兜底品牌色字母头像，不留空白。 */
function ModelIcon({ entry }: { entry: MassaiCatalogModel }) {
    const source = massaiIconSource(entry.icon);
    const [failedSrc, setFailedSrc] = useState("");
    if (!source || failedSrc === source.src) {
        const avatar = massaiFallbackAvatar(entry.name, entry.displayName);
        return (
            <span className="grid size-11 shrink-0 place-items-center rounded-[var(--r-md)] text-base font-bold text-white shadow-sm" style={{ background: avatar.background }} aria-hidden>
                {avatar.letter}
            </span>
        );
    }
    return (
        <span className="grid size-11 shrink-0 place-items-center rounded-[var(--r-md)] border border-border/50 bg-muted/30" aria-hidden>
            <img src={source.src} alt="" className={`size-7 object-contain ${source.invert ? "invert" : ""}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedSrc(source.src)} />
        </span>
    );
}

function formatNumber(value: number | undefined) {
    if (value === undefined || !Number.isFinite(value)) return "—";
    return Number(value.toFixed(6)).toLocaleString("zh-CN", { maximumFractionDigits: 6 });
}

function priceText(item: MassaiPricingItem | undefined, state: { loading: boolean; keyMissing: boolean }) {
    if (state.loading) return "价格加载中…";
    if (!item) return state.keyMissing ? "填入密钥后显示价格" : "价格暂不可用";
    if (item.error) return state.keyMissing ? "填入密钥后显示价格" : "该模型价格暂不可用";
    const method = (item.billingMethod || "").toLowerCase();
    const unitPrice = item.minPrice ?? item.basePrice;
    if (method.includes("token") || item.inputTokenPrice !== undefined || item.outputTokenPrice !== undefined) {
        return `输入 ${formatNumber(item.inputTokenPrice)} · 输出 ${formatNumber(item.outputTokenPrice)} 算力`;
    }
    if (method.includes("second")) return `${formatNumber(unitPrice)} 算力/秒`;
    return `${formatNumber(unitPrice)} 算力/次`;
}

export default function MassaiPage() {
    const { message } = App.useApp();
    const config = useConfigStore((state) => state.config);
    const replaceConfig = useConfigStore((state) => state.replaceConfig);
    const channel = config.channels.find((item) => isMassaiChannel(item));
    const apiKey = channel?.apiKey.trim() || "";
    const fingerprint = keyFingerprint(apiKey);

    const [tab, setTab] = useState<CategoryTab>("all");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [keyModalOpen, setKeyModalOpen] = useState(false);
    const [keyDraft, setKeyDraft] = useState("");

    const catalogQuery = useQuery({
        queryKey: ["massai-catalog", fingerprint],
        queryFn: ({ signal }) => fetchMassaiCatalog(apiKey || undefined, signal),
        retry: false,
        staleTime: 5 * 60_000,
    });
    // 目录优先后端（用户密钥/演示密钥），失败回落 220 静态快照，广场始终可浏览。
    const models = catalogQuery.data?.models?.length ? catalogQuery.data.models : MASSAI_STATIC_CATALOG;
    const catalogSource = catalogQuery.data ? (catalogQuery.data.source === "demo" ? "演示目录" : "实时目录") : "离线目录快照";

    const accountQuery = useQuery({
        queryKey: ["massai-account", fingerprint],
        queryFn: ({ signal }) => fetchMassaiAccount(apiKey, signal),
        enabled: Boolean(apiKey),
        retry: false,
        staleTime: 60_000,
    });

    const counts = useMemo(() => {
        const result: Record<CategoryTab, number> = { all: models.length, chat: 0, image: 0, video: 0, audio: 0 };
        for (const model of models) result[model.type] += 1;
        return result;
    }, [models]);

    const filtered = useMemo(() => {
        const keyword = search.trim().toLowerCase();
        const matched = models.filter((model) => {
            if (tab !== "all" && model.type !== tab) return false;
            if (!keyword) return true;
            return [model.name, model.displayName, model.description, ...(model.tags || [])].join(" ").toLowerCase().includes(keyword);
        });
        // 精选默认/备选置顶（默认在前），其余保持目录原序。
        const rank = (model: MassaiCatalogModel) => {
            const candidate = massaiCandidate(model.name);
            if (!candidate) return 2;
            return candidate.isDefault ? 0 : 1;
        };
        return matched
            .map((model, index) => ({ model, index }))
            .sort((a, b) => rank(a.model) - rank(b.model) || a.index - b.index)
            .map((item) => item.model);
    }, [models, tab, search]);

    const pageModels = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const pageModelNames = pageModels.map((model) => model.name);

    const pricingQuery = useQuery({
        queryKey: ["massai-pricing", fingerprint, pageModelNames.join(",")],
        queryFn: ({ signal }) => fetchMassaiPricing(pageModelNames, apiKey || undefined, signal),
        enabled: pageModelNames.length > 0,
        retry: false,
        staleTime: 5 * 60_000,
    });
    const pricingByModel = useMemo(() => new Map((pricingQuery.data?.items || []).map((item) => [item.model, item])), [pricingQuery.data]);
    const pricingKeyMissing = !apiKey && pricingQuery.error instanceof ApiError && pricingQuery.error.reason === "massai_key_missing";

    const ensureChannel = (base: AiConfig): { config: AiConfig; channel: ModelChannel } => {
        const existing = base.channels.find((item) => isMassaiChannel(item));
        if (existing) return { config: base, channel: existing };
        const seed = createMassaiSeedChannel();
        return { config: { ...base, channels: [...base.channels, seed], massaiSeedDismissed: false }, channel: seed };
    };

    const withModelAdded = (base: AiConfig, entry: MassaiCatalogModel): AiConfig => {
        const ensured = ensureChannel(base);
        const target = ensured.channel;
        if (target.models.includes(entry.name)) return ensured.config;
        const nextChannel: ModelChannel = {
            ...target,
            models: [...target.models, entry.name],
            modelCosts: [...(target.modelCosts || []).filter((item) => item.model !== entry.name), massaiCatalogModelCost(entry)],
        };
        return { ...ensured.config, channels: ensured.config.channels.map((item) => (item.id === MASSAI_CHANNEL_ID && item.scope !== "system" ? nextChannel : item)) };
    };

    const addModel = (entry: MassaiCatalogModel) => {
        replaceConfig(withModelAdded(config, entry));
        message.success(`已添加 ${entry.displayName} 到我的模型`);
    };

    const setAsDefault = (entry: MassaiCatalogModel) => {
        const capability = massaiCapabilityForType(entry.type);
        const field = DEFAULT_FIELD[capability];
        replaceConfig({ ...withModelAdded(config, entry), [field]: encodeChannelModel(MASSAI_CHANNEL_ID, entry.name) });
        message.success(`已将 ${entry.displayName} 设为${CATEGORY_LABELS[entry.type]}默认模型`);
    };

    const saveKey = () => {
        const key = keyDraft.trim();
        if (!key) {
            message.warning("请先填入 MassAI API Key");
            return;
        }
        const ensured = ensureChannel(config);
        const nextChannel = { ...ensured.channel, apiKey: key };
        replaceConfig({
            ...ensured.config,
            channels: ensured.config.channels.map((item) => (item.id === MASSAI_CHANNEL_ID && item.scope !== "system" ? nextChannel : item)),
        });
        setKeyModalOpen(false);
        setKeyDraft("");
        message.success("MassAI 密钥已保存到本机配置");
    };

    const account = accountQuery.data;
    const currentDefaults = new Set([config.textModel, config.imageModel, config.videoModel, config.audioModel]);

    return (
        <WorkspacePage>
            <PageHeader
                title="MassAI 模型广场"
                description={`聚合 ${counts.all} 个聊天 / 图片 / 视频 / 音频模型。注册充值后填入自己的 API Key，即可在创作中直接使用。`}
                meta={
                    <Tag variant="outlined" style={{ background: "transparent" }}>
                        {catalogSource}
                    </Tag>
                }
                actions={
                    <>
                        <Button icon={<ExternalLink className="size-4" />} href={MASSAI_PRICING_URL} target="_blank" rel="noreferrer">
                            充值 / 广场
                        </Button>
                        <Button type="primary" icon={<KeyRound className="size-4" />} onClick={() => setKeyModalOpen(true)}>
                            {apiKey ? "更换密钥" : "填入密钥"}
                        </Button>
                    </>
                }
            />

            <section className="mt-4 rounded-[var(--r-lg)] border border-border/60 bg-surface p-4" aria-label="MassAI 账户状态">
                <div className="flex flex-wrap items-start gap-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-[var(--r-md)] bg-muted/40 text-foreground/70" aria-hidden>
                        <Store className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-semibold">MassAI 账户</h2>
                        {!apiKey ? (
                            <>
                                <p className="mt-1 text-xs leading-5 text-foreground/58">还没有填入密钥。先到 MassAI 注册并充值、创建 API Key，再回来填入；密钥只保存在本机浏览器配置中，生成时经自部署后端转发。</p>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    <Button size="small" type="primary" icon={<ExternalLink className="size-3.5" />} href={MASSAI_SITE_URL} target="_blank" rel="noreferrer">
                                        去 MassAI 注册获取密钥
                                    </Button>
                                    <Button size="small" onClick={() => setKeyModalOpen(true)}>
                                        已有密钥，填入
                                    </Button>
                                </div>
                            </>
                        ) : accountQuery.isLoading ? (
                            <p className="mt-2 flex items-center gap-2 text-xs text-foreground/58">
                                <Spin size="small" /> 正在读取余额与用量…
                            </p>
                        ) : account ? (
                            <div className="mt-2 flex flex-wrap gap-x-8 gap-y-2 text-xs text-foreground/58">
                                <span>
                                    余额 <strong className="text-base text-foreground">{formatNumber(account.balance)}</strong> {account.unit || "算力"}
                                </span>
                                <span>
                                    配额剩余 {formatNumber(account.quota?.remaining)} / {formatNumber(account.quota?.limit)}
                                </span>
                                <span>
                                    近 30 天消耗 {formatNumber(account.usage30d?.cost)} · 调用 {account.usage30d?.count ?? 0} 次（成功 {account.usage30d?.successCount ?? 0} / 失败 {account.usage30d?.failedCount ?? 0}）
                                </span>
                            </div>
                        ) : (
                            <p className="mt-1 text-xs leading-5 text-foreground/58">
                                密钥已填入，但余额读取失败{accountQuery.error instanceof Error ? `：${accountQuery.error.message}` : ""}。
                                <Button type="link" size="small" className="h-auto p-0 text-xs" onClick={() => void accountQuery.refetch()}>
                                    重试
                                </Button>
                            </p>
                        )}
                    </div>
                </div>
            </section>

            <div className="mt-4 flex flex-wrap items-center gap-3">
                <Segmented<CategoryTab>
                    value={tab}
                    onChange={(value) => {
                        setTab(value);
                        setPage(1);
                    }}
                    options={[
                        { label: `全部 ${counts.all}`, value: "all" },
                        { label: `聊天 ${counts.chat}`, value: "chat" },
                        { label: `图片 ${counts.image}`, value: "image" },
                        { label: `视频 ${counts.video}`, value: "video" },
                        { label: `音频 ${counts.audio}`, value: "audio" },
                    ]}
                />
                <ListSearchInput
                    className="min-w-0 sm:!w-64"
                    value={search}
                    placeholder="搜索模型名称、ID 或标签"
                    aria-label="搜索 MassAI 模型"
                    onValueChange={(value) => {
                        setSearch(value);
                        setPage(1);
                    }}
                />
                {catalogQuery.isFetching ? <Spin size="small" /> : null}
            </div>

            {pageModels.length ? (
                <CollectionGrid>
                    {pageModels.map((entry) => {
                        const candidate = massaiCandidate(entry.name);
                        const added = Boolean(channel?.models.includes(entry.name));
                        const isCurrentDefault = currentDefaults.has(encodeChannelModel(MASSAI_CHANNEL_ID, entry.name));
                        const pricing = pricingByModel.get(entry.name);
                        return (
                            <article key={entry.name} className="flex min-w-0 flex-col rounded-[var(--r-lg)] border border-border/60 bg-surface p-4">
                                <div className="flex items-start gap-3">
                                    <ModelIcon entry={entry} />
                                    <div className="min-w-0 flex-1">
                                        <h3 className="truncate text-sm font-semibold" title={entry.displayName}>
                                            {entry.displayName}
                                        </h3>
                                        <p className="truncate font-mono text-[var(--fs-tiny)] text-foreground/48" title={entry.name}>
                                            {entry.name}
                                        </p>
                                    </div>
                                    <Tag variant="outlined" style={{ background: "transparent" }} className="shrink-0">
                                        {CATEGORY_LABELS[entry.type]}
                                    </Tag>
                                </div>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    {candidate?.isDefault ? <Tag color="gold">精选默认</Tag> : candidate ? <Tag color="blue">精选备选</Tag> : null}
                                    {isCurrentDefault ? <Tag color="green">当前默认</Tag> : null}
                                    {(entry.tags || []).slice(0, 3).map((tag) => (
                                        <Tag key={tag} variant="outlined" style={{ background: "transparent" }}>
                                            {tag}
                                        </Tag>
                                    ))}
                                </div>
                                <p className="mt-2 line-clamp-3 min-h-12 text-xs leading-5 text-foreground/58">{entry.description || "暂无描述"}</p>
                                <div className="mt-3 border-t border-border/50 pt-3">
                                    <p className="text-sm font-semibold">{priceText(pricing, { loading: pricingQuery.isLoading, keyMissing: pricingKeyMissing })}</p>
                                    {pricing && !pricing.error ? (
                                        <p className="mt-1 text-[var(--fs-tiny)] text-foreground/48">
                                            {pricing.successRate !== undefined ? `成功率 ${formatNumber(pricing.successRate <= 1 ? pricing.successRate * 100 : pricing.successRate)}%` : ""}
                                            {pricing.avgResponseSeconds !== undefined ? ` · 平均 ${formatNumber(pricing.avgResponseSeconds)}s` : ""}
                                            {pricing.groupCount !== undefined ? ` · ${pricing.groupCount} 个渠道组` : ""}
                                        </p>
                                    ) : null}
                                </div>
                                <div className="mt-3 flex gap-2">
                                    <Button size="small" type={isCurrentDefault ? "default" : "primary"} disabled={isCurrentDefault} icon={isCurrentDefault ? <Check className="size-3.5" /> : undefined} onClick={() => setAsDefault(entry)}>
                                        {isCurrentDefault ? "已是默认" : "设为默认"}
                                    </Button>
                                    <Button size="small" disabled={added} icon={added ? <Check className="size-3.5" /> : <Plus className="size-3.5" />} onClick={() => addModel(entry)}>
                                        {added ? "已添加" : "添加到我的模型"}
                                    </Button>
                                </div>
                            </article>
                        );
                    })}
                </CollectionGrid>
            ) : (
                <div className="mt-10 text-center text-sm text-foreground/58">没有匹配的模型，换个关键词试试。</div>
            )}

            <PaginationBar current={page} pageSize={PAGE_SIZE} total={filtered.length} itemLabel="个模型" pageSizeOptions={[PAGE_SIZE]} onChange={(nextPage) => setPage(nextPage)} />

            <AppModal open={keyModalOpen} title="填入 MassAI API Key" okText="保存密钥" cancelText="取消" onOk={saveKey} onCancel={() => setKeyModalOpen(false)}>
                <div className="space-y-3">
                    <p className="text-xs leading-5 text-foreground/58">
                        还没有密钥？先到{" "}
                        <a href={MASSAI_SITE_URL} target="_blank" rel="noreferrer" className="font-semibold text-primary">
                            MassAI 注册
                        </a>{" "}
                        并充值，在站内创建 API Key 后回到这里填入。调用地址已预置为 {MASSAI_API_BASE_URL}，无需填写。密钥只保存在本机浏览器配置中。
                    </p>
                    <Input.Password value={keyDraft} onChange={(event) => setKeyDraft(event.target.value)} onPressEnter={saveKey} placeholder="粘贴 MassAI API Key" autoComplete="new-password" aria-label="MassAI API Key" />
                </div>
            </AppModal>
        </WorkspacePage>
    );
}
