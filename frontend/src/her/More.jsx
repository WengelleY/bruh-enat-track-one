import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useLang, LANGUAGES } from "../i18n.js";
import { errText } from "./screens.jsx";

const MESSAGES = ["call_me", "come_get_me", "call_police"];

// ---------- bottom sheet: Trusted person / Check / How to use / Language / Delete ----------
export function MoreSheet({ go, onClose, onDeleted, largeText, setLargeText }) {
  const { t, lang } = useLang();
  const langName = LANGUAGES.find((l) => l.code === lang)?.name;

  async function del() {
    if (!window.confirm(t("more.deleteConfirm"))) return;
    try {
      await api.deleteMyData();
      onDeleted?.();
    } catch {
      /* nothing saved locally anyway */
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="sheet-handle" />
        <button className="menu-card" onClick={() => go("trusted")}>
          <span className="mc-title">{t("more.trusted")}</span>
        </button>
        <button className="menu-card" onClick={() => go("check")}>
          <span className="mc-title">{t("more.check")}</span>
        </button>
        <button className="menu-card" onClick={() => go("howto")}>
          <span className="mc-title">{t("more.howto")}</span>
        </button>
        <button className="menu-card" onClick={() => go("language")}>
          <span className="mc-title">
            {t("more.language")}: {langName}
          </span>
        </button>
        <button
          className="menu-card"
          role="switch"
          aria-checked={largeText}
          onClick={() => setLargeText(!largeText)}
        >
          <span className="mc-title" style={{ flex: 1 }}>
            {t("more.largeText")}
          </span>
          <span className={`chip ${largeText ? "on" : ""}`}>
            {largeText ? t("on") : t("off")}
          </span>
        </button>
        <button className="menu-card" onClick={del}>
          <span className="mc-title" style={{ color: "#ffb4ab" }}>
            {t("more.delete")}
          </span>
        </button>
        <button className="link-btn" onClick={onClose}>
          {t("close")}
        </button>
      </div>
    </div>
  );
}

// ---------- Trusted person ----------
export function Trusted({ back }) {
  const { t } = useLang();
  const [myName, setMyName] = useState("");
  const [nameSaved, setNameSaved] = useState(false);
  const [list, setList] = useState([]);
  const [label, setLabel] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("call_me");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .getProfile()
      .then((p) => setMyName(p.displayName || ""))
      .catch(() => {});
    api
      .listContacts()
      .then(setList)
      .catch((e) => setError(errText(t, e)));
  }, [t]);

  async function saveName() {
    try {
      await api.setProfile(myName);
      setNameSaved(true);
      setTimeout(() => setNameSaved(false), 2000);
    } catch (e) {
      setError(errText(t, e));
    }
  }

  async function add() {
    setError("");
    setBusy(true);
    try {
      if (myName.trim()) await api.setProfile(myName);
      const c = await api.addContact({ label, phone, message });
      setList((l) => [...l, c]);
      setLabel("");
      setPhone("");
      setMessage("call_me");
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setBusy(false);
    }
  }

  async function changeMessage(c, m) {
    try {
      const updated = await api.updateContact(c.id, { message: m });
      setList((l) => l.map((x) => (x.id === c.id ? updated : x)));
    } catch (e) {
      setError(errText(t, e));
    }
  }

  async function remove(c) {
    try {
      await api.removeContact(c.id);
      setList((l) =>
        l
          .filter((x) => x.id !== c.id)
          .map((x, i) => ({ ...x, position: i + 1 })),
      );
    } catch (e) {
      setError(errText(t, e));
    }
  }

  return (
    <>
      <h1 className="title">{t("trusted.title")}</h1>
      <p className="sub">{t("trusted.sub")}</p>

      <div className="field">
        <label htmlFor="me">{t("trusted.yourName")}</label>
        <div className="row">
          <input
            id="me"
            className="input"
            style={{ flex: 3 }}
            value={myName}
            maxLength={30}
            autoComplete="off"
            onChange={(e) => setMyName(e.target.value)}
          />
          <button className="ghost-btn" style={{ flex: 1 }} onClick={saveName}>
            {nameSaved ? "✓" : t("save")}
          </button>
        </div>
      </div>

      <div style={{ fontWeight: 700, marginTop: 6 }}>{t("trusted.list")}</div>
      {list.length === 0 && <div className="sub">{t("trusted.empty")}</div>}
      {list.length > 0 && (
        <div className="sub" style={{ fontSize: 12 }}>
          {t("trusted.hiddenNote")}
        </div>
      )}
      {list.map((c) => (
        <div className="place" key={c.id}>
          <div
            className="toolbar"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <div className="place-name">
                {t("trusted.person", { n: c.position })}
              </div>
              <div className="sub" style={{ fontSize: 13 }}>
                ••• ••• ••{c.phoneEnd}
              </div>
            </div>
            <button
              className="link-btn"
              style={{ color: "#ffb4ab" }}
              onClick={() => remove(c)}
            >
              {t("trusted.remove")}
            </button>
          </div>
          <div className="chips">
            {MESSAGES.map((m) => (
              <button
                key={m}
                className={`chip ${c.message === m ? "on" : ""}`}
                onClick={() => changeMessage(c, m)}
              >
                {t(`msg.${m}`)}
              </button>
            ))}
          </div>
        </div>
      ))}

      {list.length < 6 && (
        <>
          <div style={{ fontWeight: 700, marginTop: 6 }}>
            {t("trusted.add")}
          </div>
          <div className="field">
            <label htmlFor="tn">{t("trusted.name")}</label>
            <input
              id="tn"
              className="input"
              value={label}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="tp">{t("trusted.phone")}</label>
            <input
              id="tp"
              className="input"
              inputMode="tel"
              value={phone}
              autoComplete="off"
              placeholder="09…"
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="field">
            <label>{t("trusted.message")}</label>
            <div className="chips">
              {MESSAGES.map((m) => (
                <button
                  key={m}
                  className={`chip ${message === m ? "on" : ""}`}
                  onClick={() => setMessage(m)}
                >
                  {t(`msg.${m}`)}
                </button>
              ))}
            </div>
          </div>
          {error && <div className="error">{error}</div>}
          {saved && <div className="note ok">{t("trusted.saved")}</div>}
          <button
            className="big-btn"
            disabled={busy || !label.trim() || !phone.trim()}
            onClick={add}
          >
            {t("save")}
          </button>
        </>
      )}
      <button className="link-btn" onClick={back}>
        ← {t("back")}
      </button>
    </>
  );
}

// ---------- How to use ----------
export function HowTo({ back }) {
  const { t } = useLang();
  return (
    <>
      <h1 className="title">{t("howto.title")}</h1>
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <div className="note" key={n} style={{ display: "flex", gap: 10 }}>
          <b style={{ color: "var(--accent)" }}>{n}</b>
          <span>{t(`howto.${n}`)}</span>
        </div>
      ))}
      <div className="spacer" />
      <button className="link-btn" onClick={back}>
        ← {t("back")}
      </button>
    </>
  );
}

// ---------- Language ----------
export function Language({ back }) {
  const { t, lang, setLang } = useLang();
  return (
    <>
      <h1 className="title">{t("lang.title")}</h1>
      {LANGUAGES.map((l) => (
        <button
          key={l.code}
          className={`option ${lang === l.code ? "selected" : ""}`}
          onClick={() => setLang(l.code)}
        >
          {l.name}
          {!l.ready && <span className="opt-sub">{t("lang.pending")}</span>}
        </button>
      ))}
      <div className="spacer" />
      <button className="link-btn" onClick={back}>
        ← {t("back")}
      </button>
    </>
  );
}
