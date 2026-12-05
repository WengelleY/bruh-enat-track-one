import { useEffect, useRef, useState } from "react";
import { api, formatCode, getCoords } from "../api.js";
import { useLang } from "../i18n.js";
import { IconShield, IconChat, IconPin, IconPhone } from "../icons.jsx";
import { voiceTyping, canVoiceType } from "../a11y.js";
import Recorder from "./Recorder.jsx";

export const HELP_TYPES = ["legal", "health", "counselling", "shelter"];
export const REGIONS = [
  "Addis Ababa",
  "Amhara",
  "Oromia",
  "Tigray",
  "Sidama",
  "Dire Dawa",
];

export function errText(t, e) {
  return t(`err.${e?.code || "server_error"}`);
}

// ---------- Home: "You are not alone." ----------
export function Home({ go }) {
  const { t } = useLang();
  return (
    <>
      <h1 className="title" style={{ marginTop: 18 }}>
        {t("home.title")}
      </h1>
      <p className="sub">{t("home.sub")}</p>
      <div className="spacer" />
      <button className="menu-card primary" onClick={() => go("emergency")}>
        <IconShield />
        <span>
          <div className="mc-title">{t("home.emergency")}</div>
          <div className="mc-sub">{t("home.emergencySub")}</div>
        </span>
      </button>
      <button className="menu-card" onClick={() => go("tell")}>
        <IconChat />
        <span>
          <div className="mc-title">{t("home.tell")}</div>
          <div className="mc-sub">{t("home.tellSub")}</div>
        </span>
      </button>
      <button className="menu-card" onClick={() => go("find")}>
        <IconPin />
        <span>
          <div className="mc-title">{t("home.find")}</div>
          <div className="mc-sub">{t("home.findSub")}</div>
        </span>
      </button>
    </>
  );
}

// ---------- Tell me what happened: AI classifier ----------
export function Tell({ go, back }) {
  const { t, lang } = useLang();
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const rec = useRef(null);
  useEffect(() => () => rec.current?.abort?.(), []);

  function toggleVoice() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    setError("");
    rec.current = voiceTyping(lang, {
      onText: (heard) => {
        setText((x) => (x ? `${x} ${heard}` : heard));
        setResult(null);
      },
      onEnd: () => setListening(false),
      onError: (code) => {
        setListening(false);
        if (code !== "aborted") setError(t("a11y.speakFailed"));
      },
    });
    if (rec.current) setListening(true);
  }
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  async function findHelp() {
    if (!text.trim()) return setError(t("err.empty_text"));
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const r = await api.classify(text);
      setResult(r);
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setBusy(false);
    }
  }

  // Where to go after the result, depending on what the classifier understood.
  function showPlaces() {
    const { helpType, regionName } = result;
    if (helpType && regionName)
      go("places", { help: helpType, region: regionName });
    else
      go("find", {
        help: helpType,
        region: regionName,
        step: helpType ? "region" : "help",
      });
  }
  function change() {
    go("find", {
      help: result.helpType,
      region: result.regionName,
      step: "help",
    });
  }

  let resultText = "";
  if (result && !result.danger) {
    const need = result.helpType ? t(`need.${result.helpType}`) : null;
    const region = result.regionName ? t(`region.${result.regionName}`) : null;
    if (need && region) resultText = t("tell.result", { need, region });
    else if (need) resultText = t("tell.resultNeed", { need });
    else if (region) resultText = t("tell.resultRegion", { region });
    else resultText = t("tell.resultNone");
  }

  return (
    <>
      <h1 className="title">{t("tell.title")}</h1>
      <p className="sub">{t("tell.sub")}</p>
      <textarea
        className="textarea"
        value={text}
        placeholder={t("tell.placeholder")}
        onChange={(e) => {
          setText(e.target.value);
          setResult(null);
        }}
        autoComplete="off"
        spellCheck={false}
        aria-label={t("tell.title")}
      />
      {canVoiceType() && (
        <>
          <button
            type="button"
            className={`ghost-btn ${listening ? "listening" : ""}`}
            onClick={toggleVoice}
            aria-pressed={listening}
          >
            🎤 {listening ? t("a11y.listening") : t("a11y.speak")}
          </button>
          <div className="sub" style={{ fontSize: 11 }}>
            {t("a11y.speakNote")}
          </div>
        </>
      )}
      <div className="sub" style={{ fontSize: 12 }}>
        {t("tell.examples")}
      </div>
      <div className="chips">
        {["tell.ex1", "tell.ex2", "tell.ex3"].map((k) => (
          <button
            key={k}
            className="chip"
            onClick={() => {
              setText(t(k));
              setResult(null);
            }}
          >
            {t(k)}
          </button>
        ))}
      </div>

      {error && <div className="error">{error}</div>}

      {result?.danger && (
        <>
          <div className="note danger">{t("tell.danger")}</div>
          <button
            className="big-btn"
            style={{ background: "var(--danger)", color: "#fff" }}
            onClick={() => go("emergency", { fromTell: true })}
          >
            {t("tell.dangerGo")}
          </button>
          <button
            className="link-btn"
            onClick={() => setResult({ ...result, danger: false })}
          >
            {t("tell.dangerStay")}
          </button>
        </>
      )}

      {result && !result.danger && (
        <>
          <div className="note ok">{resultText}</div>
          <div className="row">
            <button className="big-btn" onClick={showPlaces}>
              {result.helpType && result.regionName
                ? t("tell.showPlaces")
                : t("tell.choose")}
            </button>
            <button className="ghost-btn" onClick={change}>
              {t("tell.change")}
            </button>
          </div>
        </>
      )}

      <div className="spacer" />
      {!result && (
        <button className="big-btn" disabled={busy} onClick={findHelp}>
          {busy ? t("tell.thinking") : t("tell.button")}
        </button>
      )}
      <button className="link-btn" onClick={back}>
        ← {t("back")}
      </button>
    </>
  );
}

// ---------- Find a service: help type -> region ----------
export function Find({ go, back, params }) {
  const { t } = useLang();
  const [help, setHelp] = useState(params.help || null);
  const [step, setStep] = useState(params.step || "help");

  if (step === "help") {
    return (
      <>
        <h1 className="title">{t("find.helpTitle")}</h1>
        {HELP_TYPES.map((h) => (
          <button
            key={h}
            className={`option ${help === h ? "selected" : ""}`}
            onClick={() => {
              setHelp(h);
              setStep("region");
            }}
          >
            {t(`needBtn.${h}`)}
          </button>
        ))}
        <div className="spacer" />
        <button className="link-btn" onClick={back}>
          ← {t("back")}
        </button>
      </>
    );
  }
  return (
    <>
      <h1 className="title">{t("find.whereTitle")}</h1>
      {REGIONS.map((r) => (
        <button
          key={r}
          className={`option ${params.region === r ? "selected" : ""}`}
          onClick={() => go("places", { help, region: r })}
        >
          {t(`region.${r}`)}
        </button>
      ))}
      <div className="spacer" />
      <button className="link-btn" onClick={() => setStep("help")}>
        ← {t("back")}
      </button>
    </>
  );
}

// ---------- Places that can help ----------
export function Places({ go, back, params }) {
  const { t } = useLang();
  const [list, setList] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    api
      .services({ help: params.help, region: params.region })
      .then((rows) => alive && setList(rows))
      .catch((e) => alive && setError(errText(t, e)));
    return () => {
      alive = false;
    };
  }, [params.help, params.region, t]);

  return (
    <>
      <h1 className="title">{t("places.title")}</h1>
      <p className="sub">
        {t(`need.${params.help}`)} · {t(`region.${params.region}`)}
      </p>
      {error && <div className="error">{error}</div>}
      {!list && !error && <div className="sub">{t("loading")}</div>}
      {list && list.length === 0 && (
        <div className="note">{t("places.none")}</div>
      )}
      {list?.map((s) => (
        <div className="place" key={s.id}>
          <div className="place-name">{s.name}</div>
          {(s.hours || s.notes) && (
            <div className="place-meta">{s.hours || s.notes}</div>
          )}
          <button
            className="big-btn"
            onClick={() =>
              go("report", {
                service: s,
                help: params.help,
                region: params.region,
              })
            }
          >
            {t("places.send")}
          </button>
          {s.phone && (
            <a href={`tel:${s.phone}`}>
              {t("places.call", { phone: s.phone })}
            </a>
          )}
          {!s.verified && (
            <div className="place-meta" style={{ marginTop: 0, fontSize: 11 }}>
              {t("places.unverified")}
            </div>
          )}
        </div>
      ))}
      <button className="link-btn" onClick={back}>
        ← {t("back")}
      </button>
    </>
  );
}

// ---------- Hold-to-send button: must be held 2 s, so a bump or a quick tap never sends ----------
function HoldButton({ onComplete, disabled, children, style }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const start = () => {
    if (disabled) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      setHolding(false);
      onComplete();
    }, 2000);
  };
  const cancel = () => {
    clearTimeout(timer.current);
    setHolding(false);
  };
  return (
    <button
      type="button"
      className={`big-btn hold-btn ${holding ? "holding" : ""}`}
      style={style}
      disabled={disabled}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) start();
      }}
      onKeyUp={cancel}
    >
      <i className="hold-fill" />
      {children}
    </button>
  );
}

// ---------- Emergency ----------
export function Emergency({ go, back, params, onAlertSent }) {
  const { t, lang } = useLang();
  const [alert, setAlert] = useState({ state: "idle" });
  const [evidenceIds, setEvidenceIds] = useState([]);
  const [showRec, setShowRec] = useState(false);

  async function sendAlert() {
    setAlert({ state: "sending" });
    try {
      const coords = await getCoords();
      const r = await api.sendAlert("silent", coords);
      onAlertSent?.(r);
      const time = new Date(r.sentAt).toLocaleTimeString(
        lang === "am" ? "am-ET" : "en-GB",
        { hour: "2-digit", minute: "2-digit" },
      );
      setAlert({
        state: "sent",
        text: t("emergency.alertSent", { n: r.sent, total: r.total, time }),
      });
    } catch (e) {
      setAlert({ state: "error", text: errText(t, e) });
    }
  }

  return (
    <>
      <h1 className="title">{t("emergency.title")}</h1>
      {params.fromTell && (
        <div className="note warn">{t("emergency.fromTell")}</div>
      )}

      <HoldButton
        style={{
          background: "var(--danger)",
          color: "#fff",
          minHeight: 96,
          fontSize: 20,
        }}
        disabled={alert.state === "sending"}
        onComplete={sendAlert}
      >
        <span>
          {alert.state === "sending"
            ? t("emergency.alertSending")
            : t("emergency.alert")}
        </span>
        <span style={{ fontSize: 13, fontWeight: 400, marginTop: 4 }}>
          {t("emergency.alertSub")}
        </span>
      </HoldButton>
      {alert.state === "sent" && <div className="note ok">{alert.text}</div>}
      {alert.state === "error" && (
        <div className="note danger">{alert.text}</div>
      )}

      <div className="note">{t("emergency.cantCall")}</div>
      <div className="sub" style={{ fontWeight: 600, color: "var(--text)" }}>
        {t("emergency.callNow")}
      </div>
      <a className="call-row red" href="tel:991">
        <IconPhone />
        <b>991</b>
        <span className="sub">{t("emergency.police")}</span>
      </a>
      <a className="call-row" href="tel:7711">
        <IconPhone />
        <b>7711</b>
        <span className="sub">{t("emergency.legal")}</span>
      </a>

      {showRec ? (
        <Recorder onSaved={(id) => setEvidenceIds((ids) => [...ids, id])} />
      ) : (
        <button className="ghost-btn" onClick={() => setShowRec(true)}>
          {t("emergency.record")}
        </button>
      )}

      <button
        className="big-btn"
        onClick={() => go("report", { isEmergency: true, evidenceIds })}
      >
        {t("emergency.report")}
      </button>
      {evidenceIds.length > 0 && (
        <div className="sub">
          {t("report.recordingsAdded", { n: evidenceIds.length })}
        </div>
      )}
      <button className="link-btn" onClick={back}>
        ← {t("back")}
      </button>
    </>
  );
}

// ---------- Check a reply (with her 6-digit code) ----------
export function Check({ back }) {
  const { t } = useLang();
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const digits = code.replace(/\D/g, "");

  async function check() {
    setError("");
    setResult(null);
    setBusy(true);
    try {
      setResult(await api.checkReply(digits));
      setCode(""); // don't leave the code on screen
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="title">{t("check.title")}</h1>
      <p className="sub">{t("check.sub")}</p>
      <input
        className="input"
        aria-label={t("check.code")}
        inputMode="numeric"
        autoComplete="off"
        maxLength={7}
        placeholder="000 000"
        style={{ fontSize: 28, letterSpacing: 6, textAlign: "center" }}
        value={digits.length === 6 ? formatCode(digits) : digits}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
      />
      <button
        className="big-btn"
        disabled={digits.length !== 6 || busy}
        onClick={check}
      >
        {t("check.button")}
      </button>
      {error && <div className="error">{error}</div>}
      {result && (
        <>
          <div className="note">
            <b>{t(`status.${result.status}`)}</b>
            {result.serviceName && (
              <div className="sub">
                {t("check.sentTo", { service: result.serviceName })}
              </div>
            )}
          </div>
          {result.replies.length === 0 && (
            <div className="note">{t("check.noReply")}</div>
          )}
          {result.replies.map((r, i) => (
            <div key={i} className="field">
              <label>
                {t("check.replyFrom", {
                  service: result.serviceName || t("report.supportTeam"),
                })}
              </label>
              <div className="note ok" style={{ whiteSpace: "pre-wrap" }}>
                {r.text}
              </div>
            </div>
          ))}
          {result.replies.length > 0 && (
            <p className="sub" style={{ fontSize: 12, textAlign: "center" }}>
              {t("check.deleted")}
            </p>
          )}
        </>
      )}
      <div className="spacer" />
      <button className="link-btn" onClick={back}>
        ← {t("back")}
      </button>
    </>
  );
}
