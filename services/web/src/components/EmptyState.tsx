import { useStyletron } from "baseui";
import { Button, KIND as BUTTON_KIND, SIZE } from "baseui/button";
import { HeadingXSmall, ParagraphMedium } from "baseui/typography";

export const EXAMPLES = [
  "Wanneer heeft de ondernemingsraad instemmingsrecht?",
  "Hoe vaak moet de ondernemer overleggen met de OR?",
  "Wat hebben rechters beslist over instemmingsrecht bij roosters?",
  "Does the works council have a right to advise on a reorganisation?",
];

/** A new conversation: example questions that ask themselves when clicked. */
export function EmptyState({ onAsk, disabled }: { onAsk: (q: string) => void; disabled: boolean }) {
  const [css, theme] = useStyletron();
  return (
    <>
      <HeadingXSmall as="h2">Stel een vraag over de WOR</HeadingXSmall>
      <ParagraphMedium>
        De antwoorden komen uit de Wet op de ondernemingsraden en uitspraken van rechters, met de bron
        bij elke bewering. Probeer bijvoorbeeld:
      </ParagraphMedium>
      <div className={css({ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: theme.sizing.scale300 })}>
        {EXAMPLES.map((q) => (
          <Button key={q} kind={BUTTON_KIND.secondary} size={SIZE.compact} disabled={disabled} onClick={() => onAsk(q)}
                  overrides={{ BaseButton: { style: { textAlign: "left", maxWidth: "100%", "@media (max-width: 767px)": { minHeight: "44px" } } } }}>{q}</Button>
        ))}
      </div>
    </>
  );
}
