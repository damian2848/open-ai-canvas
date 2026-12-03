package handler

import (
	"net/http"
	"sync"

	"yingce/backend/internal/service"

	"github.com/gin-gonic/gin"
	"github.com/goccy/go-yaml"
)

// RegisterCanvasAPI 注册当前公开 HTTP API。main 把它挂在 /api。前后端一起发布，不做路径版本前缀。
func RegisterCanvasAPI(api *gin.RouterGroup, svc *service.Service) {
	// 必须先于所有业务路由挂载；Gin 只把中间件应用到之后注册的路由。
	api.Use(StorageReadOnlyGuard(svc))
	api.Use(UserAPIKeyGate(svc))
	RegisterOpenAPIRoutes(api)
	RegisterUserAPIKeyRoutes(api, svc)
	RegisterAuthRoutes(api, svc)
	RegisterAppearanceRoutes(api, svc)
	RegisterFeatureAvailabilityRoutes(api, svc)
	RegisterAgentRoutes(api, svc)
	RegisterAgentMemoryRoutes(api, svc)
	RegisterMCPRoutes(api, svc)
	RegisterResponseInterceptionRoutes(api, svc)
	RegisterAdminRoutes(api, svc)
	RegisterOfficialAssetRoutes(api, svc)
	RegisterOfficialAssetRecommendationRoutes(api, svc)
	RegisterAgentLessonAdminRoutes(api, svc)
	RegisterAdminAnalyticsRoutes(api, svc)
	RegisterSiteTrafficRoutes(api, svc)
	RegisterAdminStorageRoutes(api, svc)
	RegisterAdminUpdateRoutes(api, svc)
	RegisterAdminSystemPerformanceRoutes(api, svc)
	RegisterAnnouncementRoutes(api, svc)
	RegisterFinanceRoutes(api, svc)
	RegisterCreationRoutes(api, svc)
	RegisterPaymentRoutes(api, svc)
	RegisterReferralRoutes(api, svc)
	RegisterTeamWorkspaceRoutes(api, svc)
	RegisterLibTVRoutes(api, svc)
	RegisterTapNowRoutes(api, svc)
	RegisterJimengRoutes(api, svc)
	RegisterChannelModelRoutes(api, svc)
	RegisterLogicalModelRoutes(api, svc)
	RegisterModelCatalogRoutes(api, svc)
	RegisterSystemProxyRoutes(api, svc)
	RegisterCustomRelayRoutes(api, svc)
	RegisterTaskRoutes(api, svc)
	RegisterWorkbenchRoutes(api, svc)
	RegisterEcommerceRoutes(api, svc)
	RegisterEcommerceAgentRoutes(api, svc)
	RegisterRunningHubRoutes(api, svc)
	RegisterSkillRoutes(api, svc)
	RegisterAdminSkillRoutes(api, svc)
	RegisterToolRoutes(api, svc)
	RegisterPoseLibraryRoutes(api, svc)
	RegisterInspirationFeedRoutes(api, svc)
	RegisterUserDataRoutes(api, svc)
	RegisterCanvasRealtimeRoutes(api, svc)
	RegisterChunkedUploadRoutes(api, svc)
	RegisterDiagnosticsRoutes(api, svc)
	RegisterPluginRoutes(api, svc)
	RegisterLibraryRoutes(api, svc)
	RegisterFeedbackRoutes(api, svc)
	RegisterFeishuFeedbackRoutes(api, svc)
	RegisterStorageGrantRoutes(api, svc)
	RegisterArkPortraitRoutes(api, svc)
	projectAPI := api.Group("")
	projectAPI.Use(RequireFeature(svc, service.FeatureShortDrama))
	RegisterProjectRoutes(projectAPI, svc)
	RegisterCanvasShareRoutes(api, svc)
}

var (
	openAPIJSONOnce sync.Once
	openAPIJSONSpec []byte
	openAPIJSONErr  error
)

func openAPISpecJSON() ([]byte, error) {
	openAPIJSONOnce.Do(func() {
		openAPIJSONSpec, openAPIJSONErr = yaml.YAMLToJSON(openAPISpec)
	})
	return openAPIJSONSpec, openAPIJSONErr
}

func RegisterOpenAPIRoutes(api *gin.RouterGroup) {
	api.GET("/openapi.yaml", func(c *gin.Context) {
		c.Data(http.StatusOK, "application/yaml; charset=utf-8", openAPISpec)
	})
	api.GET("/openapi.json", func(c *gin.Context) {
		payload, err := openAPISpecJSON()
		if err != nil {
			failInternal(c, http.StatusInternalServerError, err)
			return
		}
		c.Data(http.StatusOK, "application/json; charset=utf-8", payload)
	})
	api.GET("/docs", func(c *gin.Context) {
		c.Redirect(http.StatusFound, "/api-docs")
	})
}
