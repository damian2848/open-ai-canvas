package handler

import (
	"errors"
	"net/http"
	"time"

	"yingce/backend/internal/service"

	"github.com/gin-gonic/gin"
)

// RegisterUserAPIKeyRoutes 注册个人 API Key 管理接口以及公开的 API Key 可调接口清单。
// 管理接口仅允许网页登录态（Cookie）访问；使用 API Key 自身调用会被 UserAPIKeyGate 返回 403 拦截，
// 防止泄露的 Key 二次签发或删除其他 Key。
func RegisterUserAPIKeyRoutes(r *gin.RouterGroup, svc *service.Service) {
	r.GET("/api-keys/endpoints", func(c *gin.Context) {
		ok(c, gin.H{
			"prefix":    service.UserAPIKeyPrefix,
			"authModes": []string{"Authorization: Bearer <key>", "X-API-Key: <key>"},
			"endpoints": UserAPIKeyEndpoints(),
		})
	})

	group := r.Group("/user/api-keys")
	group.GET("", func(c *gin.Context) {
		user, err := currentUser(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		keys, err := svc.UserAPIKeys(user)
		if err != nil {
			failService(c, err)
			return
		}
		ok(c, gin.H{
			"keys":   keys,
			"limit":  service.MaxUserAPIKeys,
			"prefix": service.UserAPIKeyPrefix,
		})
	})
	group.POST("", func(c *gin.Context) {
		user, err := currentUser(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		if !enforceRateLimit(c, "api-key-create:"+user.ID, 10, time.Minute) {
			return
		}
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 4<<10)
		var req service.CreateUserAPIKeyRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			fail(c, http.StatusBadRequest, errors.New("请求格式错误"))
			return
		}
		created, err := svc.CreateUserAPIKey(user, req)
		if err != nil {
			failService(c, err)
			return
		}
		c.Header("Cache-Control", "no-store")
		ok(c, created)
	})
	group.DELETE("/:id", func(c *gin.Context) {
		user, err := currentUser(c, svc)
		if err != nil {
			failService(c, err)
			return
		}
		if err := svc.DeleteUserAPIKey(user, c.Param("id")); err != nil {
			failService(c, err)
			return
		}
		ok(c, gin.H{"deleted": true})
	})
}
