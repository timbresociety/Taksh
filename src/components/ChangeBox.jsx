"use client";

import { useState } from "react";

function formatValue(value, unit) {
  if (typeof value === "string") return value;
  if (unit === "ms") return `${(value / 1000).toFixed(1)} s`;
  return `${Number(value.toFixed(2))}${unit ? ` ${unit}` : ""}`;
}

export function MissingNote({ missing }) {
  if (!missing?.length) return null;
  return <p className="missing-note" data-testid="missing">Not in Taksh yet: {missing.join(", ")}. This is the closest we have.</p>;
}

// Asks for a change in plain words, then says what really changed. Used before a game and after it.
export default function ChangeBox({ title, placeholder, suggestions, revision, busy, error, onRevise }) {
  const [request, setRequest] = useState("");
  return (
    <div className="change-box">
      <h2>{title}</h2>
      <form
        className="inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (request.trim()) onRevise(request.trim());
        }}
      >
        <label className="visually-hidden" htmlFor="revision">
          Change to make
        </label>
        <input id="revision" value={request} maxLength={300} placeholder={placeholder} onChange={(event) => setRequest(event.target.value)} />
        <button className="button" type="submit" disabled={Boolean(busy) || !request.trim()}>
          {busy ?? "Change it"}
        </button>
      </form>
      <div className="examples">
        {suggestions.map((suggestion) => (
          <button key={suggestion} type="button" className="chip" onClick={() => setRequest(suggestion)}>
            {suggestion}
          </button>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {revision && (
        <div className="revision" data-testid="revision" role="status">
          <p>{revision.changeSummary}</p>
          <MissingNote missing={revision.missing} />
          {revision.comparison.changes.length > 0 && (
            <table className="controls">
              <thead>
                <tr>
                  <th scope="col">Measured</th>
                  <th scope="col">Before</th>
                  <th scope="col">Now</th>
                </tr>
              </thead>
              <tbody>
                {revision.comparison.changes.map((change) => (
                  <tr key={change.key}>
                    <td>{change.label}</td>
                    <td>{formatValue(change.before, change.unit)}</td>
                    <td>{formatValue(change.after, change.unit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
