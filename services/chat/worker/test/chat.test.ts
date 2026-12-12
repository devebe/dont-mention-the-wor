import Ajv2020 from "ajv/dist/2020";
import { afterEach, describe, expect, it } from "vitest";
import schema from "../../../../docs/contracts/schemas/chat-api.schema.json";
import { checkAnswer } from "../src/answer";
import { buildContext, citationFor, urlFor } from "../src/context";
import { cleanRewrite, rewriteMessage } from "../src/followup";
import { detectLang, TEXTS } from "../src/lang";
import { secondsUntilNextUtcDay, UsageCounter, visitorId } from "../src/limits";
import { NO_ANSWER } from "../src/prompt";
import worker from "../src/index";
import { ask, fakeEnv, NODES } from "./fakes";

// Contract test: every response must match docs/contracts/schemas/chat-api.schema.json.
const ajv = new Ajv2020({ allErrors: true });
ajv.addSchema(schema);
const validAnswer = ajv.getSchema("chat-api/0.2#/$defs/answer")!;
const validError = ajv.getSchema("chat-api/0.2#/$defs/error")!;
const validRequest = ajv.getSchema("chat-api/0.2#/$defs/request")!;
// checkAnswer builds the answer; the endpoint adds search_question.
const asResponse = (answer: object) => ({ ...answer, search_question: "Wat is art. 27?" });

let restore = () => {};
afterEach(() => restore());

async function run(options: Parameters<typeof fakeEnv>[0], body: unknown = { question: "Heeft de OR instemmingsrecht bij roosters?" }) {
  const fake = fakeEnv(options);
  restore = fake.restore;
  const response = await worker.fetch(ask(body), fake.env);
  return { response, data: (await response.json()) as any, calls: fake.calls };
}

describe("citations", () => {
  it.each([
    ["wor:art:27", "art. 27 WOR"],
    ["wor:art:27:lid:1", "art. 27 lid 1 WOR"],
    ["wor:art:27:lid:1:onder:b", "art. 27 lid 1 onder b WOR"],
    ["wor:art:1:lid:1:onder:a:1", "art. 1 lid 1 onder a 1° WOR"],
    ["wor:art:2a", "art. 2a WOR"],
    ["wor:h:IVA", "hoofdstuk IVA WOR"],
    ["ecli:ECLI:NL:HR:2023:1514", "ECLI:NL:HR:2023:1514"],
  ])("%s → %s", (id, citation) => {
    expect(citationFor({ id, label: "X" })).toBe(citation);
  });

  it("links law to wetten.overheid.nl and rulings to rechtspraak.nl", () => {
    expect(urlFor(NODES["wor:art:27:lid:1:onder:b"])).toBe("https://wetten.overheid.nl/jci1.3:c:BWBR0002747&artikel=27&lid=1");
    expect(urlFor({ id: "ecli:ECLI:NL:HR:2023:1514", label: "Ruling" })).toBe("https://uitspraken.rechtspraak.nl/details?id=ECLI%3ANL%3AHR%3A2023%3A1514");
  });
});

describe("context", () => {
  it("puts hits first, numbers sources once, and records relations", () => {
    const { entries, prompt } = buildContext([
      {
        node: NODES["wor:art:27:lid:1:onder:b"],
        score: 0.7,
        links: [{ type: "CONTAINS", outgoing: false, layer: "source", node: NODES["wor:art:27:lid:1"] }],
      },
      { node: NODES["wor:art:27:lid:1"], score: 0.6, links: [] },
    ]);
    expect(entries.map((e) => e.node.id)).toEqual(["wor:art:27:lid:1:onder:b", "wor:art:27:lid:1"]);
    expect(prompt).toContain("[S1] art. 27 lid 1 onder b WOR (law text)");
    expect(prompt).toContain("[S2] CONTAINS [S1]");
  });

  it("marks unreviewed interpretation and proposed legal standing", () => {
    const { prompt } = buildContext([
      {
        node: { id: "lq:1", label: "LegalQuestion", text: "Is een maandrooster instemmingsplichtig?", status: "unclear", status_reviewed: false },
        score: 0.8,
        links: [{ type: "ANSWERS", outgoing: false, layer: "interpretation", review: "unreviewed", evidence_kind: "inferred", node: { id: "h:1", label: "Holding", text: "Nee" } }],
      },
    ]);
    expect(prompt).toContain("Legal standing: proposed, not reviewed: unclear.");
    expect(prompt).toContain("(our analysis, not reviewed; inferred, not stated by the court)");
    expect(prompt).toContain("holding: our own analysis of a ruling, not reviewed by a lawyer");
  });
});

describe("checkAnswer", () => {
  const { entries } = buildContext([
    { node: NODES["wor:art:27"], score: 0.7, links: [] },
    { node: NODES["wor:art:27:lid:1:onder:b"], score: 0.6, links: [] },
  ]);
  const env = { CHAT_MODEL: "m" };

  it("renumbers in order of use and lists only cited sources", () => {
    const result = checkAnswer("Werktijden [S2, S1]. Ook [S2].", entries, env, "nl");
    expect(result.answer).toBe("Werktijden [S1][S2]. Ook [S1].");
    expect(result.sources.map((s) => [s.ref, s.node_id])).toEqual([
      ["S1", "wor:art:27:lid:1:onder:b"],
      ["S2", "wor:art:27"],
    ]);
    expect(validAnswer(asResponse(result))).toBe(true);
  });

  it("drops invented references", () => {
    const result = checkAnswer("A [S9]. B [S1].", entries, env, "en");
    expect(result.answer).toBe("A. B [S1].");
    expect(result.sources).toHaveLength(1);
  });

  it("keeps a cited partial answer and drops the model's NO_ANSWER line", () => {
    const raw = `Instemming is nodig [S1].\n\n${NO_ANSWER} about the procedure when the OR refuses.`;
    const result = checkAnswer(raw, entries, env, "nl");
    expect(result).toMatchObject({ grounded: true, answer: "Instemming is nodig [S1]." });
    expect(result.answer).not.toContain(NO_ANSWER);
  });

  it.each([NO_ANSWER, `${NO_ANSWER}.`, `${NO_ANSWER}\nDe bronnen gaan hier niet over [S1].`, "", "An answer without any citation.", "Only invented [S7]."])("is not grounded for %j", (raw) => {
    const result = checkAnswer(raw, entries, env, "en");
    expect(result).toMatchObject({ grounded: false, sources: [], answer: TEXTS.en.noAnswer });
    expect(validAnswer(asResponse(result))).toBe(true);
  });
});

describe("POST /api/chat", () => {
  it("answers with cited sources and the disclaimer", async () => {
    const { response, data, calls } = await run({ modelAnswer: "Ja, voor werktijden [S1]; zie ook de rechtbank [S3]." });
    expect(response.status).toBe(200);
    expect(validAnswer(data)).toBe(true);
    expect(data.grounded).toBe(true);
    expect(data.disclaimer).toBe(TEXTS.nl.disclaimer);
    expect(data.sources.map((s: any) => s.citation)).toEqual(["art. 27 lid 1 onder b WOR", "ECLI:NL:RBMNE:2024:1726"]);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://example.org");

    expect(calls.chat[0].temperature).toBeLessThanOrEqual(0.2);
    expect(calls.chat[0].messages[1].content).toContain("[S3] ECLI:NL:RBMNE:2024:1726 (court ruling");
    expect(calls.cypher[0].parameters.ids).toEqual(["wor:art:27:lid:1:onder:b"]);
    expect(data.search_question).toBe("Heeft de OR instemmingsrecht bij roosters?");
    expect(calls.rewrite).toHaveLength(0); // no history: no extra model call
  });

  it("does not call the chat model when nothing relevant is found", async () => {
    const { data, calls } = await run({ matches: [{ id: "wor:art:27", score: 0.2 }] });
    expect(data.grounded).toBe(false);
    expect(calls.chat).toHaveLength(0);
    expect(validAnswer(data)).toBe(true);
  });

  it("answers fixed texts in English for English questions", async () => {
    const { data } = await run({ modelAnswer: NO_ANSWER }, { question: "What does the works council need to consent to?" });
    expect(data).toMatchObject({ grounded: false, lang: "en", disclaimer: TEXTS.en.disclaimer });
  });

  it.each([
    [{ question: "hi" }],
    [{ question: "x".repeat(1001) }],
    [{ question: "Wat is art. 27?", lang: "de" }],
    [{ question: "Wat is art. 27?", extra: 1 }],
    [{ question: "Wat is art. 27?", history: "art. 26" }],
    [{ question: "Wat is art. 27?", history: [{ question: "Wat is art. 26?" }] }],
    [{ question: "Wat is art. 27?", history: [{ question: "Wat is art. 26?", answer: "x", sources: [] }] }],
    [{ question: "Wat is art. 27?", history: [{ question: "a", answer: "x" }] }],
    [{ question: "Wat is art. 27?", history: [{ question: "Wat is art. 26?", answer: "x".repeat(6001) }] }],
    [{ question: "Wat is art. 27?", history: Array(4).fill({ question: "Wat is art. 26?", answer: "x" }) }],
    ["not json"],
  ])("rejects %j", async (body) => {
    if (typeof body === "object") expect(validRequest(body)).toBe(false); // the schema agrees
    const { response, data } = await run({}, body);
    expect(response.status).toBe(400);
    expect(validError(data)).toBe(true);
    expect(data.error.code).toBe("invalid_request");
  });

  it.each([
    [{ burstOk: false }, 429, "rate_limited"],
    [{ dailyOk: [false, true] }, 429, "daily_limit"],
    [{ dailyOk: [true, false] }, 503, "capacity_reached"],
    [{ neo4jErrors: [{ code: "Neo.ClientError.Security.Unauthorized", message: "x" }] }, 503, "unavailable"],
    [{ aiError: "4006: you have used up your daily free allocation of 10,000 neurons" }, 503, "capacity_reached"],
    [{ aiError: "network connection lost" }, 503, "unavailable"],
  ])("maps %j to %i %s with Retry-After", async (options, status, code) => {
    const { response, data } = await run(options);
    expect(response.status).toBe(status);
    expect(data.error.code).toBe(code);
    expect(validError(data)).toBe(true);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("reports a used-up model allocation as capacity_reached", async () => {
    const fake = fakeEnv({ modelAnswer: "x" });
    restore = fake.restore;
    (fake.env.AI as any).run = async (model: string) => {
      if (model.includes("bge-m3")) return { data: [[0.1]] };
      throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");
    };
    const response = await worker.fetch(ask({ question: "Heeft de OR instemmingsrecht?" }), fake.env);
    expect(response.status).toBe(503);
    expect(((await response.json()) as any).error.code).toBe("capacity_reached");
  });

  it("only serves /api/chat, only by POST", async () => {
    const fake = fakeEnv();
    restore = fake.restore;
    const get = await worker.fetch(new Request("https://chat.example/api/chat"), fake.env);
    expect(get.status).toBe(405);
    const other = await worker.fetch(new Request("https://chat.example/"), fake.env);
    expect(other.status).toBe(404);
  });
});

describe("follow-up questions", () => {
  const history = [
    { question: "Heeft de OR instemmingsrecht bij roosters?", answer: "Ja, een arbeids- en rusttijdenregeling valt eronder [S1]." },
  ];

  it("rewrites the follow-up, then searches and answers only the rewritten question", async () => {
    const { response, data, calls } = await run({}, { question: "En als de OR weigert?", history });
    expect(response.status).toBe(200);
    expect(validAnswer(data)).toBe(true);
    expect(data.search_question).toBe("Heeft de OR instemmingsrecht bij roosters als de OR weigert?");

    expect(calls.rewrite).toHaveLength(1);
    expect(calls.rewrite[0].temperature).toBe(0);
    expect(calls.rewrite[0].messages[1].content).toContain("Q1: Heeft de OR instemmingsrecht bij roosters?");
    expect(calls.embedded).toEqual(["Heeft de OR instemmingsrecht bij roosters als de OR weigert?"]);

    // The earlier answer is never shown to the model that writes the answer.
    const answerPrompt = calls.chat[0].messages.map((m) => m.content).join("\n");
    expect(answerPrompt).not.toContain("arbeids- en rusttijdenregeling valt eronder");
    expect(answerPrompt).toContain("Heeft de OR instemmingsrecht bij roosters als de OR weigert?");
  });

  it("accepts a valid request per the schema", () => {
    expect(validRequest({ question: "En als de OR weigert?", history })).toBe(true);
  });

  it("does not let earlier citation markers leak into the rewrite", () => {
    expect(rewriteMessage("En dan?", history)).not.toContain("[S1]");
  });

  it.each([
    ["Vraag: Wat als de OR weigert?", "Wat als de OR weigert?"],
    ['"What if the OR refuses?"\nExtra explanation.', "What if the OR refuses?"],
    ["", "Heeft de OR instemmingsrecht bij roosters? En als de OR weigert?"],
    ["x".repeat(1200), "Heeft de OR instemmingsrecht bij roosters? En als de OR weigert?"],
  ])("cleans the rewrite %j", (raw, expected) => {
    expect(cleanRewrite(raw, "En als de OR weigert?", history)).toBe(expected);
  });

  it("a failing rewrite is reported like any model failure", async () => {
    const { response, data } = await run({ aiError: "network connection lost" }, { question: "En als de OR weigert?", history });
    expect(response.status).toBe(503);
    expect(data.error.code).toBe("unavailable");
  });
});

describe("limits", () => {
  it("hashes the visitor's address; never returns it", async () => {
    const id = await visitorId(ask({}), "salt");
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(id).not.toContain("203.0.113.9");
    expect(await visitorId(ask({}), "other salt")).not.toBe(id);
  });

  it("counts per day and refuses once the limit is reached", async () => {
    const store = new Map<string, unknown>();
    const storage = {
      get: async (k: string) => store.get(k),
      put: async (k: string, v: unknown) => void store.set(k, v),
      setAlarm: async () => {},
      deleteAll: async () => store.clear(),
    };
    const counter = new UsageCounter({ storage } as never, {} as never);
    expect(await counter.take("2026-12-11", 2)).toBe(true);
    expect(await counter.take("2026-12-11", 2)).toBe(true);
    expect(await counter.take("2026-12-11", 2)).toBe(false);
    expect(await counter.take("2026-12-12", 2)).toBe(true); // new day
    await counter.alarm();
    expect(store.size).toBe(0);
  });

  it("knows how long until the next UTC day", () => {
    expect(secondsUntilNextUtcDay(new Date("2026-12-11T23:59:00Z"))).toBe(60);
  });
});

describe("language", () => {
  it.each([
    ["Heeft de ondernemingsraad instemmingsrecht bij een reorganisatie?", "nl"],
    ["Does the works council have a right of consent for rosters?", "en"],
    ["art. 27?", "nl"],
  ])("%s → %s", (q, lang) => expect(detectLang(q)).toBe(lang));

  it("takes a short follow-up's language from the previous question", () => {
    expect(detectLang("Lid 2?", "Does the works council have a right of consent?")).toBe("en");
    expect(detectLang("And the employer?", "Heeft de OR instemmingsrecht?")).toBe("en");
  });
});
