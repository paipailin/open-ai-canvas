package app

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func massaiTestServer(t *testing.T) *httptest.Server {
	t.Helper()
	mux := http.NewServeMux()
	mux.HandleFunc("/v1/skills/models", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") == "" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		json.NewEncoder(w).Encode(map[string]any{
			"total": 1,
			"models": []map[string]any{
				{"name": "gemini-3.8-flash", "display_name": "Gemini 3.8 flash", "type": "chat", "description": "d", "tags": []string{"fast"}, "icon": "i"},
			},
		})
	})
	mux.HandleFunc("/v1/skills/models/", func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(map[string]any{
			"channel_groups": []map[string]any{
				{"is_active": true, "billing_method": "按token", "base_price": "0", "min_price": "0", "input_token_price": "0.5", "output_token_price": "1.5", "success_rate_24h": "99", "avg_response_seconds": "2"},
				{"is_active": true, "billing_method": "按token", "base_price": "0", "min_price": "0", "input_token_price": "0.198", "output_token_price": "0.99", "success_rate_24h": "100", "avg_response_seconds": "1"},
				{"is_active": false, "billing_method": "按token", "input_token_price": "0.01", "output_token_price": "0.01"},
			},
		})
	})
	mux.HandleFunc("/v1/skills/balance", func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(map[string]any{
			"balance": "3.71", "unit": "算力",
			"api_key_quota": map[string]any{"limit": "0.1", "remaining": "0.1", "used": "0"},
		})
	})
	mux.HandleFunc("/v1/skills/usage", func(w http.ResponseWriter, r *http.Request) {
		json.NewEncoder(w).Encode(map[string]any{
			"grand_total": map[string]any{"cost": "1.2", "count": "3", "success_count": "3", "failed_count": "0"},
		})
	})
	server := httptest.NewServer(mux)
	old := massaiBaseURL
	massaiBaseURL = server.URL
	t.Cleanup(func() { massaiBaseURL = old; server.Close() })
	return server
}

func TestMassaiCatalogPricingAccount(t *testing.T) {
	massaiTestServer(t)
	svc := &Service{}
	ctx := context.Background()

	if _, err := svc.MassaiCatalog(ctx, ""); err == nil || !strings.Contains(err.Error(), "尚未填入") {
		t.Fatalf("无密钥且无演示密钥应报错，got %v", err)
	}
	t.Setenv("MASSAI_DEMO_PRICING_KEY", "demo-key-for-test")
	catalog, err := svc.MassaiCatalog(ctx, "")
	if err != nil || catalog.Source != "demo" || catalog.Total != 1 || catalog.Models[0].DisplayName != "Gemini 3.8 flash" {
		t.Fatalf("catalog=%+v err=%v", catalog, err)
	}
	item, err := svc.MassaiPricing(ctx, "", "gemini-3.8-flash")
	if err != nil || item.InputTokenPrice != 0.198 || item.GroupCount != 2 {
		t.Fatalf("pricing=%+v err=%v", item, err)
	}
	items, err := svc.MassaiPricingBatch(ctx, "user-key", []string{"gemini-3.8-flash", "bad/model"})
	if err != nil || len(items) != 2 || items[1].Error == "" {
		t.Fatalf("batch=%+v err=%v", items, err)
	}
	if _, err := svc.MassaiAccount(ctx, ""); err == nil {
		t.Fatal("account 不得回落演示密钥")
	}
	account, err := svc.MassaiAccount(ctx, "user-key")
	if err != nil || account.Balance != 3.71 || account.Usage30d.Count != 3 {
		t.Fatalf("account=%+v err=%v", account, err)
	}
}
