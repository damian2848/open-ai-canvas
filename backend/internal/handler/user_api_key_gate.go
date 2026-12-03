package handler

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"yingce/backend/internal/model"
	"yingce/backend/internal/service"

	"github.com/gin-gonic/gin"
)

const (
	userAPIKeyContextKey     = "user_api_key_user"
	userAPIKeyGateHandledKey = "user_api_key_gate_handled"
	userAPIKeyFailPerMinute  = 30
)

// APIKeyAllowedEndpoint 描述一条允许通过个人 API Key 调用的工作台接口，
// 同时作为鉴权中间件白名单和 `/api/api-keys/endpoints` 在线文档清单的唯一数据源。
type APIKeyAllowedEndpoint struct {
	Method      string `json:"method"`
	Path        string `json:"path"`
	Category    string `json:"category"`
	Summary     string `json:"summary"`
	PublicRead  bool   `json:"publicRead,omitempty"`
}

// userAPIKeyAllowlist 严格限定个人 API Key 可访问的工作台接口：
// 覆盖「账号与余额只读查询、模型目录与报价、工作台与通用任务创建/轮询/流式读取/取消/重试、
// 参考素材分片上传/导入与成品下载、素材库只读查询」。
// 密钥管理（/api/user/api-keys*）、后台管理（/api/admin/*）、支付充值、账号改密等高风险接口一律 403 拒绝。
var userAPIKeyAllowlist = []APIKeyAllowedEndpoint{
	// 公开元信息与文档
	{Method: http.MethodGet, Path: "/api/health", Category: "meta", Summary: "服务健康检查", PublicRead: true},
	{Method: http.MethodGet, Path: "/api/health/ready", Category: "meta", Summary: "服务就绪检查", PublicRead: true},
	{Method: http.MethodGet, Path: "/api/openapi.yaml", Category: "meta", Summary: "获取 OpenAPI 3.0 YAML 规范", PublicRead: true},
	{Method: http.MethodGet, Path: "/api/openapi.json", Category: "meta", Summary: "获取 OpenAPI 3.0 JSON 规范", PublicRead: true},
	{Method: http.MethodGet, Path: "/api/docs", Category: "meta", Summary: "跳转到在线 API 文档页", PublicRead: true},
	{Method: http.MethodGet, Path: "/api/api-keys/endpoints", Category: "meta", Summary: "获取 API Key 可调用接口清单", PublicRead: true},

	// 账号与积分（只读）
	{Method: http.MethodGet, Path: "/api/auth/session", Category: "account", Summary: "校验当前 API Key 对应账号信息"},
	{Method: http.MethodGet, Path: "/api/wallet", Category: "account", Summary: "查询账号积分余额与消费/充值历史"},

	// 模型目录与报价
	{Method: http.MethodGet, Path: "/api/model-catalog", Category: "models", Summary: "获取当前账号可用系统渠道与模型目录"},
	{Method: http.MethodPost, Path: "/api/model-catalog/available", Category: "models", Summary: "按生成意图筛选可用模型"},
	{Method: http.MethodPost, Path: "/api/model-catalog/quote", Category: "models", Summary: "按渠道模型和参数预估积分费用（不扣费）"},
	{Method: http.MethodGet, Path: "/api/models", Category: "models", Summary: "获取逻辑模型目录"},
	{Method: http.MethodPost, Path: "/api/models/available", Category: "models", Summary: "按能力意图筛选逻辑模型"},
	{Method: http.MethodPost, Path: "/api/models/:id/quote", Category: "models", Summary: "逻辑模型费用预估（不扣费）"},

	// 工作台与生成任务
	{Method: http.MethodGet, Path: "/api/workbench/tools", Category: "workbench", Summary: "获取工作台工具与预设目录"},
	{Method: http.MethodGet, Path: "/api/workbench/tasks", Category: "workbench", Summary: "查询工作台任务列表"},
	{Method: http.MethodPost, Path: "/api/workbench/tasks", Category: "workbench", Summary: "创建工作台图片或视频生成任务"},
	{Method: http.MethodGet, Path: "/api/tasks", Category: "tasks", Summary: "查询任务列表"},
	{Method: http.MethodPost, Path: "/api/tasks", Category: "tasks", Summary: "创建通用生成任务（文本/图片/视频/音频）"},
	{Method: http.MethodGet, Path: "/api/tasks/:id", Category: "tasks", Summary: "查询单个任务状态与生成结果"},
	{Method: http.MethodGet, Path: "/api/tasks/:id/text-deltas", Category: "tasks", Summary: "拉取文本任务增量输出"},
	{Method: http.MethodGet, Path: "/api/tasks/:id/text-events", Category: "tasks", Summary: "SSE 订阅文本任务流式事件"},
	{Method: http.MethodPost, Path: "/api/tasks/:id/cancel", Category: "tasks", Summary: "取消排队中或运行中的任务"},
	{Method: http.MethodPost, Path: "/api/tasks/:id/retry", Category: "tasks", Summary: "重试失败或已取消的任务"},
	{Method: http.MethodPost, Path: "/api/tasks/:id/recover-media", Category: "tasks", Summary: "恢复任务媒体资源"},
	{Method: http.MethodGet, Path: "/api/tasks/:id/logs", Category: "tasks", Summary: "查询任务执行日志"},

	// 参考素材上传与成品下载
	{Method: http.MethodPost, Path: "/api/resources", Category: "resources", Summary: "上传单个参考素材（multipart/form-data）"},
	{Method: http.MethodPost, Path: "/api/resources/uploads", Category: "resources", Summary: "初始化参考素材分片上传会话"},
	{Method: http.MethodPut, Path: "/api/resources/uploads/:id/chunks/:index", Category: "resources", Summary: "上传单个原始二进制分片"},
	{Method: http.MethodPost, Path: "/api/resources/uploads/:id/complete", Category: "resources", Summary: "完成分片合并并落库为资源"},
	{Method: http.MethodPost, Path: "/api/resources/import", Category: "resources", Summary: "从公网 URL 导入参考素材"},
	{Method: http.MethodPost, Path: "/api/resources/access", Category: "resources", Summary: "批量获取资源可访问地址"},
	{Method: http.MethodGet, Path: "/api/resources", Category: "resources", Summary: "查询资源列表"},
	{Method: http.MethodGet, Path: "/api/resources/:id", Category: "resources", Summary: "查询单个资源元数据"},
	{Method: http.MethodGet, Path: "/api/resources/:id/file", Category: "resources", Summary: "下载成品或参考素材文件"},
	{Method: http.MethodHead, Path: "/api/resources/:id/file", Category: "resources", Summary: "探测成品或参考素材文件头"},
	{Method: http.MethodGet, Path: "/api/assets", Category: "assets", Summary: "查询素材库列表"},
	{Method: http.MethodGet, Path: "/api/assets/:id", Category: "assets", Summary: "查询单个素材详情"},
	{Method: http.MethodGet, Path: "/api/canvas-projects", Category: "canvas", Summary: "查询画布项目列表"},
	{Method: http.MethodGet, Path: "/api/canvas-projects/:id", Category: "canvas", Summary: "查询单个画布项目详情"},
}

func userAPIKeyAllows(method, fullPath string) (APIKeyAllowedEndpoint, bool) {
	for _, entry := range userAPIKeyAllowlist {
		if entry.Method == method && entry.Path == fullPath {
			return entry, true
		}
	}
	return APIKeyAllowedEndpoint{}, false
}

// UserAPIKeyEndpoints 返回允许 API Key 调用的工作台接口副本（排除纯公开健康/文档路由），供文档接口展示。
func UserAPIKeyEndpoints() []APIKeyAllowedEndpoint {
	out := make([]APIKeyAllowedEndpoint, 0, len(userAPIKeyAllowlist))
	for _, entry := range userAPIKeyAllowlist {
		if entry.PublicRead {
			continue
		}
		out = append(out, entry)
	}
	return out
}

// UserAPIKeyGate 解析请求头中的个人 API Key（支持 `Authorization: Bearer yck_...` 或 `X-API-Key: yck_...`），
// 将对应用户写入 Gin Context，并拦截白名单之外的接口。
// 非 yck_ 前缀的 Authorization: Bearer 请求原样放行，以兼容自定义渠道中转透传上游密钥。
func UserAPIKeyGate(svc *service.Service) gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.GetBool(userAPIKeyGateHandledKey) {
			c.Next()
			return
		}
		c.Set(userAPIKeyGateHandledKey, true)

		secret, provided, malformed := extractUserAPIKey(c.Request)
		if !provided {
			c.Next()
			return
		}

		entry, allowed := userAPIKeyAllows(c.Request.Method, c.FullPath())
		if !allowed {
			fail(c, http.StatusForbidden, errors.New("当前 API Key 仅支持工作台与生成相关接口，不允许访问此路径"))
			c.Abort()
			return
		}

		if malformed {
			if !enforceRateLimit(c, "api-key-fail:"+c.ClientIP(), userAPIKeyFailPerMinute, time.Minute) {
				c.Abort()
				return
			}
			fail(c, http.StatusUnauthorized, errors.New("API Key 格式无效，应以 "+service.UserAPIKeyPrefix+" 开头"))
			c.Abort()
			return
		}

		// 公开元信息/文档路由即使携带了 Key 也要验真伪（防止调试时误以为无效 Key 可用），
		// 除非客户端只是匿名访问公开路由（已在 !provided 分支放行）。
		user, err := svc.AuthenticateUserAPIKey(secret)
		if err != nil {
			if entry.PublicRead {
				// 公开文档与健康检查允许容错，但带错 Key 仍提示 401，方便脚本立即发现配置错误。
			}
			if !enforceRateLimit(c, "api-key-fail:"+c.ClientIP(), userAPIKeyFailPerMinute, time.Minute) {
				c.Abort()
				return
			}
			failService(c, err)
			c.Abort()
			return
		}

		// API Key 模式彻底隔离浏览器 Cookie 会话，防止后续 handler 误读网页登录态。
		c.Request.Header.Del("Cookie")
		c.Set(userAPIKeyContextKey, user)
		c.Next()
	}
}

// extractUserAPIKey 按优先级读取 X-API-Key 或 Authorization: Bearer yck_...。
// 返回值：(secret, provided, malformed)。
func extractUserAPIKey(r *http.Request) (string, bool, bool) {
	if raw := strings.TrimSpace(r.Header.Get("X-API-Key")); raw != "" {
		if !strings.HasPrefix(raw, service.UserAPIKeyPrefix) || len(raw) <= len(service.UserAPIKeyPrefix) {
			return "", true, true
		}
		return raw, true, false
	}
	authHeader := strings.TrimSpace(r.Header.Get("Authorization"))
	if authHeader == "" {
		return "", false, false
	}
	fields := strings.Fields(authHeader)
	if len(fields) != 2 || !strings.EqualFold(fields[0], "Bearer") {
		return "", false, false
	}
	token := fields[1]
	if !strings.HasPrefix(token, service.UserAPIKeyPrefix) {
		// 非本站前缀的 Bearer Token（如上游渠道 sk-xxx）原样放行。
		return "", false, false
	}
	if len(token) <= len(service.UserAPIKeyPrefix) {
		return "", true, true
	}
	return token, true, false
}

func userAPIKeyUser(c *gin.Context) (*model.User, bool) {
	value, exists := c.Get(userAPIKeyContextKey)
	if !exists {
		return nil, false
	}
	user, ok := value.(*model.User)
	if !ok || user == nil {
		return nil, false
	}
	return user, true
}
