package handler

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"yingce/backend/internal/auth"
	"yingce/backend/internal/database"
	"yingce/backend/internal/model"
	"yingce/backend/internal/repository"
	"yingce/backend/internal/service"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func setupUserAPIKeyTestRouter(t *testing.T) (*gin.Engine, *gorm.DB, *service.Service) {
	t.Helper()
	gin.SetMode(gin.TestMode)
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	sqlDB, _ := db.DB()
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = sqlDB.Close() })
	if err := database.MigrateSchema(db); err != nil {
		t.Fatal(err)
	}
	for _, u := range []model.User{
		{ID: "user-1", Username: "alice", Email: "alice@example.invalid", Role: model.UserRoleUser, Status: model.UserStatusActive},
		{ID: "user-2", Username: "bob", Email: "bob@example.invalid", Role: model.UserRoleUser, Status: model.UserStatusActive},
		{ID: "user-disabled", Username: "disabled", Email: "disabled@example.invalid", Role: model.UserRoleUser, Status: model.UserStatusDisabled},
	} {
		if err := db.Create(&u).Error; err != nil {
			t.Fatal(err)
		}
		if err := db.Create(&model.AuthSession{
			ID:        "sess-" + u.ID,
			UserID:    u.ID,
			TokenHash: auth.HashToken("cookie-token"),
			ExpiresAt: time.Now().Add(time.Hour),
		}).Error; err != nil {
			t.Fatal(err)
		}
	}
	if err := db.Create(&model.SystemSetting{
		Key:       "feature_availability",
		ValueJSON: `{"imageWorkbenchEnabled":true,"videoWorkbenchEnabled":true}`,
	}).Error; err != nil {
		t.Fatal(err)
	}
	svc := service.New(repository.New(db), t.TempDir())
	ConfigureRuntime(svc)
	router := gin.New()
	router.Use(UserAPIKeyGate(svc))
	RegisterCanvasAPI(router.Group("/api"), svc)
	return router, db, svc
}

func TestUserAPIKeyAllowlistRoutesExist(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	RegisterCanvasAPI(router.Group("/api"), &service.Service{})

	registered := make(map[string]bool)
	for _, route := range router.Routes() {
		registered[route.Method+" "+route.Path] = true
	}
	// /api/health 与 /api/health/ready 在 cmd/server/main.go 顶层注册，不在 RegisterCanvasAPI 中。
	mainRoutes := map[string]bool{
		"GET /api/health":       true,
		"GET /api/health/ready": true,
	}
	for _, entry := range userAPIKeyAllowlist {
		key := entry.Method + " " + entry.Path
		if !registered[key] && !mainRoutes[key] {
			t.Errorf("allowlist entry %q does not match any registered Gin route", key)
		}
	}
}

func TestUserAPIKeyLifecycleAuthAndSecurityBoundaries(t *testing.T) {
	router, db, _ := setupUserAPIKeyTestRouter(t)

	doReq := func(method, path, body, cookieSession, authHeader, apiKeyHeader string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, bytes.NewBufferString(body))
		if body != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		if cookieSession != "" {
			req.AddCookie(&http.Cookie{Name: service.SessionCookieName, Value: cookieSession})
		}
		if authHeader != "" {
			req.Header.Set("Authorization", authHeader)
		}
		if apiKeyHeader != "" {
			req.Header.Set("X-API-Key", apiKeyHeader)
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		return w
	}

	// 1. 未登录不能管理 API Key
	if w := doReq(http.MethodGet, "/api/user/api-keys", "", "", "", ""); w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without session, got %d body=%s", w.Code, w.Body.String())
	}

	// 2. 使用网页 Cookie 创建 API Key
	createRes := doReq(http.MethodPost, "/api/user/api-keys", `{"name":"CI 批量生图","expiresInDays":30}`, "sess-user-1.cookie-token", "", "")
	if createRes.Code != http.StatusOK {
		t.Fatalf("create api key failed: status=%d body=%s", createRes.Code, createRes.Body.String())
	}
	if got := createRes.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("expected Cache-Control: no-store, got %q", got)
	}
	var createdEnvelope struct {
		Code int `json:"code"`
		Data struct {
			Secret string           `json:"secret"`
			Key    model.UserAPIKey `json:"key"`
		} `json:"data"`
	}
	if err := json.Unmarshal(createRes.Body.Bytes(), &createdEnvelope); err != nil {
		t.Fatal(err)
	}
	secret := createdEnvelope.Data.Secret
	keyID := createdEnvelope.Data.Key.ID
	if !strings.HasPrefix(secret, service.UserAPIKeyPrefix) || len(secret) < 20 {
		t.Fatalf("unexpected secret format: %q", secret)
	}
	if createdEnvelope.Data.Key.ExpiresAt == nil {
		t.Fatalf("expected expiresAt to be set for expiresInDays=30")
	}

	// 3. 列表接口绝不回传明文或哈希
	listRes := doReq(http.MethodGet, "/api/user/api-keys", "", "sess-user-1.cookie-token", "", "")
	if listRes.Code != http.StatusOK {
		t.Fatalf("list api keys failed: %d %s", listRes.Code, listRes.Body.String())
	}
	if strings.Contains(listRes.Body.String(), secret) || strings.Contains(listRes.Body.String(), "keyHash") {
		t.Fatalf("list response leaked secret or hash: %s", listRes.Body.String())
	}

	// 4. Bearer 和 X-API-Key 两种方式均可访问白名单工作台接口
	for _, tc := range []struct {
		name   string
		auth   string
		header string
	}{
		{name: "bearer", auth: "Bearer " + secret},
		{name: "x-api-key", header: secret},
	} {
		t.Run("auth_"+tc.name, func(t *testing.T) {
			w := doReq(http.MethodGet, "/api/auth/session", "", "", tc.auth, tc.header)
			if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"alice"`) {
				t.Fatalf("session via %s failed: %d %s", tc.name, w.Code, w.Body.String())
			}
			for _, path := range []string{"/api/wallet", "/api/model-catalog", "/api/workbench/tools?kind=image", "/api/workbench/tasks?kind=image", "/api/tasks", "/api/resources", "/api/assets", "/api/canvas-projects"} {
				resp := doReq(http.MethodGet, path, "", "", tc.auth, tc.header)
				if resp.Code != http.StatusOK {
					t.Fatalf("GET %s via %s failed: %d %s", path, tc.name, resp.Code, resp.Body.String())
				}
			}
		})
	}

	// 5. API Key 与浏览器 Cookie 同时存在时，优先且隔离为 API Key 对应用户（user-1），不会串号到 Cookie（user-2）
	isolated := doReq(http.MethodGet, "/api/auth/session", "", "sess-user-2.cookie-token", "Bearer "+secret, "")
	if isolated.Code != http.StatusOK || !strings.Contains(isolated.Body.String(), `"alice"`) || strings.Contains(isolated.Body.String(), `"bob"`) {
		t.Fatalf("expected API key user alice instead of cookie user bob: %d %s", isolated.Code, isolated.Body.String())
	}

	// 6. 安全边界：API Key 不能管理 Key、不能调用管理后台、不能改账号密码或登出
	for _, blocked := range []struct {
		method string
		path   string
	}{
		{http.MethodGet, "/api/user/api-keys"},
		{http.MethodPost, "/api/user/api-keys"},
		{http.MethodDelete, "/api/user/api-keys/" + keyID},
		{http.MethodPost, "/api/auth/logout"},
		{http.MethodGet, "/api/admin/users"},
	} {
		w := doReq(blocked.method, blocked.path, `{}`, "", "Bearer "+secret, "")
		if w.Code != http.StatusForbidden {
			t.Fatalf("expected 403 for %s %s via API key, got %d body=%s", blocked.method, blocked.path, w.Code, w.Body.String())
		}
	}

	// 7. 其他用户不能删除 alice 的 Key
	if w := doReq(http.MethodDelete, "/api/user/api-keys/"+keyID, "", "sess-user-2.cookie-token", "", ""); w.Code != http.StatusNotFound {
		t.Fatalf("expected 404 deleting other user's key, got %d %s", w.Code, w.Body.String())
	}

	// 8. 格式错误的 X-API-Key 或仅前缀返回 401
	if w := doReq(http.MethodGet, "/api/wallet", "", "", "", "bad-key"); w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for malformed X-API-Key, got %d %s", w.Code, w.Body.String())
	}
	if w := doReq(http.MethodGet, "/api/wallet", "", "", "Bearer "+service.UserAPIKeyPrefix, ""); w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for empty yck_ prefix, got %d %s", w.Code, w.Body.String())
	}

	// 9. 非本站前缀（如上游渠道 sk-xxx）的 Bearer 不被网关误拦
	nonSiteBearer := doReq(http.MethodGet, "/api/auth/session", "", "sess-user-2.cookie-token", "Bearer sk-upstream-token", "")
	if nonSiteBearer.Code != http.StatusOK || !strings.Contains(nonSiteBearer.Body.String(), `"bob"`) {
		t.Fatalf("non-site Bearer token should pass through to cookie session: %d %s", nonSiteBearer.Code, nonSiteBearer.Body.String())
	}

	// 10. 过期 Key 返回 401
	past := time.Now().UTC().Add(-time.Minute)
	if err := db.Model(&model.UserAPIKey{}).Where("id = ?", keyID).Update("expires_at", past).Error; err != nil {
		t.Fatal(err)
	}
	if w := doReq(http.MethodGet, "/api/wallet", "", "", "Bearer "+secret, ""); w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for expired API key, got %d %s", w.Code, w.Body.String())
	}
	if err := db.Model(&model.UserAPIKey{}).Where("id = ?", keyID).Update("expires_at", nil).Error; err != nil {
		t.Fatal(err)
	}

	// 11. 删除 Key 后立即失效
	if w := doReq(http.MethodDelete, "/api/user/api-keys/"+keyID, "", "sess-user-1.cookie-token", "", ""); w.Code != http.StatusOK {
		t.Fatalf("delete api key failed: %d %s", w.Code, w.Body.String())
	}
	if w := doReq(http.MethodGet, "/api/wallet", "", "", "Bearer "+secret, ""); w.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 after deleting API key, got %d %s", w.Code, w.Body.String())
	}

	// 12. OpenAPI JSON、/api/docs 跳转与公开端点清单
	specJSON := doReq(http.MethodGet, "/api/openapi.json", "", "", "", "")
	if specJSON.Code != http.StatusOK {
		t.Fatalf("GET /api/openapi.json failed: %d %s", specJSON.Code, specJSON.Body.String())
	}
	var parsedSpec map[string]any
	if err := json.Unmarshal(specJSON.Body.Bytes(), &parsedSpec); err != nil {
		t.Fatalf("invalid openapi.json: %v", err)
	}
	if parsedSpec["openapi"] != "3.0.3" {
		t.Fatalf("unexpected openapi version: %v", parsedSpec["openapi"])
	}

	docsRedirect := doReq(http.MethodGet, "/api/docs", "", "", "", "")
	if docsRedirect.Code != http.StatusFound || docsRedirect.Header().Get("Location") != "/api-docs" {
		t.Fatalf("expected 302 -> /api-docs, got %d location=%q", docsRedirect.Code, docsRedirect.Header().Get("Location"))
	}

	endpointsRes := doReq(http.MethodGet, "/api/api-keys/endpoints", "", "", "", "")
	if endpointsRes.Code != http.StatusOK || !strings.Contains(endpointsRes.Body.String(), `/api/workbench/tasks`) {
		t.Fatalf("GET /api/api-keys/endpoints failed: %d %s", endpointsRes.Code, endpointsRes.Body.String())
	}
}
