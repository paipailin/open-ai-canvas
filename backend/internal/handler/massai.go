package handler

import (
	"yingce/backend/internal/model"
	"yingce/backend/internal/service"

	"github.com/gin-gonic/gin"
)

// RegisterMassaiRoutes 注册 MassAI 模型广场只读中转接口。
// 用户密钥经 X-MassAI-Key 头传入，不进 URL、不落服务端存储；
// 目录/价格无用户密钥时后端可用演示密钥，余额/用量只认用户密钥。
func RegisterMassaiRoutes(r *gin.RouterGroup, svc *service.Service) {
	r.GET("/massai/catalog", withUser(svc, func(c *gin.Context, user *model.User) {
		catalog, err := svc.MassaiCatalog(c.Request.Context(), c.GetHeader("X-MassAI-Key"))
		if err != nil {
			failService(c, err)
			return
		}
		ok(c, catalog)
	}))
	r.GET("/massai/pricing", withUser(svc, func(c *gin.Context, user *model.User) {
		item, err := svc.MassaiPricing(c.Request.Context(), c.GetHeader("X-MassAI-Key"), c.Query("model"))
		if err != nil {
			failService(c, err)
			return
		}
		ok(c, item)
	}))
	r.POST("/massai/pricing/batch", withUser(svc, func(c *gin.Context, user *model.User) {
		var req struct {
			Models []string `json:"models"`
		}
		if err := decodeStrictJSON(c, &req, 16<<10); err != nil {
			failBind(c, err)
			return
		}
		items, err := svc.MassaiPricingBatch(c.Request.Context(), c.GetHeader("X-MassAI-Key"), req.Models)
		if err != nil {
			failService(c, err)
			return
		}
		ok(c, gin.H{"items": items})
	}))
	r.GET("/massai/account", withUser(svc, func(c *gin.Context, user *model.User) {
		account, err := svc.MassaiAccount(c.Request.Context(), c.GetHeader("X-MassAI-Key"))
		if err != nil {
			failService(c, err)
			return
		}
		ok(c, account)
	}))
}
