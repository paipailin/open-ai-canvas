package app

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"yingce/backend/internal/kernel"
)

// MassAI 聚合站只读中转：目录/价格可用演示密钥（环境变量注入），
// 余额/用量只允许用户自己的密钥。演示密钥绝不用于生成、绝不查余额，
// 且不出现在日志、响应与缓存键原文中。上游地址固定，不接受用户传入 URL。

const massaiDefaultBaseURL = "https://api.vv666.ai"

// 测试可注入假上游；生产固定为 MassAI API 域名。
var massaiBaseURL = massaiDefaultBaseURL

var massaiModelPattern = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9._\-+]{0,127}$`)

type MassaiCatalogModel struct {
	Name        string   `json:"name"`
	DisplayName string   `json:"displayName"`
	Type        string   `json:"type"`
	Description string   `json:"description"`
	Tags        []string `json:"tags"`
	Icon        string   `json:"icon"`
}

type MassaiCatalog struct {
	Source string               `json:"source"`
	Total  int                  `json:"total"`
	Models []MassaiCatalogModel `json:"models"`
}

type MassaiPricingItem struct {
	Model              string  `json:"model"`
	Source             string  `json:"source,omitempty"`
	BillingMethod      string  `json:"billingMethod,omitempty"`
	BasePrice          float64 `json:"basePrice,omitempty"`
	MinPrice           float64 `json:"minPrice,omitempty"`
	InputTokenPrice    float64 `json:"inputTokenPrice,omitempty"`
	OutputTokenPrice   float64 `json:"outputTokenPrice,omitempty"`
	SuccessRate        float64 `json:"successRate,omitempty"`
	AvgResponseSeconds float64 `json:"avgResponseSeconds,omitempty"`
	GroupCount         int     `json:"groupCount,omitempty"`
	Error              string  `json:"error,omitempty"`
}

type MassaiAccount struct {
	Balance float64 `json:"balance"`
	Unit    string  `json:"unit"`
	Quota   struct {
		Limit     float64 `json:"limit"`
		Remaining float64 `json:"remaining"`
		Used      float64 `json:"used"`
	} `json:"quota"`
	Usage30d struct {
		Cost         float64 `json:"cost"`
		Count        float64 `json:"count"`
		SuccessCount float64 `json:"successCount"`
		FailedCount  float64 `json:"failedCount"`
	} `json:"usage30d"`
}

type massaiCacheEntry struct {
	expires time.Time
	value   any
}

var massaiCache = struct {
	sync.Mutex
	items map[string]massaiCacheEntry
}{items: map[string]massaiCacheEntry{}}

func massaiCacheGet(key string) (any, bool) {
	massaiCache.Lock()
	defer massaiCache.Unlock()
	entry, ok := massaiCache.items[key]
	if !ok || time.Now().After(entry.expires) {
		return nil, false
	}
	return entry.value, true
}

func massaiCacheSet(key string, value any, ttl time.Duration) {
	massaiCache.Lock()
	defer massaiCache.Unlock()
	if len(massaiCache.items) > 4096 {
		massaiCache.items = map[string]massaiCacheEntry{}
	}
	massaiCache.items[key] = massaiCacheEntry{expires: time.Now().Add(ttl), value: value}
}

func massaiKeyMissingError() error {
	return &kernel.AppError{
		Status:  http.StatusPreconditionFailed,
		Code:    http.StatusPreconditionFailed,
		Reason:  kernel.ReasonMassaiKeyMissing,
		Message: "尚未填入 MassAI 密钥",
	}
}

// massaiResolveKey 返回 (密钥, 来源)。用户密钥优先；无用户密钥时回落演示密钥。
func massaiResolveKey(userKey string) (string, string, error) {
	if key := strings.TrimSpace(userKey); key != "" {
		return key, "user", nil
	}
	if key := strings.TrimSpace(os.Getenv("MASSAI_DEMO_PRICING_KEY")); key != "" {
		return key, "demo", nil
	}
	return "", "", massaiKeyMissingError()
}

func massaiKeyFingerprint(key string) string {
	sum := sha256.Sum256([]byte(key))
	return hex.EncodeToString(sum[:8])
}

func massaiGetJSON(ctx context.Context, path string, key string, out any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, massaiBaseURL+path, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("Accept", "application/json")
	ApplyDefaultOutboundHeaders(req)
	resp, err := OutboundHTTPClient(15 * time.Second).Do(req)
	if err != nil {
		return &kernel.AppError{Status: http.StatusBadGateway, Code: http.StatusBadGateway, Reason: kernel.ReasonBadGateway, Message: "MassAI 服务暂时不可用，请稍后重试", Cause: err}
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return err
	}
	if resp.StatusCode == http.StatusUnauthorized || resp.StatusCode == http.StatusForbidden {
		return &kernel.AppError{Status: http.StatusUnauthorized, Code: http.StatusUnauthorized, Reason: kernel.ReasonUnauthorized, Message: "MassAI 密钥无效，请检查后重新填入"}
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return &kernel.AppError{Status: http.StatusBadGateway, Code: http.StatusBadGateway, Reason: kernel.ReasonBadGateway, Message: fmt.Sprintf("MassAI 接口返回异常（%d）", resp.StatusCode)}
	}
	if err := json.Unmarshal(body, out); err != nil {
		return &kernel.AppError{Status: http.StatusBadGateway, Code: http.StatusBadGateway, Reason: kernel.ReasonBadGateway, Message: "MassAI 接口返回无法解析", Cause: err}
	}
	return nil
}

func massaiFloat(v any) float64 {
	switch value := v.(type) {
	case float64:
		return value
	case string:
		parsed, _ := strconv.ParseFloat(strings.TrimSpace(value), 64)
		return parsed
	case json.Number:
		parsed, _ := value.Float64()
		return parsed
	case bool:
		if value {
			return 1
		}
	}
	return 0
}

func massaiString(v any) string {
	if s, ok := v.(string); ok {
		return s
	}
	return ""
}

func massaiBool(v any) bool {
	switch value := v.(type) {
	case bool:
		return value
	case string:
		return strings.EqualFold(value, "true")
	}
	return false
}

// MassaiCatalog 拉取 220 模型目录（用户或演示密钥），缓存 30 分钟。
func (s *Service) MassaiCatalog(ctx context.Context, userKey string) (*MassaiCatalog, error) {
	key, source, err := massaiResolveKey(userKey)
	if err != nil {
		return nil, err
	}
	cacheKey := "catalog:" + source + ":" + massaiKeyFingerprint(key)
	if cached, ok := massaiCacheGet(cacheKey); ok {
		return cached.(*MassaiCatalog), nil
	}
	var raw struct {
		Total  int              `json:"total"`
		Models []map[string]any `json:"models"`
	}
	if err := massaiGetJSON(ctx, "/v1/skills/models", key, &raw); err != nil {
		return nil, err
	}
	catalog := &MassaiCatalog{Source: source, Total: raw.Total, Models: []MassaiCatalogModel{}}
	for _, item := range raw.Models {
		tags := []string{}
		if list, ok := item["tags"].([]any); ok {
			for _, tag := range list {
				if s := massaiString(tag); s != "" {
					tags = append(tags, s)
				}
			}
		}
		catalog.Models = append(catalog.Models, MassaiCatalogModel{
			Name:        massaiString(item["name"]),
			DisplayName: massaiString(item["display_name"]),
			Type:        massaiString(item["type"]),
			Description: massaiString(item["description"]),
			Tags:        tags,
			Icon:        massaiString(item["icon"]),
		})
	}
	if catalog.Total == 0 {
		catalog.Total = len(catalog.Models)
	}
	massaiCacheSet(cacheKey, catalog, 30*time.Minute)
	return catalog, nil
}

// MassaiPricing 单模型价格：从启用渠道分组中选最低价组归一化，缓存 10 分钟。
func (s *Service) MassaiPricing(ctx context.Context, userKey string, model string) (*MassaiPricingItem, error) {
	model = strings.TrimSpace(model)
	if !massaiModelPattern.MatchString(model) {
		return nil, kernel.BadAuthRequest("模型 ID 不合法")
	}
	key, source, err := massaiResolveKey(userKey)
	if err != nil {
		return nil, err
	}
	cacheKey := "pricing:" + source + ":" + massaiKeyFingerprint(key) + ":" + model
	if cached, ok := massaiCacheGet(cacheKey); ok {
		return cached.(*MassaiPricingItem), nil
	}
	var raw struct {
		ChannelGroups []map[string]any `json:"channel_groups"`
	}
	path := "/v1/skills/models/" + url.PathEscape(model) + "/pricing?status=active"
	if err := massaiGetJSON(ctx, path, key, &raw); err != nil {
		return nil, err
	}
	groups := make([]map[string]any, 0, len(raw.ChannelGroups))
	for _, group := range raw.ChannelGroups {
		if massaiBool(group["is_active"]) {
			groups = append(groups, group)
		}
	}
	if len(groups) == 0 {
		groups = raw.ChannelGroups
	}
	if len(groups) == 0 {
		return &MassaiPricingItem{Model: model, Source: source, Error: "暂无可用价格"}, nil
	}
	priceOf := func(group map[string]any) float64 {
		if min := massaiFloat(group["min_price"]); min > 0 {
			return min
		}
		if base := massaiFloat(group["base_price"]); base > 0 {
			return base
		}
		return massaiFloat(group["input_token_price"]) + massaiFloat(group["output_token_price"])
	}
	sort.SliceStable(groups, func(i, j int) bool { return priceOf(groups[i]) < priceOf(groups[j]) })
	best := groups[0]
	item := &MassaiPricingItem{
		Model:              model,
		Source:             source,
		BillingMethod:      massaiString(best["billing_method"]),
		BasePrice:          massaiFloat(best["base_price"]),
		MinPrice:           massaiFloat(best["min_price"]),
		InputTokenPrice:    massaiFloat(best["input_token_price"]),
		OutputTokenPrice:   massaiFloat(best["output_token_price"]),
		SuccessRate:        massaiFloat(best["success_rate_24h"]),
		AvgResponseSeconds: massaiFloat(best["avg_response_seconds"]),
		GroupCount:         len(groups),
	}
	massaiCacheSet(cacheKey, item, 10*time.Minute)
	return item, nil
}

// MassaiPricingBatch 批量价格：最多 24 个，限并发，单项失败不拖垮整批。
func (s *Service) MassaiPricingBatch(ctx context.Context, userKey string, models []string) ([]MassaiPricingItem, error) {
	if len(models) > 24 {
		models = models[:24]
	}
	if _, _, err := massaiResolveKey(userKey); err != nil {
		return nil, err
	}
	items := make([]MassaiPricingItem, len(models))
	sem := make(chan struct{}, 6)
	var wg sync.WaitGroup
	for i, model := range models {
		wg.Add(1)
		go func(index int, name string) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			item, err := s.MassaiPricing(ctx, userKey, name)
			if err != nil {
				items[index] = MassaiPricingItem{Model: strings.TrimSpace(name), Error: "价格查询失败"}
				return
			}
			items[index] = *item
		}(i, model)
	}
	wg.Wait()
	return items, nil
}

// MassaiAccount 余额与 30 天用量：只允许用户自己的密钥，绝不回落演示密钥。
func (s *Service) MassaiAccount(ctx context.Context, userKey string) (*MassaiAccount, error) {
	key := strings.TrimSpace(userKey)
	if key == "" {
		return nil, massaiKeyMissingError()
	}
	var balanceRaw map[string]any
	var usageRaw map[string]any
	var balanceErr, usageErr error
	var wg sync.WaitGroup
	wg.Add(2)
	go func() {
		defer wg.Done()
		balanceErr = massaiGetJSON(ctx, "/v1/skills/balance", key, &balanceRaw)
	}()
	go func() {
		defer wg.Done()
		usageErr = massaiGetJSON(ctx, "/v1/skills/usage?days=30&limit=1", key, &usageRaw)
	}()
	wg.Wait()
	if balanceErr != nil {
		return nil, balanceErr
	}
	account := &MassaiAccount{
		Balance: massaiFloat(balanceRaw["balance"]),
		Unit:    massaiString(balanceRaw["unit"]),
	}
	if account.Unit == "" {
		account.Unit = "算力"
	}
	if quota, ok := balanceRaw["api_key_quota"].(map[string]any); ok {
		account.Quota.Limit = massaiFloat(quota["limit"])
		account.Quota.Remaining = massaiFloat(quota["remaining"])
		account.Quota.Used = massaiFloat(quota["used"])
	}
	if usageErr == nil {
		if total, ok := usageRaw["grand_total"].(map[string]any); ok {
			account.Usage30d.Cost = massaiFloat(total["cost"])
			account.Usage30d.Count = massaiFloat(total["count"])
			account.Usage30d.SuccessCount = massaiFloat(total["success_count"])
			account.Usage30d.FailedCount = massaiFloat(total["failed_count"])
		}
	}
	return account, nil
}
