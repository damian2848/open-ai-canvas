import type {
    APIKeyAllowedEndpoint,
    OpenAPIDocument,
    OpenAPIOperationObject,
    OpenAPIParameterObject,
    OpenAPIPathItem,
    OpenAPIResponseObject,
    OpenAPISchemaObject,
} from "@/services/api/api-keys";

export type AuthHeaderStyle = "bearer" | "x-api-key";
export type SnippetLanguage = "curl" | "python" | "javascript";

export type ParsedEndpoint = {
    id: string;
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD";
    /** 相对于 /api 的路径，如 /workbench/tasks */
    specPath: string;
    /** 完整请求路径，如 /api/workbench/tasks */
    fullPath: string;
    tag: string;
    summary: string;
    description: string;
    apiKeyAllowed: boolean;
    apiKeyCategory?: string;
    publicNoAuth: boolean;
    parameters: ResolvedParameter[];
    requestBodyContentType?: string;
    requestBodyRequired?: boolean;
    requestBodySchema?: OpenAPISchemaObject;
    requestBodyExample?: string;
    responses: Array<{ status: string; description: string }>;
};

export type ResolvedParameter = {
    name: string;
    in: "path" | "query" | "header" | "cookie";
    required: boolean;
    description: string;
    type: string;
    example?: string;
};

export const API_KEY_CATEGORY_LABELS: Record<string, string> = {
    account: "账号与积分",
    models: "模型目录与报价",
    workbench: "工作台生图 / 生视频",
    tasks: "通用任务与流式读取",
    resources: "参考素材上传与成品下载",
    assets: "素材库查询",
    canvas: "画布项目查询",
    "api-keys": "API Key 管理",
    meta: "元信息与规范",
};

const HTTP_METHODS: Array<keyof Pick<OpenAPIPathItem, "get" | "post" | "put" | "patch" | "delete" | "head">> = [
    "get",
    "post",
    "put",
    "patch",
    "delete",
    "head",
];

/** 将 Gin 路径 `/api/tasks/:id` 与 OpenAPI 路径 `/tasks/{id}` 归一化为同一键，便于精确匹配白名单。 */
export function normalizeEndpointRoute(path: string): string {
    const trimmed = path.trim();
    const withPrefix = trimmed.startsWith("/api/") || trimmed === "/api" ? trimmed : `/api${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}`;
    return withPrefix.replace(/\{[^/}]+\}/g, ":param").replace(/:[^/]+/g, ":param");
}

export function resolveOpenAPIRef<T>(doc: OpenAPIDocument, item: T | { $ref?: string } | undefined, depth = 0): T | undefined {
    if (!item || depth > 8) return item as T | undefined;
    const ref = (item as { $ref?: string }).$ref;
    if (!ref || !ref.startsWith("#/components/")) return item as T;
    const parts = ref.slice("#/components/".length).split("/");
    if (parts.length !== 2) return undefined;
    const [bucket, name] = parts;
    const target = (doc.components as Record<string, Record<string, unknown> | undefined> | undefined)?.[bucket]?.[name];
    if (!target) return undefined;
    return resolveOpenAPIRef<T>(doc, target as T, depth + 1);
}

export function buildSchemaExample(doc: OpenAPIDocument, rawSchema?: OpenAPISchemaObject, depth = 0): unknown {
    if (!rawSchema || depth > 5) return undefined;
    const schema = resolveOpenAPIRef<OpenAPISchemaObject>(doc, rawSchema, depth);
    if (!schema) return undefined;
    if (schema.example !== undefined) return schema.example;
    if (schema.default !== undefined) return schema.default;
    if (schema.enum && schema.enum.length > 0) return schema.enum[0];
    if (schema.allOf && schema.allOf.length > 0) {
        const merged: Record<string, unknown> = {};
        for (const sub of schema.allOf) {
            const sample = buildSchemaExample(doc, sub, depth + 1);
            if (sample && typeof sample === "object" && !Array.isArray(sample)) {
                Object.assign(merged, sample);
            }
        }
        return merged;
    }
    if (schema.oneOf && schema.oneOf.length > 0) {
        return buildSchemaExample(doc, schema.oneOf[0], depth + 1);
    }
    if (schema.anyOf && schema.anyOf.length > 0) {
        return buildSchemaExample(doc, schema.anyOf[0], depth + 1);
    }
    switch (schema.type) {
        case "object": {
            const obj: Record<string, unknown> = {};
            for (const [key, propSchema] of Object.entries(schema.properties || {})) {
                const value = buildSchemaExample(doc, propSchema, depth + 1);
                obj[key] = value !== undefined ? value : "";
            }
            return obj;
        }
        case "array": {
            const item = buildSchemaExample(doc, schema.items, depth + 1);
            return item !== undefined ? [item] : [];
        }
        case "integer":
        case "number":
            return schema.minimum ?? 1;
        case "boolean":
            return false;
        case "string":
        default:
            if (schema.properties) {
                const obj: Record<string, unknown> = {};
                for (const [key, propSchema] of Object.entries(schema.properties)) {
                    const value = buildSchemaExample(doc, propSchema, depth + 1);
                    obj[key] = value !== undefined ? value : "";
                }
                return obj;
            }
            return "";
    }
}

const CURATED_REQUEST_EXAMPLES: Record<string, string> = {
    "POST /api/workbench/tasks": JSON.stringify(
        {
            kind: "image",
            prompt: "一只戴墨镜的赛博朋克柴犬，霓虹东京街头，电影级光影",
            aspectRatio: "16:9",
            count: 1,
        },
        null,
        2,
    ),
    "POST /api/tasks": JSON.stringify(
        {
            kind: "image",
            prompt: "极简白底商业产品主图，柔和棚拍光",
            aspectRatio: "1:1",
        },
        null,
        2,
    ),
    "POST /api/model-catalog/quote": JSON.stringify(
        {
            channelId: "<channel-id>",
            modelKey: "<model-key>",
            capability: "image",
            count: 1,
        },
        null,
        2,
    ),
    "POST /api/resources/import": JSON.stringify(
        {
            url: "https://example.com/reference.png",
            kind: "image",
        },
        null,
        2,
    ),
    "POST /api/resources/uploads": JSON.stringify(
        {
            fileName: "reference.png",
            kind: "image",
            size: 102400,
        },
        null,
        2,
    ),
    "POST /api/resources/access": JSON.stringify(
        {
            resourceIds: ["<resource-id>"],
        },
        null,
        2,
    ),
};

function resolveParameters(doc: OpenAPIDocument, pathItem: OpenAPIPathItem, op: OpenAPIOperationObject): ResolvedParameter[] {
    const merged = [...(pathItem.parameters || []), ...(op.parameters || [])];
    const seen = new Set<string>();
    const out: ResolvedParameter[] = [];
    for (const raw of merged) {
        const param = resolveOpenAPIRef<OpenAPIParameterObject>(doc, raw);
        if (!param?.name || !param.in) continue;
        const dedupeKey = `${param.in}:${param.name}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        const schema = resolveOpenAPIRef<OpenAPISchemaObject>(doc, param.schema);
        const type = schema?.enum?.length ? `enum(${schema.enum.join(" | ")})` : schema?.type || "string";
        const sample = schema?.example ?? schema?.default ?? schema?.enum?.[0];
        out.push({
            name: param.name,
            in: param.in,
            required: Boolean(param.required || param.in === "path"),
            description: param.description || schema?.description || "",
            type,
            example: sample !== undefined ? String(sample) : undefined,
        });
    }
    return out;
}

export function parseOpenAPIEndpoints(doc: OpenAPIDocument, allowlist: APIKeyAllowedEndpoint[]): ParsedEndpoint[] {
    const allowMap = new Map<string, APIKeyAllowedEndpoint>();
    for (const entry of allowlist) {
        allowMap.set(`${entry.method.toUpperCase()} ${normalizeEndpointRoute(entry.path)}`, entry);
    }

    const result: ParsedEndpoint[] = [];
    const seenKeys = new Set<string>();

    for (const [specPath, pathItem] of Object.entries(doc.paths || {})) {
        if (!pathItem) continue;
        const fullPath = specPath.startsWith("/api/") || specPath === "/api" ? specPath : `/api${specPath.startsWith("/") ? specPath : `/${specPath}`}`;
        const normalized = normalizeEndpointRoute(fullPath);

        for (const methodKey of HTTP_METHODS) {
            const op = pathItem[methodKey];
            if (!op) continue;
            const method = methodKey.toUpperCase() as ParsedEndpoint["method"];
            const lookupKey = `${method} ${normalized}`;
            seenKeys.add(lookupKey);
            const allowEntry = allowMap.get(lookupKey);
            const publicNoAuth = Array.isArray(op.security) && op.security.length === 0;
            const jsonContent = op.requestBody?.content?.["application/json"];
            const multipartContent = op.requestBody?.content?.["multipart/form-data"];
            const firstContentType = jsonContent
                ? "application/json"
                : multipartContent
                  ? "multipart/form-data"
                  : Object.keys(op.requestBody?.content || {})[0];
            const bodySchema = firstContentType ? resolveOpenAPIRef<OpenAPISchemaObject>(doc, op.requestBody?.content?.[firstContentType]?.schema) : undefined;
            const curatedExample = CURATED_REQUEST_EXAMPLES[`${method} ${fullPath}`];
            let requestBodyExample = curatedExample;
            if (!requestBodyExample && firstContentType === "application/json") {
                const rawExample = op.requestBody?.content?.["application/json"]?.example ?? buildSchemaExample(doc, bodySchema);
                if (rawExample !== undefined) {
                    requestBodyExample = JSON.stringify(rawExample, null, 2);
                }
            }

            const responses = Object.entries(op.responses || {}).map(([status, rawResp]) => {
                const resp = resolveOpenAPIRef<OpenAPIResponseObject>(doc, rawResp);
                return {
                    status,
                    description: resp?.description || "",
                };
            });

            result.push({
                id: `${method}-${fullPath}`,
                method,
                specPath,
                fullPath,
                tag: op.tags?.[0] || allowEntry?.category || "other",
                summary: op.summary || allowEntry?.summary || fullPath,
                description: op.description || "",
                apiKeyAllowed: Boolean(allowEntry),
                apiKeyCategory: allowEntry?.category,
                publicNoAuth,
                parameters: resolveParameters(doc, pathItem, op),
                requestBodyContentType: firstContentType,
                requestBodyRequired: op.requestBody?.required,
                requestBodySchema: bodySchema,
                requestBodyExample,
                responses,
            });
        }
    }

    // 补充后端白名单中存在但上游 OpenAPI 文档尚未逐条写出的工作台端点，确保文档与真实网关 100% 一致。
    for (const entry of allowlist) {
        const method = entry.method.toUpperCase() as ParsedEndpoint["method"];
        const lookupKey = `${method} ${normalizeEndpointRoute(entry.path)}`;
        if (seenKeys.has(lookupKey)) continue;
        const specPath = entry.path.startsWith("/api") ? entry.path.slice("/api".length) : entry.path;
        const openApiStylePath = entry.path.replace(/:([a-zA-Z0-9_]+)/g, "{$1}");
        const pathParams: ResolvedParameter[] = Array.from(openApiStylePath.matchAll(/\{([^}]+)\}/g)).map((m) => ({
            name: m[1],
            in: "path",
            required: true,
            description: `${m[1]} 路径参数`,
            type: "string",
        }));
        const curatedExample = CURATED_REQUEST_EXAMPLES[`${method} ${openApiStylePath}`];
        result.push({
            id: `${method}-${openApiStylePath}`,
            method,
            specPath: specPath.replace(/:([a-zA-Z0-9_]+)/g, "{$1}"),
            fullPath: openApiStylePath,
            tag: entry.category,
            summary: entry.summary,
            description: "该端点已纳入个人 API Key 白名单，支持外部脚本通过 Bearer 或 X-API-Key 调用。",
            apiKeyAllowed: true,
            apiKeyCategory: entry.category,
            publicNoAuth: Boolean(entry.publicRead),
            parameters: pathParams,
            requestBodyContentType: curatedExample ? "application/json" : method === "POST" && openApiStylePath === "/api/resources" ? "multipart/form-data" : undefined,
            requestBodyExample: curatedExample,
            responses: [{ status: "200", description: "标准业务信封 { code: 0, data, msg: \"ok\" }" }],
        });
    }

    return result;
}

export function buildResolvedURL(
    origin: string,
    fullPath: string,
    pathValues: Record<string, string>,
    queryValues: Record<string, string>,
): string {
    const cleanOrigin = origin.replace(/\/$/, "");
    const resolvedPath = fullPath.replace(/\{([^}]+)\}/g, (_, key: string) => {
        const val = pathValues[key]?.trim();
        return val ? encodeURIComponent(val) : `{${key}}`;
    });
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(queryValues)) {
        if (v.trim() !== "") params.set(k, v.trim());
    }
    const qs = params.toString();
    return `${cleanOrigin}${resolvedPath}${qs ? `?${qs}` : ""}`;
}

export function generateCodeSnippet(options: {
    language: SnippetLanguage;
    method: string;
    url: string;
    authStyle: AuthHeaderStyle;
    apiKey?: string;
    publicNoAuth?: boolean;
    contentType?: string;
    body?: string;
}): string {
    const key = options.apiKey?.trim() || "yck_YOUR_API_KEY";
    const hasBody = !["GET", "HEAD", "DELETE"].includes(options.method.toUpperCase()) && Boolean(options.body?.trim());
    const authHeaderName = options.authStyle === "bearer" ? "Authorization" : "X-API-Key";
    const authHeaderValue = options.authStyle === "bearer" ? `Bearer ${key}` : key;

    if (options.language === "curl") {
        const lines = [`curl -X ${options.method.toUpperCase()} "${options.url}"`];
        if (!options.publicNoAuth) {
            lines.push(`  -H "${authHeaderName}: ${authHeaderValue}"`);
        }
        if (options.contentType === "multipart/form-data") {
            lines.push(`  -F "file=@./reference.png"`);
            lines.push(`  -F "kind=image"`);
        } else if (hasBody) {
            lines.push(`  -H "Content-Type: ${options.contentType || "application/json"}"`);
            lines.push(`  -d '${options.body!.replace(/'/g, `'\\''`)}'`);
        }
        return lines.join(" \\\n");
    }

    if (options.language === "python") {
        const headers: Record<string, string> = {};
        if (!options.publicNoAuth) headers[authHeaderName] = authHeaderValue;
        if (hasBody && options.contentType !== "multipart/form-data") {
            headers["Content-Type"] = options.contentType || "application/json";
        }
        const lines = ["import requests", ""];
        lines.push(`url = "${options.url}"`);
        lines.push(`headers = ${JSON.stringify(headers, null, 4)}`);
        if (options.contentType === "multipart/form-data") {
            lines.push(`with open("reference.png", "rb") as f:`);
            lines.push(`    resp = requests.post(url, headers=headers, files={"file": f}, data={"kind": "image"})`);
        } else if (hasBody) {
            lines.push(`payload = ${options.body}`);
            lines.push(`resp = requests.request("${options.method.toUpperCase()}", url, headers=headers, json=payload)`);
        } else {
            lines.push(`resp = requests.request("${options.method.toUpperCase()}", url, headers=headers)`);
        }
        lines.push("resp.raise_for_status()");
        lines.push("print(resp.json())");
        return lines.join("\n");
    }

    const headers: Record<string, string> = {};
    if (!options.publicNoAuth) headers[authHeaderName] = authHeaderValue;
    if (hasBody && options.contentType !== "multipart/form-data") {
        headers["Content-Type"] = options.contentType || "application/json";
    }
    const lines = [`const res = await fetch("${options.url}", {`];
    lines.push(`  method: "${options.method.toUpperCase()}",`);
    lines.push(`  headers: ${JSON.stringify(headers, null, 4).replace(/\n/g, "\n  ")},`);
    if (hasBody && options.contentType !== "multipart/form-data") {
        lines.push(`  body: JSON.stringify(${options.body}),`);
    }
    lines.push("});");
    lines.push("const data = await res.json();");
    lines.push("console.log(data);");
    return lines.join("\n");
}

export function buildQuickStartWorkflowSnippet(origin: string, apiKey = "yck_YOUR_API_KEY", authStyle: AuthHeaderStyle = "bearer"): string {
    const base = origin.replace(/\/$/, "");
    const headerFlag = authStyle === "bearer" ? `-H "Authorization: Bearer ${apiKey}"` : `-H "X-API-Key: ${apiKey}"`;
    return `# 1. 校验 API Key 并查看账号与积分余额
curl -s "${base}/api/wallet" ${headerFlag}

# 2. 查看当前可用模型目录与工作台工具
curl -s "${base}/api/model-catalog" ${headerFlag}
curl -s "${base}/api/workbench/tools?kind=image" ${headerFlag}

# 3. （可选）上传本地参考图，获取返回的 resource.id
curl -s -X POST "${base}/api/resources" \\
  ${headerFlag} \\
  -F "file=@./reference.png" \\
  -F "kind=image"

# 4. 创建工作台生图任务
curl -s -X POST "${base}/api/workbench/tasks" \\
  ${headerFlag} \\
  -H "Content-Type: application/json" \\
  -d '{
    "kind": "image",
    "prompt": "赛博朋克风格的城市夜景，电影感，8K",
    "aspectRatio": "16:9",
    "count": 1
  }'

# 5. 轮询任务状态并下载成品资源（替换 <TASK_ID> 与 <RESOURCE_ID>）
curl -s "${base}/api/tasks/<TASK_ID>" ${headerFlag}
curl -L -o output.png "${base}/api/resources/<RESOURCE_ID>/file" ${headerFlag}`;
}
