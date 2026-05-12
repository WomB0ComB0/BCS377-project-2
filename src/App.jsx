import { useEffect, useMemo, useState } from "react";

import MarkdownResponse from "./MarkdownResponse.jsx";

const TOKEN_KEY = "ai-study-coach-token";
const styles = ["step-by-step", "quick summary", "quiz me", "study plan"];

async function apiRequest(path, { method = "GET", token, body } = {}) {
  const response = await fetch(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Something went wrong.");
  }

  return data;
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("signin");
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSignup = mode === "signup";

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const data = await apiRequest(`/api/auth/${mode}`, {
        method: "POST",
        body: form,
      });
      localStorage.setItem(TOKEN_KEY, data.token);
      onAuthenticated(data.user, data.token);
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  return (
    <main className="auth-shell">
      <section className="auth-panel" aria-labelledby="auth-title">
        <div className="brand-mark" aria-hidden="true">
          AI
        </div>
        <div>
          <p className="eyebrow">AI Study Coach</p>
          <h1 id="auth-title">{isSignup ? "Create your account" : "Welcome back"}</h1>
        </div>

        <div className="segmented-control" role="tablist" aria-label="Authentication mode">
          <button
            className={mode === "signin" ? "active" : ""}
            type="button"
            onClick={() => setMode("signin")}
          >
            Sign in
          </button>
          <button
            className={mode === "signup" ? "active" : ""}
            type="button"
            onClick={() => setMode("signup")}
          >
            Sign up
          </button>
        </div>

        <form className="form-stack" onSubmit={handleSubmit}>
          {isSignup && (
            <label>
              Username
              <input
                autoComplete="username"
                value={form.username}
                onChange={(event) => updateField("username", event.target.value)}
                required
              />
            </label>
          )}

          <label>
            Email
            <input
              autoComplete="email"
              type="email"
              value={form.email}
              onChange={(event) => updateField("email", event.target.value)}
              required
            />
          </label>

          <label>
            Password
            <input
              autoComplete={isSignup ? "new-password" : "current-password"}
              minLength={6}
              type="password"
              value={form.password}
              onChange={(event) => updateField("password", event.target.value)}
              required
            />
          </label>

          {error && <p className="form-error">{error}</p>}

          <button className="primary-button" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Working..." : isSignup ? "Create account" : "Sign in"}
          </button>
        </form>
      </section>

      <aside className="auth-aside" aria-label="App preview">
        <div className="preview-strip">
          <span>Math</span>
          <span>Writing</span>
          <span>Biology</span>
        </div>
        <h2>Ask a question, get a focused study response, keep the useful ones nearby.</h2>
        <div className="preview-answer">
          <p className="preview-label">Latest response</p>
          <p>Start with the core idea, work through one example, then test yourself with a variation.</p>
        </div>
      </aside>
    </main>
  );
}

function Dashboard({ user, token, onSignOut }) {
  const [sessions, setSessions] = useState([]);
  const [form, setForm] = useState({
    subject: "Math",
    question: "",
    style: styles[0],
  });
  const [latest, setLatest] = useState(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let ignore = false;

    async function loadSessions() {
      try {
        const data = await apiRequest("/api/sessions", { token });
        if (!ignore) {
          setSessions(data.sessions);
          setLatest(data.sessions[0] || null);
        }
      } catch (apiError) {
        if (!ignore) {
          setError(apiError.message);
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }

    loadSessions();
    return () => {
      ignore = true;
    };
  }, [token]);

  async function handleTutorSubmit(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const data = await apiRequest("/api/tutor", {
        method: "POST",
        token,
        body: form,
      });
      setLatest(data.session);
      setSessions((current) => [data.session, ...current]);
      setForm((current) => ({ ...current, question: "" }));
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  const greeting = useMemo(() => {
    const name = user?.username || "student";
    return `Hi, ${name}`;
  }, [user]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">AI Study Coach</p>
          <h1>{greeting}</h1>
        </div>
        <button className="secondary-button" type="button" onClick={onSignOut}>
          Sign out
        </button>
      </header>

      <section className="dashboard-grid" aria-label="Study dashboard">
        <form className="coach-panel" onSubmit={handleTutorSubmit}>
          <div>
            <p className="eyebrow">Tutor prompt</p>
            <h2>Study request</h2>
          </div>

          <div className="two-column">
            <label htmlFor="subject">
              Subject
              <input
                id="subject"
                value={form.subject}
                onChange={(event) => updateField("subject", event.target.value)}
                required
              />
            </label>

            <label htmlFor="style">
              Style
              <select
                id="style"
                value={form.style}
                onChange={(event) => updateField("style", event.target.value)}
              >
                {styles.map((style) => (
                  <option key={style} value={style}>
                    {style}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label htmlFor="question">
            Question
            <textarea
              id="question"
              value={form.question}
              onChange={(event) => updateField("question", event.target.value)}
              placeholder="How do I solve systems of equations?"
              required
            />
          </label>

          {error && <p className="form-error">{error}</p>}

          <button className="primary-button" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Generating..." : "Ask coach"}
          </button>
        </form>

        <section className="response-panel" aria-live="polite" aria-labelledby="response-title">
          <div>
            <p className="eyebrow">Coach response</p>
            <h2 id="response-title">{latest ? latest.subject : "Ready when you are"}</h2>
          </div>
          {latest ? (
            <>
              <p className="question-line">{latest.question}</p>
              <MarkdownResponse>{latest.response}</MarkdownResponse>
            </>
          ) : (
            <p className="empty-state">
              {isLoading ? "Loading sessions..." : "Your next answer will appear here."}
            </p>
          )}
        </section>
      </section>

      <section className="history-section" aria-labelledby="history-title">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Recent</p>
            <h2 id="history-title">Study sessions</h2>
          </div>
          <span>{sessions.length} saved</span>
        </div>

        {sessions.length > 0 ? (
          <div className="session-list">
            {sessions.map((session) => (
              <button
                className="session-card"
                key={session.id}
                type="button"
                onClick={() => setLatest(session)}
              >
                <span>{session.subject}</span>
                <strong>{session.question}</strong>
                <small>{session.style}</small>
              </button>
            ))}
          </div>
        ) : (
          <p className="empty-state">No saved sessions yet.</p>
        )}
      </section>
    </main>
  );
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [isCheckingSession, setIsCheckingSession] = useState(Boolean(token));

  useEffect(() => {
    let ignore = false;

    async function checkSession() {
      if (!token) {
        setIsCheckingSession(false);
        return;
      }

      try {
        const data = await apiRequest("/api/me", { token });
        if (!ignore) {
          setUser(data.user);
        }
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        if (!ignore) {
          setToken(null);
        }
      } finally {
        if (!ignore) {
          setIsCheckingSession(false);
        }
      }
    }

    checkSession();
    return () => {
      ignore = true;
    };
  }, [token]);

  function handleAuthenticated(nextUser, nextToken) {
    setUser(nextUser);
    setToken(nextToken);
  }

  function handleSignOut() {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setToken(null);
  }

  if (isCheckingSession) {
    return (
      <main className="loading-screen">
        <div className="brand-mark" aria-hidden="true">
          AI
        </div>
      </main>
    );
  }

  if (!token || !user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return <Dashboard user={user} token={token} onSignOut={handleSignOut} />;
}
