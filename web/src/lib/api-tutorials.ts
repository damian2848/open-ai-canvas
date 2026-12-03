import type {
    PublicCatalogModel,
    PublicCatalogParameter,
    PublicModelCatalogResponse,
} from "@/services/api/api-keys";

export type TutorialCategory = "text" | "image" | "video" | "workspace";
export type TutorialAccessMode = "api" | "client";
export type TutorialBadgeKind = "sync" | "async" | "new";
export type TutorialHintKind = "success" | "warn";
export type TutorialCodeLang = "curl" | "python" | "javascript";
export type TutorialAuthMode = "bearer" | "x-api-key";

export type TutorialParameter = {
    name: string;
    location: string;
    type: string;
    required: boolean;
    defaultValue?: string;
    range?: string;
    description: string;
};

export type TutorialHint = {
    kind: TutorialHintKind;
    label: string;
    text: string;
};

export type TutorialCodeBlock = {
    label: string;
    tag?: string;
    code: string;
    language?: string;
    variants?: Partial<Record<TutorialCodeLang, string>>;
};

export type TutorialTestCase = {
    id: string;
    title: string;
    summary: string;
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    path: string;
    bodyText?: string;
    contentType: "json" | "none" | "multipart";
    multipartFieldName?: string;
    /** 仅展示参考，不允许在当前站点直接发往外部网关 */
    externalBaseUrl?: string;
};

export type TutorialStep = {
    title: string;
    shortLabel: string;
    subtitle?: string;
    /** false 表示流程/轮询说明步骤，不参与模型选择器分组 */
    subTag?: boolean;
    modelKey?: string;
    channelId?: string;
    flow?: string[];
    parameters?: TutorialParameter[];
    codeBlocks: TutorialCodeBlock[];
    hints?: TutorialHint[];
    testCases?: TutorialTestCase[];
};

export type TutorialItem = {
    key: string;
    category: TutorialCategory;
    mode: TutorialAccessMode;
    name: string;
    endpointPath?: string;
    method?: string;
    badge?: TutorialBadgeKind;
    description: string;
    /** 若属于外部中转网关参考文档，标注其独立 Base URL */
    externalBaseUrl?: string;
    steps: TutorialStep[];
};

export type NormalizedCatalogModel = {
    id: string;
    channelId: string;
    modelKey: string;
    displayName: string;
    description: string;
    capability: "text" | "image" | "video";
    protocol: string;
    parameters: PublicCatalogParameter[];
};

export type TutorialModelEntry = {
    step: TutorialStep;
    index: number;
    stepIndexes: number[];
};

export const TUTORIAL_CATEGORY_META: Record<
    TutorialCategory,
    { label: string; subtitle: string }
> = {
    text: { label: "文本与模型", subtitle: "目录、报价、流式与标准协议" },
    image: { label: "图片", subtitle: "文生图、多图参考、异步任务" },
    video: { label: "视频", subtitle: "文生视频、图生视频、首尾帧轮询" },
    workspace: { label: "工作台与资产", subtitle: "余额、任务、素材与画布查询" },
};

export const TUTORIAL_MODE_LABELS: Record<TutorialAccessMode, string> = {
    api: "API 接入",
    client: "协议与客户端参考",
};

export const TUTORIAL_BADGE_LABELS: Record<TutorialBadgeKind, string> = {
    sync: "同步",
    async: "异步",
    new: "NEW",
};

export const TUTORIAL_TROUBLESHOOTING_ITEMS: Array<{ title: string; text: string }> = [
    {
        title: "鉴权失败或返回 401",
        text: "请确认已使用「设置 → API Key」创建的个人密钥（前缀 yck_），并检查 Authorization: Bearer yck_... 或 X-API-Key: yck_... 请求头是否复制完整、未过期或被吊销。浏览器登录 Cookie 不能替代外部脚本密钥。",
    },
    {
        title: "返回 403「当前 API Key 仅支持调用开放的工作台接口」",
        text: "个人 API Key 采用最小权限白名单，仅允许调用模型目录、费用预估、工作台生图/生视频任务、参考图上传/下载以及资产与画布只读查询；密钥管理、后台管理与充值支付等高风险接口仅限网页登录态操作。",
    },
    {
        title: "找不到模型、channelId 不匹配或参数校验失败（400）",
        text: "请先调用 GET /api/model-catalog 获取当前站点实际启用的 channelId 与 modelKey，并核对「参数与说明」里的取值范围。注意 POST /api/workbench/tasks 会严格校验 JSON 字段名，不接受未定义字段。",
    },
    {
        title: "余额不足或触发频率限制（429）",
        text: "提交任务前可先调用 GET /api/wallet 查询当前余额，并用 POST /api/model-catalog/quote 预估费用（不扣费）。遇到 429 请降低提交并发并按 Retry-After 退避重试。",
    },
    {
        title: "异步生图/生视频任务没有立即返回成品",
        text: "POST /api/workbench/tasks 立即返回任务对象与 data.id。建议每隔 3–5 秒轮询 GET /api/tasks/{id}，待 status 变为 succeeded 后读取 results[0].resourceId，再通过 GET /api/resources/{resourceId}/file 下载并转存到你自己的存储。",
    },
    {
        title: "使用 Claude Code / Codex / OpenAI SDK 接入中转协议报错",
        text: "OpenAI 兼容 SDK / Codex CLI 请将 baseURL 设为 https://kaiyuncode.com/v1；Anthropic SDK / Claude Code 的 base_url 必须为根地址 https://kaiyuncode.com（不要加 /v1），并使用对应中转平台签发的 API Key。",
    },
];

function stripTrailingSlash(url: string) {
    return url.replace(/\/+$/, "");
}

function authHeaderLine(authMode: TutorialAuthMode, keyPlaceholder: string) {
    return authMode === "x-api-key"
        ? `X-API-Key: ${keyPlaceholder}`
        : `Authorization: Bearer ${keyPlaceholder}`;
}

function buildMultiLangRequest(opts: {
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    url: string;
    authMode: TutorialAuthMode;
    keyPlaceholder?: string;
    body?: Record<string, unknown>;
    extraHeaders?: Record<string, string>;
}): Record<TutorialCodeLang, string> {
    const keyPlaceholder = opts.keyPlaceholder ?? "yck_YOUR_API_KEY";
    const headerKey = opts.authMode === "x-api-key" ? "X-API-Key" : "Authorization";
    const headerVal = opts.authMode === "x-api-key" ? keyPlaceholder : `Bearer ${keyPlaceholder}`;
    const bodyJSON = opts.body ? JSON.stringify(opts.body, null, 2) : undefined;

    // cURL
    const curlLines: string[] = [
        opts.method === "GET" ? `curl "${opts.url}" \\` : `curl -X ${opts.method} "${opts.url}" \\`,
        `  -H "${headerKey}: ${headerVal}"` + (bodyJSON || opts.extraHeaders ? " \\" : ""),
    ];
    if (opts.extraHeaders) {
        const entries = Object.entries(opts.extraHeaders);
        entries.forEach(([k, v], idx) => {
            const hasMore = Boolean(bodyJSON) || idx < entries.length - 1;
            curlLines.push(`  -H "${k}: ${v}"${hasMore ? " \\" : ""}`);
        });
    }
    if (bodyJSON) {
        curlLines.push(`  -H "Content-Type: application/json" \\`);
        curlLines.push(`  -d '${bodyJSON}'`);
    }

    // Python
    const pyHeaders: Record<string, string> = {
        [headerKey]: headerVal,
        ...(opts.extraHeaders ?? {}),
    };
    const pyLines: string[] = [
        "import requests",
        "",
        `resp = requests.${opts.method.toLowerCase()}(`,
        `    "${opts.url}",`,
        `    headers=${JSON.stringify(pyHeaders, null, 4).replace(/\n/g, "\n    ")},`,
    ];
    if (bodyJSON) {
        pyLines.push(`    json=${bodyJSON.replace(/\n/g, "\n    ").replace(/\btrue\b/g, "True").replace(/\bfalse\b/g, "False").replace(/\bnull\b/g, "None")},`);
    }
    pyLines.push("    timeout=60,");
    pyLines.push(")");
    pyLines.push("resp.raise_for_status()");
    pyLines.push("print(resp.json())");

    // JavaScript
    const jsHeaders: Record<string, string> = {
        [headerKey]: headerVal,
        ...(bodyJSON ? { "Content-Type": "application/json" } : {}),
        ...(opts.extraHeaders ?? {}),
    };
    const jsLines: string[] = [
        `const response = await fetch("${opts.url}", {`,
        `  method: "${opts.method}",`,
        `  headers: ${JSON.stringify(jsHeaders, null, 2).replace(/\n/g, "\n  ")},`,
    ];
    if (bodyJSON) {
        jsLines.push(`  body: JSON.stringify(${bodyJSON.replace(/\n/g, "\n  ")}),`);
    }
    jsLines.push("});");
    jsLines.push("const data = await response.json();");
    jsLines.push("console.log(data);");

    return {
        curl: curlLines.join("\n"),
        python: pyLines.join("\n"),
        javascript: jsLines.join("\n"),
    };
}

export function extractCatalogModels(
    catalog: PublicModelCatalogResponse | null | undefined,
): Record<"text" | "image" | "video", NormalizedCatalogModel[]> {
    const grouped: Record<"text" | "image" | "video", NormalizedCatalogModel[]> = {
        text: [],
        image: [],
        video: [],
    };
    if (!catalog) return grouped;

    const seen = new Set<string>();
    const addModel = (channelId: string, model: PublicCatalogModel) => {
        const cap = model.capability;
        if (cap !== "text" && cap !== "image" && cap !== "video") return;
        const modelKey = (model.modelKey || model.id || "").trim();
        if (!modelKey) return;
        const dedupeKey = `${cap}:${modelKey}`;
        if (seen.has(dedupeKey)) return;
        seen.add(dedupeKey);

        const rawParams = model.capabilityConfig?.[cap]?.parameters ?? [];
        const enabledParams = rawParams.filter((p) => p && p.enabled !== false && p.name);
        grouped[cap].push({
            id: model.id,
            channelId,
            modelKey,
            displayName: (model.displayName || modelKey).trim(),
            description: (model.description || "").trim(),
            capability: cap,
            protocol: (model.protocol || "").trim(),
            parameters: enabledParams,
        });
    };

    for (const ch of catalog.channels ?? []) {
        for (const m of ch.models ?? []) {
            addModel(ch.id, m);
        }
    }
    for (const m of catalog.models ?? []) {
        addModel("", m);
    }

    return grouped;
}

const FALLBACK_IMAGE_MODELS: NormalizedCatalogModel[] = [
    {
        id: "MODEL_IMAGE_DEFAULT_1",
        channelId: "CHANNEL_000001",
        modelKey: "gpt-image-2",
        displayName: "GPT Image 2",
        description: "高质量电商与通用文生图 / 改图模型",
        capability: "image",
        protocol: "a6api-image",
        parameters: [
            { name: "size", label: "画幅 / 尺寸", type: "string", default: "1:1", values: ["1:1", "3:4", "4:3", "16:9", "9:16", "1024x1024"] },
            { name: "imageResolution", label: "分辨率档位", type: "string", default: "1k", values: ["1k", "2k", "4k"] },
            { name: "quality", label: "图片质量", type: "string", default: "auto", values: ["auto", "low", "medium", "high"] },
            { name: "count", label: "生成数量", type: "integer", default: 1, min: 1, max: 4 },
        ],
    },
    {
        id: "MODEL_IMAGE_DEFAULT_2",
        channelId: "CHANNEL_000009",
        modelKey: "gemini-3.1-flash-image",
        displayName: "Gemini 3.1 Flash Image",
        description: "高速多图参考生图与编辑模型",
        capability: "image",
        protocol: "gemini-image",
        parameters: [
            { name: "size", label: "画幅比例", type: "string", default: "1:1", values: ["1:1", "3:4", "4:3", "16:9", "9:16"] },
            { name: "imageResolution", label: "分辨率档位", type: "string", default: "1k", values: ["1k", "2k", "4k"] },
            { name: "count", label: "生成数量", type: "integer", default: 1, min: 1, max: 4 },
        ],
    },
];

const FALLBACK_VIDEO_MODELS: NormalizedCatalogModel[] = [
    {
        id: "MODEL_VIDEO_DEFAULT_1",
        channelId: "CHANNEL_000010",
        modelKey: "doubao-seedance-2-5-260628",
        displayName: "Seedance 2.5",
        description: "支持文生视频、图生视频与首尾帧的高质量视频模型",
        capability: "video",
        protocol: "seedance-videos-compatible",
        parameters: [],
    },
    {
        id: "MODEL_VIDEO_DEFAULT_2",
        channelId: "CHANNEL_000014",
        modelKey: "wan3.0-video",
        displayName: "Wan 3.0 视频",
        description: "通用电影感文生/图生视频模型",
        capability: "video",
        protocol: "newapi",
        parameters: [],
    },
];

const FALLBACK_TEXT_MODELS: NormalizedCatalogModel[] = [
    {
        id: "MODEL_TEXT_DEFAULT_1",
        channelId: "CHANNEL_000002",
        modelKey: "gpt-6.2-sol",
        displayName: "GPT 6.2 Sol",
        description: "通用高质量对话与分析模型",
        capability: "text",
        protocol: "chat-completion",
        parameters: [],
    },
];

function formatCatalogParamRange(param: PublicCatalogParameter): string {
    if (param.values && param.values.length > 0) {
        const preview = param.values.slice(0, 8).map(String).join("、");
        return param.values.length > 8 ? `${preview} 等 ${param.values.length} 项` : preview;
    }
    if (param.min !== undefined || param.max !== undefined) {
        return `${param.min ?? 1} ~ ${param.max ?? "-"}`;
    }
    if (param.type === "boolean") return "true / false";
    return "-";
}

function buildWorkbenchParameters(
    model: NormalizedCatalogModel,
    kind: "image" | "video",
    mode: "t2i" | "ref" | "flf",
): { paramsTable: TutorialParameter[]; payloadParameters: Record<string, unknown> } {
    const paramsTable: TutorialParameter[] = [
        {
            name: "kind",
            location: "body",
            type: "string",
            required: true,
            defaultValue: kind,
            range: "image、video",
            description: kind === "image" ? "任务类型，图片工作台固定填 image。" : "任务类型，视频工作台固定填 video。",
        },
        {
            name: "channelId",
            location: "body",
            type: "string",
            required: true,
            defaultValue: model.channelId || "CHANNEL_000001",
            range: "见 GET /api/model-catalog",
            description: "目标系统渠道 ID（与 logicalModelId 二选一，系统渠道模型必填）。",
        },
        {
            name: "model",
            location: "body",
            type: "string",
            required: true,
            defaultValue: model.modelKey,
            range: model.modelKey,
            description: "模型标识 modelKey，需与所选渠道下已启用的模型一致。",
        },
        {
            name: "prompt",
            location: "body",
            type: "string",
            required: true,
            defaultValue: "-",
            range: "1–32000 字符",
            description: kind === "image" ? "图片生成或编辑提示词。" : "视频镜头、主体动作与风格提示词。",
        },
    ];

    if (mode === "ref") {
        paramsTable.push({
            name: "references",
            location: "body",
            type: "array",
            required: true,
            defaultValue: "[{ resourceId, kind, role }]",
            range: "最多 20 项",
            description: "参考素材列表；先通过 POST /api/resources 或 /api/resources/import-url 上传获取 resourceId，role 填 reference。",
        });
    } else if (mode === "flf") {
        paramsTable.push({
            name: "references",
            location: "body",
            type: "array",
            required: true,
            defaultValue: "[first_frame, last_frame]",
            range: "role: first_frame / last_frame",
            description: "首帧与尾帧图片资源列表，分别指定 role 为 first_frame 与 last_frame。",
        });
    }

    const payloadParameters: Record<string, unknown> = {};
    const supportedKeys = new Set([
        "size",
        "quality",
        "imageResolution",
        "count",
        "seconds",
        "ratio",
        "resolution",
        "generateAudio",
        "watermark",
    ]);

    if (model.parameters.length > 0) {
        for (const p of model.parameters) {
            if (!supportedKeys.has(p.name)) continue;
            const defaultVal =
                p.default !== undefined && p.default !== ""
                    ? p.default
                    : p.values && p.values.length > 0
                        ? p.values[0]
                        : p.name === "count"
                            ? 1
                            : undefined;
            if (defaultVal !== undefined && ["size", "imageResolution", "quality", "count", "seconds", "ratio", "resolution"].includes(p.name)) {
                payloadParameters[p.name] = defaultVal;
            }
            paramsTable.push({
                name: `parameters.${p.name}`,
                location: "body",
                type: p.type || "string",
                required: false,
                defaultValue: defaultVal !== undefined ? String(defaultVal) : "-",
                range: formatCatalogParamRange(p),
                description: `${p.label || p.name}${p.pricing ? "（影响计费）" : ""}。`,
            });
        }
    } else if (kind === "image") {
        payloadParameters.size = "1:1";
        payloadParameters.imageResolution = "1k";
        payloadParameters.count = 1;
        paramsTable.push(
            { name: "parameters.size", location: "body", type: "string", required: false, defaultValue: "1:1", range: "1:1、3:4、4:3、16:9、9:16 等", description: "输出画幅比例或像素尺寸。" },
            { name: "parameters.imageResolution", location: "body", type: "string", required: false, defaultValue: "1k", range: "1k、2k、4k", description: "输出分辨率档位（影响计费）。" },
            { name: "parameters.count", location: "body", type: "integer", required: false, defaultValue: "1", range: "1–20", description: "本次生成张数。" },
        );
    } else {
        payloadParameters.seconds = 5;
        payloadParameters.ratio = "16:9";
        payloadParameters.resolution = "720p";
        paramsTable.push(
            { name: "parameters.seconds", location: "body", type: "integer", required: false, defaultValue: "5", range: "视模型支持（如 4/5/6/8/10）", description: "目标视频时长（秒）。" },
            { name: "parameters.ratio", location: "body", type: "string", required: false, defaultValue: "16:9", range: "16:9、9:16、1:1 等", description: "输出视频画幅比例。" },
            { name: "parameters.resolution", location: "body", type: "string", required: false, defaultValue: "720p", range: "720p、1080p（视模型支持）", description: "输出清晰度档位。" },
            { name: "parameters.generateAudio", location: "body", type: "boolean", required: false, defaultValue: "false", range: "true、false", description: "是否同步生成音轨（仅支持有声模型生效）。" },
        );
    }

    return { paramsTable, payloadParameters };
}

function buildPollStep(origin: string, authMode: TutorialAuthMode, mediaLabel: "图片" | "视频"): TutorialStep {
    const base = stripTrailingSlash(origin);
    const pollVariants = buildMultiLangRequest({
        method: "GET",
        url: `${base}/api/tasks/<TASK_ID>`,
        authMode,
    });
    const downloadUrl = `${base}/api/resources/<RESOURCE_ID>/file`;
    const downloadHeader = authHeaderLine(authMode, "yck_YOUR_API_KEY");
    const downloadCurl = `curl -L -o output.${mediaLabel === "图片" ? "png" : "mp4"} "${downloadUrl}" \\\n  -H "${downloadHeader}"`;

    return {
        title: `轮询取回${mediaLabel}并下载`,
        shortLabel: "轮询",
        subTag: false,
        subtitle: `每隔 3–5 秒轮询 GET /api/tasks/{id}，直到 status 为 succeeded 后读取 results[0].resourceId 下载成品。`,
        parameters: [
            {
                name: "id",
                location: "path",
                type: "string",
                required: true,
                defaultValue: "-",
                range: "提交任务返回的 data.id",
                description: "任务唯一 ID。",
            },
        ],
        codeBlocks: [
            {
                label: "查询任务状态",
                tag: "poll",
                code: pollVariants.curl,
                variants: pollVariants,
            },
            {
                label: `下载${mediaLabel}文件`,
                tag: "download",
                code: downloadCurl,
                variants: {
                    curl: downloadCurl,
                    python: `import requests\n\nresp = requests.get(\n    "${downloadUrl}",\n    headers={"${authMode === "x-api-key" ? "X-API-Key" : "Authorization"}": "${authMode === "x-api-key" ? "yck_YOUR_API_KEY" : "Bearer yck_YOUR_API_KEY"}"},\n    timeout=120,\n)\nresp.raise_for_status()\nwith open("output.${mediaLabel === "图片" ? "png" : "mp4"}", "wb") as f:\n    f.write(resp.content)`,
                    javascript: `const res = await fetch("${downloadUrl}", {\n  headers: { "${authMode === "x-api-key" ? "X-API-Key" : "Authorization"}": "${authMode === "x-api-key" ? "yck_YOUR_API_KEY" : "Bearer yck_YOUR_API_KEY"}" },\n});\nconst buffer = await res.arrayBuffer();\nconsole.log("Downloaded bytes:", buffer.byteLength);`,
                },
            },
        ],
        hints: [
            {
                kind: "success",
                label: "终态判断：",
                text: "当 data.status 为 succeeded 时，从 data.results[0].resourceId 取得成品资源 ID；failed 或 cancelled 表示终止，可读取 data.errorMessage。",
            },
            {
                kind: "warn",
                label: "轮询节奏：",
                text: "建议每 3–5 秒轮询一次，避免高频请求触发限流；任务成功后请尽快下载并转存到你自己的对象存储。",
            },
        ],
        testCases: [
            {
                id: `poll-${mediaLabel}`,
                title: "2. 轮询任务状态",
                summary: "将 <TASK_ID> 替换为上一步返回的 data.id 后查询进度与结果",
                method: "GET",
                path: "/api/tasks/<TASK_ID>",
                contentType: "none",
            },
        ],
    };
}

export function buildStudioTutorials(opts: {
    origin: string;
    authMode: TutorialAuthMode;
    catalog?: PublicModelCatalogResponse | null;
    kaiyunGatewayOrigin?: string;
}): TutorialItem[] {
    const base = stripTrailingSlash(opts.origin || "https://studio.kaiyuncode.com");
    const gateway = stripTrailingSlash(opts.kaiyunGatewayOrigin || "https://kaiyuncode.com");
    const authMode = opts.authMode;
    const extracted = extractCatalogModels(opts.catalog);

    const imageModels = extracted.image.length > 0 ? extracted.image : FALLBACK_IMAGE_MODELS;
    const videoModels = extracted.video.length > 0 ? extracted.video : FALLBACK_VIDEO_MODELS;
    const textModels = extracted.text.length > 0 ? extracted.text : FALLBACK_TEXT_MODELS;
    const allModels = [...imageModels, ...videoModels, ...textModels];

    const imageFlowHints: TutorialHint[] = [
        {
            kind: "success",
            label: "提交：",
            text: "POST /api/workbench/tasks 会立即校验余额、冻结预估费用并返回任务对象，请保存 data.id 用于后续查询。",
        },
        {
            kind: "warn",
            label: "轮询：",
            text: "未完成时建议每 3–5 秒查询一次 GET /api/tasks/{id}；当 status 为 succeeded 时直接读取 results[0].resourceId 下载。",
        },
        {
            kind: "success",
            label: "参考图：",
            text: "支持先调用 POST /api/resources（multipart 上传）或 POST /api/resources/import-url（URL 导入）换取 resourceId，再填入 references 数组。",
        },
        {
            kind: "warn",
            label: "尺寸档位：",
            text: "1k / 2k / 4k 为分辨率档位，不同模型支持的 size 与 imageResolution 略有差异，请在上方选择具体模型查看实时参数。",
        },
        {
            kind: "warn",
            label: "防重复扣费：",
            text: "提交超时或网络中断不代表任务失败；可带 X-Idempotency-Key 请求头，重试前先查 GET /api/workbench/tasks?kind=image 核对记录。",
        },
        {
            kind: "success",
            label: "计费：",
            text: "按当前站点配置的渠道价格结算；正式提交前可调用 POST /api/model-catalog/quote 免费预估费用。",
        },
    ];

    const videoFlowHints: TutorialHint[] = [
        {
            kind: "success",
            label: "异步生成：",
            text: "视频生成通常耗时 30 秒至数分钟。提交成功后保存 data.id，通过 GET /api/tasks/{id} 轮询进度，无需长时间保持连接。",
        },
        {
            kind: "warn",
            label: "取消与重试：",
            text: "排队中或运行中任务可通过 POST /api/tasks/{id}/cancel 取消；失败任务可直接调用 POST /api/tasks/{id}/retry 按原参数重跑。",
        },
    ];

    // 1. 图片：文生图
    const imageT2ISteps: TutorialStep[] = [
        {
            title: "认识异步流程",
            shortLabel: "流程",
            subTag: false,
            subtitle: "提交工作台任务拿到 data.id，轮询成功后通过资源接口下载高清成品。",
            flow: ["提交任务", "保存 task.id", "轮询状态", "下载图片文件"],
            codeBlocks: [],
            hints: imageFlowHints,
        },
        ...imageModels.map<TutorialStep>((m) => {
            const { paramsTable, payloadParameters } = buildWorkbenchParameters(m, "image", "t2i");
            const payload = {
                kind: "image",
                channelId: m.channelId,
                model: m.modelKey,
                prompt: "电商香薰蜡烛主图，暖色棚拍光，干净极简浅灰背景，真实摄影质感，主体居中。",
                parameters: payloadParameters,
            };
            const variants = buildMultiLangRequest({
                method: "POST",
                url: `${base}/api/workbench/tasks`,
                authMode,
                body: payload,
            });
            return {
                title: m.displayName !== m.modelKey ? `${m.modelKey}（${m.displayName}）` : m.modelKey,
                shortLabel: m.modelKey,
                subtitle: `${m.description || "最小可运行文生图请求"} · channelId=${m.channelId}`,
                modelKey: m.modelKey,
                channelId: m.channelId,
                parameters: paramsTable,
                codeBlocks: [
                    {
                        label: "提交文生图任务",
                        tag: "request",
                        code: variants.curl,
                        variants,
                    },
                ],
                hints: [
                    {
                        kind: "success",
                        label: "响应读取：",
                        text: "返回 200 且 code=0 后读取 data.id，进入下方轮询步骤或直接在「在线调试」点击一键轮询。",
                    },
                ],
                testCases: [
                    {
                        id: `img-t2i-${m.modelKey}`,
                        title: `1. 提交文生图（${m.modelKey}）`,
                        summary: `向 ${m.channelId} 提交 ${m.modelKey} 文生图任务（真实扣费）`,
                        method: "POST",
                        path: "/api/workbench/tasks",
                        bodyText: JSON.stringify(payload, null, 2),
                        contentType: "json",
                    },
                ],
            };
        }),
        buildPollStep(base, authMode, "图片"),
    ];

    // 2. 图片：多图参考 / 改图
    const imageRefSteps: TutorialStep[] = [
        {
            title: "认识多图参考与改图流程",
            shortLabel: "流程",
            subTag: false,
            subtitle: "先把本地图或公网图导入资源库换取 resourceId，再在 references 中传入即可进行垫图/改图。",
            flow: ["上传参考图", "获得 resourceId", "提交 references", "轮询并下载"],
            codeBlocks: [],
            hints: imageFlowHints.slice(0, 4),
        },
        ...imageModels.map<TutorialStep>((m) => {
            const { paramsTable, payloadParameters } = buildWorkbenchParameters(m, "image", "ref");
            const payload = {
                kind: "image",
                channelId: m.channelId,
                model: m.modelKey,
                prompt: "保留第 1 张商品主体细节与材质，将背景替换为自然柔光大理石台面与绿植光影。",
                parameters: payloadParameters,
                references: [
                    { resourceId: "<RESOURCE_ID_1>", kind: "image", role: "reference" },
                ],
            };
            const variants = buildMultiLangRequest({
                method: "POST",
                url: `${base}/api/workbench/tasks`,
                authMode,
                body: payload,
            });
            return {
                title: m.displayName !== m.modelKey ? `${m.modelKey}（${m.displayName}）` : m.modelKey,
                shortLabel: m.modelKey,
                subtitle: `携带参考图 resourceId 发起图生图/编辑 · channelId=${m.channelId}`,
                modelKey: m.modelKey,
                channelId: m.channelId,
                parameters: paramsTable,
                codeBlocks: [
                    {
                        label: "提交多图参考 / 编辑任务",
                        tag: "request",
                        code: variants.curl,
                        variants,
                    },
                ],
                hints: [
                    {
                        kind: "warn",
                        label: "多图提示：",
                        text: "references 数组最多支持 20 项，建议先用「参考图上传与 URL 导入」获取 resourceId；如有多张图可在 prompt 中按顺序指代。",
                    },
                ],
                testCases: [
                    {
                        id: `img-ref-${m.modelKey}`,
                        title: `1. 提交参考图任务（${m.modelKey}）`,
                        summary: "请先替换 <RESOURCE_ID_1> 为已上传资源的 ID",
                        method: "POST",
                        path: "/api/workbench/tasks",
                        bodyText: JSON.stringify(payload, null, 2),
                        contentType: "json",
                    },
                ],
            };
        }),
        buildPollStep(base, authMode, "图片"),
    ];

    // 3. 图片：参考图上传与 URL 导入
    const uploadHeader = authHeaderLine(authMode, "yck_YOUR_API_KEY");
    const uploadCurl = `curl -X POST "${base}/api/resources" \\\n  -H "${uploadHeader}" \\\n  -F "file=@./product.png"`;
    const importPayload = { url: "https://example.com/product.png" };
    const importVariants = buildMultiLangRequest({
        method: "POST",
        url: `${base}/api/resources/import-url`,
        authMode,
        body: importPayload,
    });
    const imageUploadSteps: TutorialStep[] = [
        {
            title: "方式一：multipart 本地文件上传",
            shortLabel: "本地上传",
            subtitle: "适合本地图片或脚本生成的字节流，直接上传并返回 resourceId。",
            parameters: [
                { name: "file", location: "form-data", type: "file", required: true, defaultValue: "-", range: "PNG / JPEG / WebP / MP4 等", description: "要上传的二进制文件字段。" },
            ],
            codeBlocks: [
                {
                    label: "multipart 上传文件",
                    tag: "upload",
                    code: uploadCurl,
                    variants: {
                        curl: uploadCurl,
                        python: `import requests\n\nwith open("product.png", "rb") as f:\n    resp = requests.post(\n        "${base}/api/resources",\n        headers={"${authMode === "x-api-key" ? "X-API-Key" : "Authorization"}": "${authMode === "x-api-key" ? "yck_YOUR_API_KEY" : "Bearer yck_YOUR_API_KEY"}"},\n        files={"file": f},\n        timeout=60,\n    )\nresp.raise_for_status()\nprint(resp.json())  # 读取 data.id 作为 resourceId`,
                        javascript: `const form = new FormData();\nform.append("file", new Blob([fileBytes], { type: "image/png" }), "product.png");\nconst resp = await fetch("${base}/api/resources", {\n  method: "POST",\n  headers: { "${authMode === "x-api-key" ? "X-API-Key" : "Authorization"}": "${authMode === "x-api-key" ? "yck_YOUR_API_KEY" : "Bearer yck_YOUR_API_KEY"}" },\n  body: form,\n});\nconsole.log(await resp.json());`,
                    },
                },
            ],
            hints: [
                { kind: "success", label: "读取 ID：", text: "上传成功后从 data.id 拿到 resourceId，即可直接填入工作台任务的 references 字段。" },
            ],
            testCases: [
                {
                    id: "upload-resource-multipart",
                    title: "上传本地图片文件",
                    summary: "选择一个本地图片直接上传到你的账号资源库",
                    method: "POST",
                    path: "/api/resources",
                    contentType: "multipart",
                    multipartFieldName: "file",
                },
            ],
        },
        {
            title: "方式二：通过公网 URL 服务端拉取导入",
            shortLabel: "URL 导入",
            subtitle: "无需本地中转下载，由服务端安全抓取公网图片并入库返回 resourceId。",
            parameters: [
                { name: "url", location: "body", type: "string", required: true, defaultValue: "-", range: "可公网访问的 http/https 图片地址", description: "源文件 URL。" },
            ],
            codeBlocks: [
                {
                    label: "URL 导入资源",
                    tag: "import",
                    code: importVariants.curl,
                    variants: importVariants,
                },
            ],
            hints: [
                { kind: "warn", label: "安全限制：", text: "服务端会校验并阻止内网/环回地址，请确保传入可公网直连的 HTTPS 图片 URL。" },
            ],
            testCases: [
                {
                    id: "upload-resource-url",
                    title: "通过公网 URL 导入",
                    summary: "由服务端拉取公网图片并返回 resourceId",
                    method: "POST",
                    path: "/api/resources/import-url",
                    bodyText: JSON.stringify(importPayload, null, 2),
                    contentType: "json",
                },
            ],
        },
    ];

    // 4. 图片：開運中转标准图片接口（继承 KaiyunCode 教程）
    const kaiyunImageRefSteps: TutorialStep[] = [
        {
            title: "Gemini 图片生成（/v1/chat/completions）",
            shortLabel: "Gemini 图片",
            subtitle: `開運中转网关（${gateway}）使用 /v1/chat/completions 调用 Gemini 图片模型，尺寸放在 extra_body.google.image_config。`,
            parameters: [
                { name: "model", location: "body", type: "string", required: true, defaultValue: "gemini-3.1-flash-image", range: "gemini-3.1-flash-image、gemini-3.0-pro-image 等", description: "開運中转平台已开放的图片模型名。" },
                { name: "extra_body.google.image_config", location: "body", type: "object", required: false, defaultValue: '{ image_size: "1K", aspect_ratio: "1:1" }', range: "image_size: 1K/2K/4K；aspect_ratio: 1:1/16:9 等", description: "控制输出分辨率档位与画幅比例。" },
                { name: "messages[0].content", location: "body", type: "array", required: true, defaultValue: "-", range: "文本项 + 可选 image_url 参考图", description: "提示词与参考图内容数组。" },
            ],
            codeBlocks: [
                {
                    label: "curl（開運中转）",
                    tag: "gateway",
                    code: `curl ${gateway}/v1/chat/completions \\\n  -H "Authorization: Bearer KAIYUN_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "gemini-3.1-flash-image",\n    "temperature": 0.8,\n    "extra_body": {\n      "google": {\n        "image_config": {\n          "image_size": "1K",\n          "aspect_ratio": "1:1"\n        }\n      }\n    },\n    "messages": [\n      {\n        "role": "user",\n        "content": [\n          {\n            "type": "text",\n            "text": "生成一张电商香薰蜡烛主图，暖色棚拍光，背景干净，产品居中。"\n          }\n        ]\n      }\n    ]\n  }'`,
                },
            ],
            hints: [
                { kind: "warn", label: "注意网关区分：", text: `此示例面向開運中转网关（${gateway}），需使用中转站点签发的 sk-... API Key；若需调用本站工作台请切换左侧「文生图」或「多图参考生图」。` },
            ],
        },
        {
            title: "GPT Image 2 异步生图（/v1/images/async/generations）",
            shortLabel: "GPT Image 2 异步",
            subtitle: `向 ${gateway}/v1/images/async/generations 提交异步生图任务，随后轮询 /v1/images/async/{taskId}。`,
            flow: ["提交异步生图", "获取 task_id", "每 5 秒轮询", "读取图片 URL"],
            parameters: [
                { name: "model", location: "body", type: "string", required: true, defaultValue: "gpt-image-2", range: "gpt-image-2、seedream-5.0-pro 等", description: "异步图片模型 ID。" },
                { name: "prompt", location: "body", type: "string", required: true, defaultValue: "-", range: "非空文本", description: "生图提示词。" },
                { name: "size", location: "body", type: "string", required: false, defaultValue: "1024x1024", range: "1024x1024 / 1K / 2K", description: "输出尺寸或档位。" },
                { name: "quality", location: "body", type: "string", required: false, defaultValue: "high", range: "low / medium / high", description: "渲染质量档位。" },
            ],
            codeBlocks: [
                {
                    label: "提交异步文生图",
                    tag: "submit",
                    code: `curl ${gateway}/v1/images/async/generations \\\n  -H "Authorization: Bearer KAIYUN_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "gpt-image-2",\n    "prompt": "生成一张电商运动水杯主图，白底，真实摄影质感，主体居中，柔和阴影。",\n    "size": "1024x1024",\n    "quality": "high",\n    "background": "opaque",\n    "output_format": "png",\n    "n": 1\n  }'`,
                },
                {
                    label: "轮询异步图片任务",
                    tag: "poll",
                    code: `curl ${gateway}/v1/images/async/TASK_ID \\\n  -H "Authorization: Bearer KAIYUN_API_KEY"`,
                },
            ],
            hints: [
                { kind: "success", label: "图生图编辑：", text: `multipart 图生图编辑请调用 POST ${gateway}/v1/images/async/edits，同样轮询 /v1/images/async/{taskId}。` },
            ],
        },
    ];

    // 5. 视频：文生视频
    const videoT2VSteps: TutorialStep[] = [
        {
            title: "认识异步视频流程",
            shortLabel: "流程",
            subTag: false,
            subtitle: "提交视频工作台任务后立即获得 data.id，定时轮询状态并在成功后下载 MP4 成品。",
            flow: ["提交视频任务", "保存 task.id", "轮询进度", "下载视频文件"],
            codeBlocks: [],
            hints: videoFlowHints,
        },
        ...videoModels.map<TutorialStep>((m) => {
            const { paramsTable, payloadParameters } = buildWorkbenchParameters(m, "video", "t2i");
            const payload = {
                kind: "video",
                channelId: m.channelId,
                model: m.modelKey,
                prompt: "清晨的海岸线，电影感航拍镜头缓慢推进，金色日出洒在轻柔海浪上，画面细腻稳定。",
                parameters: payloadParameters,
            };
            const variants = buildMultiLangRequest({
                method: "POST",
                url: `${base}/api/workbench/tasks`,
                authMode,
                body: payload,
            });
            return {
                title: m.displayName !== m.modelKey ? `${m.modelKey}（${m.displayName}）` : m.modelKey,
                shortLabel: m.modelKey,
                subtitle: `${m.description || "最小可运行文生视频请求"} · channelId=${m.channelId}`,
                modelKey: m.modelKey,
                channelId: m.channelId,
                parameters: paramsTable,
                codeBlocks: [
                    { label: "提交文生视频任务", tag: "request", code: variants.curl, variants },
                ],
                hints: [
                    { kind: "success", label: "报价建议：", text: "不同分辨率与时长价格差异较大，正式提交前建议先用 POST /api/model-catalog/quote 预估所需费用。" },
                ],
                testCases: [
                    {
                        id: `vid-t2v-${m.modelKey}`,
                        title: `1. 提交文生视频（${m.modelKey}）`,
                        summary: `向 ${m.channelId} 提交 ${m.modelKey} 文生视频任务（真实扣费）`,
                        method: "POST",
                        path: "/api/workbench/tasks",
                        bodyText: JSON.stringify(payload, null, 2),
                        contentType: "json",
                    },
                ],
            };
        }),
        buildPollStep(base, authMode, "视频"),
    ];

    // 6. 视频：单图/多图参考生视频
    const videoI2VSteps: TutorialStep[] = [
        {
            title: "图生视频流程",
            shortLabel: "流程",
            subTag: false,
            subtitle: "先上传参考图得到 resourceId，提交带 references 的视频任务并轮询成品。",
            flow: ["上传参考图", "提交视频任务", "轮询状态", "下载 MP4"],
            codeBlocks: [],
            hints: videoFlowHints,
        },
        ...videoModels.map<TutorialStep>((m) => {
            const { paramsTable, payloadParameters } = buildWorkbenchParameters(m, "video", "ref");
            const payload = {
                kind: "video",
                channelId: m.channelId,
                model: m.modelKey,
                prompt: "让参考图中的主体自然轻微动作，镜头缓慢推近，保持人物与服装一致性，电影级光影。",
                parameters: payloadParameters,
                references: [
                    { resourceId: "<IMAGE_RESOURCE_ID>", kind: "image", role: "reference" },
                ],
            };
            const variants = buildMultiLangRequest({
                method: "POST",
                url: `${base}/api/workbench/tasks`,
                authMode,
                body: payload,
            });
            return {
                title: m.displayName !== m.modelKey ? `${m.modelKey}（${m.displayName}）` : m.modelKey,
                shortLabel: m.modelKey,
                subtitle: `携带参考图片生成视频 · channelId=${m.channelId}`,
                modelKey: m.modelKey,
                channelId: m.channelId,
                parameters: paramsTable,
                codeBlocks: [
                    { label: "提交图生视频任务", tag: "request", code: variants.curl, variants },
                ],
                hints: [
                    { kind: "warn", label: "多图参考：", text: "部分模型支持传入多张参考图（如人物/服装/场景），可在 references 中追加多项并在提示词中说明各自作用。" },
                ],
                testCases: [
                    {
                        id: `vid-i2v-${m.modelKey}`,
                        title: `1. 提交图生视频（${m.modelKey}）`,
                        summary: "请先替换 <IMAGE_RESOURCE_ID> 为已上传图片资源 ID",
                        method: "POST",
                        path: "/api/workbench/tasks",
                        bodyText: JSON.stringify(payload, null, 2),
                        contentType: "json",
                    },
                ],
            };
        }),
        buildPollStep(base, authMode, "视频"),
    ];

    // 7. 视频：首尾帧生视频
    const videoFLFSteps: TutorialStep[] = [
        {
            title: "首尾帧控制流程",
            shortLabel: "流程",
            subTag: false,
            subtitle: "分别上传首帧与尾帧图片，通过 role=first_frame / last_frame 精确约束视频起止画面。",
            flow: ["上传首/尾帧", "绑定 role", "提交任务", "轮询下载"],
            codeBlocks: [],
            hints: videoFlowHints,
        },
        ...videoModels.map<TutorialStep>((m) => {
            const { paramsTable, payloadParameters } = buildWorkbenchParameters(m, "video", "flf");
            const payload = {
                kind: "video",
                channelId: m.channelId,
                model: m.modelKey,
                prompt: "平滑过渡镜头，从首帧自然推镜并转场至尾帧构图，光线衔接柔和。",
                parameters: payloadParameters,
                references: [
                    { resourceId: "<FIRST_FRAME_RESOURCE_ID>", kind: "image", role: "first_frame" },
                    { resourceId: "<LAST_FRAME_RESOURCE_ID>", kind: "image", role: "last_frame" },
                ],
            };
            const variants = buildMultiLangRequest({
                method: "POST",
                url: `${base}/api/workbench/tasks`,
                authMode,
                body: payload,
            });
            return {
                title: m.displayName !== m.modelKey ? `${m.modelKey}（${m.displayName}）` : m.modelKey,
                shortLabel: m.modelKey,
                subtitle: `首尾帧生视频请求 · channelId=${m.channelId}`,
                modelKey: m.modelKey,
                channelId: m.channelId,
                parameters: paramsTable,
                codeBlocks: [
                    { label: "提交首尾帧视频任务", tag: "request", code: variants.curl, variants },
                ],
                hints: [
                    { kind: "warn", label: "画幅一致：", text: "建议首帧与尾帧使用相同宽高比，并与 parameters.ratio 保持一致，以获得最佳转场效果。" },
                ],
                testCases: [
                    {
                        id: `vid-flf-${m.modelKey}`,
                        title: `1. 提交首尾帧视频（${m.modelKey}）`,
                        summary: "替换首帧与尾帧 resourceId 后提交",
                        method: "POST",
                        path: "/api/workbench/tasks",
                        bodyText: JSON.stringify(payload, null, 2),
                        contentType: "json",
                    },
                ],
            };
        }),
        buildPollStep(base, authMode, "视频"),
    ];

    // 8. 视频：大文件分片上传
    const chunkInitPayload = {
        fileName: "source-clip.mp4",
        mimeType: "video/mp4",
        totalSize: 15728640,
        chunkSize: 5242880,
    };
    const chunkInitVariants = buildMultiLangRequest({
        method: "POST",
        url: `${base}/api/resources/uploads`,
        authMode,
        body: chunkInitPayload,
    });
    const chunkPartCurl = `curl -X PUT "${base}/api/resources/uploads/<UPLOAD_ID>/parts/0" \\\n  -H "${uploadHeader}" \\\n  -H "Content-Type: application/octet-stream" \\\n  --data-binary "@part_0.bin"`;
    const chunkCompleteVariants = buildMultiLangRequest({
        method: "POST",
        url: `${base}/api/resources/uploads/<UPLOAD_ID>/complete`,
        authMode,
        body: {},
    });
    const videoChunkedSteps: TutorialStep[] = [
        {
            title: "三步完成大文件分片上传",
            shortLabel: "分片上传",
            subtitle: "适合大体积视频参考素材或高分辨率原图，避免单次请求超时。",
            flow: ["创建上传会话", "按序 PUT 分片", "POST complete 合并", "获得 resourceId"],
            parameters: [
                { name: "fileName", location: "body", type: "string", required: true, defaultValue: "source-clip.mp4", range: "文件名含后缀", description: "原始文件名。" },
                { name: "mimeType", location: "body", type: "string", required: true, defaultValue: "video/mp4", range: "video/mp4、image/png 等", description: "文件 MIME 类型。" },
                { name: "totalSize", location: "body", type: "integer", required: true, defaultValue: "-", range: "字节数", description: "文件总大小（字节）。" },
                { name: "chunkSize", location: "body", type: "integer", required: false, defaultValue: "5242880", range: "默认 5MB", description: "单个分片大小（字节）。" },
            ],
            codeBlocks: [
                { label: "1. 创建分片上传会话", tag: "init", code: chunkInitVariants.curl, variants: chunkInitVariants },
                { label: "2. 上传分片（索引从 0 开始）", tag: "part", code: chunkPartCurl },
                { label: "3. 合并分片获取 resourceId", tag: "complete", code: chunkCompleteVariants.curl, variants: chunkCompleteVariants },
            ],
            hints: [
                { kind: "success", label: "断点续传：", text: "所有分片上传完成后调用 complete 接口，返回结构与 POST /api/resources 一致。" },
            ],
            testCases: [
                {
                    id: "chunked-init",
                    title: "创建分片上传会话",
                    summary: "初始化一个分片上传会话并返回 uploadId",
                    method: "POST",
                    path: "/api/resources/uploads",
                    bodyText: JSON.stringify(chunkInitPayload, null, 2),
                    contentType: "json",
                },
            ],
        },
    ];

    // 9. 视频：開運中转标准视频接口（继承 KaiyunCode 教程）
    const kaiyunVideoRefSteps: TutorialStep[] = [
        {
            title: "Sora / Flow VEO / Flow Omni 标准视频接口（/v1/videos）",
            shortLabel: "标准 /v1/videos",
            subtitle: `開運中转网关（${gateway}）统一通过 POST /v1/videos 提交并轮询 GET /v1/videos/{taskId}。`,
            flow: ["POST /v1/videos", "读取 id / task_id", "GET /v1/videos/{taskId}", "读取 video_url"],
            parameters: [
                { name: "model", location: "body", type: "string", required: true, defaultValue: "omni", range: "sora-v3-fast、veo_3_1_t2v_fast、omni、omni_video_edit 等", description: "中转网关视频模型名。" },
                { name: "prompt", location: "body", type: "string", required: true, defaultValue: "-", range: "非空文本", description: "视频提示词。" },
                { name: "duration", location: "body", type: "integer", required: false, defaultValue: "8", range: "omni 仅 4/6/8/10；VEO 固定 8s 请勿传 duration", description: "视频时长（秒）。" },
                { name: "aspect_ratio", location: "body", type: "string", required: false, defaultValue: "16:9", range: "16:9、9:16", description: "输出画幅比例。" },
            ],
            codeBlocks: [
                {
                    label: "Flow Omni 文生视频",
                    tag: "omni",
                    code: `curl ${gateway}/v1/videos \\\n  -H "Authorization: Bearer KAIYUN_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "omni",\n    "prompt": "雨后霓虹街道，镜头平稳向前移动",\n    "duration": 8,\n    "aspect_ratio": "16:9"\n  }'`,
                },
                {
                    label: "Flow VEO 文生视频（固定 8 秒 720p）",
                    tag: "veo",
                    code: `curl ${gateway}/v1/videos \\\n  -H "Authorization: Bearer KAIYUN_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "veo_3_1_t2v_fast",\n    "prompt": "清晨的海岸线，电影感航拍，镜头缓慢推进",\n    "resolution": "720p"\n  }'`,
                },
                {
                    label: "轮询视频结果",
                    tag: "poll",
                    code: `curl ${gateway}/v1/videos/TASK_ID \\\n  -H "Authorization: Bearer KAIYUN_API_KEY"`,
                },
            ],
            hints: [
                { kind: "warn", label: "模型差异：", text: "Flow VEO 固定 8 秒 720p 不传 duration；omni_video_edit 需提供不超过 30 秒的 video_url 及 messages.content（1 条文本 + 最多 5 张参考图）。" },
            ],
        },
    ];

    // 10. 文本与模型：模型目录
    const catalogVariants = buildMultiLangRequest({
        method: "GET",
        url: `${base}/api/model-catalog`,
        authMode,
    });
    const modelCatalogSteps: TutorialStep[] = [
        {
            title: "获取当前站点可用模型目录与能力参数",
            shortLabel: "模型目录",
            subtitle: "一次拉取全部已启用的渠道（channelId）、模型键（modelKey）与支持的参数范围（capabilityConfig）。",
            parameters: [
                { name: authMode === "x-api-key" ? "X-API-Key" : "Authorization", location: "header", type: "string", required: false, defaultValue: authMode === "x-api-key" ? "yck_..." : "Bearer yck_...", range: "个人 API Key（公开目录可免鉴权）", description: "带上个人 API Key 后返回该账号分组可见的完整模型目录。" },
            ],
            codeBlocks: [
                { label: "获取模型目录", tag: "request", code: catalogVariants.curl, variants: catalogVariants },
            ],
            hints: [
                { kind: "success", label: "推荐第一步：", text: "外部脚本启动时先调一次 /api/model-catalog 缓存 channelId 与 modelKey，再用于费用预估和任务提交。" },
            ],
            testCases: [
                {
                    id: "get-model-catalog",
                    title: "查询模型目录（零费用）",
                    summary: "立即获取当前站点全部启用渠道与模型配置",
                    method: "GET",
                    path: "/api/model-catalog",
                    contentType: "none",
                },
            ],
        },
    ];

    // 11. 文本与模型：费用预估
    const quoteModels = allModels.slice(0, 12);
    const modelQuoteSteps: TutorialStep[] = quoteModels.map<TutorialStep>((m) => {
        const intent =
            m.capability === "image"
                ? { capability: "image", count: 1, imageResolution: "1k", size: "1:1" }
                : m.capability === "video"
                    ? { capability: "video", seconds: 5, resolution: "720p", ratio: "16:9" }
                    : { capability: "text", inputTokens: 1000, outputTokens: 500 };
        const payload = {
            channelId: m.channelId,
            modelKey: m.modelKey,
            intent,
        };
        const variants = buildMultiLangRequest({
            method: "POST",
            url: `${base}/api/model-catalog/quote`,
            authMode,
            body: payload,
        });
        return {
            title: m.displayName !== m.modelKey ? `${m.modelKey}（${m.displayName}）` : m.modelKey,
            shortLabel: m.modelKey,
            subtitle: `预估 ${m.modelKey} 的本次调用费用（不创建任务、不冻结或扣费）。`,
            modelKey: m.modelKey,
            channelId: m.channelId,
            parameters: [
                { name: "channelId", location: "body", type: "string", required: true, defaultValue: m.channelId, range: "见 /api/model-catalog", description: "渠道 ID。" },
                { name: "modelKey", location: "body", type: "string", required: true, defaultValue: m.modelKey, range: m.modelKey, description: "模型键。" },
                { name: "intent", location: "body", type: "object", required: true, defaultValue: JSON.stringify(intent), range: "capability + 尺寸/时长/数量等参数", description: "本次请求参数意图，用于匹配定价档位。" },
            ],
            codeBlocks: [
                { label: "预估模型费用", tag: "quote", code: variants.curl, variants },
            ],
            hints: [
                { kind: "success", label: "零风险校验：", text: "此接口不会产生扣费或任务记录，非常适合在批量脚本执行前做预算校验。" },
            ],
            testCases: [
                {
                    id: `quote-${m.modelKey}`,
                    title: `预估 ${m.modelKey} 费用（不扣费）`,
                    summary: "根据当前定价策略返回预计消耗金额（microcredits）",
                    method: "POST",
                    path: "/api/model-catalog/quote",
                    bodyText: JSON.stringify(payload, null, 2),
                    contentType: "json",
                },
            ],
        };
    });

    // 12. 文本与模型：文本任务与 SSE 流式读取
    const textDeltasVariants = buildMultiLangRequest({
        method: "GET",
        url: `${base}/api/tasks/<TASK_ID>/text-deltas?after=0`,
        authMode,
    });
    const textEventsCurl = `curl -N "${base}/api/tasks/<TASK_ID>/text-events?after=0" \\\n  -H "${uploadHeader}" \\\n  -H "Accept: text/event-stream"`;
    const textStreamSteps: TutorialStep[] = [
        {
            title: "实时订阅文本任务流（SSE 与增量游标）",
            shortLabel: "流式读取",
            subtitle: "支持通过 SSE 实时接收输出块，或使用 after 游标轮询拉取断点续传增量。",
            parameters: [
                { name: "id", location: "path", type: "string", required: true, defaultValue: "-", range: "文本任务 ID", description: "目标文本任务 ID。" },
                { name: "after", location: "query", type: "integer", required: false, defaultValue: "0", range: "递增事件序号（非任务 ID）", description: "断点续传游标，仅返回大于该序号的新增量。" },
            ],
            codeBlocks: [
                { label: "SSE 实时订阅（text/event-stream）", tag: "sse", code: textEventsCurl },
                { label: "增量轮询（JSON）", tag: "deltas", code: textDeltasVariants.curl, variants: textDeltasVariants },
            ],
            hints: [
                { kind: "success", label: "断线重连：", text: "将每条事件的递增序号保存下来，重连时通过 ?after=<seq> 即可无缝续接，不丢字也不重复。" },
            ],
            testCases: [
                {
                    id: "text-deltas",
                    title: "拉取文本任务增量",
                    summary: "替换 <TASK_ID> 后查看任务输出片段",
                    method: "GET",
                    path: "/api/tasks/<TASK_ID>/text-deltas?after=0",
                    contentType: "none",
                },
            ],
        },
    ];

    // 13. 文本与模型：開運中转 OpenAI / Claude / Gemini 标准协议（继承 KaiyunCode 核心教程）
    const kaiyunTextProtocolSteps: TutorialStep[] = [
        {
            title: "Responses（推荐新项目与 Codex）",
            shortLabel: "Responses",
            subtitle: `Base URL 填 ${gateway}/v1；input 写法更短，适合新式 OpenAI SDK 与工具调用链路。`,
            parameters: [
                { name: "model", location: "body", type: "string", required: true, defaultValue: "gpt-5.4-mini-plus", range: "以中转 /v1/models 返回结果为准", description: "要调用的模型 ID。" },
                { name: "input", location: "body", type: "string | array", required: true, defaultValue: "-", range: "文本或结构化内容数组", description: "本次请求的输入内容。" },
                { name: "stream", location: "body", type: "boolean", required: false, defaultValue: "false", range: "true、false", description: "设为 true 时以 SSE 持续返回事件。" },
            ],
            codeBlocks: [
                {
                    label: "Responses 请求示例",
                    tag: "request",
                    code: `curl ${gateway}/v1/responses \\\n  -H "Authorization: Bearer KAIYUN_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "gpt-5.4-mini-plus",\n    "input": "你好，给我一个简短的产品卖点"\n  }'`,
                    variants: {
                        curl: `curl ${gateway}/v1/responses \\\n  -H "Authorization: Bearer KAIYUN_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "gpt-5.4-mini-plus",\n    "input": "你好，给我一个简短的产品卖点"\n  }'`,
                        javascript: `import OpenAI from "openai";\n\nconst client = new OpenAI({\n  apiKey: "KAIYUN_API_KEY",\n  baseURL: "${gateway}/v1",\n});\n\nconst response = await client.responses.create({\n  model: "gpt-5.4-mini-plus",\n  input: "你好，给我一个简短的产品卖点",\n});\n\nconsole.log(response.output_text);`,
                        python: `from openai import OpenAI\n\nclient = OpenAI(\n    api_key="KAIYUN_API_KEY",\n    base_url="${gateway}/v1",\n)\n\nresponse = client.responses.create(\n    model="gpt-5.4-mini-plus",\n    input="你好，给我一个简短的产品卖点",\n)\nprint(response.output_text)`,
                    },
                },
            ],
            hints: [
                { kind: "success", label: "读取结果：", text: "在 OpenAI 官方 SDK 中可直接读取 response.output_text。" },
            ],
        },
        {
            title: "Chat Completions（兼容旧项目与多轮对话）",
            shortLabel: "Chat Completions",
            subtitle: `Base URL 填 ${gateway}/v1，兼容所有 OpenAI Chat Completions 生态项目。`,
            parameters: [
                { name: "model", location: "body", type: "string", required: true, defaultValue: "gpt-5.4-mini-plus", range: "见中转模型列表", description: "模型名称。" },
                { name: "messages", location: "body", type: "array", required: true, defaultValue: "-", range: "[{ role, content }]", description: "对话消息历史列表。" },
                { name: "stream", location: "body", type: "boolean", required: false, defaultValue: "false", range: "true、false", description: "是否开启 SSE 流式输出。" },
            ],
            codeBlocks: [
                {
                    label: "Chat Completions 示例",
                    tag: "request",
                    code: `curl ${gateway}/v1/chat/completions \\\n  -H "Authorization: Bearer KAIYUN_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "gpt-5.4-mini-plus",\n    "messages": [\n      { "role": "user", "content": "你好，请帮我解析项目" }\n    ]\n  }'`,
                    variants: {
                        curl: `curl ${gateway}/v1/chat/completions \\\n  -H "Authorization: Bearer KAIYUN_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "gpt-5.4-mini-plus",\n    "messages": [\n      { "role": "user", "content": "你好，请帮我解析项目" }\n    ]\n  }'`,
                        python: `from openai import OpenAI\n\nclient = OpenAI(api_key="KAIYUN_API_KEY", base_url="${gateway}/v1")\nres = client.chat.completions.create(\n    model="gpt-5.4-mini-plus",\n    messages=[{"role": "user", "content": "你好，请帮我解析项目"}],\n)\nprint(res.choices[0].message.content)`,
                        javascript: `import OpenAI from "openai";\n\nconst client = new OpenAI({ apiKey: "KAIYUN_API_KEY", baseURL: "${gateway}/v1" });\nconst res = await client.chat.completions.create({\n  model: "gpt-5.4-mini-plus",\n  messages: [{ role: "user", content: "你好，请帮我解析项目" }],\n});\nconsole.log(res.choices[0].message.content);`,
                    },
                },
            ],
            hints: [
                { kind: "success", label: "无缝迁移：", text: "既有 OpenAI 项目通常只需替换 baseURL 与 API Key 即可完成接入。" },
            ],
        },
        {
            title: "Anthropic Messages（Claude 模型与 Claude Code）",
            shortLabel: "Claude Messages",
            subtitle: `Anthropic SDK 的 base_url 必须填根地址 ${gateway}，不要追加 /v1！`,
            parameters: [
                { name: "model", location: "body", type: "string", required: true, defaultValue: "claude-opus-4-7", range: "见中转 Claude 模型列表", description: "Claude 模型名称。" },
                { name: "max_tokens", location: "body", type: "integer", required: true, defaultValue: "1024", range: "正整数", description: "本次回复允许的最大输出 Token 数。" },
                { name: "messages", location: "body", type: "array", required: true, defaultValue: "-", range: "[{ role, content }]", description: "Anthropic Messages 格式消息数组。" },
            ],
            codeBlocks: [
                {
                    label: "Anthropic SDK / curl 示例",
                    tag: "claude",
                    code: `from anthropic import Anthropic\n\nclient = Anthropic(\n    api_key="KAIYUN_API_KEY",\n    base_url="${gateway}"\n)\n\nmessage = client.messages.create(\n    model="claude-opus-4-7",\n    max_tokens=1024,\n    messages=[\n        {"role": "user", "content": "你好，给我一个简短的产品卖点"}\n    ],\n)\n\nprint(message.content[0].text)`,
                    variants: {
                        python: `from anthropic import Anthropic\n\nclient = Anthropic(\n    api_key="KAIYUN_API_KEY",\n    base_url="${gateway}"\n)\n\nmessage = client.messages.create(\n    model="claude-opus-4-7",\n    max_tokens=1024,\n    messages=[\n        {"role": "user", "content": "你好，给我一个简短的产品卖点"}\n    ],\n)\n\nprint(message.content[0].text)`,
                        curl: `curl ${gateway}/v1/messages \\\n  -H "x-api-key: KAIYUN_API_KEY" \\\n  -H "anthropic-version: 2023-06-01" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "claude-opus-4-7",\n    "max_tokens": 1024,\n    "messages": [{ "role": "user", "content": "你好，给我一个简短的产品卖点" }]\n  }'`,
                        javascript: `import Anthropic from "@anthropic-ai/sdk";\n\nconst client = new Anthropic({ apiKey: "KAIYUN_API_KEY", baseURL: "${gateway}" });\nconst message = await client.messages.create({\n  model: "claude-opus-4-7",\n  max_tokens: 1024,\n  messages: [{ role: "user", content: "你好，给我一个简短的产品卖点" }],\n});\nconsole.log(message.content[0]);`,
                    },
                },
            ],
            hints: [
                { kind: "warn", label: "常见踩坑：", text: `Anthropic SDK 内部会自动拼接 /v1/messages，因此 base_url 必须填 ${gateway} 而不是 ${gateway}/v1。` },
            ],
        },
        {
            title: "Gemini 原生接口（generateContent）",
            shortLabel: "Gemini 原生",
            subtitle: `调用 ${gateway}/v1beta/models/{model}:generateContent 发起原生 Gemini 文本或图像生成。`,
            parameters: [
                { name: "model", location: "path", type: "string", required: true, defaultValue: "gemini-3.1-pro", range: "见中转 Gemini 模型列表", description: "路径中的模型名称。" },
                { name: "contents", location: "body", type: "array", required: true, defaultValue: "-", range: "Gemini contents 数组", description: "输入文本与多模态 parts。" },
            ],
            codeBlocks: [
                {
                    label: "Gemini generateContent",
                    tag: "gemini",
                    code: `curl "${gateway}/v1beta/models/gemini-3.1-pro:generateContent" \\\n  -H "Authorization: Bearer KAIYUN_API_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "contents": [\n      { "role": "user", "parts": [{ "text": "你好，请简要总结本项目的核心亮点" }] }\n    ]\n  }'`,
                },
            ],
            hints: [
                { kind: "success", label: "流式接口：", text: "将路径后缀改为 :streamGenerateContent?alt=sse 即可开启原生流式响应。" },
            ],
        },
    ];

    // 14. 客户端配置（Claude Code / Codex / ChatGPT / WorkBuddy）
    const clientGuideSteps: TutorialStep[] = [
        {
            title: "Claude Code 配置",
            shortLabel: "Claude Code",
            subtitle: `在终端环境变量或 ~/.claude/settings.json 中配置開運中转根地址 ${gateway}（不加 /v1）。`,
            codeBlocks: [
                {
                    label: "环境变量配置（macOS / Linux）",
                    tag: "shell",
                    code: `export ANTHROPIC_BASE_URL="${gateway}"\nexport ANTHROPIC_AUTH_TOKEN="KAIYUN_API_KEY"\nclaude`,
                },
                {
                    label: "~/.claude/settings.json",
                    tag: "json",
                    code: JSON.stringify(
                        {
                            env: {
                                ANTHROPIC_BASE_URL: gateway,
                                ANTHROPIC_AUTH_TOKEN: "KAIYUN_API_KEY",
                            },
                        },
                        null,
                        2,
                    ),
                },
            ],
            hints: [
                { kind: "warn", label: "注意：", text: `ANTHROPIC_BASE_URL 不要带 /v1 后缀，修改配置后请重启 Claude Code 终端会话。` },
            ],
        },
        {
            title: "Codex CLI 配置",
            shortLabel: "Codex CLI",
            subtitle: `在 ~/.codex/config.toml 中指向 ${gateway}/v1（OpenAI Responses 协议）。`,
            codeBlocks: [
                {
                    label: "~/.codex/config.toml",
                    tag: "toml",
                    code: `model_provider = "kaiyun"\nmodel = "gpt-5.4-mini-plus"\n\n[model_providers.kaiyun]\nname = "KaiyunCode"\nbase_url = "${gateway}/v1"\nwire_api = "responses"\nenv_key = "KAIYUN_API_KEY"`,
                },
                {
                    label: "启动命令",
                    tag: "shell",
                    code: `export KAIYUN_API_KEY="在这里替换成你的_API_KEY"\ncodex`,
                },
            ],
            hints: [
                { kind: "success", label: "推荐协议：", text: "Codex 推荐使用 wire_api = \"responses\"，与中转 /v1/responses 原生匹配。" },
            ],
        },
        {
            title: "第三方客户端（ChatGPT / WorkBuddy 等自定义模型）",
            shortLabel: "第三方客户端",
            subtitle: "所有支持 OpenAI Compatible 的桌面客户端只需填写 Base URL 与 API Key。",
            codeBlocks: [
                {
                    label: "客户端通用填写参数",
                    tag: "config",
                    code: `OpenAI 兼容 Base URL:  ${gateway}/v1\nAnthropic 兼容 Base URL: ${gateway}\nAPI Key:                KAIYUN_API_KEY\n影策工作台 API Base URL: ${base}\n影策工作台 API Key:      yck_YOUR_API_KEY`,
                },
            ],
            hints: [
                { kind: "success", label: "完整图文教程：", text: `更多客户端截图与模型定价可访问 ${gateway}/docs 。` },
            ],
        },
    ];

    // 15. 工作台与资产：身份与余额
    const sessionVariants = buildMultiLangRequest({ method: "GET", url: `${base}/api/auth/session`, authMode });
    const walletVariants = buildMultiLangRequest({ method: "GET", url: `${base}/api/wallet`, authMode });
    const authWalletSteps: TutorialStep[] = [
        {
            title: "校验当前 API Key 身份",
            shortLabel: "身份校验",
            subtitle: "确认 API Key 是否有效、所属账号以及角色权限。",
            codeBlocks: [
                { label: "校验身份", tag: "session", code: sessionVariants.curl, variants: sessionVariants },
            ],
            hints: [
                { kind: "success", label: "请求头兼容：", text: "本站所有开放工作台接口同时支持 Authorization: Bearer yck_... 与 X-API-Key: yck_...。" },
            ],
            testCases: [
                {
                    id: "check-session",
                    title: "1. 校验 API Key 身份",
                    summary: "返回当前密钥对应的用户基本信息（零费用）",
                    method: "GET",
                    path: "/api/auth/session",
                    contentType: "none",
                },
            ],
        },
        {
            title: "查询账户余额与流水",
            shortLabel: "账户余额",
            subtitle: "读取可用余额（microcredits）、冻结额度与近期消费/充值记录。",
            codeBlocks: [
                { label: "查询钱包余额", tag: "wallet", code: walletVariants.curl, variants: walletVariants },
            ],
            hints: [
                { kind: "warn", label: "单位换算：", text: "钱包账本以最小单位（microcredits）存储，1 元 = 1,000,000 microcredits（即界面显示的 ¥1.00）。" },
            ],
            testCases: [
                {
                    id: "check-wallet",
                    title: "2. 查询账号余额",
                    summary: "返回当前账号余额与流水明细（零费用）",
                    method: "GET",
                    path: "/api/wallet",
                    contentType: "none",
                },
            ],
        },
    ];

    // 16. 工作台与资产：任务列表、取消与重试
    const listTasksVariants = buildMultiLangRequest({ method: "GET", url: `${base}/api/workbench/tasks?kind=image&pageSize=20`, authMode });
    const cancelTaskVariants = buildMultiLangRequest({ method: "POST", url: `${base}/api/tasks/<TASK_ID>/cancel`, authMode });
    const retryTaskVariants = buildMultiLangRequest({ method: "POST", url: `${base}/api/tasks/<TASK_ID>/retry`, authMode });
    const tasksManageSteps: TutorialStep[] = [
        {
            title: "查询工作台任务列表",
            shortLabel: "任务列表",
            subtitle: "按 image / video 分类查询近期任务与状态，支持 activeOnly=true 仅看进行中任务。",
            parameters: [
                { name: "kind", location: "query", type: "string", required: true, defaultValue: "image", range: "image、video", description: "工作台类型。" },
                { name: "activeOnly", location: "query", type: "boolean", required: false, defaultValue: "false", range: "true、false", description: "是否仅返回排队中或运行中的任务。" },
                { name: "pageSize", location: "query", type: "integer", required: false, defaultValue: "50", range: "1–100", description: "单页返回数量。" },
            ],
            codeBlocks: [
                { label: "查询工作台任务", tag: "list", code: listTasksVariants.curl, variants: listTasksVariants },
            ],
            testCases: [
                {
                    id: "list-wb-tasks-image",
                    title: "查询近期图片任务",
                    summary: "列出最近 20 条图片工作台任务",
                    method: "GET",
                    path: "/api/workbench/tasks?kind=image&pageSize=20",
                    contentType: "none",
                },
                {
                    id: "list-wb-tasks-video",
                    title: "查询近期视频任务",
                    summary: "列出最近 20 条视频工作台任务",
                    method: "GET",
                    path: "/api/workbench/tasks?kind=video&pageSize=20",
                    contentType: "none",
                },
            ],
        },
        {
            title: "取消与重试任务",
            shortLabel: "取消 / 重试",
            subtitle: "排队或执行中任务可取消，失败任务可按原参数与新账单重试。",
            codeBlocks: [
                { label: "取消任务", tag: "cancel", code: cancelTaskVariants.curl, variants: cancelTaskVariants },
                { label: "重试失败任务", tag: "retry", code: retryTaskVariants.curl, variants: retryTaskVariants },
            ],
            hints: [
                { kind: "warn", label: "防误重试：", text: "仅 failed 或 cancelled 状态的任务支持重试；若仅需重新保存成品媒体，可调用 POST /api/tasks/{id}/recover-media（不重复生图和扣费）。" },
            ],
        },
    ];

    // 17. 工作台与资产：素材库与画布只读查询
    const assetsVariants = buildMultiLangRequest({ method: "GET", url: `${base}/api/assets`, authMode });
    const canvasVariants = buildMultiLangRequest({ method: "GET", url: `${base}/api/canvas-projects`, authMode });
    const assetsCanvasSteps: TutorialStep[] = [
        {
            title: "查询素材库与画布项目（只读）",
            shortLabel: "素材与画布",
            subtitle: "读取当前账号的个人素材库与自由画布项目列表及详情，便于外部工作流同步与归档。",
            codeBlocks: [
                { label: "获取素材库列表", tag: "assets", code: assetsVariants.curl, variants: assetsVariants },
                { label: "获取自由画布列表", tag: "canvas", code: canvasVariants.curl, variants: canvasVariants },
            ],
            hints: [
                { kind: "success", label: "只读安全：", text: "API Key 仅开放素材库与画布的只读查询，不会执行批量删除等破坏性操作。" },
            ],
            testCases: [
                {
                    id: "list-assets",
                    title: "查询素材库列表",
                    summary: "只读查询当前账号素材库",
                    method: "GET",
                    path: "/api/assets",
                    contentType: "none",
                },
                {
                    id: "list-canvas",
                    title: "查询画布项目列表",
                    summary: "只读查询当前账号的自由画布项目",
                    method: "GET",
                    path: "/api/canvas-projects",
                    contentType: "none",
                },
            ],
        },
    ];

    return [
        // 文本与模型
        {
            key: "model_catalog",
            category: "text",
            mode: "api",
            name: "模型目录",
            endpointPath: "/api/model-catalog",
            method: "GET",
            badge: "sync",
            description: "获取当前站点已启用的全部系统渠道（channelId）、模型键（modelKey）与支持的参数范围。",
            steps: modelCatalogSteps,
        },
        {
            key: "model_quote",
            category: "text",
            mode: "api",
            name: "模型费用预估",
            endpointPath: "/api/model-catalog/quote",
            method: "POST",
            badge: "sync",
            description: "按目标模型与尺寸/时长参数预估费用；不创建任务、不冻结也不扣费。",
            steps: modelQuoteSteps,
        },
        {
            key: "text_task_stream",
            category: "text",
            mode: "api",
            name: "文本任务流式读取",
            endpointPath: "/api/tasks/{id}/text-events",
            method: "GET",
            badge: "async",
            description: "通过 SSE 或递增游标读取文本生成任务的实时输出片段，支持断线续传。",
            steps: textStreamSteps,
        },
        {
            key: "kaiyun_standard_protocols",
            category: "text",
            mode: "client",
            name: "OpenAI / Claude / Gemini",
            endpointPath: "/v1/responses",
            method: "POST",
            badge: "sync",
            externalBaseUrl: gateway,
            description: `继承自開運中转（${gateway}）的标准模型协议教程：涵盖 Responses、Chat Completions、Anthropic Messages 与 Gemini 原生接口。`,
            steps: kaiyunTextProtocolSteps,
        },
        {
            key: "kaiyun_client_setup",
            category: "text",
            mode: "client",
            name: "Claude Code / Codex 配置",
            endpointPath: "客户端配置",
            method: "CONFIG",
            badge: "new",
            externalBaseUrl: gateway,
            description: "一键复制 Claude Code、Codex CLI 及第三方桌面客户端的标准接入配置。",
            steps: clientGuideSteps,
        },

        // 图片
        {
            key: "image_text_to_image",
            category: "image",
            mode: "api",
            name: "文生图",
            endpointPath: "/api/workbench/tasks",
            method: "POST",
            badge: "async",
            description: "向本站图片工作台提交异步文生图任务，动态适配当前站点开放的所有图片模型与参数。",
            steps: imageT2ISteps,
        },
        {
            key: "image_multi_reference",
            category: "image",
            mode: "api",
            name: "多图参考 / 图片编辑",
            endpointPath: "/api/workbench/tasks",
            method: "POST",
            badge: "async",
            description: "上传参考图获得 resourceId 后，通过 references 发起多图参考生图或局部编辑任务。",
            steps: imageRefSteps,
        },
        {
            key: "image_upload_resource",
            category: "image",
            mode: "api",
            name: "参考图上传与导入",
            endpointPath: "/api/resources",
            method: "POST",
            badge: "sync",
            description: "支持本地 multipart 上传或公网 URL 服务端拉取导入，返回可用于任务的 resourceId。",
            steps: imageUploadSteps,
        },
        {
            key: "kaiyun_image_gateway",
            category: "image",
            mode: "client",
            name: "中转图片接口参考",
            endpointPath: "/v1/images/async/generations",
            method: "POST",
            badge: "async",
            externalBaseUrl: gateway,
            description: `继承自開運中转（${gateway}）的 Gemini 图片生成与 GPT Image 2 异步生图接口示例。`,
            steps: kaiyunImageRefSteps,
        },

        // 视频
        {
            key: "video_text_to_video",
            category: "video",
            mode: "api",
            name: "文生视频",
            endpointPath: "/api/workbench/tasks",
            method: "POST",
            badge: "async",
            description: "提交异步文生视频任务，动态适配当前站点开放的全部视频模型，轮询取回成品 MP4。",
            steps: videoT2VSteps,
        },
        {
            key: "video_image_to_video",
            category: "video",
            mode: "api",
            name: "单图 / 多图生视频",
            endpointPath: "/api/workbench/tasks",
            method: "POST",
            badge: "async",
            description: "先上传参考图换取 resourceId，再提交图生视频或多图参考视频任务。",
            steps: videoI2VSteps,
        },
        {
            key: "video_first_last_frame",
            category: "video",
            mode: "api",
            name: "首尾帧生视频",
            endpointPath: "/api/workbench/tasks",
            method: "POST",
            badge: "async",
            description: "通过 role=first_frame 与 role=last_frame 精确约束视频起止画面。",
            steps: videoFLFSteps,
        },
        {
            key: "video_chunked_upload",
            category: "video",
            mode: "api",
            name: "大文件分片上传",
            endpointPath: "/api/resources/uploads",
            method: "POST",
            badge: "sync",
            description: "通过分片上传会话上传高清视频或大图素材，合并后直接用于工作台任务。",
            steps: videoChunkedSteps,
        },
        {
            key: "kaiyun_video_gateway",
            category: "video",
            mode: "client",
            name: "中转视频接口参考",
            endpointPath: "/v1/videos",
            method: "POST",
            badge: "async",
            externalBaseUrl: gateway,
            description: `继承自開運中转（${gateway}）的 /v1/videos（Sora / Flow VEO / Flow Omni）标准视频接入示例。`,
            steps: kaiyunVideoRefSteps,
        },

        // 工作台与资产
        {
            key: "auth_and_wallet",
            category: "workspace",
            mode: "api",
            name: "身份校验与账户余额",
            endpointPath: "/api/wallet",
            method: "GET",
            badge: "sync",
            description: "验证 API Key 归属账号并查询实时余额、冻结额度与流水明细。",
            steps: authWalletSteps,
        },
        {
            key: "tasks_management",
            category: "workspace",
            mode: "api",
            name: "任务查询、取消与重试",
            endpointPath: "/api/workbench/tasks",
            method: "GET",
            badge: "sync",
            description: "分页查询工作台任务记录，并对排队/失败任务执行取消或一键重试。",
            steps: tasksManageSteps,
        },
        {
            key: "assets_and_canvas",
            category: "workspace",
            mode: "api",
            name: "素材库与画布只读查询",
            endpointPath: "/api/assets",
            method: "GET",
            badge: "sync",
            description: "只读获取当前账号的个人素材库与自由画布项目列表，适合自动化归档与检索。",
            steps: assetsCanvasSteps,
        },
    ];
}

export function buildTutorialModelEntries(steps: TutorialStep[]): TutorialModelEntry[] {
    const entries: TutorialModelEntry[] = [];
    steps.forEach((step, index) => {
        if (step.subTag === false) return;
        entries.push({ step, index, stepIndexes: [index] });
    });
    return entries;
}

export function selectTutorialSteps(
    steps: TutorialStep[],
    entries: TutorialModelEntry[],
    activeEntryIndex: number,
): Array<{ step: TutorialStep; index: number }> {
    const indexed = steps.map((step, index) => ({ step, index }));
    if (entries.length <= 1) return indexed;
    const clamped = Math.max(0, Math.min(activeEntryIndex, entries.length - 1));
    const active = entries[clamped];
    const selected = new Set(active.stepIndexes);
    return indexed.filter(({ step, index }) => selected.has(index) || step.subTag === false);
}

export function buildTutorialMarkdown(
    item: TutorialItem,
    visibleSteps: Array<{ step: TutorialStep; index: number }>,
    baseUrl: string,
    codeLang: TutorialCodeLang = "curl",
): string {
    const effectiveBase = item.externalBaseUrl || stripTrailingSlash(baseUrl);
    const lines: string[] = [
        `# ${item.name}`,
        "",
        item.description,
        "",
        `- **分类**：${TUTORIAL_CATEGORY_META[item.category].label} / ${TUTORIAL_MODE_LABELS[item.mode]}`,
        `- **Base URL**：\`${effectiveBase}\``,
    ];
    if (item.endpointPath) {
        lines.push(`- **接口路径**：\`${item.method ? `${item.method} ` : ""}${item.endpointPath}\``);
    }
    lines.push("");

    for (const { step } of visibleSteps) {
        lines.push(`## ${step.title}`);
        if (step.subtitle) {
            lines.push("", step.subtitle);
        }
        if (step.flow && step.flow.length > 0) {
            lines.push("", `**流程**：${step.flow.join(" → ")}`);
        }
        if (step.parameters && step.parameters.length > 0) {
            lines.push("", "| 参数 | 位置 | 类型 | 必填 | 默认值 | 范围 | 说明 |");
            lines.push("| --- | --- | --- | --- | --- | --- | --- |");
            for (const p of step.parameters) {
                lines.push(
                    `| \`${p.name}\` | ${p.location} | ${p.type} | ${p.required ? "必填" : "可选"} | ${p.defaultValue || "-"} | ${p.range || "-"} | ${p.description} |`,
                );
            }
        }
        for (const block of step.codeBlocks) {
            const snippet = block.variants?.[codeLang] ?? block.code;
            const fenceLang =
                block.variants?.[codeLang]
                    ? codeLang === "curl"
                        ? "bash"
                        : codeLang
                    : block.tag === "json"
                        ? "json"
                        : block.tag === "toml"
                            ? "toml"
                            : "bash";
            lines.push("", `### ${block.label}`, "", `\`\`\`${fenceLang}`, snippet, "\`\`\`");
        }
        if (step.hints && step.hints.length > 0) {
            lines.push("");
            for (const hint of step.hints) {
                lines.push(`- **${hint.label}**${hint.text}`);
            }
        }
        lines.push("");
    }

    return lines.join("\n").trim() + "\n";
}
