import type { ComponentProps } from "react";

export { requestCreditCost } from "@/lib/model-pricing";

export function CreditSymbol({ className, ...props }: ComponentProps<"span">) {
    return (
        <span {...props} className={`inline-flex items-center justify-center font-semibold leading-none ${className || ""}`} aria-hidden="true">
            ¥
        </span>
    );
}

export function formatCredits(value: number, maximumFractionDigits = 6) {
    return (value / 1_000_000).toLocaleString("zh-CN", { maximumFractionDigits });
}

export function formatRmbAmount(amount: number, maximumFractionDigits = 6, minimumFractionDigits = 0) {
    return `¥${amount.toLocaleString("zh-CN", { minimumFractionDigits, maximumFractionDigits })}`;
}

export function formatRmb(microcredits: number, maximumFractionDigits = 6, minimumFractionDigits = 0) {
    return formatRmbAmount(microcredits / 1_000_000, maximumFractionDigits, minimumFractionDigits);
}

/** 余额展示：常规保留 2 位小数（如 ¥55,540.52），极小非零余数（如 ¥0.0039）最多展开到 4 位避免误显 ¥0.00。 */
export function formatRmbBalance(microcredits: number, maxFractionDigits = 4) {
    const yuan = microcredits / 1_000_000;
    const minDigits = 2;
    const maxDigits = Math.abs(yuan) > 0 && Math.abs(yuan) < 0.01 ? Math.max(minDigits, maxFractionDigits) : minDigits;
    return `¥${yuan.toLocaleString("zh-CN", { minimumFractionDigits: minDigits, maximumFractionDigits: maxDigits })}`;
}
