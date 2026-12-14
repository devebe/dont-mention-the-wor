import { useEffect, useState } from "react";
import { useStyletron } from "baseui";
import { Banner, KIND as BANNER_KIND, HIERARCHY } from "baseui/banner";
import { Button, KIND as BUTTON_KIND, SIZE } from "baseui/button";
import type { ChatResult } from "../lib/types";

const TOMORROW = new Set(["daily_limit", "capacity_reached"]);

/** A failed question, by error code: a countdown for the per-minute limit, else a retry button. */
export function ErrorNotice({ result, onRetry }: { result: ChatResult; onRetry?: () => void }) {
  const [css, theme] = useStyletron();
  const code = result.error?.code ?? "internal";
  const [left, setLeft] = useState(code === "rate_limited" ? Number(result.retryAfter) || 60 : 0);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return (
    <Banner kind={BANNER_KIND.negative} hierarchy={HIERARCHY.low}>
      {result.error?.message}
      {left > 0 && ` Nog ${left} s.`}
      {!TOMORROW.has(code) && onRetry && (
        <div className={css({ marginTop: theme.sizing.scale300 })}>
          <Button size={SIZE.mini} kind={BUTTON_KIND.secondary} disabled={left > 0} onClick={onRetry}
                  overrides={{ BaseButton: { style: { "@media (max-width: 767px)": { minHeight: "44px" } } } }}>Opnieuw proberen</Button>
        </div>
      )}
    </Banner>
  );
}
