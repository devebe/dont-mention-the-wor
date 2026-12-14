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
