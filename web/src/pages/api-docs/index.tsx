import { useQuery } from "@tanstack/react-query";
import { App, Button, Input, Select, Tag } from "antd";
import copy from "copy-to-clipboard";
import {
    AlertCircle,
    ArrowLeft,
    BookOpenText,
    Braces,
    Check,
    ChevronRight,
    Copy,
    Download,
    ExternalLink,
    FileCode2,
    FlaskConical,
    Image as ImageIcon,
    KeyRound,
    Layers3,
    MessageSquare,
    Play,
    RefreshCw,
    Rocket,
    Shield,
    Terminal,
    Upload,
    Video,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";

import {
    buildStudioTutorials,
    buildTutorialMarkdown,
    buildTutorialModelEntries,
    selectTutorialSteps,
    TUTORIAL_BADGE_LABELS,
    TUTORIAL_CATEGORY_META,
    TUTORIAL_MODE_LABELS,
    TUTORIAL_TROUBLESHOOTING_ITEMS,
    type TutorialAuthMode,
    type TutorialCategory,
    type TutorialCodeBlock,
    type TutorialCodeLang,
    type TutorialHint,
    type TutorialItem,
    type TutorialParameter,
    type TutorialTestCase,
} from "@/lib/api-tutorials";
import {
    apiKeyEndpointsQueryKey,
    getAPIKeyEndpoints,
    getOpenAPIDocument,
    getPublicModelCatalog,
    openAPIDocumentQueryKey,
    publicModelCatalogQueryKey,
} from "@/services/api/api-keys";
import { useAppearanceStore } from "@/stores/use-appearance-store";

import "./api-docs-reader.css";
import { OpenAPIExplorer } from "./openapi-explorer";

type PageViewMode = "tutorials" | "openapi";
type ReaderSection = "reference" | "test" | "help";

type PlaygroundResult = {
    status: number;
    statusText: string;
    durationMs: number;
    contentType: string;
    body: string;
    taskId?: string;
    taskStatus?: string;
    resourceId?: string;
};

const CATEGORY_ORDER: TutorialCategory[] = ["image", "video", "text", "workspace"];

function CategoryIcon({ category, size = 17 }: { category: TutorialCategory; size?: number }) {
    if (category === "text") return <MessageSquare size={size} aria-hidden />;
    if (category === "image") return <ImageIcon size={size} aria-hidden />;
    if (category === "video") return <Video size={size} aria-hidden />;
    return <Layers3 size={size} aria-hidden />;
}

function extractTaskAndResource(parsed: unknown): { taskId?: string; taskStatus?: string; resourceId?: string } {
    if (!parsed || typeof parsed !== "object") return {};
    const envelope = parsed as Record<string, unknown>;
    const data = (envelope.data && typeof envelope.data === "object"
        ? envelope.data
        : envelope) as Record<string, unknown>;
    const taskId = typeof data.id === "string" && data.id.trim() ? data.id.trim() : undefined;
    const taskStatus = typeof data.status === "string" ? data.status : undefined;
    let resourceId: string | undefined;
    if (Array.isArray(data.results) && data.results.length > 0) {
        const first = data.results[0] as Record<string, unknown> | undefined;
        if (first && typeof first.resourceId === "string" && first.resourceId) {
            resourceId = first.resourceId;
        }
    }
    return { taskId, taskStatus, resourceId };
}

function TutorialParameterTable({ parameters }: { parameters?: TutorialParameter[] }) {
    if (!parameters?.length) return null;
    return (
        <div className="yc-docs-params-card">
            <div className="yc-docs-params-head">
                <strong>参数说明</strong>
                <span className="text-[11px] font-normal text-[var(--docs-muted)]">{parameters.length} 项</span>
            </div>
            <div className="yc-docs-params-scroll">
                <table className="yc-docs-params-table">
                    <thead>
                        <tr>
                            <th>参数</th>
                            <th>位置</th>
                            <th>类型</th>
                            <th>必填</th>
                            <th>默认值</th>
                            <th>范围</th>
                            <th>说明</th>
                        </tr>
                    </thead>
                    <tbody>
                        {parameters.map((param, idx) => (
                            <tr key={`${param.name}-${idx}`}>
                                <td><code>{param.name}</code></td>
                                <td>{param.location}</td>
                                <td>{param.type}</td>
                                <td>
                                    <span className={`yc-docs-req-pill ${param.required ? "is-required" : "is-optional"}`}>
                                        {param.required ? "必填" : "可选"}
                                    </span>
                                </td>
                                <td>{param.defaultValue || "-"}</td>
                                <td>{param.range || "-"}</td>
                                <td>{param.description}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function TutorialHintList({ hints }: { hints?: TutorialHint[] }) {
    if (!hints?.length) return null;
    return (
        <div className="yc-docs-hints">
            {hints.map((hint, idx) => (
                <div key={`${hint.kind}-${idx}`} className={`yc-docs-hint ${hint.kind}`}>
                    <span className="yc-docs-hint-ico">
                        {hint.kind === "success" ? <Check size={13} /> : <Shield size={13} />}
                    </span>
                    <div>
                        <strong>{hint.label}</strong>
                        <span>{hint.text}</span>
                    </div>
                </div>
            ))}
        </div>
    );
}

function TutorialCodeCard({
    block,
    codeLang,
    onCodeLangChange,
    copied,
    onCopy,
}: {
    block: TutorialCodeBlock;
    codeLang: TutorialCodeLang;
    onCodeLangChange: (lang: TutorialCodeLang) => void;
    copied: boolean;
    onCopy: (text: string) => void;
}) {
    const hasVariants = Boolean(block.variants && Object.keys(block.variants).length > 1);
    const activeCode = (hasVariants ? block.variants?.[codeLang] : undefined) ?? block.code;

    return (
        <div className="yc-docs-code-block">
            <div className="yc-docs-code-head">
                <span className="inline-flex items-center gap-2">
                    <Terminal size={13} />
                    <span>{block.label}</span>
                    {block.tag ? (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                            {block.tag}
                        </span>
                    ) : null}
                </span>
                <div className="flex items-center gap-2">
                    {hasVariants ? (
                        <div className="yc-docs-code-langs">
                            {(["curl", "python", "javascript"] as TutorialCodeLang[]).map((lang) =>
                                block.variants?.[lang] ? (
                                    <button
                                        key={lang}
                                        type="button"
                                        className={codeLang === lang ? "is-active" : ""}
                                        onClick={() => onCodeLangChange(lang)}
                                    >
                                        {lang === "curl" ? "cURL" : lang === "python" ? "Python" : "JavaScript"}
                                    </button>
                                ) : null,
                            )}
                        </div>
                    ) : null}
                    <button
                        type="button"
                        className="yc-docs-code-copy"
                        onClick={() => onCopy(activeCode)}
                    >
                        {copied ? <Check size={13} /> : <Copy size={13} />}
                        {copied ? "已复制" : "复制"}
                    </button>
                </div>
            </div>
            <pre className="yc-docs-code-pre">{activeCode}</pre>
        </div>
    );
}

export default function ApiDocsPage() {
    const { message } = App.useApp();
    const brandName = useAppearanceStore((s) => s.appearance.brandName) || "影策";
    const origin = useMemo(
        () => (typeof window !== "undefined" ? window.location.origin : "https://studio.kaiyuncode.com"),
        [],
    );

    const [viewMode, setViewMode] = useState<PageViewMode>("tutorials");
    const [category, setCategory] = useState<TutorialCategory>("image");
    const [selectedKey, setSelectedKey] = useState<string>("image_text_to_image");
    const [activeEntryIndex, setActiveEntryIndex] = useState<number>(0);
    const [activeSection, setActiveSection] = useState<ReaderSection>("reference");
    const [codeLang, setCodeLang] = useState<TutorialCodeLang>("curl");
    const [authMode, setAuthMode] = useState<TutorialAuthMode>("bearer");
    const [apiKey, setApiKey] = useState<string>("");
    const [copiedTarget, setCopiedTarget] = useState<string | null>(null);

    // Playground 状态
    const [selectedCaseIndex, setSelectedCaseIndex] = useState<number>(0);
    const [sandboxPath, setSandboxPath] = useState<string>("");
    const [sandboxBody, setSandboxBody] = useState<string>("");
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [running, setRunning] = useState(false);
    const [polling, setPolling] = useState(false);
    const [playgroundResult, setPlaygroundResult] = useState<PlaygroundResult | null>(null);

    const catalogQuery = useQuery({
        queryKey: publicModelCatalogQueryKey,
        queryFn: ({ signal }) => getPublicModelCatalog(signal),
        staleTime: 60_000,
    });

    const endpointsQuery = useQuery({
        queryKey: apiKeyEndpointsQueryKey,
        queryFn: ({ signal }) => getAPIKeyEndpoints(signal),
        staleTime: 60_000,
    });

    const openAPIQuery = useQuery({
        queryKey: openAPIDocumentQueryKey,
        queryFn: ({ signal }) => getOpenAPIDocument(signal),
        staleTime: 60_000,
        enabled: viewMode === "openapi",
    });

    const tutorials = useMemo(
        () =>
            buildStudioTutorials({
                origin,
                authMode,
                catalog: catalogQuery.data,
            }),
        [origin, authMode, catalogQuery.data],
    );

    const categoryCounts = useMemo(() => {
        const counts: Record<TutorialCategory, number> = { text: 0, image: 0, video: 0, workspace: 0 };
        for (const item of tutorials) {
            counts[item.category] += 1;
        }
        return counts;
    }, [tutorials]);

    const categoryItems = useMemo(
        () => tutorials.filter((item) => item.category === category),
        [tutorials, category],
    );

    const groupedCategoryItems = useMemo(
        () => ({
            api: categoryItems.filter((item) => item.mode === "api"),
            client: categoryItems.filter((item) => item.mode === "client"),
        }),
        [categoryItems],
    );

    const activeItem: TutorialItem = useMemo(() => {
        return categoryItems.find((item) => item.key === selectedKey) ?? categoryItems[0] ?? tutorials[0];
    }, [categoryItems, selectedKey, tutorials]);

    const modelEntries = useMemo(() => buildTutorialModelEntries(activeItem.steps), [activeItem]);
    const hasModelPicker = modelEntries.length > 1;
    const clampedEntryIndex = Math.max(0, Math.min(activeEntryIndex, Math.max(modelEntries.length - 1, 0)));

    const visibleSteps = useMemo(
        () => selectTutorialSteps(activeItem.steps, modelEntries, clampedEntryIndex),
        [activeItem, modelEntries, clampedEntryIndex],
    );

    const parameterCount = useMemo(
        () => visibleSteps.reduce((sum, { step }) => sum + (step.parameters?.length ?? 0), 0),
        [visibleSteps],
    );

    const testCases: TutorialTestCase[] = useMemo(() => {
        const list: TutorialTestCase[] = [];
        for (const { step } of visibleSteps) {
            if (step.testCases?.length) {
                list.push(...step.testCases);
            }
        }
        return list;
    }, [visibleSteps]);

    const activeTestCase: TutorialTestCase | null = testCases[selectedCaseIndex] ?? testCases[0] ?? null;

    useEffect(() => {
        setActiveEntryIndex(0);
        setSelectedCaseIndex(0);
        setPlaygroundResult(null);
        setUploadFile(null);
        if (activeItem.mode === "client" && activeSection === "test") {
            setActiveSection("reference");
        }
    }, [activeItem.key]);

    useEffect(() => {
        setSelectedCaseIndex(0);
        setPlaygroundResult(null);
    }, [clampedEntryIndex]);

    useEffect(() => {
        if (!activeTestCase) {
            setSandboxPath("");
            setSandboxBody("");
            return;
        }
        setSandboxPath(activeTestCase.path);
        setSandboxBody(activeTestCase.bodyText ?? "");
    }, [activeTestCase?.id, activeTestCase?.path, activeTestCase?.bodyText]);

    const handleCategoryChange = (nextCategory: TutorialCategory) => {
        setCategory(nextCategory);
        const first = tutorials.find((item) => item.category === nextCategory);
        if (first) {
            setSelectedKey(first.key);
        }
    };

    const handleCopy = async (text: string, target: string, label = "内容") => {
        if (await copy(text)) {
            setCopiedTarget(target);
            message.success(`${label}已复制`);
            window.setTimeout(() => {
                setCopiedTarget((cur) => (cur === target ? null : cur));
            }, 1800);
        }
    };

    const handleCopyMarkdown = () => {
        const md = buildTutorialMarkdown(activeItem, visibleSteps, origin, codeLang);
        void handleCopy(md, "markdown", "Markdown 教程");
    };

    const executeFetch = async (
        method: string,
        path: string,
        contentType: "json" | "none" | "multipart",
        bodyText?: string,
        file?: File | null,
    ): Promise<PlaygroundResult> => {
        const startedAt = performance.now();
        const url = path.startsWith("http://") || path.startsWith("https://") ? path : `${origin}${path}`;
        const headers: Record<string, string> = { Accept: "application/json" };
        const trimmedKey = apiKey.trim();
        if (trimmedKey) {
            if (authMode === "x-api-key") {
                headers["X-API-Key"] = trimmedKey;
            } else {
                headers["Authorization"] = `Bearer ${trimmedKey}`;
            }
        }

        let body: BodyInit | undefined;
        if (contentType === "multipart") {
            if (!file) {
                throw new Error("请先选择一个本地文件");
            }
            const form = new FormData();
            form.append(activeTestCase?.multipartFieldName || "file", file);
            body = form;
        } else if (contentType === "json" && method !== "GET" && bodyText?.trim()) {
            headers["Content-Type"] = "application/json";
            body = bodyText;
        }

        const response = await fetch(url, {
            method,
            headers,
            body,
            credentials: "omit",
        });
        const durationMs = Math.round(performance.now() - startedAt);
        const respType = response.headers.get("content-type") ?? "";
        let text = "";
        let extra: { taskId?: string; taskStatus?: string; resourceId?: string } = {};

        if (respType.includes("application/json")) {
            const raw = await response.text();
            try {
                const parsed = JSON.parse(raw);
                text = JSON.stringify(parsed, null, 2);
                extra = extractTaskAndResource(parsed);
            } catch {
                text = raw;
            }
        } else if (respType.startsWith("text/") || respType.includes("yaml")) {
            text = await response.text();
        } else {
            const blob = await response.blob();
            text = `[二进制响应 ${respType || "application/octet-stream"}，大小 ${blob.size} 字节]`;
        }

        return {
            status: response.status,
            statusText: response.statusText,
            durationMs,
            contentType: respType,
            body: text,
            ...extra,
        };
    };

    const handleRunSandbox = async () => {
        if (!activeTestCase) return;
        setRunning(true);
        try {
            const result = await executeFetch(
                activeTestCase.method,
                sandboxPath.trim() || activeTestCase.path,
                activeTestCase.contentType,
                sandboxBody,
                uploadFile,
            );
            setPlaygroundResult(result);
        } catch (err) {
            setPlaygroundResult({
                status: 0,
                statusText: "Request Failed",
                durationMs: 0,
                contentType: "text/plain",
                body: err instanceof Error ? err.message : "请求发送失败",
            });
        } finally {
            setRunning(false);
        }
    };

    const handlePollTask = async (taskId: string) => {
        setPolling(true);
        try {
            const result = await executeFetch("GET", `/api/tasks/${encodeURIComponent(taskId)}`, "none");
            setPlaygroundResult((prev) => ({
                ...result,
                taskId: result.taskId || prev?.taskId || taskId,
            }));
        } catch (err) {
            message.error(err instanceof Error ? err.message : "轮询失败");
        } finally {
            setPolling(false);
        }
    };

    const activeEntryStep = hasModelPicker ? modelEntries[clampedEntryIndex]?.step : undefined;
    const isModelSelection = modelEntries.some((entry) => Boolean(entry.step.modelKey));
    const effectiveBaseUrl = activeItem.externalBaseUrl || origin;
    const openAPIPathCount = openAPIQuery.data ? Object.keys(openAPIQuery.data.paths ?? {}).length : 233;

    return (
        <div className="yc-docs-studio">
            {/* 顶部导航栏 */}
            <header className="yc-docs-topbar">
                <div className="yc-docs-topbar-inner">
                    <div className="flex flex-wrap items-center gap-3">
                        <Link
                            to="/"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--docs-muted)] hover:text-[var(--docs-accent)]"
                        >
                            <ArrowLeft size={14} />
                            返回 {brandName}
                        </Link>
                        <span className="text-[var(--docs-border)]">/</span>
                        <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--docs-ink)]">
                            <Rocket size={15} className="text-[var(--docs-accent)]" />
                            API 接入教程
                        </span>
                        <Tag color="green" className="m-0">
                            前缀 yck_ · 开放 {endpointsQuery.data?.endpoints.length ?? 34} 条工作台接口
                        </Tag>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-lg border border-[var(--docs-border)] bg-[var(--docs-surface-soft)] p-0.5 text-xs">
                            <button
                                type="button"
                                onClick={() => setViewMode("tutorials")}
                                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-semibold transition ${
                                    viewMode === "tutorials"
                                        ? "bg-[var(--docs-surface)] text-[var(--docs-accent)] shadow-xs"
                                        : "text-[var(--docs-muted)]"
                                }`}
                            >
                                <BookOpenText size={13} />
                                接入教程
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode("openapi")}
                                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-semibold transition ${
                                    viewMode === "openapi"
                                        ? "bg-[var(--docs-surface)] text-[var(--docs-accent)] shadow-xs"
                                        : "text-[var(--docs-muted)]"
                                }`}
                            >
                                <Braces size={13} />
                                完整 OpenAPI ({openAPIPathCount})
                            </button>
                        </div>

                        <a href="/api/openapi.yaml" target="_blank" rel="noreferrer">
                            <Button size="small" icon={<Download size={13} />}>
                                YAML
                            </Button>
                        </a>
                        <a href="/api/openapi.json" target="_blank" rel="noreferrer">
                            <Button size="small" icon={<Download size={13} />}>
                                JSON
                            </Button>
                        </a>
                        <Link to="/settings?section=api-keys">
                            <Button type="primary" size="small" icon={<KeyRound size={13} />}>
                                获取 API Key
                            </Button>
                        </Link>
                    </div>
                </div>
            </header>

            <main className="yc-docs-main">
                {/* Masthead（完整继承 KaiyunCode 开发者中心头图与 Base URL 卡片） */}
                <section className="yc-docs-masthead">
                    <div className="yc-docs-masthead-top">
                        <div className="yc-docs-masthead-copy">
                            <span className="yc-docs-masthead-kicker">
                                <Rocket size={14} aria-hidden />
                                开发者中心 / DOCUMENTATION
                            </span>
                            <h1>从第一个请求开始。</h1>
                            <p>
                                选择能力与模型，获取实时匹配当前站点的可运行示例，在此完成参数核对、在线调试与异步轮询；同时保留開運中转标准 OpenAI / Claude / Gemini 协议与客户端配置速查。
                            </p>
                        </div>

                        <div className="yc-docs-base-card" aria-label="当前 API 环境">
                            <span>Studio Base URL</span>
                            <div className="yc-docs-base-value">
                                <code>{origin}</code>
                                <button
                                    type="button"
                                    aria-label="复制 Base URL"
                                    onClick={() => void handleCopy(origin, "base-url", "Base URL")}
                                >
                                    {copiedTarget === "base-url" ? <Check size={15} /> : <Copy size={15} />}
                                </button>
                            </div>
                            <div className="yc-docs-base-links">
                                <Link to="/settings?section=api-keys">
                                    <KeyRound size={13} />
                                    获取 API Key
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => setViewMode(viewMode === "tutorials" ? "openapi" : "tutorials")}
                                >
                                    {viewMode === "tutorials" ? "浏览完整 OpenAPI" : "返回接入教程"}
                                    <ChevronRight size={13} />
                                </button>
                            </div>
                            <small>
                                {TUTORIAL_CATEGORY_META[category].label} · {groupedCategoryItems.api.length} 篇工作台 API ·{" "}
                                {groupedCategoryItems.client.length} 篇协议/客户端 · 共 {tutorials.length} 篇
                            </small>
                        </div>
                    </div>

                    {viewMode === "tutorials" ? (
                        <div className="yc-docs-category-strip" role="tablist" aria-label="能力分类">
                            {CATEGORY_ORDER.map((cat) => {
                                const meta = TUTORIAL_CATEGORY_META[cat];
                                const active = category === cat;
                                return (
                                    <button
                                        key={cat}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        className={`yc-docs-category-tab${active ? " is-active" : ""}`}
                                        onClick={() => handleCategoryChange(cat)}
                                    >
                                        <span className="yc-docs-category-icon">
                                            <CategoryIcon category={cat} size={17} />
                                        </span>
                                        <span className="yc-docs-category-text">
                                            <strong>{meta.label}</strong>
                                            <small>{meta.subtitle}</small>
                                        </span>
                                        <em>{categoryCounts[cat]}</em>
                                    </button>
                                );
                            })}
                        </div>
                    ) : null}
                </section>

                {viewMode === "openapi" ? (
                    <OpenAPIExplorer
                        openAPIDoc={openAPIQuery.data}
                        allowedEndpoints={endpointsQuery.data?.endpoints}
                        isLoading={openAPIQuery.isLoading}
                        error={openAPIQuery.error}
                        origin={origin}
                        apiKey={apiKey}
                        onApiKeyChange={setApiKey}
                        authMode={authMode}
                        onAuthModeChange={setAuthMode}
                    />
                ) : (
                    <div className="yc-docs-stage">
                        {/* 左侧分组目录（继承 KaiyunCode 左侧 Sticky 导航） */}
                        <aside className="yc-docs-sidebar" aria-label="教程目录">
                            <div className="yc-docs-sidebar-group">
                                <div className="yc-docs-sidebar-group-title">
                                    <span>API 接入（本站 yck_）</span>
                                    <small>{groupedCategoryItems.api.length}</small>
                                </div>
                                {groupedCategoryItems.api.map((item) => {
                                    const active = activeItem.key === item.key;
                                    return (
                                        <button
                                            key={item.key}
                                            type="button"
                                            className={`yc-docs-nav-item${active ? " is-active" : ""}`}
                                            onClick={() => setSelectedKey(item.key)}
                                        >
                                            <span className="yc-docs-nav-item-name">
                                                <span>{item.name}</span>
                                                {item.badge ? (
                                                    <span className={`yc-docs-badge ${item.badge}`}>
                                                        {TUTORIAL_BADGE_LABELS[item.badge]}
                                                    </span>
                                                ) : null}
                                            </span>
                                            <ChevronRight size={14} className="shrink-0 opacity-60" />
                                        </button>
                                    );
                                })}
                            </div>

                            {groupedCategoryItems.client.length > 0 ? (
                                <div className="yc-docs-sidebar-group">
                                    <div className="yc-docs-sidebar-group-title">
                                        <span>開運中转与客户端</span>
                                        <small>{groupedCategoryItems.client.length}</small>
                                    </div>
                                    {groupedCategoryItems.client.map((item) => {
                                        const active = activeItem.key === item.key;
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                className={`yc-docs-nav-item${active ? " is-active" : ""}`}
                                                onClick={() => setSelectedKey(item.key)}
                                            >
                                                <span className="yc-docs-nav-item-name">
                                                    <span>{item.name}</span>
                                                    {item.badge ? (
                                                        <span className={`yc-docs-badge ${item.badge}`}>
                                                            {TUTORIAL_BADGE_LABELS[item.badge]}
                                                        </span>
                                                    ) : null}
                                                </span>
                                                <ChevronRight size={14} className="shrink-0 opacity-60" />
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : null}
                        </aside>

                        {/* 右侧产品文档区（继承 KaiyunCode docs-product-shell） */}
                        <article className="yc-docs-shell">
                            <header className="yc-docs-hero">
                                <div className="yc-docs-hero-title">
                                    <span className="yc-docs-hero-icon">
                                        <CategoryIcon category={activeItem.category} size={21} />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <span className="yc-docs-hero-kicker">
                                            {TUTORIAL_CATEGORY_META[activeItem.category].label} / {TUTORIAL_MODE_LABELS[activeItem.mode]}
                                        </span>
                                        <h2>{activeItem.name}</h2>
                                        <p>{activeItem.description}</p>
                                    </div>
                                </div>

                                <div className="yc-docs-hero-actions">
                                    <span className="yc-docs-endpoint-pill">
                                        <span>{activeItem.method || "API"}</span>
                                        <code>
                                            {activeItem.externalBaseUrl
                                                ? `${activeItem.externalBaseUrl}${activeItem.endpointPath?.startsWith("/") ? activeItem.endpointPath : ""}`
                                                : activeItem.endpointPath || "/api"}
                                        </code>
                                    </span>

                                    {activeItem.mode === "api" ? (
                                        <Select
                                            size="small"
                                            value={authMode}
                                            onChange={(v) => setAuthMode(v)}
                                            style={{ width: 185 }}
                                            options={[
                                                { value: "bearer", label: "Authorization: Bearer" },
                                                { value: "x-api-key", label: "X-API-Key" },
                                            ]}
                                        />
                                    ) : (
                                        <a
                                            href="https://kaiyuncode.com/docs"
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--docs-accent)]"
                                        >
                                            前往開運中转完整文档
                                            <ExternalLink size={12} />
                                        </a>
                                    )}

                                    <button type="button" className="yc-docs-md-btn" onClick={handleCopyMarkdown}>
                                        {copiedTarget === "markdown" ? <Check size={14} /> : <FileCode2 size={14} />}
                                        {copiedTarget === "markdown" ? "已复制 Markdown" : "复制 Markdown"}
                                    </button>
                                </div>
                            </header>

                            {/* 模型 / 方式选择器（继承 KaiyunCode TutorialModelPicker，动态绑定站点实时模型） */}
                            {hasModelPicker ? (
                                <section className="yc-docs-model-picker" aria-label="选择接入模型">
                                    <div className="yc-docs-model-picker-head">
                                        <div className="yc-docs-model-picker-title">
                                            <span className="yc-docs-model-picker-icon">
                                                <Layers3 size={15} />
                                            </span>
                                            <strong>{isModelSelection ? "选择模型（实时同步当前站点目录）" : "选择接入方式"}</strong>
                                        </div>
                                        <span className="yc-docs-model-picker-count">
                                            <b>{modelEntries.length}</b>
                                            {isModelSelection ? "个模型" : "个选项"}
                                        </span>
                                    </div>
                                    <div className="yc-docs-model-options" role="group">
                                        {modelEntries.map((entry, idx) => {
                                            const active = idx === clampedEntryIndex;
                                            return (
                                                <button
                                                    key={`${entry.step.shortLabel}-${idx}`}
                                                    type="button"
                                                    className={`yc-docs-model-option${active ? " is-active" : ""}`}
                                                    aria-pressed={active}
                                                    onClick={() => setActiveEntryIndex(idx)}
                                                >
                                                    <span>{entry.step.shortLabel || entry.step.title}</span>
                                                    <span className="yc-docs-model-option-check" aria-hidden>
                                                        {active ? <Check size={12} strokeWidth={2.5} /> : null}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <small className="text-[11px] text-[var(--docs-muted)]">
                                        切换后参数说明、代码示例与在线调试请求体自动同步。
                                    </small>
                                </section>
                            ) : null}

                            {/* 分区标签（继承 KaiyunCode docs-reader-tabs） */}
                            <nav className="yc-docs-reader-tabs" aria-label="文档分区">
                                <button
                                    type="button"
                                    className={activeSection === "reference" ? "is-active" : ""}
                                    onClick={() => setActiveSection("reference")}
                                >
                                    <BookOpenText size={15} />
                                    参数与说明
                                    {parameterCount > 0 ? <small>{parameterCount}</small> : null}
                                </button>
                                {activeItem.mode === "api" && testCases.length > 0 ? (
                                    <button
                                        type="button"
                                        className={activeSection === "test" ? "is-active" : ""}
                                        onClick={() => setActiveSection("test")}
                                    >
                                        <FlaskConical size={15} />
                                        在线调试
                                    </button>
                                ) : null}
                                <button
                                    type="button"
                                    className={activeSection === "help" ? "is-active" : ""}
                                    onClick={() => setActiveSection("help")}
                                >
                                    <AlertCircle size={15} />
                                    常见问题
                                </button>
                            </nav>

                            {/* 分区 1：参数与说明 */}
                            {activeSection === "reference" ? (
                                <section className="grid gap-5" aria-label="参数与说明">
                                    <div className="yc-docs-section-heading">
                                        <span>REFERENCE</span>
                                        <h3>
                                            {activeEntryStep?.modelKey
                                                ? `${activeEntryStep.modelKey} 的参数与调用示例`
                                                : "完整接入说明"}
                                        </h3>
                                        <p>
                                            Base URL：<code>{effectiveBaseUrl}</code>；参数表与请求示例随所选模型实时更新。
                                        </p>
                                    </div>

                                    {visibleSteps.map(({ step }, idx) => (
                                        <details className="yc-docs-step-card" key={`${activeItem.key}-${step.title}-${idx}`} open>
                                            <summary>
                                                <span className="yc-docs-step-num">{String(idx + 1).padStart(2, "0")}</span>
                                                <div className="grid gap-0.5 min-w-0">
                                                    <strong className="text-[13px] text-[var(--docs-ink)]">{step.title}</strong>
                                                    {step.subtitle ? (
                                                        <small className="text-[11.5px] text-[var(--docs-muted)]">
                                                            {step.subtitle}
                                                        </small>
                                                    ) : null}
                                                </div>
                                                <span className="text-[11px] text-[var(--docs-muted)]">
                                                    {(step.parameters?.length ?? 0) + step.codeBlocks.length + (step.hints?.length ?? 0)} 项
                                                </span>
                                            </summary>
                                            <div className="yc-docs-step-body">
                                                {step.flow?.length ? (
                                                    <div className="yc-docs-flow" aria-label="调用流程">
                                                        {step.flow.map((label, stepIdx) => (
                                                            <div key={label} className="inline-flex items-center gap-2">
                                                                <span className="yc-docs-flow-step">
                                                                    <span className="yc-docs-flow-num">{stepIdx + 1}</span>
                                                                    {label}
                                                                </span>
                                                                {stepIdx < step.flow!.length - 1 ? (
                                                                    <ChevronRight size={14} className="text-[var(--docs-muted)]" />
                                                                ) : null}
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : null}

                                                <TutorialParameterTable parameters={step.parameters} />

                                                {step.codeBlocks.map((block, bIdx) => {
                                                    const copyId = `${activeItem.key}-${idx}-${bIdx}`;
                                                    return (
                                                        <TutorialCodeCard
                                                            key={copyId}
                                                            block={block}
                                                            codeLang={codeLang}
                                                            onCodeLangChange={setCodeLang}
                                                            copied={copiedTarget === copyId}
                                                            onCopy={(text) => void handleCopy(text, copyId, "代码示例")}
                                                        />
                                                    );
                                                })}

                                                <TutorialHintList hints={step.hints} />
                                            </div>
                                        </details>
                                    ))}
                                </section>
                            ) : null}

                            {/* 分区 2：在线调试（支持真实请求、文件上传与异步任务一键轮询） */}
                            {activeSection === "test" && activeItem.mode === "api" && activeTestCase ? (
                                <section className="grid gap-4" aria-label="在线调试">
                                    <div className="yc-docs-section-heading">
                                        <span>PLAYGROUND</span>
                                        <h3>验证你的第一个请求</h3>
                                        <p>
                                            调试会以纯 API Key 方式（不携带浏览器登录 Cookie）发送真实请求并按模型定价计费，密钥仅保存在当前页面内存。
                                        </p>
                                    </div>

                                    <div className="grid gap-4 rounded-xl border border-[var(--docs-border)] bg-[var(--docs-surface-soft)] p-4">
                                        {testCases.length > 1 ? (
                                            <div className="flex flex-wrap gap-2">
                                                {testCases.map((tc, idx) => (
                                                    <Button
                                                        key={tc.id}
                                                        size="small"
                                                        type={idx === selectedCaseIndex ? "primary" : "default"}
                                                        onClick={() => setSelectedCaseIndex(idx)}
                                                    >
                                                        {tc.title}
                                                    </Button>
                                                ))}
                                            </div>
                                        ) : null}

                                        <div className="grid gap-3 md:grid-cols-[200px_1fr]">
                                            <Select
                                                value={authMode}
                                                onChange={(v) => setAuthMode(v)}
                                                options={[
                                                    { value: "bearer", label: "Authorization: Bearer" },
                                                    { value: "x-api-key", label: "X-API-Key" },
                                                ]}
                                            />
                                            <Input.Password
                                                value={apiKey}
                                                onChange={(e) => setApiKey(e.target.value)}
                                                placeholder="粘贴个人 API Key（yck_...），前往设置 → API Key 创建"
                                            />
                                        </div>

                                        <div className="grid gap-2">
                                            <label className="text-xs font-semibold text-[var(--docs-muted)]">
                                                请求地址（{activeTestCase.method}）
                                            </label>
                                            <Input
                                                value={sandboxPath}
                                                onChange={(e) => setSandboxPath(e.target.value)}
                                                addonBefore={origin}
                                                className="font-mono text-xs"
                                            />
                                            <span className="text-[11.5px] text-[var(--docs-muted)]">
                                                {activeTestCase.summary}
                                            </span>
                                        </div>

                                        {activeTestCase.contentType === "multipart" ? (
                                            <div className="grid gap-2">
                                                <label className="text-xs font-semibold text-[var(--docs-muted)]">
                                                    选择本地文件（字段名：{activeTestCase.multipartFieldName || "file"}）
                                                </label>
                                                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[var(--docs-border)] bg-[var(--docs-surface)] px-4 py-3 text-xs font-medium text-[var(--docs-ink)] hover:border-[var(--docs-accent)]">
                                                    <Upload size={14} className="text-[var(--docs-accent)]" />
                                                    <span>{uploadFile ? `${uploadFile.name} (${Math.round(uploadFile.size / 1024)} KB)` : "点击选择图片或视频文件"}</span>
                                                    <input
                                                        type="file"
                                                        className="hidden"
                                                        onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                                                    />
                                                </label>
                                            </div>
                                        ) : null}

                                        {activeTestCase.contentType === "json" ? (
                                            <div className="grid gap-1.5">
                                                <label className="text-xs font-semibold text-[var(--docs-muted)]">
                                                    请求体（JSON）
                                                </label>
                                                <Input.TextArea
                                                    rows={10}
                                                    value={sandboxBody}
                                                    onChange={(e) => setSandboxBody(e.target.value)}
                                                    className="font-mono text-xs"
                                                />
                                            </div>
                                        ) : null}

                                        <div className="flex flex-wrap items-center gap-2">
                                            <Button
                                                type="primary"
                                                icon={<Play size={14} />}
                                                loading={running}
                                                onClick={() => void handleRunSandbox()}
                                            >
                                                发送真实请求
                                            </Button>
                                            {playgroundResult?.taskId ? (
                                                <Button
                                                    icon={<RefreshCw size={14} />}
                                                    loading={polling}
                                                    onClick={() => void handlePollTask(playgroundResult.taskId!)}
                                                >
                                                    轮询任务状态 ({playgroundResult.taskId.slice(0, 10)}…)
                                                </Button>
                                            ) : null}
                                            {playgroundResult?.resourceId ? (
                                                <Button
                                                    size="middle"
                                                    icon={<Copy size={14} />}
                                                    onClick={() =>
                                                        void handleCopy(
                                                            playgroundResult.resourceId!,
                                                            "resp-resource-id",
                                                            "resourceId",
                                                        )
                                                    }
                                                >
                                                    复制成品 resourceId
                                                </Button>
                                            ) : null}
                                        </div>

                                        {playgroundResult ? (
                                            <div className="grid gap-2">
                                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                                    <Tag
                                                        color={
                                                            playgroundResult.status >= 200 && playgroundResult.status < 300
                                                                ? "green"
                                                                : "red"
                                                        }
                                                    >
                                                        HTTP {playgroundResult.status} {playgroundResult.statusText}
                                                    </Tag>
                                                    <span className="text-[var(--docs-muted)]">
                                                        {playgroundResult.durationMs} ms
                                                    </span>
                                                    {playgroundResult.taskStatus ? (
                                                        <Tag color="blue">任务状态：{playgroundResult.taskStatus}</Tag>
                                                    ) : null}
                                                </div>
                                                <pre className="yc-docs-code-pre rounded-lg border border-[var(--docs-code-border)] bg-[var(--docs-code-bg)]">
                                                    {playgroundResult.body}
                                                </pre>
                                            </div>
                                        ) : null}
                                    </div>
                                </section>
                            ) : null}

                            {/* 分区 3：常见问题 */}
                            {activeSection === "help" ? (
                                <section className="grid gap-4" aria-label="常见问题">
                                    <div className="yc-docs-section-heading">
                                        <span>TROUBLESHOOTING</span>
                                        <h3>常见问题排查</h3>
                                        <p>结合调试区返回的 HTTP 状态码与错误信息快速定位问题。</p>
                                    </div>

                                    <div className="grid gap-3">
                                        {TUTORIAL_TROUBLESHOOTING_ITEMS.map((item) => (
                                            <details className="yc-docs-help-item" key={item.title} open>
                                                <summary>
                                                    <span>{item.title}</span>
                                                    <ChevronRight size={15} />
                                                </summary>
                                                <p>{item.text}</p>
                                            </details>
                                        ))}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                                        <Link
                                            to="/settings?section=api-keys"
                                            className="inline-flex items-center gap-1 font-semibold text-[var(--docs-accent)]"
                                        >
                                            管理我的 API Key
                                            <ChevronRight size={14} />
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={() => setViewMode("openapi")}
                                            className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-semibold text-[var(--docs-accent)] cursor-pointer"
                                        >
                                            查看全部 OpenAPI 接口定义
                                            <ChevronRight size={14} />
                                        </button>
                                    </div>
                                </section>
                            ) : null}
                        </article>
                    </div>
                )}
            </main>
        </div>
    );
}
