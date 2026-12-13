import { useStyletron } from "baseui";
import { ParagraphSmall } from "baseui/typography";
import type { Limits } from "../lib/types";

/** Questions left today for this visitor and for the whole site. */
function remaining(limits: Limits) {
  return {
    left: Math.max(0, limits.visitor.limit - limits.visitor.used),
    siteLeft: Math.max(0, limits.site.limit - limits.site.used),
  };
}

/** Running low: 3 or fewer questions left for this visitor, or 5 or fewer for the whole site. */
const isLow = ({ left, siteLeft }: { left: number; siteLeft: number }) => left <= 3 || siteLeft <= 5;

/**
 * A short warning for when the meter is out of sight (the side panel is collapsed), or null when
 * there is enough left.
 */
export function usageAlert(limits: Limits | null): string | null {
  if (!limits) return null;
  const r = remaining(limits);
  if (!isLow(r)) return null;
  if (r.left === 0) return "U heeft vandaag geen vragen meer over.";
  if (r.left <= 3) return `Nog ${r.left} ${r.left === 1 ? "vraag" : "vragen"} vandaag.`;
  return `De hele site heeft vandaag nog ${r.siteLeft} vragen.`;
}

/** How many questions are left today, and the rules behind it (chat-api `limits`). */
export function UsageMeter({ limits }: { limits: Limits }) {
  const [css, theme] = useStyletron();
  const { left, siteLeft } = remaining(limits);
  const low = isLow({ left, siteLeft });
  const resets = new Date(limits.resets_at).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
  return (
    <div className={css({ marginTop: theme.sizing.scale300 })}>
      <ParagraphSmall margin="0" color={low ? theme.colors.contentWarning : theme.colors.contentSecondary}>
        {left === 0
          ? `U heeft vandaag geen vragen meer over. Om ${resets} kunt u weer vragen stellen.`
          : `Nog ${left} van ${limits.visitor.limit} vragen vandaag.`}
        {siteLeft <= 10 && left > 0 ? ` De hele site heeft vandaag nog ${siteLeft} vragen.` : ""}
      </ParagraphSmall>
      <details className={css({ ...theme.typography.ParagraphXSmall, color: theme.colors.contentTertiary, marginTop: theme.sizing.scale100 })}>
        <summary className={css({ cursor: "pointer" })}>Hoeveel kan ik vragen?</summary>
        Maximaal {limits.per_minute} vragen per minuut en {limits.visitor.limit} per dag, en {limits.site.limit} per
        dag voor de hele site, zodat de gratis rekenruimte niet opraakt. Iedereen op hetzelfde netwerk (bijvoorbeeld
        op kantoor) deelt deze {limits.visitor.limit} vragen. De tellers beginnen om {resets} opnieuw. Vragen waar
        niets over gevonden wordt, tellen ook mee.
      </details>
    </div>
  );
}
