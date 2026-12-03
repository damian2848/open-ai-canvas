import { useQuery } from "@tanstack/react-query";
import { App, Button, Input, Select, Tag } from "antd";
import copy from "copy-to-clipboard";
import {
    ArrowLeft,
    BookOpen,
    Check,
    Copy,
    Download,
    KeyRound,
    Lock,
    Play,
    Search,
    ShieldCheck,
    Sparkles,
    Terminal,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";

import {
    API_KEY_CATEGORY_LABELS,
    buildQuickStartWorkflowSnippet,
    buildResolvedURL,
    generateCodeSnippet,
    parseOpenAPIEndpoints,
    type AuthHeaderStyle,
    type ParsedEndpoint,
    type SnippetLanguage,
} from "@/lib/api-docs";
import {
    apiKeyEndpointsQueryKey,
    getAPIKeyEndpoints,
    getOpenAPIDocument,
    openAPIDocumentQueryKey,
} from "@/services/api/api-keys";

type ScopeFilter = "api-key" | "all";

type TryItResponse = {
    status: number;
    statusText: string;
    durationMs: number;
    contentType: string;
    bodyText: string;
    isError?: boolean;
};

const METHOD_BADGE_CLASSES: Record<string, string> = {
    GET: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    POST: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
    PUT: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
    PATCH: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
    DELETE: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    HEAD: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/30",
};

const QUICKSTART_VIEW_ID = "__quickstart__";

export default function ApiDocsPage() {
    const { message } = App.useApp();
    const origin = useMemo(() => (typeof window !== "undefined" ? window.location.origin : "https://your-domain.com"), []);

    const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("api-key");
    const [searchText, setSearchText] = useState("");
    const [selectedId, setSelectedId] = useState<string>(QUICKSTART_VIEW_ID);
    const [apiKeyInput, setApiKeyInput] = useState("");
    const [authStyle, setAuthStyle] = useState<AuthHeaderStyle>("bearer");
    const [snippetLang, setSnippetLang] = useState<SnippetLanguage>("curl");
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    // Try It Out state per endpoint
    const [pathValues, setPathValues] = useState<Record<string, string>>({});
    const [queryValues, setQueryValues] = useState<Record<string, string>>({});
    const [bodyText, setBodyText] = useState("");
    const [sending, setSending] = useState(false);
    const [tryResponse, setTryResponse] = useState<TryItResponse | null>(null);

    const endpointsQuery = useQuery({
        queryKey: apiKeyEndpointsQueryKey,
        queryFn: ({ signal }) => getAPIKeyEndpoints(signal),
        staleTime: 60_000,
    });

    const openApiQuery = useQuery({
        queryKey: openAPIDocumentQueryKey,
        queryFn: ({ signal }) => getOpenAPIDocument(signal),
        staleTime: 5 * 60_000,
    });

    const allEndpoints = useMemo(() => {
        if (!openApiQuery.data) return [];
        return parseOpenAPIEndpoints(openApiQuery.data, endpointsQuery.data?.endpoints ?? []);
    }, [openApiQuery.data, endpointsQuery.data]);

    const filteredEndpoints = useMemo(() => {
        const keyword = searchText.trim().toLowerCase();
        return allEndpoints.filter((item) => {
            if (scopeFilter === "api-key" && !item.apiKeyAllowed) return false;
            if (!keyword) return true;
            return (
                item.fullPath.toLowerCase().includes(keyword) ||
                item.summary.toLowerCase().includes(keyword) ||
                item.description.toLowerCase().includes(keyword) ||
                item.tag.toLowerCase().includes(keyword) ||
                item.method.toLowerCase().includes(keyword)
            );
        });
    }, [allEndpoints, scopeFilter, searchText]);

    const groupedEndpoints = useMemo(() => {
        const groups = new Map<string, ParsedEndpoint[]>();
        for (const ep of filteredEndpoints) {
            const key = scopeFilter === "api-key" ? ep.apiKeyCategory || ep.tag : ep.tag;
            const list = groups.get(key) ?? [];
            list.push(ep);
            groups.set(key, list);
        }
        return Array.from(groups.entries()).map(([groupKey, items]) => ({
            key: groupKey,
            label: API_KEY_CATEGORY_LABELS[groupKey] || groupKey,
            items,
        }));
    }, [filteredEndpoints, scopeFilter]);

    const selectedEndpoint = useMemo(
        () => (selectedId === QUICKSTART_VIEW_ID ? null : allEndpoints.find((ep) => ep.id === selectedId) ?? null),
        [allEndpoints, selectedId],
    );

    useEffect(() => {
        if (!selectedEndpoint) return;
        const nextPath: Record<string, string> = {};
        const nextQuery: Record<string, string> = {};
        for (const p of selectedEndpoint.parameters) {
            if (p.in === "path") nextPath[p.name] = p.example ?? "";
            if (p.in === "query") {
                if (selectedEndpoint.fullPath.startsWith("/api/workbench/") && p.name === "kind") {
                    nextQuery[p.name] = p.example ?? "image";
                } else {
                    nextQuery[p.name] = p.example ?? "";
                }
            }
        }
        setPathValues(nextPath);
        setQueryValues(nextQuery);
        setBodyText(selectedEndpoint.requestBodyExample ?? "");
        setTryResponse(null);
    }, [selectedEndpoint]);

    const resolvedURL = useMemo(() => {
        if (!selectedEndpoint) return "";
        return buildResolvedURL(origin, selectedEndpoint.fullPath, pathValues, queryValues);
    }, [origin, selectedEndpoint, pathValues, queryValues]);

    const generatedSnippet = useMemo(() => {
        if (!selectedEndpoint) return "";
        return generateCodeSnippet({
            language: snippetLang,
            method: selectedEndpoint.method,
            url: resolvedURL,
            authStyle,
            apiKey: apiKeyInput,
            publicNoAuth: selectedEndpoint.publicNoAuth,
            contentType: selectedEndpoint.requestBodyContentType,
            body: bodyText,
        });
    }, [selectedEndpoint, snippetLang, resolvedURL, authStyle, apiKeyInput, bodyText]);

    const quickStartSnippet = useMemo(
        () => buildQuickStartWorkflowSnippet(origin, apiKeyInput.trim() || `${endpointsQuery.data?.prefix || "yck_"}YOUR_API_KEY`, authStyle),
        [origin, apiKeyInput, authStyle, endpointsQuery.data?.prefix],
    );

    const handleCopy = async (text: string, key: string, label = "内容") => {
        if (await copy(text)) {
            setCopiedKey(key);
            message.success(`${label}已复制`);
            window.setTimeout(() => {
                setCopiedKey((current) => (current === key ? null : current));
            }, 1800);
        }
    };

    const handleSendTryRequest = async () => {
        if (!selectedEndpoint) return;
        if (selectedEndpoint.requestBodyContentType === "multipart/form-data") {
            message.info("multipart/form-data 文件上传请直接复制右侧 curl / Python 命令在本地执行");
            return;
        }
        const unresolvedPath = selectedEndpoint.parameters.find((p) => p.in === "path" && !pathValues[p.name]?.trim());
        if (unresolvedPath) {
            message.warning(`请先填写路径参数 ${unresolvedPath.name}`);
            return;
        }
        const headers: Record<string, string> = { Accept: "application/json" };
        const trimmedKey = apiKeyInput.trim();
        if (!selectedEndpoint.publicNoAuth && trimmedKey) {
            if (authStyle === "bearer") {
                headers["Authorization"] = `Bearer ${trimmedKey}`;
            } else {
                headers["X-API-Key"] = trimmedKey;
            }
        }
        let body: string | undefined;
        if (!["GET", "HEAD"].includes(selectedEndpoint.method) && bodyText.trim()) {
            headers["Content-Type"] = selectedEndpoint.requestBodyContentType || "application/json";
            body = bodyText;
        }

        setSending(true);
        const started = performance.now();
        try {
            const response = await fetch(resolvedURL, {
                method: selectedEndpoint.method,
                headers,
                body,
                // 若输入了 API Key，显式 omit Cookie 以精确模拟外部脚本调用环境；否则允许复用当前浏览器登录态。
                credentials: trimmedKey ? "omit" : "include",
            });
            const durationMs = Math.round(performance.now() - started);
            const contentType = response.headers.get("content-type") || "";
            let text = "";
            if (contentType.includes("application/json")) {
                const raw = await response.text();
                try {
                    text = JSON.stringify(JSON.parse(raw), null, 2);
                } catch {
                    text = raw;
                }
            } else if (contentType.startsWith("image/") || contentType.startsWith("video/") || contentType.startsWith("audio/")) {
                const blob = await response.blob();
                text = `[二进制媒体响应: ${contentType}, ${blob.size.toLocaleString()} bytes]`;
            } else {
                text = await response.text();
                if (text.length > 20_000) {
                    text = `${text.slice(0, 20_000)}\n\n...（响应过长，已截断显示前 20,000 字符）`;
                }
            }
            setTryResponse({
                status: response.status,
                statusText: response.statusText,
                durationMs,
                contentType,
                bodyText: text || "(空响应体)",
                isError: !response.ok,
            });
        } catch (error) {
            setTryResponse({
                status: 0,
                statusText: "Network Error",
                durationMs: Math.round(performance.now() - started),
                contentType: "text/plain",
                bodyText: error instanceof Error ? error.message : String(error),
                isError: true,
            });
        } finally {
            setSending(false);
        }
    };

    const apiKeyCount = useMemo(() => allEndpoints.filter((ep) => ep.apiKeyAllowed).length, [allEndpoints]);
    const loading = openApiQuery.isLoading || endpointsQuery.isLoading;

    return (
        <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
            {/* 顶部导航栏 */}
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-card/80 px-4 py-3 backdrop-blur md:px-6">
                <div className="flex items-center gap-3">
                    <Link
                        to="/"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
                    >
                        <ArrowLeft className="size-3.5" />
                        返回工作台
                    </Link>
                    <div className="flex items-center gap-2">
                        <BookOpen className="size-5 text-primary" />
                        <h1 className="text-base font-semibold tracking-tight">影策开放 API 文档</h1>
                        <Tag color="blue" className="m-0">
                            OpenAPI {openApiQuery.data?.openapi || "3.0.3"}
                        </Tag>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center rounded-lg border border-border/80 bg-background p-0.5 text-xs">
                        <button
                            type="button"
                            onClick={() => setScopeFilter("api-key")}
                            className={`rounded-md px-2.5 py-1 font-medium transition ${
                                scopeFilter === "api-key" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            API Key 工作台接口 ({apiKeyCount})
                        </button>
                        <button
                            type="button"
                            onClick={() => setScopeFilter("all")}
                            className={`rounded-md px-2.5 py-1 font-medium transition ${
                                scopeFilter === "all" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            完整 OpenAPI ({allEndpoints.length})
                        </button>
                    </div>

                    <a href="/api/openapi.yaml" target="_blank" rel="noreferrer">
                        <Button size="small" icon={<Download className="size-3.5" />}>
                            YAML
                        </Button>
                    </a>
                    <a href="/api/openapi.json" target="_blank" rel="noreferrer">
                        <Button size="small" icon={<Download className="size-3.5" />}>
                            JSON
                        </Button>
                    </a>
                    <Link to="/settings?section=api-keys">
                        <Button size="small" type="primary" icon={<KeyRound className="size-3.5" />}>
                            管理我的 API Key
                        </Button>
                    </Link>
                </div>
            </header>

            {/* 主体两栏布局 */}
            <div className="flex min-h-0 flex-1 overflow-hidden">
                {/* 左侧端点目录 */}
                <aside className="flex w-72 shrink-0 flex-col border-r border-border/70 bg-card/40 lg:w-80">
                    <div className="border-b border-border/60 p-3">
                        <Input
                            allowClear
                            value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                            prefix={<Search className="size-3.5 text-muted-foreground" />}
                            placeholder="搜索路径、功能或分类…"
                        />
                    </div>
                    <nav className="min-h-0 flex-1 overflow-y-auto p-2.5 space-y-4">
                        <div>
                            <button
                                type="button"
                                onClick={() => setSelectedId(QUICKSTART_VIEW_ID)}
                                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                                    selectedId === QUICKSTART_VIEW_ID
                                        ? "bg-primary/12 text-primary"
                                        : "text-foreground/85 hover:bg-muted/70"
                                }`}
                            >
                                <Sparkles className="size-4 shrink-0" />
                                <span>快速开始与鉴权说明</span>
                            </button>
                        </div>

                        {loading ? (
                            <div className="px-3 py-6 text-xs text-muted-foreground">正在加载接口目录…</div>
                        ) : openApiQuery.isError ? (
                            <div className="px-3 py-6 text-xs text-rose-500">
                                {openApiQuery.error instanceof Error ? openApiQuery.error.message : "加载规范失败"}
                            </div>
                        ) : groupedEndpoints.length === 0 ? (
                            <div className="px-3 py-6 text-xs text-muted-foreground">没有匹配的接口</div>
                        ) : (
                            groupedEndpoints.map((group) => (
                                <div key={group.key} className="space-y-1">
                                    <div className="flex items-center justify-between px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                        <span>{group.label}</span>
                                        <span>{group.items.length}</span>
                                    </div>
                                    <div className="space-y-0.5">
                                        {group.items.map((ep) => {
                                            const active = selectedId === ep.id;
                                            return (
                                                <button
                                                    key={ep.id}
                                                    type="button"
                                                    onClick={() => setSelectedId(ep.id)}
                                                    className={`group flex w-full flex-col gap-1 rounded-lg px-2.5 py-2 text-left transition ${
                                                        active ? "bg-primary/12 text-foreground" : "hover:bg-muted/70"
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-1.5">
                                                        <span
                                                            className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                                                METHOD_BADGE_CLASSES[ep.method] || "bg-muted text-foreground"
                                                            }`}
                                                        >
                                                            {ep.method}
                                                        </span>
                                                        <span className="truncate font-mono text-xs text-foreground/90">{ep.fullPath}</span>
                                                    </div>
                                                    <span className="truncate text-[11px] text-muted-foreground">{ep.summary}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))
                        )}
                    </nav>
                </aside>

                {/* 右侧内容与调试区 */}
                <main className="min-h-0 flex-1 overflow-y-auto p-5 md:p-8">
                    {/* 顶部公共调试凭据栏 */}
                    <div className="mx-auto mb-6 max-w-5xl rounded-xl border border-border/70 bg-card/60 p-4">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                            <div className="flex items-center gap-2 text-sm font-medium shrink-0">
                                <KeyRound className="size-4 text-primary" />
                                <span>在线调试 API Key</span>
                            </div>
                            <Input.Password
                                value={apiKeyInput}
                                onChange={(e) => setApiKeyInput(e.target.value)}
                                placeholder={`粘贴你的 ${endpointsQuery.data?.prefix || "yck_"}... 密钥（仅保留在当前浏览器内存中，用于生成示例与发起在线测试）`}
                                className="flex-1 font-mono text-xs"
                            />
                            <Select<AuthHeaderStyle>
                                value={authStyle}
                                onChange={setAuthStyle}
                                className="w-full lg:w-52"
                                options={[
                                    { value: "bearer", label: "Authorization: Bearer" },
                                    { value: "x-api-key", label: "X-API-Key Header" },
                                ]}
                            />
                        </div>
                    </div>

                    {selectedEndpoint === null ? (
                        <div className="mx-auto max-w-5xl space-y-6">
                            <section className="rounded-xl border border-border/70 bg-card/50 p-6">
                                <h2 className="text-xl font-semibold">快速接入影策工作台 API</h2>
                                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                                    通过个人 API Key，外部脚本、自动化任务或业务系统可以直接调用影策的账号积分查询、模型目录与报价、工作台生图/生视频、通用生成任务、参考素材上传与成品下载接口，并复用你在本站配置的渠道与积分体系。
                                </p>

                                <div className="mt-5 grid gap-4 md:grid-cols-3">
                                    <div className="rounded-lg border border-border/70 bg-background/80 p-4">
                                        <div className="flex items-center gap-2 text-sm font-semibold">
                                            <KeyRound className="size-4 text-primary" />
                                            1. 申请个人 API Key
                                        </div>
                                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                                            登录后前往「设置 → API Key」新建密钥（前缀 <code className="font-mono">yck_</code>），支持设置有效期或随时吊销。
                                        </p>
                                    </div>
                                    <div className="rounded-lg border border-border/70 bg-background/80 p-4">
                                        <div className="flex items-center gap-2 text-sm font-semibold">
                                            <ShieldCheck className="size-4 text-emerald-500" />
                                            2. 携带认证请求头
                                        </div>
                                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                                            支持 <code className="font-mono">Authorization: Bearer yck_...</code> 或{" "}
                                            <code className="font-mono">X-API-Key: yck_...</code>，两种方式等价且自动隔离浏览器 Cookie。
                                        </p>
                                    </div>
                                    <div className="rounded-lg border border-border/70 bg-background/80 p-4">
                                        <div className="flex items-center gap-2 text-sm font-semibold">
                                            <Terminal className="size-4 text-blue-500" />
                                            3. 统一响应信封
                                        </div>
                                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                                            所有业务接口返回 <code className="font-mono">{`{ code, data, msg, reason }`}</code>，<code className="font-mono">code === 0</code> 表示成功，程序判断错误请优先使用 <code className="font-mono">reason</code>。
                                        </p>
                                    </div>
                                </div>
                            </section>

                            <section className="rounded-xl border border-border/70 bg-card/50 p-6">
                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-base font-semibold">端到端工作台调用示例（cURL）</h3>
                                    <Button
                                        size="small"
                                        icon={copiedKey === "qs" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                                        onClick={() => handleCopy(quickStartSnippet, "qs", "示例代码")}
                                    >
                                        {copiedKey === "qs" ? "已复制" : "复制代码"}
                                    </Button>
                                </div>
                                <pre className="overflow-x-auto rounded-lg bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-100">
                                    {quickStartSnippet}
                                </pre>
                            </section>

                            <section className="rounded-xl border border-border/70 bg-card/50 p-6">
                                <h3 className="text-base font-semibold">API Key 安全边界说明</h3>
                                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-muted-foreground">
                                    <li>
                                        <strong>最小权限白名单</strong>：API Key 仅可访问左侧「API Key 工作台接口」清单中的 {apiKeyCount} 个端点，访问密钥管理、账号改密、支付充值、后台管理等敏感路径会直接返回 <code className="font-mono">403 Forbidden</code>。
                                    </li>
                                    <li>
                                        <strong>单向哈希存储</strong>：数据库仅存储 SHA-256 哈希，明文只在创建瞬间返回一次；泄露后在设置页一键吊销即刻失效。
                                    </li>
                                    <li>
                                        <strong>上游密钥兼容</strong>：网关仅识别 <code className="font-mono">yck_</code> 前缀的 Bearer Token，不会干扰自定义渠道中转透传给上游的 <code className="font-mono">sk-...</code> 密钥。
                                    </li>
                                </ul>
                            </section>
                        </div>
                    ) : (
                        <div className="mx-auto max-w-5xl space-y-6">
                            {/* 端点头部信息 */}
                            <section className="rounded-xl border border-border/70 bg-card/50 p-5 md:p-6">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span
                                        className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-xs font-bold ${
                                            METHOD_BADGE_CLASSES[selectedEndpoint.method] || "bg-muted"
                                        }`}
                                    >
                                        {selectedEndpoint.method}
                                    </span>
                                    <code className="break-all font-mono text-sm font-semibold">{selectedEndpoint.fullPath}</code>
                                    {selectedEndpoint.publicNoAuth ? (
                                        <Tag color="default">公开无需鉴权</Tag>
                                    ) : selectedEndpoint.apiKeyAllowed ? (
                                        <Tag color="green" icon={<ShieldCheck className="mr-1 inline size-3" />}>
                                            支持 API Key
                                        </Tag>
                                    ) : (
                                        <Tag color="orange" icon={<Lock className="mr-1 inline size-3" />}>
                                            仅限网页 Cookie
                                        </Tag>
                                    )}
                                </div>
                                <h2 className="mt-3 text-lg font-semibold">{selectedEndpoint.summary}</h2>
                                {selectedEndpoint.description ? (
                                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                                        {selectedEndpoint.description}
                                    </p>
                                ) : null}
                            </section>

                            <div className="grid gap-6 xl:grid-cols-12">
                                {/* 左：参数与请求体编辑 + 在线调试 */}
                                <section className="space-y-5 xl:col-span-7">
                                    {selectedEndpoint.parameters.length > 0 ? (
                                        <div className="rounded-xl border border-border/70 bg-card/50 p-4 md:p-5">
                                            <h3 className="mb-3 text-sm font-semibold">请求参数</h3>
                                            <div className="space-y-3">
                                                {selectedEndpoint.parameters.map((param) => {
                                                    const isPath = param.in === "path";
                                                    const isQuery = param.in === "query";
                                                    const val = isPath ? pathValues[param.name] || "" : isQuery ? queryValues[param.name] || "" : "";
                                                    return (
                                                        <div key={`${param.in}:${param.name}`} className="space-y-1">
                                                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                                                <code className="font-mono font-semibold">{param.name}</code>
                                                                <Tag className="m-0 text-[10px]">{param.in}</Tag>
                                                                <span className="font-mono text-[11px] text-muted-foreground">{param.type}</span>
                                                                {param.required ? <span className="text-rose-500">*必填</span> : null}
                                                            </div>
                                                            {param.description ? <p className="text-xs text-muted-foreground">{param.description}</p> : null}
                                                            {isPath || isQuery ? (
                                                                <Input
                                                                    size="small"
                                                                    value={val}
                                                                    onChange={(e) => {
                                                                        const next = e.target.value;
                                                                        if (isPath) setPathValues((prev) => ({ ...prev, [param.name]: next }));
                                                                        if (isQuery) setQueryValues((prev) => ({ ...prev, [param.name]: next }));
                                                                    }}
                                                                    placeholder={param.example || `输入 ${param.name}`}
                                                                    className="font-mono text-xs"
                                                                />
                                                            ) : null}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ) : null}

                                    {!["GET", "HEAD"].includes(selectedEndpoint.method) &&
                                    (selectedEndpoint.requestBodyContentType || bodyText) ? (
                                        <div className="rounded-xl border border-border/70 bg-card/50 p-4 md:p-5">
                                            <div className="mb-2 flex items-center justify-between">
                                                <h3 className="text-sm font-semibold">请求体 ({selectedEndpoint.requestBodyContentType || "application/json"})</h3>
                                                {selectedEndpoint.requestBodyRequired ? <Tag color="red">Required</Tag> : null}
                                            </div>
                                            {selectedEndpoint.requestBodyContentType === "multipart/form-data" ? (
                                                <p className="text-xs text-muted-foreground">
                                                    该接口接收 <code className="font-mono">multipart/form-data</code> 文件上传（字段 <code className="font-mono">file</code> 与 <code className="font-mono">kind</code>），请直接复制右侧 cURL / Python 命令在本地终端测试。
                                                </p>
                                            ) : (
                                                <Input.TextArea
                                                    value={bodyText}
                                                    onChange={(e) => setBodyText(e.target.value)}
                                                    autoSize={{ minRows: 5, maxRows: 16 }}
                                                    className="font-mono text-xs"
                                                    placeholder='{"key": "value"}'
                                                />
                                            )}
                                        </div>
                                    ) : null}

                                    <div className="rounded-xl border border-border/70 bg-card/50 p-4 md:p-5">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <h3 className="text-sm font-semibold">在线调试（Try It Out）</h3>
                                                <p className="text-xs text-muted-foreground">
                                                    {apiKeyInput.trim()
                                                        ? `将使用上方填写的 API Key（${authStyle === "bearer" ? "Bearer" : "X-API-Key"}）向当前站点发起真实请求`
                                                        : "未填写 API Key 时将复用当前浏览器登录态 Cookie；建议填入 API Key 模拟外部脚本调用"}
                                                </p>
                                            </div>
                                            <Button
                                                type="primary"
                                                icon={<Play className="size-3.5" />}
                                                loading={sending}
                                                onClick={() => void handleSendTryRequest()}
                                            >
                                                发送请求
                                            </Button>
                                        </div>

                                        {tryResponse ? (
                                            <div className="mt-4 space-y-2">
                                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                                    <Tag color={tryResponse.isError ? "red" : "green"}>
                                                        HTTP {tryResponse.status} {tryResponse.statusText}
                                                    </Tag>
                                                    <span className="text-muted-foreground">{tryResponse.durationMs} ms</span>
                                                    {tryResponse.contentType ? (
                                                        <span className="font-mono text-muted-foreground">{tryResponse.contentType}</span>
                                                    ) : null}
                                                </div>
                                                <pre className="max-h-96 overflow-auto rounded-lg bg-zinc-950 p-3.5 font-mono text-xs leading-relaxed text-zinc-100">
                                                    {tryResponse.bodyText}
                                                </pre>
                                            </div>
                                        ) : null}
                                    </div>

                                    {selectedEndpoint.responses.length > 0 ? (
                                        <div className="rounded-xl border border-border/70 bg-card/50 p-4 md:p-5">
                                            <h3 className="mb-3 text-sm font-semibold">响应说明</h3>
                                            <div className="space-y-2">
                                                {selectedEndpoint.responses.map((resp) => (
                                                    <div key={resp.status} className="flex items-start gap-2.5 text-xs">
                                                        <Tag color={resp.status.startsWith("2") ? "green" : resp.status.startsWith("3") ? "blue" : "red"} className="m-0 shrink-0 font-mono">
                                                            {resp.status}
                                                        </Tag>
                                                        <span className="leading-relaxed text-muted-foreground">{resp.description || "—"}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : null}
                                </section>

                                {/* 右：实时代码片段 */}
                                <section className="space-y-4 xl:col-span-5">
                                    <div className="sticky top-0 rounded-xl border border-border/70 bg-card/50 p-4 md:p-5">
                                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-1 rounded-lg border border-border/80 bg-background p-0.5 text-xs">
                                                {(["curl", "python", "javascript"] as SnippetLanguage[]).map((lang) => (
                                                    <button
                                                        key={lang}
                                                        type="button"
                                                        onClick={() => setSnippetLang(lang)}
                                                        className={`rounded-md px-2.5 py-1 font-medium transition ${
                                                            snippetLang === lang
                                                                ? "bg-primary text-primary-foreground"
                                                                : "text-muted-foreground hover:text-foreground"
                                                        }`}
                                                    >
                                                        {lang === "curl" ? "cURL" : lang === "python" ? "Python" : "JavaScript"}
                                                    </button>
                                                ))}
                                            </div>
                                            <Button
                                                size="small"
                                                icon={copiedKey === "snippet" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                                                onClick={() => handleCopy(generatedSnippet, "snippet", "调用代码")}
                                            >
                                                {copiedKey === "snippet" ? "已复制" : "复制"}
                                            </Button>
                                        </div>
                                        <div className="mb-2 break-all rounded-md bg-muted/70 px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground">
                                            {selectedEndpoint.method} {resolvedURL}
                                        </div>
                                        <pre className="max-h-[32rem] overflow-auto rounded-lg bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-100">
                                            {generatedSnippet}
                                        </pre>
                                    </div>
                                </section>
                            </div>
                        </div>
                    )}
                </main>
            </div>
        </div>
    );
}
