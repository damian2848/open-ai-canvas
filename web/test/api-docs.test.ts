import { describe, expect, test } from "bun:test";

import {
    buildQuickStartWorkflowSnippet,
    buildResolvedURL,
    generateCodeSnippet,
    normalizeEndpointRoute,
    parseOpenAPIEndpoints,
} from "../src/lib/api-docs";
import {
    buildStudioTutorials,
    buildTutorialMarkdown,
    buildTutorialModelEntries,
    extractCatalogModels,
    selectTutorialSteps,
} from "../src/lib/api-tutorials";
import type { APIKeyAllowedEndpoint, OpenAPIDocument, PublicModelCatalogResponse } from "../src/services/api/api-keys";

const sampleDoc: OpenAPIDocument = {
    openapi: "3.0.3",
    info: { title: "影策 HTTP API", version: "1.0.0" },
    paths: {
        "/workbench/tasks": {
            post: {
                tags: ["workbench"],
                summary: "创建工作台任务",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                properties: {
                                    kind: { type: "string", enum: ["image", "video"] },
                                    prompt: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    "200": { description: "创建成功" },
                },
            },
        },
        "/tasks/{id}": {
            get: {
                tags: ["tasks"],
                summary: "查询任务详情",
                parameters: [{ $ref: "#/components/parameters/TaskID" }],
                responses: { "200": { description: "任务详情" } },
            },
        },
        "/user/api-keys": {
            get: {
                tags: ["api-keys"],
                summary: "列出 API Key",
                security: [{ sessionCookie: [] }],
                responses: { "200": { description: "列表" } },
            },
        },
    },
    components: {
        parameters: {
            TaskID: {
                name: "id",
                in: "path",
                required: true,
                description: "任务 ID",
                schema: { type: "string" },
            },
        },
    },
};

const sampleAllowlist: APIKeyAllowedEndpoint[] = [
    { method: "POST", path: "/api/workbench/tasks", category: "workbench", summary: "创建工作台图片或视频生成任务" },
    { method: "GET", path: "/api/tasks/:id", category: "tasks", summary: "查询单个任务状态与生成结果" },
    { method: "POST", path: "/api/resources", category: "resources", summary: "上传单个参考素材" },
];

describe("api-docs helpers", () => {
    test("normalizeEndpointRoute matches OpenAPI braces and Gin colon params", () => {
        expect(normalizeEndpointRoute("/api/tasks/:id")).toBe("/api/tasks/:param");
        expect(normalizeEndpointRoute("/tasks/{id}")).toBe("/api/tasks/:param");
        expect(normalizeEndpointRoute("/api/resources/uploads/:id/chunks/:index")).toBe("/api/resources/uploads/:param/chunks/:param");
        expect(normalizeEndpointRoute("/resources/uploads/{id}/chunks/{index}")).toBe("/api/resources/uploads/:param/chunks/:param");
    });

    test("parseOpenAPIEndpoints marks allowlisted endpoints, resolves $ref params, and supplements missing allowlist items", () => {
        const parsed = parseOpenAPIEndpoints(sampleDoc, sampleAllowlist);
        const createWorkbench = parsed.find((item) => item.method === "POST" && item.fullPath === "/api/workbench/tasks");
        const getTask = parsed.find((item) => item.method === "GET" && item.fullPath === "/api/tasks/{id}");
        const listKeys = parsed.find((item) => item.method === "GET" && item.fullPath === "/api/user/api-keys");
        const uploadResource = parsed.find((item) => item.method === "POST" && item.fullPath === "/api/resources");

        expect(createWorkbench?.apiKeyAllowed).toBe(true);
        expect(createWorkbench?.requestBodyExample).toContain(`"kind": "image"`);
        expect(getTask?.apiKeyAllowed).toBe(true);
        expect(getTask?.parameters[0]).toMatchObject({ name: "id", in: "path", required: true });
        expect(listKeys?.apiKeyAllowed).toBe(false);
        expect(uploadResource?.apiKeyAllowed).toBe(true);
        expect(uploadResource?.requestBodyContentType).toBe("multipart/form-data");
    });

    test("buildResolvedURL substitutes path params and appends non-empty query params", () => {
        const url = buildResolvedURL(
            "https://studio.example.com/",
            "/api/tasks/{id}",
            { id: "task 01" },
            { kind: "image", empty: "   " },
        );
        expect(url).toBe("https://studio.example.com/api/tasks/task%2001?kind=image");
    });

    test("generateCodeSnippet supports bearer, x-api-key, and multipart uploads across languages", () => {
        const curlBearer = generateCodeSnippet({
            language: "curl",
            method: "POST",
            url: "https://studio.example.com/api/workbench/tasks",
            authStyle: "bearer",
            apiKey: "yck_secret123",
            contentType: "application/json",
            body: `{"kind":"image","prompt":"cat"}`,
        });
        expect(curlBearer).toContain(`Authorization: Bearer yck_secret123`);
        expect(curlBearer).toContain(`-d '{"kind":"image","prompt":"cat"}'`);

        const pyHeader = generateCodeSnippet({
            language: "python",
            method: "GET",
            url: "https://studio.example.com/api/wallet",
            authStyle: "x-api-key",
            apiKey: "yck_secret123",
        });
        expect(pyHeader).toContain(`"X-API-Key": "yck_secret123"`);

        const jsPost = generateCodeSnippet({
            language: "javascript",
            method: "POST",
            url: "https://studio.example.com/api/tasks",
            authStyle: "bearer",
            apiKey: "yck_secret123",
            contentType: "application/json",
            body: `{"kind":"image"}`,
        });
        expect(jsPost).toContain(`Authorization`);
        expect(jsPost).toContain(`JSON.stringify`);

        const quickStart = buildQuickStartWorkflowSnippet("https://studio.example.com", "yck_demo", "x-api-key");
        expect(quickStart).toContain(`-H "X-API-Key: yck_demo"`);
        expect(quickStart).toContain(`/api/workbench/tasks`);
    });

    test("buildStudioTutorials dynamically binds live model catalog and exports Markdown", () => {
        const sampleCatalog: PublicModelCatalogResponse = {
            source: "system",
            channels: [
                {
                    id: "CHANNEL_IMG",
                    models: [
                        {
                            id: "M1",
                            modelKey: "gpt-image-2.6-flare",
                            displayName: "GPT Image 2.6 Flare",
                            capability: "image",
                            protocol: "a6api-image",
                            capabilityConfig: {
                                image: {
                                    parameters: [
                                        { name: "size", label: "画幅", type: "string", default: "3:4", values: ["1:1", "3:4"] },
                                        { name: "imageResolution", label: "分辨率", type: "string", default: "2k", values: ["1k", "2k"] },
                                    ],
                                },
                            },
                        },
                    ],
                },
                {
                    id: "CHANNEL_VID",
                    models: [
                        {
                            id: "M2",
                            modelKey: "doubao-seedance-2-5-260628",
                            displayName: "Seedance 2.5",
                            capability: "video",
                            protocol: "seedance-videos-compatible",
                        },
                    ],
                },
            ],
        };

        const extracted = extractCatalogModels(sampleCatalog);
        expect(extracted.image).toHaveLength(1);
        expect(extracted.video).toHaveLength(1);

        const tutorials = buildStudioTutorials({
            origin: "https://studio.kaiyuncode.com",
            authMode: "bearer",
            catalog: sampleCatalog,
        });

        const imgTutorial = tutorials.find((t) => t.key === "image_text_to_image");
        expect(imgTutorial).toBeDefined();
        const entries = buildTutorialModelEntries(imgTutorial!.steps);
        expect(entries).toHaveLength(1);
        expect(entries[0].step.modelKey).toBe("gpt-image-2.6-flare");

        const visible = selectTutorialSteps(imgTutorial!.steps, entries, 0);
        // 包含：流程步骤 + 所选模型步骤 + 轮询步骤
        expect(visible).toHaveLength(3);
        const md = buildTutorialMarkdown(imgTutorial!, visible, "https://studio.kaiyuncode.com", "curl");
        expect(md).toContain("gpt-image-2.6-flare");
        expect(md).toContain("CHANNEL_IMG");
        expect(md).toContain("https://studio.kaiyuncode.com/api/workbench/tasks");
        expect(md).toContain("https://studio.kaiyuncode.com/api/tasks/<TASK_ID>");

        // 同时保留继承自 KaiyunCode 的标准协议与客户端配置教程
        const gatewayText = tutorials.find((t) => t.key === "kaiyun_standard_protocols");
        const clientSetup = tutorials.find((t) => t.key === "kaiyun_client_setup");
        expect(gatewayText?.externalBaseUrl).toBe("https://kaiyuncode.com");
        expect(clientSetup?.steps.some((s) => s.shortLabel === "Claude Code")).toBe(true);
    });
});
