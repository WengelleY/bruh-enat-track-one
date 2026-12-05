import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString("base64");
const { encryptText, decryptText, encryptBuffer, decryptBuffer, sha256 } =
  await import("../src/lib/crypto.js");
const { newCaseCode, normaliseCaseCode } =
  await import("../src/lib/caseCode.js");
const { isDanger, stripPersonalInfo, normalisePhone } =
  await import("../src/lib/safety.js");

test("encryption round-trips text and bytes, and tampering is detected", () => {
  const enc = encryptText("ሰላም, he hit me yesterday");
  assert.notEqual(enc, "ሰላም, he hit me yesterday");
  assert.equal(decryptText(enc), "ሰላም, he hit me yesterday");
  const blob = encryptBuffer(Buffer.from([1, 2, 3, 4]));
  assert.deepEqual([...decryptBuffer(blob)], [1, 2, 3, 4]);
  blob[blob.length - 1] ^= 1;
  assert.throws(() => decryptBuffer(blob));
  assert.equal(encryptText(""), null);
});

test("same text encrypts differently each time", () => {
  assert.notEqual(encryptText("x"), encryptText("x"));
  assert.equal(sha256("a"), sha256("a"));
});

test("case codes are 6 digits and normalise from loose input", () => {
  const code = newCaseCode();
  assert.match(code, /^\d{6}$/);
  assert.equal(normaliseCaseCode(" 421 976 "), "421976");
  assert.equal(normaliseCaseCode("421-976"), "421976");
  assert.equal(normaliseCaseCode("12345"), null);
});

test("danger words trigger, ordinary help requests do not", () => {
  assert.ok(isDanger("he has a knife"));
  assert.ok(isDanger("he's here"));
  assert.ok(isDanger("ቢላ ይዟል"));
  assert.ok(!isDanger("can you help me find a lawyer"));
  assert.ok(!isDanger("where can I get free legal help?"));
});

test("personal info is stripped before reaching the AI", () => {
  const out = stripPersonalInfo(
    "call me on 0911234567 or +251 911 234 567, mail a@b.com",
  );
  assert.ok(!out.includes("0911234567"));
  assert.ok(!out.includes("911 234 567"));
  assert.ok(!out.includes("a@b.com"));
});

test("Ethiopian phone numbers normalise to +251 format", () => {
  assert.equal(normalisePhone("0911 23 45 67"), "+251911234567");
  assert.equal(normalisePhone("+251711234567"), "+251711234567");
  assert.equal(normalisePhone("911234567"), "+251911234567");
  assert.equal(normalisePhone("12345"), null);
});
