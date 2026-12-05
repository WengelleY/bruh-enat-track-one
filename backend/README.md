# Easy Recipes API (GBV reporting backend)

Node + Express backend for the hackathon website. The name is neutral on purpose: it shows up in URLs.

It serves the four prototype tabs: **Her phone**, **Trusted person's phone** (plain SMS), **Service dashboard** and **Statistics**.

## Run locally

```bash
npm install
copy .env.example .env      # Mac/Linux: cp .env.example .env   — then fill it in
npm run gen:key             # paste the output into ENCRYPTION_KEY
npm run db:setup            # creates/upgrades tables + loads services and info pages (safe to run again)
npm run staff:add -- staff@clinic.test "a-long-password" 6    # staff login for service 6
npm run staff:add -- admin@team.test "a-long-password" admin  # admin sees every report
npm run dev                 # http://localhost:4000/health
npm test
```

Find service ids with `SELECT id, name FROM services;`.

- **SMS:** without Twilio settings they run in **demo mode**: the server logs that a message would be sent, without the number or text.
- **Assistant:** without `LLM_API_KEY` it runs in **backup mode** (a fixed reply plus the service list, no AI). Works with Gemini (`LLM_PROVIDER=gemini`, free key from Google AI Studio) or Claude (`LLM_PROVIDER=anthropic`).
- **Statistics:** set `STATS_MIN_COUNT=1` for the demo so a handful of test reports show up. Use 5 for real data.

## API

All responses send `Cache-Control: no-store`. 🔑 = her session token, 🛡️ = staff token, both as `Authorization: Bearer <token>`.

### Her phone

| Method    | Path                                 | Body                               | Returns                                                            | Screen                                                                      |
| --------- | ------------------------------------ | ---------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| POST      | `/api/session`                       | —                                  | `{ token }`                                                        | First open                                                                  |
| GET / PUT | `/api/session/profile` 🔑            | `{ displayName }`                  | `{ displayName }`                                                  | Trusted person: "Your name, as they know you"                               |
| DELETE    | `/api/session` 🔑                    | —                                  | 204                                                                | "Delete my data"                                                            |
| GET       | `/api/circle` 🔑                     | —                                  | `[{ id, label, phone, message }]`                                  | Trusted person                                                              |
| POST      | `/api/circle` 🔑                     | `{ label, phone, message }`        | contact                                                            | Trusted person: Save                                                        |
| PATCH     | `/api/circle/:id` 🔑                 | any of `{ label, phone, message }` | contact                                                            | Trusted person: edit                                                        |
| DELETE    | `/api/circle/:id` 🔑                 | —                                  | 204                                                                | Trusted person: remove                                                      |
| POST      | `/api/alerts` 🔑                     | `{ type, lat?, lng? }`             | `{ sent, total, sentAt, messages: [{ label, text }] }`             | Hold the weather icon / Emergency                                           |
| GET       | `/api/services?region=&help=`        | —                                  | services, local first                                              | Places that can help                                                        |
| POST      | `/api/reports`                       | see below                          | `{ caseCode, service, services }`                                  | Send a report                                                               |
| POST      | `/api/reports/check`                 | `{ code }`                         | `{ status, serviceName, replies: [{ text, sentAt }] }`             | More → Check a reply (each reply is shown **once**, then its text is wiped) |
| GET       | `/api/reports/:caseCode`             | —                                  | `{ status, serviceName, createdAt, updatedAt }`                    | Status only                                                                 |
| POST      | `/api/reports/:caseCode/evidence` 🔑 | `{ evidenceId }`                   | 204                                                                | Attach a recording                                                          |
| POST      | `/api/evidence` 🔑                   | `{ mediaType, mimeType }`          | `{ id }`                                                           | Record: start                                                               |
| PUT       | `/api/evidence/:id/chunks/:idx` 🔑   | raw bytes                          | 204                                                                | Record: every 3 seconds                                                     |
| POST      | `/api/evidence/:id/finish` 🔑        | —                                  | `{ id, chunks }`                                                   | Record: stop                                                                |
| POST      | `/api/classify`                      | `{ text }`                         | `{ danger, need, helpType, region, regionName, services, source }` | Tell me what happened → Find help                                           |
| POST      | `/api/assistant`                     | `{ message, lang, history? }`      | `{ action, reply, services? }`                                     | Chat (optional)                                                             |

**Values**

- Contact `message` (what they get when she holds the sun): `call_me` ("Call me now"), `come_get_me` ("Come pick me up"), `call_police` ("I'm not safe. Call the police to my location")
- Alert `type`: `silent` = hold the sun, each person gets **their own** saved message. Or `call_me`, `come_get_me`, `call_police`, `need_to_talk` to send one message to everyone.
- `help`: `legal`, `health`, `counselling` (someone to talk to), `shelter` (a safe place to stay)
- Assistant `lang`: `en` or `am`. `action: "emergency"` means a danger word was found: open the Emergency screen.

**`/api/classify`** sorts her words; the AI never writes to her. Then:

- `danger: true` → open the Emergency screen first
- `need` null → show "What help do you need?"; `region` null → show "Where are you?"
- both known → go straight to "Places that can help" with `services`
- `source` is `ai` or `keywords` (fallback when there's no key, the AI is slow or down, or it returns bad JSON). Danger is true if **either** the AI or the keywords say so.

**SMS text** (from `src/lib/messages.js`), with her display name:

- "Selam needs you to call her now."
- "Selam needs you to come and pick her up. Location: https://maps.google.com/?q=…"
- "Selam is not safe. Please call the police on 991 and send them to her. Location: …"

**POST /api/reports body** (all optional):

```json
{
  "serviceId": 6,
  "helpType": "health",
  "violenceType": "physical",
  "isEmergency": false,
  "region": "Addis Ababa",
  "when": "this_week",
  "description": "What she wrote",
  "safeToCall": true,
  "contactPhone": "0911000000",
  "contactNote": "After 6pm. Say you are from the clinic.",
  "consentResearch": false
}
```

If `safeToCall` is false (the default), no phone is saved and staff see **"Do not call"**. A report is flagged as an emergency if `isEmergency` is true **or** the description contains danger words.

### Service dashboard 🛡️

| Method | Path                                  | Body                  | Returns                                                                            |
| ------ | ------------------------------------- | --------------------- | ---------------------------------------------------------------------------------- |
| POST   | `/api/staff/login`                    | `{ email, password }` | `{ token, staff }` (valid 8 hours)                                                 |
| POST   | `/api/staff/logout` 🛡️                | —                     | 204                                                                                |
| GET    | `/api/staff/me` 🛡️                    | —                     | `{ email, role, serviceName }`                                                     |
| GET    | `/api/staff/reports?status=&code=` 🛡️ | —                     | list: emergencies first, then newest. `code` = she says her code → find her report |
| GET    | `/api/staff/reports/:id` 🛡️           | —                     | full report, contact preference, evidence list                                     |
| PATCH  | `/api/staff/reports/:id` 🛡️           | `{ status }`          | `{ id, status }`                                                                   |
| POST   | `/api/staff/reports/:id/replies` 🛡️   | `{ text }`            | the reply (she reads it with her code)                                             |
| GET    | `/api/staff/evidence/:id` 🛡️          | —                     | the recording (fetch with the header, play from a blob URL)                        |

- `status`: `received` → `in_review` → `referred` → `closed`. She sees it when she checks her case code.
- Staff see only reports sent **to their service**. Admins see everything, including reports not sent to a particular service.
- Every report opened, status change and recording played is written to `staff_audit`.

### Statistics

| Method | Path         | Returns                                                                        |
| ------ | ------------ | ------------------------------------------------------------------------------ |
| GET    | `/api/stats` | `{ total, types, table, byViolenceType, byHelpType, byRegion, byMonth, note }` |

**Counted from every report**: type of violence, type of help, region and month only. No names, phone numbers or free text. `table` is one row per region with a column per type of violence and a total. All counts are shown (`STATS_MIN_COUNT=1`, the default); raise it to e.g. 5 to hide very small groups before publishing numbers. The confirm screen tells her that her report is counted anonymously.

## How privacy is handled

- **No accounts for her.** A random session token; the database stores only its SHA-256 hash.
- **Reports are not linked to her session or device.** The 6-digit case code (e.g. `421 976`) is stored hashed (for her lookups) and encrypted (so staff can read it to her). Lookups are rate-limited.
- **Encrypted with AES-256-GCM:** her display name, trusted people's names and phones, report text, contact details, case codes, and every evidence chunk.
- **Location is never stored.** It goes into the SMS and nowhere else.
- **Statistics** count every report, but only type of violence, type of help, region and month. She is told this on the confirm screen.
- **Staff replies** are encrypted, shown to her once with her code, then wiped (`read_at` set, text deleted). Staff see "Read by her".
- **Staff:** scrypt-hashed passwords, 8-hour logins, access limited to their own service, audit log.
- **The assistant** checks for danger words before calling the AI, removes phone numbers and emails, answers only from the `services` and `info_pages` tables, and is told to refuse anything outside safety and support. Test it with off-topic and trick questions before the demo.
- Helmet headers, CORS limited to the frontend URL, rate limits and body size limits. Errors and logs never include request bodies.

## Frontend notes

- **Token storage:** trusted people must survive closing the tab, so keep her token in `localStorage` under a neutral key (e.g. `weather_prefs`). It's an opaque random string, not readable data. Keep the staff token in `sessionStorage` so it's gone when the browser closes.
- **Recording:** use `MediaRecorder` with `start(3000)`. In `ondataavailable`, `PUT` each chunk to `/api/evidence/:id/chunks/:idx` straight away.
- **Hold the sun:** on a 2-second press, call `POST /api/alerts { type: "silent", lat, lng }` and stay on the weather page.
- **Playing evidence in the dashboard:** `fetch` with the staff header → `URL.createObjectURL(await res.blob())` → `<audio src>`.
- The website itself is in four languages (handled by the frontend). API errors are codes like `invalid_phone`, so show them in the chosen language.
- Danger words (English and Amharic) in `src/lib/safety.js` and the Amharic replies in `src/routes/assistant.js` **must be checked by a native speaker**.

## Deploy (free)

1. **Neon:** create a project, copy the connection string, run `npm run db:setup` and `npm run staff:add` locally with that `DATABASE_URL`.
2. **Render:** New → Web Service → this repo. Build: `npm install`. Start: `npm start`. Add every variable from `.env.example`, with `NODE_ENV=production` and `FRONTEND_URL` set to your Vercel URL.
3. The free Render server sleeps after 15 minutes idle: open `/health` a minute before the demo.

## Before the demo

- [ ] Call every number in `db/seed.sql` that has `verified = false`, update it and set `verified = true`
- [ ] Add real one-stop centres for your region
- [ ] Create a staff login for the service you'll demo, and an admin login
- [ ] Send 3–4 test reports so the statistics table has numbers
- [ ] Native speaker checks the Amharic danger words and replies
- [ ] Test the assistant with 5 real questions in English and in Amharic
- [ ] Verify your Twilio trial recipients (trial accounts only text verified numbers)

## Not in the one-day scope

USSD, client-side encryption of evidence (the server encrypts on arrival), pgvector search (the knowledge base is small enough to send whole), cleanup jobs for old sessions.
