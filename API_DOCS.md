# 个人 API Key 与在线交互式 API 文档

本仓库基于官方 [`ddcat-ai/open-ai-canvas`](https://github.com/ddcat-ai/open-ai-canvas) 扩展，新增了面向外部脚本与开发者的 **个人 API Key 鉴权体系** 与 **内置在线交互式 API 文档页**。

## 核心能力

### 1. 个人 API Key（前缀 `yck_`）
- **自助管理**：登录后进入 **设置 → API Key**（`/settings?section=api-keys`）或从左下角用户卡片菜单直达，支持创建、查看状态/最近使用时间、设置有效期（支持永不过期或 30/90/180/365 天）、一键吊销。每个账号最多同时保留 10 个有效 Key。
- **单向哈希存储**：数据库表 `user_api_keys`（Schema Migration `v120`）仅保存 `key_hash`（SHA-256）、`key_prefix` 与 `key_last4`，完整明文 `secret` 仅在创建接口返回一次并附带 `Cache-Control: no-store`。
- **双认证方式**：外部调用同时支持：
  - `Authorization: Bearer yck_xxxxxxxx`
  - `X-API-Key: yck_xxxxxxxx`
- **严格最小权限白名单**：
  - 允许访问：账号与积分只读查询（`/api/auth/session`、`/api/wallet`）、模型目录与报价（`/api/model-catalog*`、`/api/models*`）、工作台工具与任务（`/api/workbench/*`）、通用生成任务与文本流（`/api/tasks*`）、参考素材上传/导入/访问与成品下载（`/api/resources*`）、素材库与画布项目只读查询（`/api/assets*`、`/api/canvas-projects*`）。
  - 实时清单可公开查询：`GET /api/api-keys/endpoints`。
  - 禁止访问：密钥管理接口（`/api/user/api-keys*`）、后台管理接口（`/api/admin/*`）、支付充值、账号登出与敏感设置修改等均返回 `403 Forbidden`，防止泄露的 Key 二次签发新密钥或越权操作。
  - 携带个人 API Key 时自动剥离 `Cookie` 头，彻底隔离网页会话；非 `yck_` 前缀的 Bearer Token（如自定义渠道透传的上游 `sk-...`）原样放行。

### 2. 在线交互式 API 文档（`/api-docs`）
- **公开可浏览**：访问 `/api-docs`（或 `/api/docs`，自动 `302` 跳转至 `/api-docs`）无需登录即可浏览，不依赖外部 CDN。
- **双视图切换**：
  - **API Key 工作台接口**：默认聚焦外部脚本可调用的工作台白名单端点。
  - **完整 OpenAPI 规范**：实时加载 `/api/openapi.json`（与 `/api/openapi.yaml` 同步），覆盖全站所有接口。
- **在线调试与多语言代码生成**：
  - 粘贴个人 `yck_...` Key 后，可直接在浏览器中发起真实请求（自动 `credentials: "omit"` 模拟外部脚本环境）查看状态码、耗时与格式化响应。
  - 根据填写的参数与请求体实时生成 `cURL`、`Python (requests)` 与 `JavaScript (fetch)` 一键复制代码。

## 快速验证示例

```bash
# 1. 查询当前账号积分余额
curl -s "https://your-domain.com/api/wallet" \
  -H "Authorization: Bearer yck_YOUR_API_KEY"

# 2. 查看可用模型与工作台工具
curl -s "https://your-domain.com/api/model-catalog" \
  -H "Authorization: Bearer yck_YOUR_API_KEY"

curl -s "https://your-domain.com/api/workbench/tools?kind=image" \
  -H "Authorization: Bearer yck_YOUR_API_KEY"

# 3. 上传本地参考图（可选）
curl -s -X POST "https://your-domain.com/api/resources" \
  -H "Authorization: Bearer yck_YOUR_API_KEY" \
  -F "file=@./reference.png" \
  -F "kind=image"

# 4. 提交工作台生图任务
curl -s -X POST "https://your-domain.com/api/workbench/tasks" \
  -H "Authorization: Bearer yck_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "kind": "image",
    "prompt": "赛博朋克风格的城市夜景，电影感，8K",
    "aspectRatio": "16:9",
    "count": 1
  }'

# 5. 查询任务状态与下载成品
curl -s "https://your-domain.com/api/tasks/<TASK_ID>" \
  -H "Authorization: Bearer yck_YOUR_API_KEY"

curl -L -o output.png "https://your-domain.com/api/resources/<RESOURCE_ID>/file" \
  -H "Authorization: Bearer yck_YOUR_API_KEY"
```

## 升级与部署说明

- 本分支将数据库 Schema 版本从 `119` 推进至 `120`（新增 `user_api_keys` 表），首次启动或执行 `migrate-schema up` 会自动建表，无破坏性字段改动，兼容已有 SQLite 与 PostgreSQL 数据。
- 使用标准 `Dockerfile` / `docker-compose.yml` 自行构建前后端镜像即可启用全部功能。
