// The disguise: a real, working weather page for Addis Ababa (Open-Meteo, free, no key).
// The big weather picture is the secret button:
//   tap it 3 times quickly  -> onOpenHelp()
//   hold it for 2 seconds   -> "Updating forecast…" for 5 s (tap Stop to cancel),
//                              then onSilentAlert() sends the texts and the bar says
//                              "Forecast updated ✓" only if they were really sent.
import { useEffect, useRef, useState } from "react";
import { useLang, localeFor } from "../i18n.js";
import { WeatherArt } from "../icons.jsx";
import { buzz } from "../a11y.js";

const URL =
  "https://api.open-meteo.com/v1/forecast?latitude=9.03&longitude=38.74" +
  "&current=temperature_2m,weather_code&hourly=temperature_2m,weather_code" +
  "&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=Africa%2FAddis_Ababa&forecast_days=6";

// WMO weather codes -> picture + words
function kindOf(code) {
  if (code === 0) return ["clear", "weather.clear"];
  if (code === 1 || code === 2) return ["partly", "weather.mostlySunny"];
  if (code === 3) return ["cloudy", "weather.cloudy"];
  if (code === 45 || code === 48) return ["fog", "weather.fog"];
  if (code >= 95) return ["storm", "weather.storm"];
  if (code >= 51) return ["rain", "weather.rain"];
  return ["partly", "weather.unknown"];
}

const TAP_WINDOW_MS = 1200;
const HOLD_MS = 2000;
const CANCEL_WINDOW_MS = 5000; // time she has to tap Stop after an accidental hold

export default function Weather({ onOpenHelp, onSilentAlert }) {
  const { t, lang } = useLang();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const taps = useRef([]);
  const keyboardOrReader = useRef(false);
  const holdTimer = useRef(null);
  const held = useRef(false);
  const sendTimer = useRef(null);
  const hideTimer = useRef(null);
  const [pressed, setPressed] = useState(false);
  const [toast, setToast] = useState(null); // null | updating | updated | stopped | failed

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(URL, { referrerPolicy: "no-referrer" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => {
          if (alive) {
            setData(d);
            setFailed(false);
          }
        })
        .catch(() => alive && setFailed(true));
    load();
    const id = setInterval(load, 15 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  useEffect(
    () => () => {
      clearTimeout(holdTimer.current);
      clearTimeout(sendTimer.current);
      clearTimeout(hideTimer.current);
    },
    [],
  );

  const showThenHide = (state, ms) => {
    setToast(state);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setToast(null), ms);
  };

  const startAlert = () => {
    if (toast === "updating") return;
    clearTimeout(hideTimer.current);
    setToast("updating");
    sendTimer.current = setTimeout(async () => {
      sendTimer.current = null;
      let ok = false;
      try {
        ok = await onSilentAlert();
      } catch {
        ok = false;
      }
      showThenHide(ok ? "updated" : "failed", 2500);
    }, CANCEL_WINDOW_MS);
  };

  const stopAlert = () => {
    clearTimeout(sendTimer.current);
    sendTimer.current = null;
    showThenHide("stopped", 1500);
  };

  const onPointerDown = () => {
    held.current = false;
    setPressed(true);
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      held.current = true;
      taps.current = [];
      setPressed(false);
      buzz("hold");
      startAlert();
    }, HOLD_MS);
  };
  const onPointerUp = () => {
    clearTimeout(holdTimer.current);
    setPressed(false);
  };

  // Taps are counted on "click", which fires for a finger, a mouse, the Enter key and a
  // screen reader's double-tap alike. Screen readers are slower, so they get a longer window.
  const onClick = () => {
    if (held.current) {
      held.current = false;
      return;
    } // the release after a hold isn't a tap
    const now = Date.now();
    const windowMs = keyboardOrReader.current ? 3000 : TAP_WINDOW_MS;
    taps.current = [...taps.current.filter((x) => now - x < windowMs), now];
    if (taps.current.length >= 3) {
      taps.current = [];
      onOpenHelp();
    }
  };

  // Keyboard: hold Enter or Space for 2 seconds = silent alert
  const onKeyDown = (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    keyboardOrReader.current = true;
    if (e.repeat) {
      e.preventDefault();
      return;
    }
    onPointerDown();
  };
  const onKeyUp = (e) => {
    if (e.key === "Enter" || e.key === " ") onPointerUp();
  };
  const onPointerCancel = () => {
    clearTimeout(holdTimer.current);
    setPressed(false);
  };

  const locale = localeFor(lang);
  const now = new Date();
  const dateText = now.toLocaleDateString(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Africa/Addis_Ababa",
  });

  const code = data?.current?.weather_code;
  const [kind, descKey] = kindOf(code ?? 1);
  const temp = data ? Math.round(data.current.temperature_2m) : null;
  const hi = data ? Math.round(data.daily.temperature_2m_max[0]) : null;
  const lo = data ? Math.round(data.daily.temperature_2m_min[0]) : null;

  // next 5 hours, every 2 hours, starting now
  let hours = [];
  if (data) {
    const nowIso = data.current.time.slice(0, 13);
    const start = Math.max(
      0,
      data.hourly.time.findIndex((x) => x.slice(0, 13) === nowIso),
    );
    hours = [0, 2, 4, 6, 8]
      .map((o, i) => ({
        label:
          i === 0
            ? t("weather.now")
            : data.hourly.time[start + o]?.slice(11, 16),
        temp: Math.round(data.hourly.temperature_2m[start + o]),
      }))
      .filter((h) => h.label && !Number.isNaN(h.temp));
  }

  return (
    <div className="weather">
      <div>
        <div className="w-city">
          {lang === "am" ? "አዲስ አበባ" : "Addis Ababa"}
        </div>
      </div>
      <div className="w-date">{dateText}</div>

      <div className="w-now">
        <button
          type="button"
          className="w-icon"
          style={{
            transform: pressed ? "scale(.94)" : "none",
            transition: "transform .3s",
          }}
          aria-label={t(descKey)}
          onPointerDown={(e) => {
            keyboardOrReader.current = e.pointerType === "" || e.detail === 0;
            onPointerDown();
          }}
          onPointerUp={onPointerUp}
          onClick={(e) => {
            if (e.detail === 0) keyboardOrReader.current = true;
            onClick();
          }}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          onPointerLeave={onPointerCancel}
          onPointerCancel={onPointerCancel}
          onContextMenu={(e) => e.preventDefault()}
        >
          <WeatherArt kind={kind} />
        </button>
        <div>
          <div className="w-temp">{temp != null ? `${temp}°` : "—"}</div>
          <div className="w-desc">
            {data
              ? `${t(descKey)} · ${t("weather.hl", { h: hi, l: lo })}`
              : t(failed ? "weather.offline" : "loading")}
          </div>
        </div>
      </div>

      {hours.length > 0 && (
        <div className="w-card w-hours">
          {hours.map((h) => (
            <div key={h.label}>
              {h.label}
              <b>{h.temp}°</b>
            </div>
          ))}
        </div>
      )}

      {data && (
        <div className="w-card">
          {data.daily.time.slice(0, 5).map((day, i) => {
            const [dk] = kindOf(data.daily.weather_code[i]);
            const name =
              i === 0
                ? t("weather.today")
                : new Date(`${day}T12:00:00`).toLocaleDateString(locale, {
                    weekday: "long",
                  });
            return (
              <div className="w-day" key={day}>
                <span>{name}</span>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{ width: 22, height: 22, display: "inline-block" }}
                  >
                    <svg
                      viewBox="0 0 100 100"
                      width="22"
                      height="22"
                      aria-hidden="true"
                    >
                      <circle
                        cx="50"
                        cy="50"
                        r={dk === "clear" || dk === "partly" ? 22 : 0}
                        fill="#F2C94C"
                      />
                      {dk !== "clear" && (
                        <path
                          d="M30 78h44a16 16 0 0 0 0-32 22 22 0 0 0-42-4 18 18 0 0 0-2 36z"
                          fill="#fff"
                          stroke="#b8c7cf"
                          strokeWidth="4"
                        />
                      )}
                    </svg>
                  </span>
                  {Math.round(data.daily.temperature_2m_max[i])}° /{" "}
                  {Math.round(data.daily.temperature_2m_min[i])}°
                </span>
              </div>
            );
          })}
        </div>
      )}

      {toast && (
        <div className="w-toast" role="status">
          {toast === "updating" && (
            <>
              <span>{t("weather.updating")}</span>
              <span className="w-toast-bar">
                <i />
              </span>
              <button
                type="button"
                className="w-toast-stop"
                onClick={stopAlert}
              >
                {t("weather.stop")}
              </button>
            </>
          )}
          {toast === "updated" && <span>{t("weather.updated")}</span>}
          {toast === "stopped" && <span>{t("weather.stopped")}</span>}
          {toast === "failed" && <span>{t("weather.failed")}</span>}
        </div>
      )}
    </div>
  );
}
