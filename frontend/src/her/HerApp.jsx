// Her side. Everything happens on ONE URL: screens are React state, so the browser history
// only ever shows the weather page.
import { useCallback, useEffect, useRef, useState } from "react";
import { api, getCoords } from "../api.js";
import { speak, stopSpeaking, buzz } from "../a11y.js";
import { IconSpeaker } from "../icons.jsx";
import { useLang } from "../i18n.js";
import { IconLock, IconMenu, IconX } from "../icons.jsx";
import Weather from "./Weather.jsx";
import Report from "./Report.jsx";
import { Home, Tell, Find, Places, Emergency, Check } from "./screens.jsx";
import { MoreSheet, Trusted, HowTo, Language } from "./More.jsx";

// Leave immediately. replace() adds no history entry, so Back can't return here.
export function quickExit() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
  window.location.replace(
    "https://www.google.com/search?q=weather+addis+ababa",
  );
}

// Tell the demo's "Trusted person's phone" tab what was sent (no effect outside the demo).
function announceSms(result) {
  if (result?.messages?.length) {
    window.dispatchEvent(
      new CustomEvent("demo:sms", {
        detail: { sentAt: result.sentAt, messages: result.messages },
      }),
    );
  }
}

export default function HerApp({ onExit = quickExit }) {
  const { t, lang } = useLang();
  const [stack, setStack] = useState([]); // [] = weather page
  const [sheet, setSheet] = useState(false);
  const escTimes = useRef([]);
  const bodyRef = useRef(null);
  const [reading, setReading] = useState(false);
  const [readMsg, setReadMsg] = useState("");
  const [largeText, setLargeTextState] = useState(() => {
    try {
      return localStorage.getItem("weather_text") === "large";
    } catch {
      return false;
    }
  });
  const setLargeText = (on) => {
    setLargeTextState(on);
    try {
      on
        ? localStorage.setItem("weather_text", "large")
        : localStorage.removeItem("weather_text");
    } catch {
      /* ignore */
    }
  };

  // Stop reading when the screen changes
  useEffect(() => {
    stopSpeaking();
    setReading(false);
    setReadMsg("");
  }, [stack, lang]);

  async function readPage() {
    if (reading) {
      stopSpeaking();
      setReading(false);
      return;
    }
    const text = bodyRef.current?.innerText || "";
    const result = await speak(text, lang);
    if (result === "ok") {
      setReading(true);
      setReadMsg("");
      // flip the button back when the phone finishes reading
      const check = setInterval(() => {
        if (!window.speechSynthesis?.speaking) {
          setReading(false);
          clearInterval(check);
        }
      }, 500);
    } else {
      setReadMsg(
        t(result === "no-voice" ? "a11y.noVoice" : "a11y.unsupported"),
      );
    }
  }

  const screen = stack[stack.length - 1];
  const go = useCallback((name, params = {}) => {
    setSheet(false);
    setStack((s) => [...s, { name, params }]);
  }, []);
  const back = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const home = useCallback(() => setStack([{ name: "home", params: {} }]), []);
  const toWeather = useCallback(() => {
    setSheet(false);
    setStack([]);
  }, []);

  // Esc pressed 3 times within 1.5 s -> exit
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      const now = Date.now();
      escTimes.current = [
        ...escTimes.current.filter((x) => now - x < 1500),
        now,
      ];
      if (escTimes.current.length >= 3) {
        escTimes.current = [];
        onExit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onExit]);

  // Hold the weather icon -> (after the 5-second "Updating forecast…" window) silent alert.
  // Returns true only if at least one text was really sent, so the page says "Forecast updated ✓".
  const silentAlert = useCallback(async () => {
    try {
      const coords = await getCoords();
      const r = await api.sendAlert("silent", coords);
      announceSms(r);
      if (r.sent > 0) buzz("sent"); // double buzz: a blind user knows it worked
      return r.sent > 0;
    } catch {
      return false;
    }
  }, []);

  if (!screen)
    return (
      <Weather onOpenHelp={() => go("home")} onSilentAlert={silentAlert} />
    );

  const props = { go, back, home, params: screen.params };
  let body;
  switch (screen.name) {
    case "home":
      body = <Home {...props} />;
      break;
    case "tell":
      body = <Tell {...props} />;
      break;
    case "find":
      body = <Find key={JSON.stringify(screen.params)} {...props} />;
      break;
    case "places":
      body = <Places {...props} />;
      break;
    case "report":
      body = <Report {...props} />;
      break;
    case "emergency":
      body = (
        <Emergency
          {...props}
          onAlertSent={(r) => {
            announceSms(r);
            if (r.sent > 0) buzz("sent");
          }}
        />
      );
      break;
    case "check":
      body = <Check {...props} />;
      break;
    case "trusted":
      body = <Trusted {...props} />;
      break;
    case "howto":
      body = <HowTo {...props} />;
      break;
    case "language":
      body = <Language {...props} />;
      break;
    default:
      body = <Home {...props} />;
  }

  return (
    <div
      className={`her ${largeText ? "large" : ""}`}
      style={{ position: "relative" }}
    >
      <div className="her-top">
        <button className="pill-btn" onClick={onExit} aria-label={t("exit")}>
          <IconX />
          {t("exit")}
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="pill-btn"
            onClick={readPage}
            aria-label={reading ? t("a11y.stop") : t("a11y.read")}
            aria-pressed={reading}
          >
            <IconSpeaker />
            {reading ? "■" : ""}
          </button>
          <button className="pill-btn" onClick={() => setSheet(true)}>
            <IconMenu />
            {t("more")}
          </button>
        </div>
      </div>
      <div className="saved-note">
        <IconLock />
        {t("nothingSaved")}
      </div>
      {readMsg && (
        <div className="note warn" style={{ margin: "0 16px" }} role="status">
          {readMsg}
        </div>
      )}
      <div className="her-body" key={stack.length} ref={bodyRef}>
        {body}
      </div>
      {sheet && (
        <MoreSheet
          go={go}
          onClose={() => setSheet(false)}
          onDeleted={toWeather}
          largeText={largeText}
          setLargeText={setLargeText}
        />
      )}
    </div>
  );
}
