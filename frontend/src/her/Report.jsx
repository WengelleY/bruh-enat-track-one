// "Send a report": 4 short steps (all skippable), then confirm, then the 6-digit code.
import { useEffect, useState } from "react";
import { api, formatCode } from "../api.js";
import { useLang } from "../i18n.js";
import { IconSpeaker } from "../icons.jsx";
import Recorder from "./Recorder.jsx";
import { REGIONS, errText } from "./screens.jsx";

const VIOLENCE = ["physical", "sexual", "emotional", "economic", "other"];
const WHEN = ["today", "this_week", "earlier"];

export default function Report({ params, go, back, home }) {
  const { t, lang } = useLang();
  const service = params.service || null;
  const serviceName = service?.name || t("report.supportTeam");

  const [step, setStep] = useState(1); // 1..4, 5 = confirm, 6 = done
  const [violence, setViolence] = useState(null);
  const [when, setWhen] = useState(null);
  const [region, setRegion] = useState(params.region || null);
  const [contactMode, setContactMode] = useState("code"); // code | call | trusted
  const [phone, setPhone] = useState("");
  const [safeTime, setSafeTime] = useState("");
  const [extra, setExtra] = useState("");
  const [agree, setAgree] = useState(false);
  const [research, setResearch] = useState(false); // off unless she ticks it
  const [evidenceIds, setEvidenceIds] = useState(params.evidenceIds || []);
  const [showRec, setShowRec] = useState(false);
  const [trusted, setTrusted] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  // Her first trusted person, shown as "Person 1" (the name and number stay on the server)
  useEffect(() => {
    api
      .listContacts()
      .then((list) => setTrusted(list[0] || null))
      .catch(() => setTrusted(null));
  }, []);

  const personName = trusted
    ? t("trusted.person", { n: trusted.position })
    : "";
  const crumb = (
    <div className="crumb">✎ {t("report.step", { n: Math.min(step, 4) })}</div>
  );
  const nav = (canNext = true) => (
    <div className="row" style={{ marginTop: "auto" }}>
      <button className="ghost-btn" onClick={() => setStep(step + 1)}>
        {t("skip")}
      </button>
      <button
        className="big-btn"
        disabled={!canNext}
        onClick={() => setStep(step + 1)}
      >
        {t("next")}
      </button>
    </div>
  );
  const backBtn = (
    <button
      className="link-btn"
      onClick={() => (step === 1 ? back() : setStep(step - 1))}
    >
      ← {t("back")}
    </button>
  );

  async function send() {
    setSending(true);
    setError("");
    const body = {
      serviceId: service?.id ?? undefined,
      helpType: params.help || undefined,
      violenceType: violence || undefined,
      when: when || undefined,
      region: region || undefined,
      description: extra.trim() || undefined,
      isEmergency: params.isEmergency === true,
      consentResearch: research,
      safeToCall: contactMode !== "code",
    };
    if (contactMode === "call") {
      body.contactPhone = phone;
      body.contactNote = safeTime
        ? `Safe time to call: ${safeTime}`
        : "Call only if safe";
    }
    if (contactMode === "trusted" && trusted) {
      body.trustedContactId = trusted.id; // the server adds the name and number
    }
    try {
      const r = await api.sendReport(body);
      // attach any recordings she made
      await Promise.allSettled(
        evidenceIds.map((id) => api.attachEvidence(r.caseCode, id)),
      );
      setDone(r);
      setStep(6);
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setSending(false);
    }
  }

  function readAloud() {
    if (!window.speechSynthesis || !done) return;
    const digits = done.caseCode.split("").join(" ");
    const u = new SpeechSynthesisUtterance(digits);
    u.lang = lang === "am" ? "am-ET" : "en-GB";
    u.rate = 0.7;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  // ---- step 1: what happened
  if (step === 1)
    return (
      <>
        {crumb}
        <h1 className="title">{t("report.whatTitle")}</h1>
        {VIOLENCE.map((v) => (
          <button
            key={v}
            className={`option ${violence === v ? "selected" : ""}`}
            onClick={() => setViolence(violence === v ? null : v)}
          >
            {violence === v ? "✓ " : ""}
            {t(`violence.${v}`)}
          </button>
        ))}
        {nav()}
        {backBtn}
      </>
    );

  // ---- step 2: when
  if (step === 2)
    return (
      <>
        {crumb}
        <h1 className="title">{t("report.whenTitle")}</h1>
        <div className="spacer" />
        {WHEN.map((w) => (
          <button
            key={w}
            className={`option ${when === w ? "selected" : ""}`}
            onClick={() => {
              setWhen(w);
              setStep(3);
            }}
          >
            {t(`when.${w}`)}
          </button>
        ))}
        <button className="link-btn" onClick={() => setStep(3)}>
          {t("skip")} →
        </button>
        {backBtn}
      </>
    );

  // ---- step 3: where
  if (step === 3)
    return (
      <>
        {crumb}
        <h1 className="title">{t("find.whereTitle")}</h1>
        {REGIONS.map((r) => (
          <button
            key={r}
            className={`option ${region === r ? "selected" : ""}`}
            onClick={() => {
              setRegion(r);
              setStep(4);
            }}
          >
            {t(`region.${r}`)}
          </button>
        ))}
        <button className="link-btn" onClick={() => setStep(4)}>
          {t("skip")} →
        </button>
        {backBtn}
      </>
    );

  // ---- step 4: how to reach her safely
  if (step === 4) {
    const phoneOk =
      contactMode !== "call" || phone.replace(/\D/g, "").length >= 9;
    const trustedOk = contactMode !== "trusted" || !!trusted;
    return (
      <>
        {crumb}
        <h1 className="title">{t("report.contactTitle")}</h1>
        <button
          className={`option ${contactMode === "code" ? "selected" : ""}`}
          onClick={() => setContactMode("code")}
        >
          {t("contact.code")}
          <span className="opt-sub">{t("contact.codeSub")}</span>
        </button>
        <button
          className={`option ${contactMode === "call" ? "selected" : ""}`}
          onClick={() => setContactMode("call")}
        >
          {t("contact.call")}
          <span className="opt-sub">{t("contact.callSub")}</span>
        </button>
        <button
          className={`option ${contactMode === "trusted" ? "selected" : ""}`}
          disabled={!trusted}
          onClick={() => setContactMode("trusted")}
        >
          {trusted
            ? t("contact.trusted", { name: personName })
            : t("contact.trustedNone")}
          <span className="opt-sub">
            {trusted
              ? t("contact.trustedSub", { name: personName })
              : t("contact.trustedNoneSub")}
          </span>
        </button>
        {contactMode === "call" && (
          <>
            <div className="field">
              <label htmlFor="ph">{t("contact.phone")}</label>
              <input
                id="ph"
                className="input"
                inputMode="tel"
                autoComplete="off"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09…"
              />
            </div>
            <div className="field">
              <label htmlFor="st">{t("contact.time")}</label>
              <input
                id="st"
                className="input"
                autoComplete="off"
                value={safeTime}
                onChange={(e) => setSafeTime(e.target.value)}
                placeholder={t("contact.timePlaceholder")}
              />
            </div>
          </>
        )}
        <button
          className="big-btn"
          disabled={!phoneOk || !trustedOk}
          onClick={() => setStep(5)}
        >
          {t("next")}
        </button>
        {backBtn}
      </>
    );
  }

  // ---- confirm
  if (step === 5)
    return (
      <>
        <h1 className="title">
          {params.isEmergency && !service
            ? t("report.confirmTitleEmergency")
            : t("report.confirmTitle", { service: serviceName })}
        </h1>
        <p className="sub">
          {params.isEmergency && !service
            ? t("report.confirmSubEmergency")
            : t("report.confirmSub", { service: serviceName })}
        </p>
        <div className="field">
          <label htmlFor="extra">{t("report.extra")}</label>
          <textarea
            id="extra"
            className="textarea"
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            autoComplete="off"
          />
        </div>

        {showRec ? (
          <Recorder onSaved={(id) => setEvidenceIds((ids) => [...ids, id])} />
        ) : (
          <button className="ghost-btn" onClick={() => setShowRec(true)}>
            {t("report.addRecording")}
          </button>
        )}
        {evidenceIds.length > 0 && (
          <div className="sub">
            {t("report.recordingsAdded", { n: evidenceIds.length })}
          </div>
        )}

        <label className="check">
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => setAgree(e.target.checked)}
          />
          <span>{t("report.agree", { service: serviceName })}</span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={research}
            onChange={(e) => setResearch(e.target.checked)}
          />
          <span>{t("report.research")}</span>
        </label>
        {error && <div className="error">{error}</div>}
        <button className="big-btn" disabled={!agree || sending} onClick={send}>
          {sending ? t("report.sending") : t("report.send")}
        </button>
        {backBtn}
      </>
    );

  // ---- done
  return (
    <>
      <h1 className="title" style={{ textAlign: "center" }}>
        {t("done.title")}
      </h1>
      <p
        className="sub"
        style={{ textAlign: "center", color: "var(--accent)" }}
      >
        {t("done.brave")}
      </p>
      <div className="code-box">
        <div className="sub">{t("done.code")}</div>
        <div className="code-big">{formatCode(done.caseCode)}</div>
        <div className="sub" style={{ fontSize: 12 }}>
          {t("done.remember")}
        </div>
        <button
          className="link-btn"
          onClick={readAloud}
          style={{ display: "inline-flex", gap: 6, alignItems: "center" }}
        >
          <IconSpeaker />
          {t("done.readAloud")}
        </button>
      </div>
      <div style={{ fontWeight: 700 }}>{t("done.next")}</div>
      <div className="note">
        {t("done.nextService", { service: serviceName })}
      </div>
      <div className="note">
        {contactMode === "code" && t("done.nextCode")}
        {contactMode === "call" && t("done.nextCall")}
        {contactMode === "trusted" &&
          trusted &&
          t("done.nextTrusted", { name: personName })}
      </div>
      <div className="note">{t("done.next7711")}</div>
      <p className="sub" style={{ textAlign: "center", fontSize: 12 }}>
        {t("done.nothingSaved")}
      </p>
      <button className="big-btn" onClick={home}>
        {t("done.home")}
      </button>
    </>
  );
}
