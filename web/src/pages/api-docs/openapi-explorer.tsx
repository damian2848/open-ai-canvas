import { App, Button, Input, Select, Tag } from "antd";
import copy from "copy-to-clipboard";
import { Check, Copy, Play, Search, Terminal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
    API_KEY_CATEGORY_LABELS,
    buildResolvedURL,
    generateCodeSnippet,
    parseOpenAPIEndpoints,
    type AuthHeaderStyle,
    type ParsedEndpoint,
    type SnippetLanguage,
} from "@/lib/api-docs";
import type { APIKeyAllowedEndpoint, OpenAPIDocument } from "@/services/api/api-keys";

type ScopeMode = "apikey" | "all";

type TryItResult = {
    status: number;
    statusText: string;
    durationMs: number;
    contentType: string;
    body: string;
};

type OpenAPIExplorerProps = {
    openAPIDoc?: OpenAPIDocument;
    allowedEndpoints?: APIKeyAllowedEndpoint[];
    isLoading: boolean;
    error: unknown;
    origin: string;
    apiKey: string;
    onApiKeyChange: (value: string) => void;
    authMode: AuthHeaderStyle;
    onAuthModeChange: (value: AuthHeaderStyle) => void;
};

function methodBadgeClass(method: string) {
    switch (method.toUpperCase()) {
        case "GET":
            return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
        case "POST":
            return "bg-sky-500/15 text-sky-700 dark:text-sky-300";
        case "PUT":
        case "PATCH":
            return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
        case "DELETE":
            return "bg-rose-500/15 text-rose-700 dark:text-rose-300";
        default:
            return "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300";
    }
}

export function OpenAPIExplorer({
    openAPIDoc,
    allowedEndpoints,
    isLoading,
    error,
    origin,
    apiKey,
    onApiKeyChange,
    authMode,
    onAuthModeChange,
}: OpenAPIExplorerProps) {
    const { message } = App.useApp();

    const [scopeMode, setScopeMode] = useState<ScopeMode>("apikey");
    const [keyword, setKeyword] = useState("");
    const [selectedCategory, setSelectedCategory] = useState<string>("all");
    const [selectedEndpointID, setSelectedEndpointID] = useState<string>("");
    const [codeLang, setCodeLang] = useState<SnippetLanguage>("curl");
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    const [pathValues, setPathValues] = useState<Record<string, string>>({});
    const [queryValues, setQueryValues] = useState<Record<string, string>>({});
    const [requestBodyText, setRequestBodyText] = useState<string>("");
    const [running, setRunning] = useState(false);
    const [tryResult, setTryResult] = useState<TryItResult | null>(null);

    const parsedEndpoints = useMemo(() => {
        if (!openAPIDoc) return [];
        return parseOpenAPIEndpoints(openAPIDoc, allowedEndpoints ?? []);
    }, [openAPIDoc, allowedEndpoints]);

    const scopedEndpoints = useMemo(() => {
        return scopeMode === "apikey"
            ? parsedEndpoints.filter((item) => item.apiKeyAllowed)
            : parsedEndpoints;
    }, [parsedEndpoints, scopeMode]);

    const endpointCategory = (ep: ParsedEndpoint) => ep.apiKeyCategory || ep.tag || "other";

    const categories = useMemo(() => {
        const counts = new Map<string, number>();
        for (const ep of scopedEndpoints) {
            const cat = endpointCategory(ep);
            counts.set(cat, (counts.get(cat) ?? 0) + 1);
        }
        return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    }, [scopedEndpoints]);

    const filteredEndpoints = useMemo(() => {
        const q = keyword.trim().toLowerCase();
        return scopedEndpoints.filter((ep) => {
            const cat = endpointCategory(ep);
            if (selectedCategory !== "all" && cat !== selectedCategory) return false;
            if (!q) return true;
            return (
                ep.fullPath.toLowerCase().includes(q) ||
                ep.method.toLowerCase().includes(q) ||
                ep.summary.toLowerCase().includes(q) ||
                ep.description.toLowerCase().includes(q) ||
                cat.toLowerCase().includes(q)
            );
        });
    }, [scopedEndpoints, selectedCategory, keyword]);

    const selectedEndpoint: ParsedEndpoint | null = useMemo(() => {
        if (filteredEndpoints.length === 0) return null;
        return filteredEndpoints.find((ep) => ep.id === selectedEndpointID) ?? filteredEndpoints[0];
    }, [filteredEndpoints, selectedEndpointID]);

    useEffect(() => {
        if (!selectedEndpoint) return;
        const nextPath: Record<string, string> = {};
        const nextQuery: Record<string, string> = {};
        for (const p of selectedEndpoint.parameters) {
            if (p.in === "path") nextPath[p.name] = p.example ?? "";
            if (p.in === "query") nextQuery[p.name] = p.example ?? "";
        }
        setPathValues(nextPath);
        setQueryValues(nextQuery);
        setRequestBodyText(selectedEndpoint.requestBodyExample ?? "");
        setTryResult(null);
    }, [selectedEndpoint?.id]);

    const codeSnippet = useMemo(() => {
        if (!selectedEndpoint) return "";
        const resolvedUrl = buildResolvedURL(origin, selectedEndpoint.fullPath, pathValues, queryValues);
        return generateCodeSnippet({
            language: codeLang,
            method: selectedEndpoint.method,
            url: resolvedUrl,
            authStyle: authMode,
            apiKey,
            contentType: selectedEndpoint.requestBodyContentType,
            body: requestBodyText,
        });
    }, [selectedEndpoint, codeLang, origin, apiKey, authMode, pathValues, queryValues, requestBodyText]);

    const handleCopy = async (text: string, key: string, label = "内容") => {
        if (await copy(text)) {
            setCopiedKey(key);
            message.success(`${label}已复制`);
            window.setTimeout(() => {
                setCopiedKey((current) => (current === key ? null : current));
            }, 1800);
        }
    };

    const handleExecuteRequest = async () => {
        if (!selectedEndpoint) return;
        setRunning(true);
        setTryResult(null);
        const startedAt = performance.now();
        try {
            const url = buildResolvedURL(origin, selectedEndpoint.fullPath, pathValues, queryValues);
            const headers: Record<string, string> = { Accept: "application/json" };
            const key = apiKey.trim();
            if (key) {
                if (authMode === "x-api-key") {
                    headers["X-API-Key"] = key;
                } else {
                    headers["Authorization"] = `Bearer ${key}`;
                }
            }

            let body: BodyInit | undefined;
            if (
                selectedEndpoint.method !== "GET" &&
                selectedEndpoint.method !== "HEAD" &&
                requestBodyText.trim() !== ""
            ) {
                headers["Content-Type"] = "application/json";
                body = requestBodyText;
            }

            const response = await fetch(url, {
                method: selectedEndpoint.method,
                headers,
                body,
                credentials: "omit",
            });
            const durationMs = Math.round(performance.now() - startedAt);
            const contentType = response.headers.get("content-type") ?? "";
            let text = "";
            if (contentType.includes("application/json")) {
                const raw = await response.text();
                try {
                    text = JSON.stringify(JSON.parse(raw), null, 2);
                } catch {
                    text = raw;
                }
            } else if (contentType.startsWith("text/") || contentType.includes("yaml")) {
                text = await response.text();
            } else {
                const blob = await response.blob();
                text = `[二进制响应 ${contentType || "application/octet-stream"}，大小 ${blob.size} 字节]`;
            }

            setTryResult({
                status: response.status,
                statusText: response.statusText,
                durationMs,
                contentType,
                body: text,
            });
        } catch (err) {
            const durationMs = Math.round(performance.now() - startedAt);
            setTryResult({
                status: 0,
                statusText: "Network Error",
                durationMs,
                contentType: "text/plain",
                body: err instanceof Error ? err.message : "请求发送失败",
            });
        } finally {
            setRunning(false);
        }
    };

    return (
        <div className="yc-docs-stage">
            <aside className="yc-docs-sidebar">
                <div className="grid gap-3 rounded-xl border border-[var(--docs-border)] bg-[var(--docs-surface)] p-3">
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-[var(--docs-surface-soft)] p-1 text-xs">
                        <button
                            type="button"
                            onClick={() => {
                                setScopeMode("apikey");
                                setSelectedCategory("all");
                            }}
                            className={`rounded-md px-2 py-1.5 font-semibold transition ${
                                scopeMode === "apikey"
                                    ? "bg-[var(--docs-surface)] text-[var(--docs-accent)] shadow-xs"
                                    : "text-[var(--docs-muted)]"
                            }`}
                        >
                            API Key ({parsedEndpoints.filter((e) => e.apiKeyAllowed).length})
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setScopeMode("all");
                                setSelectedCategory("all");
                            }}
                            className={`rounded-md px-2 py-1.5 font-semibold transition ${
                                scopeMode === "all"
                                    ? "bg-[var(--docs-surface)] text-[var(--docs-accent)] shadow-xs"
                                    : "text-[var(--docs-muted)]"
                            }`}
                        >
                            全部 ({parsedEndpoints.length})
                        </button>
                    </div>

                    <Input
                        value={keyword}
                        onChange={(e) => setKeyword(e.target.value)}
                        prefix={<Search className="size-3.5 opacity-60" />}
                        placeholder="搜索路径或关键字…"
                        allowClear
                        size="small"
                    />

                    <Select
                        size="small"
                        value={selectedCategory}
                        onChange={setSelectedCategory}
                        options={[
                            { value: "all", label: `全部分类 (${scopedEndpoints.length})` },
                            ...categories.map(([cat, count]) => ({
                                value: cat,
                                label: `${API_KEY_CATEGORY_LABELS[cat] || cat} (${count})`,
                            })),
                        ]}
                    />

                    <div className="grid max-h-[54vh] gap-1 overflow-y-auto pr-1">
                        {isLoading ? (
                            <div className="py-6 text-center text-xs text-[var(--docs-muted)]">正在加载 OpenAPI…</div>
                        ) : error ? (
                            <div className="py-4 text-xs text-red-500">加载规范失败，请刷新重试。</div>
                        ) : filteredEndpoints.length === 0 ? (
                            <div className="py-6 text-center text-xs text-[var(--docs-muted)]">没有匹配的接口</div>
                        ) : (
                            filteredEndpoints.map((ep) => {
                                const active = selectedEndpoint?.id === ep.id;
                                return (
                                    <button
                                        key={ep.id}
                                        type="button"
                                        onClick={() => setSelectedEndpointID(ep.id)}
                                        className={`yc-docs-nav-item flex-col items-start gap-1 ${active ? "is-active" : ""}`}
                                    >
                                        <div className="flex w-full items-center gap-1.5">
                                            <span
                                                className={`inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${methodBadgeClass(ep.method)}`}
                                            >
                                                {ep.method}
                                            </span>
                                            <span className="truncate font-mono text-[11px]">{ep.fullPath}</span>
                                        </div>
                                        <span className="line-clamp-1 text-[11px] opacity-80">{ep.summary}</span>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            </aside>

            <section className="yc-docs-shell">
                {selectedEndpoint ? (
                    <>
                        <div className="yc-docs-hero">
                            <div className="flex flex-wrap items-center gap-2">
                                <span
                                    className={`inline-flex rounded-md px-2 py-0.5 font-mono text-xs font-bold ${methodBadgeClass(selectedEndpoint.method)}`}
                                >
                                    {selectedEndpoint.method}
                                </span>
                                <code className="break-all font-mono text-base font-bold text-[var(--docs-ink)]">
                                    {selectedEndpoint.fullPath}
                                </code>
                                <Tag color={selectedEndpoint.apiKeyAllowed ? "green" : "default"}>
                                    {selectedEndpoint.apiKeyAllowed ? "支持 API Key" : "仅网页登录态 Cookie"}
                                </Tag>
                                <Tag>{API_KEY_CATEGORY_LABELS[endpointCategory(selectedEndpoint)] || endpointCategory(selectedEndpoint)}</Tag>
                            </div>
                            <h2 className="m-0 text-xl font-bold text-[var(--docs-ink)]">{selectedEndpoint.summary}</h2>
                            {selectedEndpoint.description ? (
                                <p className="m-0 whitespace-pre-wrap text-sm leading-6 text-[var(--docs-muted)]">
                                    {selectedEndpoint.description}
                                </p>
                            ) : null}
                        </div>

                        {selectedEndpoint.parameters.length > 0 ? (
                            <div className="yc-docs-params-card">
                                <div className="yc-docs-params-head">
                                    <span>请求参数</span>
                                    <span>{selectedEndpoint.parameters.length} 项</span>
                                </div>
                                <div className="yc-docs-params-scroll">
                                    <table className="yc-docs-params-table">
                                        <thead>
                                            <tr>
                                                <th>参数</th>
                                                <th>位置</th>
                                                <th>类型</th>
                                                <th>必填</th>
                                                <th>说明</th>
                                                <th>调试值</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {selectedEndpoint.parameters.map((param) => {
                                                const val =
                                                    param.in === "path"
                                                        ? (pathValues[param.name] ?? "")
                                                        : (queryValues[param.name] ?? "");
                                                return (
                                                    <tr key={`${param.in}:${param.name}`}>
                                                        <td><code>{param.name}</code></td>
                                                        <td>{param.in}</td>
                                                        <td>{param.type}</td>
                                                        <td>
                                                            <span
                                                                className={`yc-docs-req-pill ${param.required ? "is-required" : "is-optional"}`}
                                                            >
                                                                {param.required ? "必填" : "可选"}
                                                            </span>
                                                        </td>
                                                        <td>{param.description || "-"}</td>
                                                        <td>
                                                            {param.in === "path" || param.in === "query" ? (
                                                                <Input
                                                                    size="small"
                                                                    value={val}
                                                                    placeholder={param.example || param.name}
                                                                    onChange={(e) => {
                                                                        const next = e.target.value;
                                                                        if (param.in === "path") {
                                                                            setPathValues((prev) => ({
                                                                                ...prev,
                                                                                [param.name]: next,
                                                                            }));
                                                                        } else {
                                                                            setQueryValues((prev) => ({
                                                                                ...prev,
                                                                                [param.name]: next,
                                                                            }));
                                                                        }
                                                                    }}
                                                                />
                                                            ) : (
                                                                "-"
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        ) : null}

                        {selectedEndpoint.requestBodyContentType ? (
                            <div className="grid gap-2">
                                <div className="flex items-center justify-between text-xs font-semibold">
                                    <span>请求体（{selectedEndpoint.requestBodyContentType}）</span>
                                    {selectedEndpoint.requestBodyRequired ? <Tag color="red">必填</Tag> : null}
                                </div>
                                <Input.TextArea
                                    rows={8}
                                    value={requestBodyText}
                                    onChange={(e) => setRequestBodyText(e.target.value)}
                                    className="font-mono text-xs"
                                />
                            </div>
                        ) : null}

                        <div className="yc-docs-code-block">
                            <div className="yc-docs-code-head">
                                <span className="inline-flex items-center gap-1.5">
                                    <Terminal className="size-3.5" />
                                    请求代码示例
                                </span>
                                <div className="flex items-center gap-2">
                                    <div className="yc-docs-code-langs">
                                        {(["curl", "python", "javascript"] as SnippetLanguage[]).map((lang) => (
                                            <button
                                                key={lang}
                                                type="button"
                                                className={codeLang === lang ? "is-active" : ""}
                                                onClick={() => setCodeLang(lang)}
                                            >
                                                {lang === "curl" ? "cURL" : lang === "python" ? "Python" : "JS"}
                                            </button>
                                        ))}
                                    </div>
                                    <button
                                        type="button"
                                        className="yc-docs-code-copy"
                                        onClick={() => void handleCopy(codeSnippet, "openapi-code", "示例代码")}
                                    >
                                        {copiedKey === "openapi-code" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                                        复制
                                    </button>
                                </div>
                            </div>
                            <pre className="yc-docs-code-pre">{codeSnippet}</pre>
                        </div>

                        <div className="grid gap-3 rounded-xl border border-[var(--docs-border)] bg-[var(--docs-surface-soft)] p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <strong className="text-sm">在线调试（OpenAPI）</strong>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Select
                                        size="small"
                                        value={authMode}
                                        onChange={(v) => onAuthModeChange(v)}
                                        style={{ width: 175 }}
                                        options={[
                                            { value: "bearer", label: "Authorization: Bearer" },
                                            { value: "x-api-key", label: "X-API-Key" },
                                        ]}
                                    />
                                    <Input.Password
                                        size="small"
                                        value={apiKey}
                                        onChange={(e) => onApiKeyChange(e.target.value)}
                                        placeholder="粘贴 yck_... API Key"
                                        style={{ width: 220 }}
                                    />
                                    <Button
                                        type="primary"
                                        size="small"
                                        icon={<Play className="size-3.5" />}
                                        loading={running}
                                        disabled={selectedEndpoint.requestBodyContentType === "multipart/form-data"}
                                        onClick={() => void handleExecuteRequest()}
                                    >
                                        发送请求
                                    </Button>
                                </div>
                            </div>
                            {tryResult ? (
                                <div className="grid gap-2">
                                    <div className="flex items-center gap-2 text-xs">
                                        <Tag color={tryResult.status >= 200 && tryResult.status < 300 ? "green" : "red"}>
                                            HTTP {tryResult.status} {tryResult.statusText}
                                        </Tag>
                                        <span className="text-[var(--docs-muted)]">{tryResult.durationMs} ms</span>
                                    </div>
                                    <pre className="yc-docs-code-pre rounded-lg border border-[var(--docs-code-border)] bg-[var(--docs-code-bg)]">
                                        {tryResult.body}
                                    </pre>
                                </div>
                            ) : null}
                        </div>
                    </>
                ) : (
                    <div className="py-12 text-center text-sm text-[var(--docs-muted)]">
                        请在左侧选择一个接口查看详情与在线调试。
                    </div>
                )}
            </section>
        </div>
    );
}
