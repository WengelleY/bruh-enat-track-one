// Sends SMS through Twilio's REST API. Without Twilio settings it runs in demo mode
// and only logs that a message would be sent (never the number or the text).
import { config } from "../config.js";

const demoMode =
  !config.twilio.sid || !config.twilio.token || !config.twilio.from;

export async function sendSms(to, body) {
  if (demoMode) {
    console.log(
      `[sms demo] would send ${body.length} chars to ...${String(to).slice(-3)}`,
    );
    return { ok: true, demo: true };
  }
  const url = `https://api.twilio.com/2010-04-01/Accounts/${config.twilio.sid}/Messages.json`;
  const auth = Buffer.from(
    `${config.twilio.sid}:${config.twilio.token}`,
  ).toString("base64");
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: config.twilio.from, Body: body }),
  });
  if (!res.ok) {
    console.error(`[sms] Twilio error ${res.status}`);
    return { ok: false };
  }
  return { ok: true };
}

export const smsDemoMode = demoMode;
