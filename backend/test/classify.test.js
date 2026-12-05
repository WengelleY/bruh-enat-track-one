import { test } from "node:test";
import assert from "node:assert/strict";
import {
  keywordClassify,
  parseClassification,
  classify,
} from "../src/lib/classify.js";

const kw = (t) => {
  const r = keywordClassify(t);
  return [r.need, r.region, r.danger];
};

test("teammate's five test sentences work even without AI", () => {
  assert.deepEqual(kw("ባሌ ይመታኛል። ባሕር ዳር ነው ያለሁት። ጠበቃ እፈልጋለሁ።"), [
    "legal",
    "amhara",
    false,
  ]);
  assert.deepEqual(kw("I need a safe place to sleep tonight in Addis"), [
    "shelter",
    "addis",
    false,
  ]);
  assert.equal(keywordClassify("እዚህ ነው ያለው አሁን").danger, true);
  assert.deepEqual(kw("betam ferichalehu, hawassa new yalehut").slice(0, 2), [
    "counsel",
    "sidama",
  ]);
  assert.deepEqual(kw("ደም እየፈሰሰኝ ነው ቦሌ"), ["health", "addis", true]);
});

test("English keywords match whole words only", () => {
  assert.equal(keywordClassify("I want to learn a new skill").danger, false);
  assert.equal(keywordClassify("he said he will kill me").danger, true);
  assert.equal(keywordClassify("I want to talk to a lawyer").need, "legal");
});

test("AI replies are parsed safely", () => {
  assert.deepEqual(
    parseClassification(
      '```json\n{"need":"health","region":"addis","danger":false}\n```',
    ),
    { need: "health", region: "addis", danger: false },
  );
  assert.deepEqual(
    parseClassification('{"need":"pizza","region":"paris","danger":"yes"}'),
    { need: null, region: null, danger: false },
  );
  assert.throws(() => parseClassification("Sorry, I cannot help."));
});

test("AI result is combined with keywords; failures fall back", async () => {
  const fakeAi = (reply) => ({ llmEnabled: true, askModel: async () => reply });

  // AI misses the region, keywords fill it in
  let r = await classify(
    "ጠበቃ እፈልጋለሁ ቦሌ",
    fakeAi('{"need":"legal","region":null,"danger":false}'),
  );
  assert.deepEqual(
    [r.need, r.region, r.danger, r.source],
    ["legal", "addis", false, "ai"],
  );

  // AI says no danger, but a danger word is there: danger wins
  r = await classify(
    "he has a knife",
    fakeAi('{"need":null,"region":null,"danger":false}'),
  );
  assert.equal(r.danger, true);

  // AI broken: keywords take over
  r = await classify("I need a lawyer in Adama", {
    llmEnabled: true,
    askModel: async () => {
      throw new Error("down");
    },
  });
  assert.deepEqual(
    [r.need, r.region, r.source],
    ["legal", "oromia", "keywords"],
  );

  // No key at all
  r = await classify("hospital in Mekelle", { llmEnabled: false });
  assert.deepEqual(
    [r.need, r.region, r.source],
    ["health", "tigray", "keywords"],
  );
});

test("phone numbers are removed before reaching the AI", async () => {
  let sent = "";
  await classify("call me 0911234567 I am in Bole", {
    llmEnabled: true,
    askModel: async ({ messages }) => {
      sent = messages[0].content;
      return "{}";
    },
  });
  assert.ok(!sent.includes("0911234567"));
});
