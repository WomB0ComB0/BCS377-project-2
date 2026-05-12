import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import inject from "light-my-request";

import { createApp } from "./app.js";
import { buildTutorPrompt } from "./gemini.js";

async function startServer(t, options = {}) {
  const databasePath = path.join(tmpdir(), `study-coach-${randomUUID()}.sqlite`);
  const app = createApp({
    databasePath,
    jwtSecret: "test-secret",
    generateTutorResponse:
      options.generateTutorResponse ??
      (async ({ subject, question, style }) =>
        `Mock ${style} help for ${subject}: ${question}`),
    seedTestUser: options.seedTestUser,
  });

  t.after(() => {
    app.locals.db?.close();
    rmSync(databasePath, { force: true });
  });

  async function request(method, url, body, token) {
    const response = await inject(app, {
      method,
      url,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      payload: body,
    });

    return {
      status: response.statusCode,
      body: response.payload ? JSON.parse(response.payload) : null,
    };
  }

  return { request };
}

async function signUp(request, overrides = {}) {
  const payload = {
    username: "student",
    email: "student@example.com",
    password: "secret123",
    ...overrides,
  };
  const response = await request("POST", "/api/auth/signup", payload);
  assert.equal(response.status, 201);
  return response.body;
}

test("signup creates a user, returns a token, and protects password hashes", async (t) => {
  const { request } = await startServer(t);

  const signup = await signUp(request);
  assert.equal(signup.user.username, "student");
  assert.equal(signup.user.email, "student@example.com");
  assert.ok(signup.token);
  assert.equal(signup.user.password_hash, undefined);

  const me = await request("GET", "/api/me", undefined, signup.token);
  assert.equal(me.status, 200);
  assert.deepEqual(me.body.user, signup.user);
});

test("signup rejects duplicate emails", async (t) => {
  const { request } = await startServer(t);

  await signUp(request);
  const duplicate = await request("POST", "/api/auth/signup", {
    username: "other",
    email: "student@example.com",
    password: "secret123",
  });

  assert.equal(duplicate.status, 409);
  assert.match(duplicate.body.error, /email/i);
});

test("signin accepts valid credentials and rejects invalid credentials", async (t) => {
  const { request } = await startServer(t);
  await signUp(request);

  const signin = await request("POST", "/api/auth/signin", {
    email: "student@example.com",
    password: "secret123",
  });
  assert.equal(signin.status, 200);
  assert.equal(signin.body.user.email, "student@example.com");
  assert.ok(signin.body.token);

  const invalid = await request("POST", "/api/auth/signin", {
    email: "student@example.com",
    password: "wrong-password",
  });
  assert.equal(invalid.status, 401);
});

test("seeded test user can sign in when demo seeding is enabled", async (t) => {
  const { request } = await startServer(t, {
    seedTestUser: {
      username: "professor",
      email: "professor@example.com",
      password: "password123",
    },
  });

  const signin = await request("POST", "/api/auth/signin", {
    email: "professor@example.com",
    password: "password123",
  });

  assert.equal(signin.status, 200);
  assert.equal(signin.body.user.username, "professor");
  assert.ok(signin.body.token);
});

test("disabled test user seeding does not create demo credentials", async (t) => {
  const { request } = await startServer(t);

  const signin = await request("POST", "/api/auth/signin", {
    email: "professor@example.com",
    password: "password123",
  });

  assert.equal(signin.status, 401);
});

test("protected routes reject missing bearer tokens", async (t) => {
  const { request } = await startServer(t);

  const response = await request("GET", "/api/sessions");

  assert.equal(response.status, 401);
  assert.match(response.body.error, /sign in/i);
});

test("tutor requests call the generator, save the response, and list sessions", async (t) => {
  const calls = [];
  const { request } = await startServer(t, {
    generateTutorResponse: async (payload) => {
      calls.push(payload);
      return "Break the problem into small steps, then practice one example.";
    },
  });
  const { token } = await signUp(request);

  const validation = await request("POST", "/api/tutor", {
    subject: "Math",
    question: "",
    style: "step-by-step",
  }, token);
  assert.equal(validation.status, 400);

  const tutor = await request("POST", "/api/tutor", {
    subject: "Math",
    question: "How do I solve 2x + 3 = 7?",
    style: "step-by-step",
  }, token);

  assert.equal(tutor.status, 201);
  assert.equal(tutor.body.session.subject, "Math");
  assert.equal(tutor.body.session.response, "Break the problem into small steps, then practice one example.");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].question, "How do I solve 2x + 3 = 7?");

  const sessions = await request("GET", "/api/sessions", undefined, token);
  assert.equal(sessions.status, 200);
  assert.equal(sessions.body.sessions.length, 1);
  assert.equal(sessions.body.sessions[0].question, "How do I solve 2x + 3 = 7?");
});

test("users only see their own tutor sessions", async (t) => {
  const { request } = await startServer(t);
  const first = await signUp(request, {
    username: "first",
    email: "first@example.com",
  });
  const second = await signUp(request, {
    username: "second",
    email: "second@example.com",
  });

  await request("POST", "/api/tutor", {
    subject: "Biology",
    question: "What is photosynthesis?",
    style: "quick summary",
  }, first.token);

  const secondSessions = await request("GET", "/api/sessions", undefined, second.token);
  assert.equal(secondSessions.status, 200);
  assert.deepEqual(secondSessions.body.sessions, []);
});

test("Gemini prompt asks for renderable Markdown and display math", () => {
  const prompt = buildTutorPrompt({
    subject: "Linear Algebra",
    question: "Explain inverse matrices.",
    style: "step-by-step",
    username: "student",
  });

  assert.match(prompt, /GitHub-Flavored Markdown/);
  assert.match(prompt, /\$\$/);
  assert.match(prompt, /headings on their own lines/i);
});
