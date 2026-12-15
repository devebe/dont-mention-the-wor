/** A piece of an answer: plain text, or a citation marker such as [S2] (as ref "S2"). */
export type Part = { text: string } | { ref: string };

/** Split an answer into text and [S1] markers. Text stays text: the API's answer is never HTML. */
export function splitRefs(answer: string): Part[] {
  return answer
    .split(/(\[S\d+\])/)
    .filter((p) => p !== "")
    .map((p) => {
      const m = p.match(/^\[(S\d+)\]$/);
      return m ? { ref: m[1] } : { text: p };
    });
}

/**
 * A block of an answer: a paragraph of running text (single line breaks kept), or a list of items.
 * `spaced`: a blank line came before it, so it gets a line of space above (paragraphs).
 */
export type Block = ({ kind: "text"; text: string } | { kind: "list"; items: string[] }) & { spaced: boolean };

/** A line that is a list item: "- ", "* " or "• " at its start (the prompt asks for "- "). */
const ITEM = /^\s*[-*•]\s+(.*)$/;

/**
 * Split an answer into paragraphs and lists: consecutive item lines become one list, without their
 * dashes; blank lines end a paragraph (and are remembered as `spaced` on the next block), other line
 * breaks stay inside it. Each block can then appear on its own.
 */
export function splitBlocks(answer: string): Block[] {
  const blocks: Block[] = [];
  let blank = false; // a blank line since the last block
  let open = false; // the last block can still take lines
  for (const line of answer.split("\n")) {
    if (line.trim() === "") { blank = blocks.length > 0; open = false; continue; }
    const item = line.match(ITEM);
    const last = blocks.at(-1);
    if (item) {
      if (open && last?.kind === "list") last.items.push(item[1]);
      else blocks.push({ kind: "list", items: [item[1]], spaced: blank });
    } else if (open && last?.kind === "text") {
      last.text += "\n" + line;
    } else {
      blocks.push({ kind: "text", text: line, spaced: blank });
    }
    blank = false;
    open = true;
  }
  return blocks;
}

/** Dutch label for a source's kind, so law and rulings look different. */
export const KIND_LABEL: Record<string, string> = {
  Article: "wetsartikel",
  Paragraph: "wetsartikel (lid)",
  Item: "wetsartikel (onderdeel)",
  Term: "begrip",
  Chapter: "hoofdstuk",
  Ruling: "uitspraak",
  RulingPassage: "uitspraak (fragment)",
  Conclusie: "conclusie A-G",
};
