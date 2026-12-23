"use client";

import ChangeBox from "./ChangeBox";

const SUGGESTIONS = ["Give me more time", "Make it harder", "Switch it to neon"];

const HEADLINES = { win: "You did it", lose: "Not this time", complete: "Round over" };

export default function ResultStage({ game, result, revision, busy, error, mode, onRevise, onPlay, onNew }) {
  const { spec } = game;

  return (
    <main className="result">
      <section className="result__score">
        <h1 data-testid="result-headline">{HEADLINES[result.outcome]}</h1>
        <p className="result__number" data-testid="result-score">{result.score}</p>
        <dl className="tally">
          {result.stats.map((stat) => (
            <div key={stat.label}>
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="result__revise">
        <ChangeBox title="What should change?" placeholder="Give me more time" suggestions={SUGGESTIONS} revision={revision} busy={busy} error={error} onRevise={onRevise} />

        <div className="answers">
          <button type="button" className="button button--go" onClick={() => onPlay(mode)}>
            {revision ? "Play the new version" : "Play again"}
          </button>
          <button type="button" className="text-button" onClick={onNew}>
            Back to all games
          </button>
        </div>
        <details className="spec-json">
          <summary>GameSpec</summary>
          <pre>{JSON.stringify(spec, null, 2)}</pre>
        </details>
      </section>
    </main>
  );
}
