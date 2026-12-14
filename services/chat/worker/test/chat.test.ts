import Ajv2020 from "ajv/dist/2020";
import { afterEach, describe, expect, it } from "vitest";
import schema from "../../../../docs/contracts/schemas/chat-api.schema.json";
import { checkAnswer, lastCompleteSentence, wasCutOff } from "../src/answer";
import { buildContext, citationFor, textOf, urlFor } from "../src/context";
import { cleanRewrite, rewriteMessage } from "../src/followup";
import { detectLang, TEXTS } from "../src/lang";
import { nextUtcMidnight, secondsUntilNextUtcDay, UsageCounter, visitorId } from "../src/limits";
import { NO_ANSWER } from "../src/prompt";
import { PASSAGES_PER_RULING, search } from "../src/retrieve";
import { cleanTitle } from "../src/title";
import worker from "../src/index";
import { ask, fakeEnv, NODES } from "./fakes";

// Contract test: every response must match docs/contracts/schemas/chat-api.schema.json.
const ajv = new Ajv2020({ allErrors: true });
ajv.addSchema(schema);
const validAnswer = ajv.getSchema(`${schema.$id}#/$defs/answer`)!;
const validError = ajv.getSchema(`${schema.$id}#/$defs/error`)!;
const validRequest = ajv.getSchema(`${schema.$id}#/$defs/request`)!;
const validLimits = ajv.getSchema(`${schema.$id}#/$defs/limitsResponse`)!;
// checkAnswer builds the answer; the endpoint adds search_question.
const LIMITS = { visitor: { used: 1, limit: 20 }, site: { used: 1, limit: 60 }, per_minute: 4, resets_at: "2026-12-13T00:00:00Z" };
const asResponse = (answer: object) => ({ ...answer, search_question: "Wat is art. 27?", limits: LIMITS });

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

describe("passages of rulings (ADR 0015)", () => {
  const passage = {
    id: "ecli:ECLI:NL:GHAMS:2015:46:p:13",
    label: "RulingPassage",
    numbers: ["3.4", "3.5"],
    section: "reasoning",
    court: "Gerechtshof Amsterdam",
    decision_date: "2015-01-16",
    text: "3.4 De Ondernemingskamer stelt voorop ...",
    url: "https://deeplink.rechtspraak.nl/uitspraak?id=ECLI:NL:GHAMS:2015:46",
  };

  it("cites the ECLI with the paragraph numbers and links to the ruling", () => {
    expect(citationFor(passage)).toBe("ECLI:NL:GHAMS:2015:46, r.o. 3.4–3.5");
    expect(citationFor({ ...passage, numbers: ["3.4"] })).toBe("ECLI:NL:GHAMS:2015:46, r.o. 3.4");
    expect(citationFor({ ...passage, numbers: [] })).toBe("ECLI:NL:GHAMS:2015:46");
    expect(urlFor(passage)).toBe(passage.url);
    expect(urlFor({ ...passage, url: undefined })).toBe("https://uitspraken.rechtspraak.nl/details?id=ECLI%3ANL%3AGHAMS%3A2015%3A46");
  });

  it("tells the model which court, when, and whether it is the court's reasoning or a party's position", () => {
    expect(textOf(passage)).toBe("Gerechtshof Amsterdam, 2015-01-16, the court's reasoning. 3.4 De Ondernemingskamer stelt voorop ...");
    expect(textOf({ ...passage, section: "positions" })).toContain("what the parties argued (not the court's view)");
  });

  it("keeps at most a few passages of one ruling among the hits", async () => {
    const matches = [0.9, 0.89, 0.88, 0.87].map((score, i) => ({ id: `ecli:ECLI:NL:X:2020:1:p:${i + 1}`, score }))
      .concat([{ id: "wor:art:27", score: 0.6 }])
      .map((m) => ({ ...m, metadata: { node_id: m.id } }));
    const env = { VECTORS: { query: async () => ({ count: matches.length, matches }) }, TOP_K: "8", MIN_SCORE: "0.45" };
    const hits = await search(env as never, [0.1]);
    expect(hits.filter((h) => h.id.includes(":p:"))).toHaveLength(PASSAGES_PER_RULING);
    expect(hits.map((h) => h.id)).toContain("wor:art:27");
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

describe("answers that hit the length limit", () => {
  it.each([
    ["Eerste zin [S1]. Tweede zin die halverwege stop", "Eerste zin [S1]."],
    ["- punt een [S1]\n- punt twee [S2]\n- punt dr", "- punt een [S1]\n- punt twee [S2]"],
    ["Zonder einde", ""],
  ])("cuts %j back to %j", (raw, expected) => {
    expect(lastCompleteSentence(raw)).toBe(expected);
  });

  it("uses the reported token count, else the text's ending", () => {
    expect(wasCutOff("Klaar [S1].", 1000, 1000)).toBe(true);
    expect(wasCutOff("Halverwege", 400, 1000)).toBe(false);
    expect(wasCutOff("Halverwege de zin", undefined, 1000)).toBe(true);
    expect(wasCutOff("Netjes af [S1].", undefined, 1000)).toBe(false);
  });

  it("ends a cut-off answer at its last sentence and says it was shortened", async () => {
    const { data } = await run({ modelAnswer: "Instemming is nodig [S1]. De ondernemer moet daarna nog", usage: { completion_tokens: 1000 } });
    expect(validAnswer(data)).toBe(true);
    expect(data).toMatchObject({ grounded: true, truncated: true });
    expect(data.answer).toBe(`Instemming is nodig [S1].\n\n${TEXTS.nl.truncatedNote}`);
  });

  it("is not shortened when the model finished", async () => {
    const { data } = await run({ usage: { completion_tokens: 120 } });
    expect(data.truncated).toBe(false);
    expect(data.answer).not.toContain(TEXTS.nl.truncatedNote);
  });
});

describe("POST /api/chat", () => {
  it("answers with cited sources and the disclaimer", async () => {
    const { response, data, calls } = await run({ modelAnswer: "Ja, voor werktijden [S1]; zie ook de rechtbank [S3]." });
    expect(response.status).toBe(200);
    expect(validAnswer(data)).toBe(true);
    expect(data.grounded).toBe(true);
    expect(data.disclaimer).toBe(TEXTS.nl.disclaimer);
    expect(data.ai_generated).toBe(true); // EU AI Act art. 50 lid 2 mark (ADR 0014)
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
    expect(data.ai_generated).toBe(false); // fixed text, no model wrote it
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

describe("conversation titles (decision 0011)", () => {
  it("gives the first question of a conversation a short title, written from the question only", async () => {
    const { data, calls } = await run({});
    expect(validAnswer(data)).toBe(true);
    expect(data.title).toBe("Instemmingsrecht bij roosters");
    expect(calls.title).toHaveLength(1);
    expect(calls.title[0].temperature).toBe(0);
    expect(calls.title[0].messages[1].content).toBe("QUESTION: Heeft de OR instemmingsrecht bij roosters?");
  });

  it("also titles a question nothing was found for", async () => {
    const { data } = await run({ matches: [{ id: "wor:art:27", score: 0.2 }] });
    expect(data.grounded).toBe(false);
    expect(data.title).toBe("Instemmingsrecht bij roosters");
    expect(validAnswer(data)).toBe(true);
  });

  it("makes no title for a follow-up", async () => {
    const history = [{ question: "Heeft de OR instemmingsrecht bij roosters?", answer: "Ja [S1]." }];
    const { data, calls } = await run({}, { question: "En als de OR weigert?", history });
    expect(data.title).toBeUndefined();
    expect(calls.title).toHaveLength(0);
  });

  it("answers without a title when the title call fails or gives something unusable", async () => {
    const failed = await run({ titleError: "model overloaded" });
    expect(failed.response.status).toBe(200);
    expect(failed.data.title).toBeUndefined();
    expect(validAnswer(failed.data)).toBe(true);
    const rambling = await run({ title: "De ondernemingsraad heeft instemmingsrecht bij roosters omdat artikel 27 dat zegt" });
    expect(rambling.data.title).toBeUndefined();
  });

  it("cleans the model's title or refuses it", () => {
    expect(cleanTitle("Instemmingsrecht bij werkroosters.")).toBe("Instemmingsrecht bij werkroosters");
    expect(cleanTitle("\"Advies bij reorganisatie\"\nExtra uitleg")).toBe("Advies bij reorganisatie");
    expect(cleanTitle("Titel: **Overleg met de ondernemer**")).toBe("Overleg met de ondernemer");
    expect(cleanTitle("")).toBeUndefined();
    expect(cleanTitle("Roosters")).toBeUndefined(); // one word
    expect(cleanTitle("Instemming nodig [S1]")).toBeUndefined();
    expect(cleanTitle("a ".repeat(40))).toBeUndefined();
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
    expect(await counter.take("2026-12-11", 2)).toEqual({ allowed: true, used: 1 });
    expect(await counter.take("2026-12-11", 2)).toEqual({ allowed: true, used: 2 });
    expect(await counter.take("2026-12-11", 2)).toEqual({ allowed: false, used: 2 });
    expect(await counter.peek("2026-12-11")).toBe(2); // peeking counts nothing
    expect(await counter.peek("2026-12-12")).toBe(0);
    expect(await counter.take("2026-12-12", 2)).toEqual({ allowed: true, used: 1 }); // new day
    await counter.alarm();
    expect(store.size).toBe(0);
  });

  it("knows how long until the next UTC day", () => {
    expect(secondsUntilNextUtcDay(new Date("2026-12-11T23:59:00Z"))).toBe(60);
    expect(nextUtcMidnight(new Date("2026-12-11T23:59:00Z"))).toBe("2026-12-12T00:00:00Z");
  });

  it("reports today's usage with every answer", async () => {
    const { data } = await run({ used: { visitor: 2, site: 10 } });
    expect(validAnswer(data)).toBe(true);
    expect(data.limits).toMatchObject({ visitor: { used: 3, limit: 20 }, site: { used: 11, limit: 60 }, per_minute: 4 });
    expect(data.limits.resets_at).toMatch(/T00:00:00Z$/);
  });

  it.each([
    [{ dailyOk: [false, true], used: { visitor: 20, site: 30 } }, "daily_limit", { visitor: { used: 20, limit: 20 }, site: { used: 30, limit: 60 } }],
    [{ dailyOk: [true, false], used: { visitor: 5, site: 60 } }, "capacity_reached", { visitor: { used: 6, limit: 20 }, site: { used: 60, limit: 60 } }],
  ])("carries limits on %j", async (options, code, expected) => {
    const { data } = await run(options);
    expect(data.error.code).toBe(code);
    expect(validError(data)).toBe(true);
    expect(data.limits).toMatchObject(expected);
  });

  it("GET /api/limits shows the counts without counting", async () => {
    const fake = fakeEnv({ used: { visitor: 7, site: 40 } });
    restore = fake.restore;
    const get = () => worker.fetch(new Request("https://chat.example/api/limits?lang=en", { headers: { "CF-Connecting-IP": "203.0.113.9", Origin: "https://example.org" } }), fake.env);
    const first = await get();
    const data = (await first.json()) as any;
    expect(first.status).toBe(200);
    expect(validLimits(data)).toBe(true);
    expect(data.limits).toMatchObject({ visitor: { used: 7 }, site: { used: 40 } });
    expect(data.disclaimer).toBe(TEXTS.en.disclaimer);
    expect(first.headers.get("Access-Control-Allow-Methods")).toContain("GET");
    expect(((await (await get()).json()) as any).limits.visitor.used).toBe(7); // still 7
    const post = await worker.fetch(new Request("https://chat.example/api/limits", { method: "POST" }), fake.env);
    expect(post.status).toBe(405);
  });
});

describe("admin reset", () => {
  const reset = (env: object, init: { token?: string; body?: string; method?: string } = {}) =>
    worker.fetch(new Request("https://chat.example/api/admin/reset-limits", {
      method: init.method ?? "POST",
      headers: { "CF-Connecting-IP": "203.0.113.9", ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
      body: init.method === "GET" ? undefined : init.body,
    }), env as never);

  it("sets the caller's count back to 0 with the right token, and only theirs unless asked", async () => {
    const fake = fakeEnv({ used: { visitor: 20, site: 30 } });
    restore = fake.restore;
    const env = { ...fake.env, ADMIN_TOKEN: "s3cret" };
    const res = await reset(env, { token: "s3cret" });
    const data = (await res.json()) as any;
    expect(res.status).toBe(200);
    expect(data.reset).toEqual(["visitor"]);
    expect(data.limits).toMatchObject({ visitor: { used: 0, limit: 20 }, site: { used: 30, limit: 60 } });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();

    const both = (await (await reset(env, { token: "s3cret", body: '{"site": true}' })).json()) as any;
    expect(both.reset).toEqual(["visitor", "site"]);
    expect(both.limits.site.used).toBe(0);
  });

  it.each([
    ["no ADMIN_TOKEN set", undefined, { token: "anything" }],
    ["no token", "s3cret", {}],
    ["a wrong token", "s3cret", { token: "s3cret!" }],
    ["GET", "s3cret", { token: "s3cret", method: "GET" }],
    ["a malformed body", "s3cret", { token: "s3cret", body: '{"site": "yes"}' }],
  ])("answers 404 like an unknown path with %s, and resets nothing", async (_case, adminToken, init) => {
    const fake = fakeEnv({ used: { visitor: 20, site: 30 } });
    restore = fake.restore;
    const res = await reset({ ...fake.env, ADMIN_TOKEN: adminToken }, init);
    const data = (await res.json()) as any;
    expect(res.status).toBe(404);
    expect(data.error.code).toBe("not_found");
    expect(validError(data)).toBe(true);
    const after = (await (await worker.fetch(new Request("https://chat.example/api/limits", { headers: { "CF-Connecting-IP": "203.0.113.9" } }), fake.env)).json()) as any;
    expect(after.limits.visitor.used).toBe(20);
  });

  it("the counter forgets today's count and its clean-up alarm", async () => {
    const store = new Map<string, unknown>([["usage", { day: "2026-12-14", count: 20 }]]);
    let alarmDeleted = false;
    const storage = { get: async (k: string) => store.get(k), deleteAll: async () => store.clear(), deleteAlarm: async () => void (alarmDeleted = true) };
    const counter = new UsageCounter({ storage } as never, {} as never);
    await counter.reset();
    expect(await counter.peek("2026-12-14")).toBe(0);
    expect(alarmDeleted).toBe(true);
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
