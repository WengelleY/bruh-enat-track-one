# (frontend)

React + Vite frontend for the GBV reporting website. To anyone looking at the phone, it's a working weather page for Addis Ababa.

## Pages

| Path     | What it is                                                                                    | Public?                          |
| -------- | --------------------------------------------------------------------------------------------- | -------------------------------- |
| `/`      | Her site: the weather page, with help hidden behind the weather icon                          | **Yes, the only page you share** |
| `/demo`  | The 4-tab hackathon demo: Her phone · Trusted person's phone · Service dashboard · Statistics | For judges only                  |
| `/staff` | Service dashboard on its own                                                                  | Staff only (login)               |
| `/stats` | Statistics on its own                                                                         | Optional                         |

In `/demo`, **Exit returns to the weather** so you can keep demoing. On `/`, Exit leaves for Google with no way Back.

## Her side: how it works

- **Tap the weather icon 3 times quickly** → help opens.
- **Hold the weather icon for 2 seconds** → a bar says **"Updating forecast…"** for 5 seconds with a **Stop** link (to cancel an accidental hold). Then the texts are sent, and it says **"Forecast updated ✓"** only if they really went out ("Couldn't update forecast" if not).
- **Emergency screen:** the alert button must be **held for 2 seconds** (it fills up), so a bump or quick tap never sends it.
- **Exit button, or Esc pressed 3 times** → `location.replace()` to Google, so Back can't return.
- **One URL only.** All screens are React state, so the browser history only ever shows the weather page.
- **Stored on the phone:** an opaque session token (`weather_prefs`) and the language (`weather_lang`). Nothing she writes is stored.
- **Weather is real** (Open-Meteo, free, no key) and refreshes every 15 minutes, so the disguise holds up if someone checks it twice.

### Screens

| Screen                                                          | Calls                                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Weather (disguise)                                              | Open-Meteo; hold → `POST /api/alerts {type:"silent"}`                                |
| You are not alone (home)                                        | —                                                                                    |
| Emergency report                                                | `POST /api/alerts`, call 991 / 7711, **recorder**, emergency report                  |
| Tell me what happened                                           | `POST /api/classify` → danger → Emergency; otherwise places (or asks what's missing) |
| Find a service → help type → region                             | —                                                                                    |
| Places that can help                                            | `GET /api/services?help=&region=`                                                    |
| Send a report: what · when · where · how to reach her · confirm | `POST /api/reports`, then attaches recordings                                        |
| Done: 6-digit code + read aloud                                 | —                                                                                    |
| More → Trusted person                                           | `/api/session/profile`, `/api/circle`                                                |
| More → Check a reply                                            | `POST /api/reports/check` (each staff reply shows once, then is deleted)             |
| More → How to use, Language, Delete my data                     | `DELETE /api/session`                                                                |

### Recording

`src/her/Recorder.jsx` records sound or video with `MediaRecorder` and uploads a piece every 3 seconds (`PUT /api/evidence/:id/chunks/:n`). If the recording is cut off, the earlier pieces are already saved. Nothing is saved on the phone.

- Needs **HTTPS** (Vercel is) or `localhost`. On plain `http://` on a phone, the browser hides the microphone and the screen says recording isn't available.
- Recording stops if she locks the screen or switches apps, especially on iPhone. The screen tells her to keep the page open.
- Recordings made on the Emergency screen or the confirm step are attached to the report when she sends it.

### "How can they reach you safely?"

| She picks                         | Sent to the backend                      | Staff see                                                                 |
| --------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------- |
| I'll call them — give me a code   | `safeToCall: false`                      | **DO NOT CALL**                                                           |
| Call me at a safe time            | `safeToCall: true`, her number, the time | Number + "Safe time to call: 14:00–16:00"                                 |
| Contact my trusted person (Meron) | `safeToCall: true`, Meron's number       | Number + "This is her trusted person (Meron). Do not call her own phone." |

## Languages

`src/i18n.js` has **Amharic (default) and English**. Afaan Oromoo and Tigrinya are in the language menu, marked "translation coming soon", and show English until their objects are filled in. Missing keys always fall back to English.

**Have a native speaker review the Amharic**, especially the safety wording.

The staff dashboard and statistics are in English.

## Deploy to Vercel (free)

1. Push this folder to GitHub.
2. Vercel → Add New → Project → import it. Framework: **Vite** (auto-detected).
3. **Project name: something neutral**, e.g. `addis-weather`. It becomes the URL.
4. Environment variable: `VITE_API_URL=https://<your-render-service>.onrender.com`
5. Deploy. `vercel.json` sends every path to the app (so `/demo` and `/staff` work) and adds privacy headers.
6. Set the backend's `FRONTEND_URL` on Render to your Vercel URL.

## Demo checklist

- [ ] Backend running, `/health` opened a minute before (Render free tier sleeps)
- [ ] Staff login created (`npm run staff:add` in the backend) for the service you'll show
- [ ] On Her phone: More → Trusted person → your name + Meron → Save
- [ ] Practise: hold the weather icon → switch to **Trusted person's phone** → text is there
- [ ] Tell me what happened → example 1 → Show places → Send a report → code → **Service dashboard** shows it within 10 seconds
- [ ] Dashboard: type her code → Find report → send a reply → Her phone: More → Check a reply → reply shows once → dashboard shows "Read by her"
- [ ] **Statistics** tab: the table counts the new report
- [ ] Record on a real phone over HTTPS once before the demo
