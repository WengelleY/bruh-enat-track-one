// Safety checks that run BEFORE any text reaches the AI model.

// Danger phrases: if any match, skip the AI and send her to the emergency screen.
// Keep them specific: "help me find a lawyer" must NOT trigger an emergency.
// Amharic phrases MUST be reviewed by a native speaker before the demo.
const DANGER_PATTERNS = [
  /\b(kill|killing|knife|gun|weapon|strangl\w*|chok\w*)\b/i,
  /\bhe'?s (here|coming|outside|back)\b/i,
  /\b(save me|i('| a)m in danger|he'?s hurting me|he'?s beating me|going to hurt me)\b/i,
  /ይገድለኛል|ሊገድለኝ|ቢላ|ሽጉጥ|አድኑኝ|እየደበደበኝ/,
  // Afaan Oromo and Tigrinya phrases can be added here later.
];

export function isDanger(text) {
  return DANGER_PATTERNS.some((re) => re.test(String(text || "")));
}

// Remove phone numbers and emails before sending text to an outside AI API.
// Ethiopian numbers: +2519XXXXXXXX, 09XXXXXXXX, 07XXXXXXXX.
export function stripPersonalInfo(text) {
  return String(text || "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/(\+?251|0)[\s-]?[79]\d{2}[\s-]?\d{3}[\s-]?\d{3}/g, "[phone]")
    .replace(/\b\d{7,}\b/g, "[number]");
}

export const VIOLENCE_TYPES = [
  "physical",
  "sexual",
  "emotional",
  "economic",
  "other",
];
export const HELP_TYPES = ["legal", "health", "counselling", "shelter"];
// Messages a trusted person can be set to receive when she holds the sun.
export const CONTACT_MESSAGES = ["call_me", "come_get_me", "call_police"];
// 'silent' = hold the sun: each trusted person gets their own saved message.
export const ALERT_TYPES = [
  "silent",
  "call_me",
  "come_get_me",
  "call_police",
  "need_to_talk",
];

// Which service categories answer each kind of help she picks.
export const HELP_TO_CATEGORIES = {
  legal: ["legal", "one_stop"],
  health: ["health", "one_stop"],
  counselling: ["counselling", "one_stop", "hotline"],
  shelter: ["shelter"],
};

export function isEthiopianPhone(phone) {
  return /^\+251[79]\d{8}$/.test(String(phone || ""));
}

// Accept 09..., 9..., 2519..., +2519... and return +2519XXXXXXXX
export function normalisePhone(input) {
  const digits = String(input || "").replace(/\D/g, "");
  let out = null;
  if (/^251[79]\d{8}$/.test(digits)) out = `+${digits}`;
  else if (/^0[79]\d{8}$/.test(digits)) out = `+251${digits.slice(1)}`;
  else if (/^[79]\d{8}$/.test(digits)) out = `+251${digits}`;
  return out;
}
