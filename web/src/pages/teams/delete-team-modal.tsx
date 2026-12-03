import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Input } from "antd";
import { AppModal } from "@/components/ui/product/app-modal";
import { formatCredits } from "@/constant/credits";
import { teamKeys } from "@/lib/team-query-keys";
import { deleteTeam, type TeamSummary } from "@/services/api/teams";
import { useUserStore } from "@/stores/use-user-store";

type DeleteTeamModalProps = {
    team: TeamSummary | null;
    childGroupCount?: number;
    onClose: () => void;
    onDeleted?: (team: TeamSummary) => void;
};

export function DeleteTeamModal({ team, childGroupCount = 0, onClose, onDeleted }: DeleteTeamModalProps) {
    const userId = useUserStore((state) => state.user?.id) || "";
    const queryClient = useQueryClient();
    const { message } = App.useApp();
    const [typed, setTyped] = useState("");
    useEffect(() => {
        setTyped("");
    }, [team?.id]);

    const remove = useMutation({
        mutationFn: (target: TeamSummary) => deleteTeam(target.id),
        onSuccess: async (result, target) => {
            await queryClient.cancelQueries({ queryKey: teamKeys.space(userId, target.id) });
            queryClient.removeQueries({ queryKey: teamKeys.space(userId, target.id) });
            await queryClient.invalidateQueries({ queryKey: teamKeys.all(userId) });
            window.dispatchEvent(new CustomEvent("wallet:updated"));
            const kindLabel = target.parentId ? "小组" : "空间";
            if (result.returnedMicrocredits > 0) {
                message.success(`已删除${kindLabel}「${target.name}」，剩余 ¥${formatCredits(result.returnedMicrocredits)} 已退回${target.parentId ? "所属公司公共池" : "个人钱包"}`);
            } else {
                message.success(`已删除${kindLabel}「${target.name}」`);
            }
            onClose();
            onDeleted?.(target);
        },
        onError: (error) => message.error(error.message),
    });

    const isGroup = Boolean(team?.parentId);
    const hasGroups = !isGroup && childGroupCount > 0;
    const confirmed = Boolean(team) && !hasGroups && typed.trim() === team?.name;

    return (
        <AppModal
            centered
            title={team ? `删除${isGroup ? "小组" : "空间"}「${team.name}」` : "删除空间"}
            open={Boolean(team)}
            onCancel={() => {
                if (!remove.isPending) onClose();
            }}
            onOk={() => {
                if (team && confirmed) remove.mutate(team);
            }}
            confirmLoading={remove.isPending}
            okText="确认删除"
            okButtonProps={{ danger: true, disabled: !confirmed }}
        >
            <div className="space-y-4">
                {hasGroups ? (
                    <Alert type="warning" showIcon title="请先删除全部下级小组" description={`该公司下还有 ${childGroupCount} 个小组，需先将所有小组删除后才能删除公司空间。`} />
                ) : (
                    <>
                        <p className="text-sm leading-6 text-foreground/80">
                            {isGroup
                                ? `删除后小组将立即不可访问，成员资格和待处理邀请都会终止，小组内剩余可用余额将自动退回「${team?.parentName || "所属公司"}」的公共池。此操作无法撤销。`
                                : "删除后该空间将立即不可访问，所有成员资格和待处理邀请都会终止，空间内剩余可用余额（含公共池和成员额度）将自动退回你的个人钱包。若有冻结中费用或进行中任务，需等待完成后再删除。此操作无法撤销。"}
                        </p>
                        <label className="block space-y-2">
                            <span className="text-sm">
                                请输入空间名称 <strong>{team?.name}</strong> 以确认删除
                            </span>
                            <Input
                                value={typed}
                                onChange={(event) => setTyped(event.target.value)}
                                disabled={remove.isPending}
                                placeholder={team?.name}
                                aria-label="确认空间名称"
                                onPressEnter={() => {
                                    if (team && confirmed && !remove.isPending) remove.mutate(team);
                                }}
                            />
                        </label>
                    </>
                )}
            </div>
        </AppModal>
    );
}
