import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Input, Popconfirm, Select, Tag } from "antd";
import copy from "copy-to-clipboard";
import { BookOpen, Check, Copy, ExternalLink, KeyRound, Plus, ShieldAlert, Terminal, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";

import { buildQuickStartWorkflowSnippet } from "@/lib/api-docs";
import {
    createUserAPIKey,
    deleteUserAPIKey,
    listUserAPIKeys,
    userAPIKeysQueryKey,
    type CreatedUserAPIKeyResponse,
    type UserAPIKeyItem,
} from "@/services/api/api-keys";

const EXPIRE_OPTIONS = [
    { value: 0, label: "永不过期" },
    { value: 30, label: "30 天后过期" },
    { value: 90, label: "90 天后过期" },
    { value: 180, label: "180 天后过期" },
    { value: 365, label: "365 天后过期" },
];

function formatDateTime(value?: string | null): string {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toLocaleString("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function isKeyExpired(item: UserAPIKeyItem): boolean {
    if (!item.expiresAt) return false;
    const ts = Date.parse(item.expiresAt);
    return Number.isFinite(ts) && ts < Date.now();
}

export function ApiKeysPane() {
    const { message } = App.useApp();
    const queryClient = useQueryClient();
    const [keyName, setKeyName] = useState("");
    const [expiresInDays, setExpiresInDays] = useState<number>(0);
    const [newlyCreated, setNewlyCreated] = useState<CreatedUserAPIKeyResponse | null>(null);
    const [copiedTarget, setCopiedTarget] = useState<string | null>(null);

    const origin = useMemo(() => (typeof window !== "undefined" ? window.location.origin : "https://your-domain.com"), []);

    const keysQuery = useQuery({
        queryKey: userAPIKeysQueryKey,
        queryFn: ({ signal }) => listUserAPIKeys(signal),
    });

    const createMutation = useMutation({
        mutationFn: createUserAPIKey,
        onSuccess: (created) => {
            setNewlyCreated(created);
            setKeyName("");
            setExpiresInDays(0);
            void queryClient.invalidateQueries({ queryKey: userAPIKeysQueryKey });
            message.success("API Key 已生成，请立即妥善保存明文密钥");
        },
        onError: (error) => {
            message.error(error instanceof Error ? error.message : "创建 API Key 失败");
        },
    });

    const deleteMutation = useMutation({
        mutationFn: deleteUserAPIKey,
        onSuccess: (_, deletedId) => {
            if (newlyCreated?.key.id === deletedId) {
                setNewlyCreated(null);
            }
            void queryClient.invalidateQueries({ queryKey: userAPIKeysQueryKey });
            message.success("API Key 已吊销并删除");
        },
        onError: (error) => {
            message.error(error instanceof Error ? error.message : "删除 API Key 失败");
        },
    });

    const handleCopy = async (text: string, target: string, label: string) => {
        if (await copy(text)) {
            setCopiedTarget(target);
            message.success(`${label}已复制`);
            window.setTimeout(() => {
                setCopiedTarget((current) => (current === target ? null : current));
            }, 1800);
        }
    };

    const handleCreate = () => {
        const trimmed = keyName.trim();
        if (!trimmed) {
            message.warning("请先填写 API Key 名称");
            return;
        }
        createMutation.mutate({ name: trimmed, expiresInDays });
    };

    const keys = keysQuery.data?.keys ?? [];
    const limit = keysQuery.data?.limit ?? 10;
    const prefix = keysQuery.data?.prefix ?? "yck_";
    const quickStartCode = useMemo(
        () => buildQuickStartWorkflowSnippet(origin, newlyCreated?.secret || `${prefix}YOUR_API_KEY`, "bearer"),
        [newlyCreated?.secret, origin, prefix],
    );

    return (
        <div className="space-y-6">
            <div className="settings-pane-header flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <h2>API Key 与开放接口</h2>
                    <p>生成个人 API Key（前缀 {prefix}），供外部脚本、自动化流水线或第三方客户端调用本站工作台、模型目录、素材上传与生成任务接口。</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Link to="/api-docs">
                        <Button type="primary" icon={<BookOpen className="size-4" />}>
                            打开在线 API 文档
                        </Button>
                    </Link>
                    <a href="/api/openapi.yaml" target="_blank" rel="noreferrer">
                        <Button icon={<ExternalLink className="size-4" />}>openapi.yaml</Button>
                    </a>
                </div>
            </div>

            <div className="settings-section rounded-xl border border-border/70 bg-card/50 p-4 md:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 className="text-base font-semibold">新建 API Key</h3>
                        <p className="text-xs text-muted-foreground">
                            当前已创建 {keys.length} / {limit} 个。每个 Key 仅在生成时展示一次完整明文，服务端只存 SHA-256 哈希。
                        </p>
                    </div>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                    <Input
                        value={keyName}
                        onChange={(e) => setKeyName(e.target.value)}
                        onPressEnter={handleCreate}
                        maxLength={40}
                        placeholder="输入用途名称，例如：批量生图脚本 / CI 流水线"
                        className="flex-1"
                    />
                    <Select
                        value={expiresInDays}
                        onChange={(val) => setExpiresInDays(val)}
                        options={EXPIRE_OPTIONS}
                        className="w-full sm:w-44"
                    />
                    <Button
                        type="primary"
                        icon={<Plus className="size-4" />}
                        loading={createMutation.isPending}
                        disabled={keys.length >= limit}
                        onClick={handleCreate}
                    >
                        生成 API Key
                    </Button>
                </div>

                {newlyCreated ? (
                    <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-300">
                                <ShieldAlert className="size-4 shrink-0" />
                                <span>新密钥「{newlyCreated.key.name}」仅此一次显示，刷新或离开页面后将无法再次查看</span>
                            </div>
                            <Button size="small" onClick={() => setNewlyCreated(null)}>
                                我已保存
                            </Button>
                        </div>
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                            <code className="flex-1 break-all rounded-lg border border-border/80 bg-background/90 px-3 py-2 font-mono text-xs select-all">
                                {newlyCreated.secret}
                            </code>
                            <Button
                                type="primary"
                                icon={copiedTarget === "secret" ? <Check className="size-4" /> : <Copy className="size-4" />}
                                onClick={() => handleCopy(newlyCreated.secret, "secret", "API Key")}
                            >
                                {copiedTarget === "secret" ? "已复制" : "复制密钥"}
                            </Button>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span>验证命令：</span>
                            <Button
                                size="small"
                                type="link"
                                icon={copiedTarget === "verify" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                                onClick={() =>
                                    handleCopy(
                                        `curl -s "${origin}/api/wallet" -H "Authorization: Bearer ${newlyCreated.secret}"`,
                                        "verify",
                                        "验证命令",
                                    )
                                }
                            >
                                复制验证 curl
                            </Button>
                        </div>
                        <pre className="mt-1 overflow-x-auto rounded-lg bg-zinc-950 p-3 font-mono text-xs text-zinc-100">
                            {`curl -s "${origin}/api/wallet" -H "Authorization: Bearer ${newlyCreated.secret}"`}
                        </pre>
                    </div>
                ) : null}
            </div>

            <div className="settings-section rounded-xl border border-border/70 bg-card/50 p-4 md:p-5">
                <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-base font-semibold">已有 API Key</h3>
                    <span className="text-xs text-muted-foreground">支持 Authorization: Bearer &lt;key&gt; 或 X-API-Key: &lt;key&gt;</span>
                </div>

                {keysQuery.isLoading ? (
                    <div className="py-8 text-center text-sm text-muted-foreground">正在加载 API Key 列表…</div>
                ) : keysQuery.isError ? (
                    <div className="py-8 text-center text-sm text-red-500">
                        加载失败：{keysQuery.error instanceof Error ? keysQuery.error.message : "未知错误"}
                    </div>
                ) : keys.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border/80 py-10 text-center">
                        <KeyRound className="mb-2 size-7 text-muted-foreground/70" />
                        <p className="text-sm font-medium">还没有创建任何 API Key</p>
                        <p className="mt-1 text-xs text-muted-foreground">在上方填写名称即可生成一个个人 API Key，用于外部程序调用工作台接口。</p>
                    </div>
                ) : (
                    <div className="divide-y divide-border/60 rounded-lg border border-border/70">
                        {keys.map((item) => {
                            const expired = isKeyExpired(item);
                            return (
                                <div key={item.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-medium text-foreground">{item.name}</span>
                                            <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground">
                                                {item.keyPrefix}••••{item.keyLast4}
                                            </code>
                                            {expired ? <Tag color="red">已过期</Tag> : <Tag color="green">有效</Tag>}
                                        </div>
                                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                            <span>创建于：{formatDateTime(item.createdAt)}</span>
                                            <span>最近使用：{item.lastUsedAt ? formatDateTime(item.lastUsedAt) : "尚未使用"}</span>
                                            <span>到期时间：{item.expiresAt ? formatDateTime(item.expiresAt) : "永不过期"}</span>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2">
                                        <Popconfirm
                                            title="吊销并删除此 API Key？"
                                            description="删除后该密钥将立即失效，依赖它的外部脚本将收到 401。"
                                            okText="确认删除"
                                            cancelText="取消"
                                            okButtonProps={{ danger: true }}
                                            onConfirm={() => deleteMutation.mutate(item.id)}
                                        >
                                            <Button danger size="small" icon={<Trash2 className="size-3.5" />} loading={deleteMutation.isPending}>
                                                吊销
                                            </Button>
                                        </Popconfirm>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="settings-section rounded-xl border border-border/70 bg-card/50 p-4 md:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <Terminal className="size-4 text-primary" />
                        <h3 className="text-base font-semibold">快速上手示例</h3>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            size="small"
                            icon={copiedTarget === "quickstart" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                            onClick={() => handleCopy(quickStartCode, "quickstart", "示例代码")}
                        >
                            {copiedTarget === "quickstart" ? "已复制" : "复制全部命令"}
                        </Button>
                        <Link to="/api-docs">
                            <Button size="small" type="link">
                                查看全部接口与在线调试 →
                            </Button>
                        </Link>
                    </div>
                </div>
                <p className="mb-3 text-xs text-muted-foreground">
                    出于安全隔离考虑，API Key 仅允许访问账号积分只读查询、模型目录与报价、工作台与通用生成任务、素材上传与成品下载及画布只读查询接口；无法管理 API Key、修改账号密码或访问后台管理接口。
                </p>
                <pre className="overflow-x-auto rounded-lg bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-100">{quickStartCode}</pre>
            </div>
        </div>
    );
}
