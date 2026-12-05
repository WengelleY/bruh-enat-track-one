import { test } from "node:test";
import assert from "node:assert/strict";
import {
  hashPassword,
  verifyPassword,
  DUMMY_HASH,
} from "../src/lib/passwords.js";
import { suppress } from "../src/lib/stats.js";
import { smsFor } from "../src/lib/messages.js";

test("staff passwords hash and verify; wrong or dummy never match", async () => {
  const h = await hashPassword("correct horse battery");
  assert.ok(h.startsWith("scrypt$"));
  assert.equal(await verifyPassword("correct horse battery", h), true);
  assert.equal(await verifyPassword("wrong password!!", h), false);
  assert.equal(await verifyPassword("anything", DUMMY_HASH), false);
  await assert.rejects(hashPassword("short"));
});

test("small groups are hidden in statistics", () => {
  const out = suppress(
    [
      { key: "physical", count: 9 },
      { key: "sexual", count: 2 },
    ],
    5,
  );
  assert.deepEqual(out.rows, [{ key: "physical", count: 9 }]);
  assert.equal(out.hiddenGroups, 1);
});

test("SMS names her and includes location only where it helps", () => {
  assert.equal(smsFor("call_me", "Selam"), "Selam needs you to call her now.");
  assert.match(
    smsFor("come_get_me", "Selam", 9.0301, 38.7401),
    /pick her up\. Location: https:\/\/maps\.google\.com\/\?q=9\.03010,38\.74010$/,
  );
  assert.match(
    smsFor("call_police", "Selam"),
    /not safe.*991.*Call her to ask where she is/,
  );
  assert.match(smsFor("call_me", null), /^Your friend needs you/);
  assert.ok(
    !/GBV|violence|report/i.test(smsFor("call_police", "Selam", 9, 38)),
  );
  assert.equal(smsFor("call_me", "Selam", 9, 38).includes("Location"), false);
});
