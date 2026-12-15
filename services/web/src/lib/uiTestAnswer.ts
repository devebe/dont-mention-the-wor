import type { ChatResult } from "./types";

/**
 * A fixed answer for checking the page (layout, scrolling, the question box) without calling the
 * chat, so it costs no AI allowance. Only in `npm run dev`: askChat checks `import.meta.env.DEV`,
 * so the live build never contains it. Type the word in the question box, in any capitals.
 * The text says it is a test and makes no claim about the law.
 */
export const UI_TEST_WORD = "uitest";
export const UI_TEST_DELAY_MS = 1200; // long enough to see the spinner

const PARAGRAPH =
  "Dit is een vast testantwoord om de opmaak van de site te controleren; het is geen echt antwoord " +
  "en zegt niets over de wet. Een bewering in een echt antwoord krijgt een bron, zoals hier [S1].";

export function uiTestAnswer(question: string): ChatResult {
  return {
    answer: [
      PARAGRAPH,
      "Een lijst ziet er zo uit:\n- een eerste punt met een bron [S2];\n- een tweede punt met twee bronnen [S1][S3];\n- een derde punt zonder bron.",
      ...Array.from({ length: 4 }, (_, i) => `Alinea ${i + 2}. ${PARAGRAPH.replace("[S1]", `[S${(i % 3) + 1}]`)}`),
    ].join("\n\n"),
    grounded: true,
    truncated: false,
    sources: [
      { ref: "S1", node_id: "wor:art:27:lid:1", kind: "Paragraph", citation: "art. 27 lid 1 WOR", url: "https://wetten.overheid.nl/jci1.3:c:BWBR0002747&artikel=27&lid=1", excerpt: "Testbron 1: hier staat in een echt antwoord een stukje van de brontekst." },
      { ref: "S2", node_id: "wor:art:25:lid:1", kind: "Paragraph", citation: "art. 25 lid 1 WOR", url: "https://wetten.overheid.nl/jci1.3:c:BWBR0002747&artikel=25&lid=1", excerpt: "Testbron 2: hier staat in een echt antwoord een stukje van de brontekst." },
      { ref: "S3", node_id: "ecli:ECLI:NL:HR:2023:1514", kind: "Ruling", citation: "ECLI:NL:HR:2023:1514", url: "https://uitspraken.rechtspraak.nl/details?id=ECLI:NL:HR:2023:1514", excerpt: "Testbron 3: een uitspraak, zoals die in een echt antwoord verschijnt." },
    ],
    // Shows everything a model-written answer shows (the AI label included); never leaves dev.
    ai_generated: true,
    model: "ui-test (geen model)",
    search_question: "Hoe ziet een antwoord met bronnen eruit?", // differs from "uitest", so the "Vraag begrepen als" step shows
    title: "UI-test",
    disclaimer:
      "Dit is een testantwoord in de ontwikkelversie van de site. Echte antwoorden zijn gegenereerd door AI " +
      "en niet gecontroleerd door een jurist; controleer ze voordat u erop handelt.",
    status: 200,
    seconds: (UI_TEST_DELAY_MS / 1000).toFixed(1),
  };
}
