import type { ErrorCode, Lang } from "./types";

/** Fixed texts. The disclaimer is required on every response (docs/contracts/chat-api.md). */
export const TEXTS: Record<Lang, { disclaimer: string; noAnswer: string; truncatedNote: string; errors: Record<ErrorCode, string> }> = {
  nl: {
    disclaimer:
      "Dit antwoord is automatisch gegenereerd uit openbare bronnen (de WOR en gepubliceerde uitspraken). " +
      "Het is niet gecontroleerd door een jurist en is geen juridisch advies. Controleer het, bijvoorbeeld " +
      "aan de hand van de gelinkte bronnen of met een juridisch adviseur, voordat u erop handelt.",
    noAnswer:
      "Ik kan deze vraag niet beantwoorden op basis van de WOR en de verzamelde uitspraken die ik heb gevonden. " +
      "Probeer de vraag anders te formuleren, of noem het artikel of onderwerp waar het om gaat.",
    truncatedNote: "(Dit antwoord is ingekort. Bekijk de bronnen voor de volledige tekst.)",
    errors: {
      invalid_request: "De vraag ontbreekt of is te kort of te lang (maximaal 1000 tekens).",
      not_found: "Onbekend adres.",
      method_not_allowed: "Deze methode wordt hier niet ondersteund.",
      rate_limited: "U stelt veel vragen kort na elkaar. Wacht even en probeer het opnieuw.",
      daily_limit: "U heeft het maximum aantal vragen voor vandaag bereikt. Probeer het morgen opnieuw.",
      capacity_reached: "De chat heeft vandaag zijn maximum aantal vragen bereikt. Probeer het morgen opnieuw.",
      unavailable: "De chat is tijdelijk niet beschikbaar. Probeer het later opnieuw.",
      internal: "Er ging iets mis. Probeer het later opnieuw.",
    },
  },
  en: {
    disclaimer:
      "This answer was generated automatically from public sources (the WOR and published court rulings). " +
      "It has not been reviewed by a legal professional and is not legal advice. Verify it, for example " +
      "against the linked sources or with a legal adviser, before acting on it.",
    noAnswer:
      "I can't answer this question from the WOR and the collected court rulings I found. " +
      "Try rephrasing it, or mention the article or topic it is about.",
    truncatedNote: "(This answer was shortened. See the sources for the full text.)",
    errors: {
      invalid_request: "The question is missing, too short or too long (at most 1000 characters).",
      not_found: "Unknown path.",
      method_not_allowed: "This method is not supported here.",
      rate_limited: "You are asking many questions in a short time. Please wait a moment and try again.",
      daily_limit: "You have reached today's maximum number of questions. Please try again tomorrow.",
      capacity_reached: "The chat has reached its maximum number of questions for today. Please try again tomorrow.",
      unavailable: "The chat is temporarily unavailable. Please try again later.",
      internal: "Something went wrong. Please try again later.",
    },
  },
};

const ENGLISH = new Set([
  "the", "what", "when", "who", "which", "does", "do", "is", "are", "can", "must", "should", "how",
  "council", "works", "employer", "right", "rights", "consent", "advice", "of", "to", "and", "my", "our",
]);
const DUTCH = new Set([
  "de", "het", "een", "wat", "wanneer", "wie", "welke", "moet", "mag", "kan", "hoe", "is", "zijn",
  "ondernemingsraad", "ondernemer", "or", "instemming", "advies", "van", "en", "voor", "bij", "onze", "mijn",
]);

/** Cheap guess at the question's language, for the fixed texts. Ties go to Dutch. A short
 * follow-up ("lid 2?") without any known word takes the language of the previous question. */
export function detectLang(text: string, previous?: string): Lang {
  const { en, nl } = score(text);
  if (en === 0 && nl === 0 && previous) return detectLang(previous);
  return en > nl ? "en" : "nl";
}

function score(text: string): { en: number; nl: number } {
  let en = 0;
  let nl = 0;
  for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (ENGLISH.has(word)) en++;
    if (DUTCH.has(word)) nl++;
  }
  return { en, nl };
}
