"use client";

import { useState, useEffect } from "react";
import AgentGraph from "../components/AgentGraph";

// ── Confidence helpers ────────────────────────────────────────────────────────
function confidenceTier(score) {
  if (score >= 75) return "high";
  if (score >= 50) return "medium";
  return "low";
}



export default function Home() {
  const [goal, setGoal]       = useState("");
  const [loading, setLoading] = useState(false);
  const [logs, setLogs]       = useState([]);
  const [result, setResult]   = useState(null);
  const [error, setError]     = useState(null);
  const [activeNode, setActiveNode] = useState(null);

  // Auto-scroll logic for logs could be added here if desired

  const handleRun = () => {
    if (!goal.trim() || loading) return;
    
    setLoading(true);
    setResult({}); // Initialize empty object for progressive rendering
    setError(null);
    setLogs([]);
    setActiveNode("planner"); // Start with planner node active

    const eventSource = new EventSource("/api/run?goal=" + encodeURIComponent(goal.trim()));

    eventSource.addEventListener("log", (e) => {
      const data = JSON.parse(e.data);
      setLogs((prev) => [...prev, { id: Date.now() + Math.random(), label: data.message }]);
    });

    eventSource.addEventListener("planner_done", (e) => {
      const { plan } = JSON.parse(e.data);
      setResult((prev) => ({ ...prev, plan }));
      setActiveNode("strategy");
    });

    eventSource.addEventListener("strategies_done", (e) => {
      const { strategies } = JSON.parse(e.data);
      setResult((prev) => ({ ...prev, strategies }));
      setActiveNode("selection");
    });

    eventSource.addEventListener("strategy_selected", (e) => {
      const { selectedStrategy, selectionReason } = JSON.parse(e.data);
      setResult((prev) => ({ ...prev, selectedStrategy, selectionReason }));
      setActiveNode("execution");
    });

    eventSource.addEventListener("execution_done", (e) => {
      const { result: initialResult } = JSON.parse(e.data);
      setResult((prev) => ({ ...prev, initialResult }));
      setActiveNode("critic");
    });

    eventSource.addEventListener("critic_done", (e) => {
      setActiveNode("execution");
    });

    eventSource.addEventListener("iteration_done", (e) => {
      const iterData = JSON.parse(e.data);
      setResult((prev) => {
        const iterations = prev.iterations || [];
        return { ...prev, iterations: [...iterations, iterData] };
      });
      setActiveNode("critic");
    });

    eventSource.addEventListener("complete", (e) => {
      const { finalResult } = JSON.parse(e.data);
      setResult((prev) => ({ ...prev, finalResult }));
      setActiveNode("final");
      setLoading(false);
      eventSource.close();
    });

    eventSource.addEventListener("error", (e) => {
      let msg = "Connection lost or stream error.";
      try {
        if (e.data) {
          const parsed = JSON.parse(e.data);
          if (parsed.message) msg = parsed.message;
        }
      } catch (err) {}
      
      setError(msg);
      setActiveNode(null);
      setLoading(false);
      eventSource.close();
    });
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) handleRun();
  };

  return (
    <div className="page-wrapper">
      <div className="container">

        {/* ── Header ──────────────────────────────────────────────────────── */}
        <header className="header">
          <div className="header-badge">
            <div className="pulse-dot" />
            Real-Time SSE Streaming · Multi-Agent AI
          </div>
          <h1>Autonomous Execution Engine</h1>
          <p>
            Enter any goal. AEE plans, generates strategies, selects the best,
            then iteratively refines its output — streaming live to your browser.
          </p>
        </header>

        {/* ── Input ───────────────────────────────────────────────────────── */}
        <div className="card">
          <div className="card-title">Your Goal</div>
          <div className="input-group">
            <textarea
              id="goal-input"
              className="goal-input"
              placeholder="e.g. Create a go-to-market strategy for an AI-powered coding assistant..."
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
              aria-label="Goal input"
            />
            <button
              id="run-btn"
              className="btn-run"
              onClick={handleRun}
              disabled={loading || !goal.trim()}
              aria-label="Run AEE"
            >
              {loading ? <><div className="spinner" /> Running…</> : <>▶ Run AEE</>}
            </button>
          </div>
          <p style={{ marginTop: "10px", fontSize: "12px", color: "var(--text-muted)" }}>
            Tip: Press{" "}
            <kbd style={{ fontFamily: "var(--font-mono)", background: "var(--bg-surface)", padding: "1px 5px", borderRadius: "3px", border: "1px solid var(--border)" }}>
              Ctrl+Enter
            </kbd>{" "}
            to run
          </p>
        </div>

        {/* ── Visual Agent Pipeline ────────────────────────────────────────── */}
        <div className="card" style={{ padding: "16px" }}>
          <div className="card-title" style={{ marginBottom: "12px" }}>
            Autonomous Architecture
          </div>
          <AgentGraph activeNode={activeNode} />
        </div>

        {/* ── Pipeline Logs ────────────────────────────────────────────────── */}
        {logs.length > 0 && (
          <div className="card">
            <div className="card-title">Live Event Stream</div>
            <ul className="log-list" role="log" aria-live="polite">
              {logs.map((log, i) => {
                const isActive = loading && i === logs.length - 1;
                return (
                  <li key={log.id} className={`log-item ${isActive ? "active" : "done"}`}>
                    <span>{isActive ? "•" : "✓"}</span>
                    {log.label}
                    {isActive && <div className="spinner" style={{ marginLeft: "auto" }} />}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* ── Error ───────────────────────────────────────────────────────── */}
        {error && (
          <div className="error-box" role="alert">

            <div><strong>Pipeline Error</strong><br />{error}</div>
          </div>
        )}

        {/* ── Results ─────────────────────────────────────────────────────── */}
        {result && (
          <div className="results-grid" style={{ marginTop: "8px" }}>

            {/* 1 · Plan */}
            {result.plan && (
              <div className="card">
                <div className="section-header">

                  <span className="section-label">Execution Plan</span>
                  <span className="tag tag-blue">{result.plan.steps.length} steps</span>
                </div>
                <ol className="steps-list">
                  {result.plan.steps.map((step, i) => (
                    <li key={i} className="step-item">
                      <div className="step-num">{i + 1}</div>
                      <span className="step-text">
                        {typeof step === "string" 
                          ? step 
                          : step.action 
                            ? `${step.action}${step.description ? `: ${step.description}` : ""}`
                            : JSON.stringify(step)}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* 2 · Strategies */}
            {result.strategies && (
              <div className="card">
                <div className="section-header">

                  <span className="section-label">Strategies Generated</span>
                  <span className="tag tag-yellow">{result.strategies.length} options</span>
                </div>
                <div className="strategies-grid">
                  {result.strategies.map((s) => {
                    const isSelected = s.id === result.selectedStrategy?.id;
                    return (
                      <div key={s.id} className={`strategy-card${isSelected ? " selected" : ""}`}>
                        {isSelected && <div className="selected-badge">✓ Selected</div>}
                        <div className="strategy-id-badge">{s.id}</div>
                        <div className="strategy-name">{s.name}</div>
                        <div className="strategy-desc">{s.description}</div>
                      </div>
                    );
                  })}
                </div>
                {result.selectionReason && (
                  <div className="selection-reason-box">

                    <div>
                      <div className="selection-reason-label">
                        Why "{result.selectedStrategy?.name}" was chosen
                      </div>
                      <div className="selection-reason-text">{result.selectionReason}</div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3 · Refinement Iterations */}
            {result.iterations && result.iterations.length > 0 && (
              <div className="card">
                <div className="section-header">

                  <span className="section-label">
                    Refinement Iterations
                  </span>
                  <span className="tag tag-green">{result.iterations.length} passes</span>
                </div>

                <div className="iterations-list">
                  {result.iterations.map((iter, idx) => {
                    // For live streaming, it is "final" only if it's the last iteration AND the loading has completed
                    const isFinal = !loading && idx === result.iterations.length - 1;
                    const tier     = confidenceTier(iter.confidence);


                    return (
                      <div
                        key={iter.iteration}
                        className={`iteration-card${isFinal ? " final-iter" : ""}`}
                      >
                        {/* Header row */}
                        <div className="iteration-header">
                          <span className="iteration-label">
                            {isFinal ? "" : ""}Iteration {iter.iteration}
                            {isFinal ? " — Final" : ""}
                          </span>
                          <span className={`confidence-badge ${tier}`}>
                            Confidence: {iter.confidence}%
                          </span>
                          {isFinal && (
                            <span className="tag tag-green" style={{ marginLeft: "auto" }}>
                              Best version
                            </span>
                          )}
                        </div>

                        {/* Progress bar */}
                        <div className="confidence-bar-wrap">
                          <div
                            className={`confidence-bar-fill ${tier}`}
                            style={{ width: `${iter.confidence}%` }}
                          />
                        </div>

                        {/* Issues + Improvements */}
                        <div className="iter-details">
                          <div>
                            <div className="iter-col-title issues">
                              Issues ({iter.issues.length})
                            </div>
                            <ul className="iter-list">
                              {iter.issues.length === 0 ? (
                                <li style={{ color: "var(--text-muted)", fontSize: "12px" }}>None</li>
                              ) : iter.issues.slice(0, 3).map((issue, i) => (
                                <li key={i}>
                                  <div className="iter-bullet red" />
                                  {issue}
                                </li>
                              ))}
                              {iter.issues.length > 3 && (
                                <li style={{ color: "var(--text-muted)", fontSize: "11px" }}>
                                  +{iter.issues.length - 3} more…
                                </li>
                              )}
                            </ul>
                          </div>
                          <div>
                            <div className="iter-col-title improvements">
                              Improvements ({iter.improvements.length})
                            </div>
                            <ul className="iter-list">
                              {iter.improvements.length === 0 ? (
                                <li style={{ color: "var(--text-muted)", fontSize: "12px" }}>None</li>
                              ) : iter.improvements.slice(0, 3).map((imp, i) => (
                                <li key={i}>
                                  <div className="iter-bullet green" />
                                  {imp}
                                </li>
                              ))}
                              {iter.improvements.length > 3 && (
                                <li style={{ color: "var(--text-muted)", fontSize: "11px" }}>
                                  +{iter.improvements.length - 3} more…
                                </li>
                              )}
                            </ul>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4 · Final Result */}
            {result.finalResult && (
              <div className="card final-card">
                <div className="section-header">

                  <span className="section-label">Final Refined Result</span>
                  <span className="tag tag-purple">
                    v{(result.iterations?.length ?? 0) + 1} · {result.iterations?.length ?? 0} refinement{result.iterations?.length !== 1 ? "s" : ""}
                  </span>
                  {result.iterations?.length > 0 && (
                    <span
                      className={`confidence-badge ${confidenceTier(result.iterations[result.iterations.length - 1].confidence)}`}
                      style={{ marginLeft: "auto" }}
                    >

                      {result.iterations[result.iterations.length - 1].confidence}% confidence
                    </span>
                  )}
                </div>
                <pre className="result-box">
                  {result.finalResult.result}
                </pre>
              </div>
            )}

          </div>
        )}

        {/* ── Footer ──────────────────────────────────────────────────────── */}
        <footer className="footer">
          Autonomous Execution Engine · Plan → Strategise → Select → Execute → Iterate × 3 → Refine
        </footer>
      </div>
    </div>
  );
}
