// Statistics: only reports where she agreed to be counted. No names, phone numbers or free text.
import { useEffect, useState } from "react";
import { api } from "../api.js";

const LABELS = {
  physical: "Physical",
  sexual: "Sexual",
  emotional: "Emotional",
  economic: "Money / control",
  other: "Other",
  legal: "Legal help",
  health: "Health care",
  counselling: "Someone to talk to",
  shelter: "Safe place to stay",
};
const cell = (v) => (v == null ? "<" : v);

function Bars({ title, group, labelOf = (k) => LABELS[k] || k }) {
  const max = Math.max(1, ...group.rows.map((r) => r.count));
  return (
    <div className="stats-card">
      <h3>{title}</h3>
      {group.rows.length === 0 && <div className="muted">No reports yet.</div>}
      <div className="bars">
        {group.rows.map((r) => (
          <div className="bar-row" key={r.key}>
            <span>{labelOf(r.key)}</span>
            <div className="bar-track">
              <div
                className="bar-fill"
                style={{ width: `${(r.count / max) * 100}%` }}
              />
            </div>
            <b>{r.count}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Stats() {
  const [s, setS] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const load = () =>
      api
        .stats()
        .then((d) => {
          setS(d);
          setError("");
        })
        .catch(() => setError("Could not load statistics."));
    load();
    const id = setInterval(load, 10000); // new reports show up within 10 seconds
    return () => clearInterval(id);
  }, []);

  if (error && !s) return <div className="staff">{error}</div>;
  if (!s) return <div className="staff muted">Loading…</div>;

  const totals = Object.fromEntries(
    s.types.map((k) => [k, s.table.reduce((sum, r) => sum + (r[k] || 0), 0)]),
  );
  const month = (k) =>
    new Date(`${k}-01T00:00:00`).toLocaleDateString("en-GB", {
      month: "short",
      year: "numeric",
    });

  return (
    <div className="staff">
      <h2>Reports — counts only</h2>
      <div
        style={{
          marginTop: 8,
          background: "#e3efec",
          color: "#1d6b5e",
          borderRadius: 10,
          padding: "10px 14px",
          fontWeight: 600,
        }}
      >
        For ministries, UN Women and planners: real-time, anonymous counts, only
        from women who agreed.
      </div>
      <div className="muted" style={{ marginTop: 6 }}>
        {s.note}
      </div>

      <div className="muted">reports she agreed to have counted</div>
      {s.minCount > 1 && (
        <div
          className="note"
          style={{
            marginTop: 8,
            background: "#fdf6ec",
            color: "#7a5a1c",
            borderRadius: 10,
            padding: "8px 12px",
          }}
        ></div>
      )}

      <div style={{ overflowX: "auto", marginTop: 16 }}>
        <table className="stat-table">
          <thead>
            <tr>
              <th>Region</th>
              {s.types.map((k) => (
                <th key={k}>{LABELS[k]}</th>
              ))}
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {s.table.length === 0 && (
              <tr>
                <td colSpan={s.types.length + 2} className="muted">
                  No reports yet.
                </td>
              </tr>
            )}
            {s.table.map((r) => (
              <tr key={r.region}>
                <td>
                  <b>{r.region}</b>
                </td>
                {s.types.map((k) => (
                  <td key={k}>{cell(r[k])}</td>
                ))}
                <td>
                  <b>{cell(r.total)}</b>
                </td>
              </tr>
            ))}
          </tbody>
          {s.table.length > 0 && (
            <tfoot>
              <tr>
                <td>All regions</td>
                {s.types.map((k) => (
                  <td key={k}>{totals[k]}</td>
                ))}
                <td>{s.total ?? "<"}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {s.minCount > 1 && (
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
          “&lt;” = fewer than {s.minCount}, hidden so no one can be identified.
        </div>
      )}

      <div className="stats-grid">
        <Bars title="Help needed" group={s.byHelpType} />
        <Bars title="By month" group={s.byMonth} labelOf={month} />
      </div>
    </div>
  );
}
