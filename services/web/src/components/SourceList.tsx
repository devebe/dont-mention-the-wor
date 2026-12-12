import { useStyletron } from "baseui";
import { StyledLink } from "baseui/link";
import { Tag, KIND as TAG_KIND } from "baseui/tag";
import { HeadingXSmall, ParagraphSmall } from "baseui/typography";
import { KIND_LABEL } from "../lib/answerText";
import type { Source } from "../lib/types";
import { sourceAnchor } from "./AnswerText";
import { Citation } from "./Citation";

/** The cited sources, numbered as in the answer, each linking to the official text. */
export function SourceList({ sources, turnId }: { sources: Source[]; turnId: string }) {
  const [css, theme] = useStyletron();
  if (!sources.length) return null;
  return (
    <>
      <HeadingXSmall as="h4" marginBottom="scale300">Bronnen</HeadingXSmall>
      <ol className={css({ paddingLeft: theme.sizing.scale700, marginTop: 0 })}>
        {sources.map((s) => (
          <li key={s.ref} id={sourceAnchor(turnId, s.ref)} tabIndex={-1}
              className={css({ marginBottom: theme.sizing.scale400, outline: "none", ":focus": { backgroundColor: theme.colors.backgroundSecondary } })}>
            <Citation>
              {s.url ? <StyledLink href={s.url} target="_blank" rel="noopener">{s.citation}</StyledLink> : s.citation}
            </Citation>
            <Tag closeable={false} kind={TAG_KIND.gray} overrides={{ Root: { style: { marginTop: 0, marginBottom: 0 } } }}>
              {KIND_LABEL[s.kind] ?? s.kind}
            </Tag>
            <ParagraphSmall margin="0" color={theme.colors.contentTertiary}>{s.excerpt}</ParagraphSmall>
          </li>
        ))}
      </ol>
    </>
  );
}
