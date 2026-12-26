import type { MassaiCatalogModel } from "@/lib/massai-catalog";
import { http } from "@/services/api/request";

/**
 * MassAI 模型广场后端接口（/api/massai/*）。
 * 用户密钥只经 X-MassAI-Key 头随请求发给自部署后端，不进 URL、不落服务端存储。
 */

export type MassaiCatalogResponse = {
    source: "user" | "demo";
    total: number;
    models: MassaiCatalogModel[];
};

export type MassaiPricingItem = {
    model: string;
    source?: string;
    billingMethod?: string;
    basePrice?: number;
    minPrice?: number;
    inputTokenPrice?: number;
    outputTokenPrice?: number;
    successRate?: number;
    avgResponseSeconds?: number;
    groupCount?: number;
    error?: string;
};

export type MassaiAccount = {
    balance: number;
    unit: string;
    quota: { limit: number; remaining: number; used: number };
    usage30d: { cost: number; count: number; successCount: number; failedCount: number };
};

function keyHeaders(apiKey?: string) {
    const key = apiKey?.trim();
    return key ? { headers: { "X-MassAI-Key": key } } : undefined;
}

/** 目录：带用户密钥优先；无密钥时后端可能用演示密钥，业务错误 reason=massai_key_missing。 */
export function fetchMassaiCatalog(apiKey?: string, signal?: AbortSignal) {
    return http.get<MassaiCatalogResponse>("/massai/catalog", { ...keyHeaders(apiKey), signal });
}

/** 批量价格：单次最多 24 个模型（与广场分页一致）。 */
export function fetchMassaiPricing(models: string[], apiKey?: string, signal?: AbortSignal) {
    return http.post<{ items: MassaiPricingItem[] }>("/massai/pricing/batch", { models: models.slice(0, 24) }, { ...keyHeaders(apiKey), signal });
}

export function fetchMassaiAccount(apiKey: string, signal?: AbortSignal) {
    return http.get<MassaiAccount>("/massai/account", { ...keyHeaders(apiKey), signal });
}
