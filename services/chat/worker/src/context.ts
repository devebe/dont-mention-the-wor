import type { ContextEntry, GraphLink, GraphNode, Hit } from "./types";

/** Turns retrieved hits and their neighbours into the numbered context the model answers from. */

const WOR_BWB = "BWBR0002747";
const MAX_ENTRIES = 20;
const HIT_CHARS = 3000; // a passage of a ruling is at most about 3,000 characters
const NEIGHBOUR_CHARS = 700;
const MAX_CONTEXT_CHARS = 20000;

/** What kind of source an entry is, in words the model must respect (relationship-model §7). */
const KIND: Record<string, string> = {
  Law: "law",
  Chapter: "law text (chapter)",
  Article: "law text",
  Paragraph: "law text",
  Item: "law text",
  Term: "definition in the law (art. 1 WOR)",
  Ruling: "court ruling (summary written by the court)",
  RulingPassage: "court ruling (passage from the full text)",
  Conclusie: "Advocate-General's opinion: background only, not a legal direction",
  Topic: "topic: our own grouping, not a legal source",
  LegalQuestion: "legal question: our own analysis, not reviewed by a lawyer",
  Holding: "holding: our own analysis of a ruling, not reviewed by a lawyer",
  Opinion: "Advocate-General's view: background only, not a legal direction",
};

const INTERPRETATION_LAYERS = new Set(["interpretation"]);

/** The section of a ruling a passage comes from, so the model can tell the court's reasoning from
 * what a party argued. */
const SECTION_WORDS: Record<string, string> = {
  facts: "facts established by the court",
  proceedings: "course of the proceedings",
  positions: "what the parties argued (not the court's view)",
  reasoning: "the court's reasoning",
  decision: "the court's decision",
};

export function citationFor(node: GraphNode): string {
  const id = node.id;
  if (id.startsWith("wor:art:")) {
    const parts = id.slice("wor:art:".length).split(":");
    const out = [`art. ${parts[0]}`];
    for (let i = 1; i < parts.length; i++) {
      const p = parts[i];
      if ((p === "lid" || p === "onder") && i + 1 < parts.length) out.push(`${p} ${parts[++i]}`);
      else out.push(`${p}°`); // nested sub-item: art. 1 lid 1 onder a 1°
    }
    return `${out.join(" ")} WOR`;
  }
  if (id.startsWith("wor:h:")) return `hoofdstuk ${id.slice("wor:h:".length)} WOR`;
  if (id === "wor") return "WOR";
  if (id.startsWith("term:")) return `art. 1 WOR, begrip "${String(node.term ?? id.slice(5))}"`;
  if (id.startsWith("ecli:")) {
    const ecli = id.slice("ecli:".length).split(":p:")[0];
    const numbers = Array.isArray(node.numbers) ? (node.numbers as string[]) : [];
    if (node.label === "RulingPassage" && numbers.length) {
      const span = numbers.length === 1 ? numbers[0] : `${numbers[0]}–${numbers[numbers.length - 1]}`;
      return `${ecli}, r.o. ${span}`;
    }
    return ecli;
  }
  return `${node.label} ${id}`;
}

export function urlFor(node: GraphNode): string | null {
  const id = node.id;
  const article = id.match(/^wor:art:([^:]+)(?::lid:([^:]+))?/);
  if (article) {
    const lid = article[2] ? `&lid=${encodeURIComponent(article[2])}` : "";
    return `https://wetten.overheid.nl/jci1.3:c:${WOR_BWB}&artikel=${encodeURIComponent(article[1])}${lid}`;
  }
  if (id.startsWith("wor:h:")) {
    return `https://wetten.overheid.nl/jci1.3:c:${WOR_BWB}&hoofdstuk=${encodeURIComponent(id.slice(6))}`;
  }
  if (id.startsWith("term:")) return `https://wetten.overheid.nl/jci1.3:c:${WOR_BWB}&artikel=1`;
  if (typeof node.url === "string" && node.url.startsWith("https://")) return node.url;
  if (id.startsWith("ecli:")) {
    const ecli = id.slice("ecli:".length).split(":p:")[0];
    return `https://uitspraken.rechtspraak.nl/details?id=${encodeURIComponent(ecli)}`;
  }
  return null;
}

export function textOf(node: GraphNode): string {
  const s = (key: string) => (typeof node[key] === "string" ? (node[key] as string).trim() : "");
  if (node.repealed === true) return "(vervallen: this provision has been repealed)";
  switch (node.label) {
    case "Term":
      return `"${s("term")}": ${s("definition")}`;
    case "Chapter":
      return s("title");
    case "Ruling":
    case "Conclusie": {
      const header = [s("court"), s("decision_date")].filter(Boolean).join(", ");
      return [header, s("summary")].filter(Boolean).join(". ");
    }
    case "RulingPassage": {
      const section = SECTION_WORDS[s("section")] || s("section_title");
      const header = [s("court"), s("decision_date"), section].filter(Boolean).join(", ");
      return [header, s("text")].filter(Boolean).join(". ");
    }
    case "LegalQuestion": {
      const status = s("status");
      const reviewed = node.status_reviewed === true;
      const standing = status ? ` Legal standing: ${reviewed ? "" : "proposed, not reviewed: "}${status}.` : "";
      return `${s("text")}${standing}`;
    }
    default:
      return s("text") || s("summary") || s("title");
  }
}

export function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${space > max * 0.7 ? cut.slice(0, space) : cut}…`;
}

/** How a neighbour relates to a hit, with the caveats the chat must convey. */
function relationNote(link: GraphLink, neighbourRef: string, hitRef: string): string {
  const [from, to] = link.outgoing ? [hitRef, neighbourRef] : [neighbourRef, hitRef];
  const caveats: string[] = [];
  if (link.layer && INTERPRETATION_LAYERS.has(link.layer) && link.review !== "accepted") {
    caveats.push("our analysis, not reviewed");
  }
  if (link.review === "accepted") caveats.push("reviewed");
  if (link.evidence_kind === "inferred") caveats.push("inferred, not stated by the court");
  if (link.extraction_confidence === "low") caveats.push("low extraction confidence");
  return `[${from}] ${link.type} [${to}]${caveats.length ? ` (${caveats.join("; ")})` : ""}`;
}

export function buildContext(hits: Hit[]): { entries: ContextEntry[]; prompt: string } {
  const entries: ContextEntry[] = [];
  const byId = new Map<string, ContextEntry>();
  const relations: string[] = [];
  let chars = 0;

  const add = (node: GraphNode, maxChars: number): ContextEntry | undefined => {
    const existing = byId.get(node.id);
    if (existing) return existing;
    const text = clip(textOf(node), maxChars);
    if (!text || entries.length >= MAX_ENTRIES || chars + text.length > MAX_CONTEXT_CHARS) return undefined;
    const entry: ContextEntry = {
      ref: `S${entries.length + 1}`,
      node,
      citation: citationFor(node),
      url: urlFor(node),
      text,
      excerpt: clip(textOf(node), 300),
    };
    chars += text.length;
    entries.push(entry);
    byId.set(node.id, entry);
    return entry;
  };

  // All hits first (best match first), so neighbours never crowd out a direct match.
  const hitEntries = hits.map((hit) => add(hit.node, HIT_CHARS));
  hits.forEach((hit, i) => {
    const hitEntry = hitEntries[i];
    if (!hitEntry) return;
    for (const link of hit.links) {
      const neighbour = add(link.node, NEIGHBOUR_CHARS);
      if (neighbour) relations.push(relationNote(link, neighbour.ref, hitEntry.ref));
    }
  });

  const blocks = entries.map((e) => `[${e.ref}] ${e.citation} (${KIND[e.node.label] ?? e.node.label})\n${e.text}`);
  const prompt =
    `SOURCES\n\n${blocks.join("\n\n")}` +
    (relations.length ? `\n\nRELATIONS BETWEEN SOURCES\n${[...new Set(relations)].join("\n")}` : "");
  return { entries, prompt };
}
