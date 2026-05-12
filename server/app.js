import cors from "cors";
import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  publicUser,
  hashPassword,
  hashPasswordSync,
  requireAuth,
  signToken,
  verifyPassword,
} from "./auth.js";
import { createDatabase } from "./db.js";
import { generateTutorResponse as defaultGenerateTutorResponse } from "./gemini.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function cleanText(value) {
  return String(value || "").trim();
}

function validateAuthPayload({ username, email, password }, isSignup) {
  if (isSignup && !cleanText(username)) {
    return "Username is required.";
  }

  if (!normalizeEmail(email)) {
    return "Email is required.";
  }

  if (!String(password || "")) {
    return "Password is required.";
  }

  if (String(password).length < 6) {
    return "Password must be at least 6 characters.";
  }

  return null;
}

function sessionFromRow(row) {
  return {
    id: row.id,
    subject: row.subject,
    question: row.question,
    style: row.style,
    response: row.response,
    created_at: row.created_at,
  };
}

function resolveSeedTestUser(seedTestUser) {
  if (seedTestUser) {
    return seedTestUser;
  }

  if (process.env.SEED_TEST_USER !== "true") {
    return null;
  }

  return {
    username: process.env.TEST_USER_USERNAME || "professor",
    email: process.env.TEST_USER_EMAIL || "professor@example.com",
    password: process.env.TEST_USER_PASSWORD || "password123",
  };
}

function seedTestAccount(db, seedTestUser) {
  const seed = resolveSeedTestUser(seedTestUser);
  if (!seed) {
    return;
  }

  const username = cleanText(seed.username);
  const email = normalizeEmail(seed.email);
  const password = String(seed.password || "");

  if (!username || !email || password.length < 6) {
    throw new Error("Invalid seeded test user configuration.");
  }

  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (existing) {
    return;
  }

  db.prepare("INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)").run(
    username,
    email,
    hashPasswordSync(password),
  );
}

export function createApp({
  databasePath,
  jwtSecret = process.env.JWT_SECRET || "dev-secret-change-me",
  generateTutorResponse = defaultGenerateTutorResponse,
  staticDir = path.resolve(__dirname, "../dist"),
  seedTestUser,
} = {}) {
  const app = express();
  const db = createDatabase(databasePath);
  const protect = requireAuth(db, jwtSecret);

  seedTestAccount(db, seedTestUser);

  app.locals.db = db;
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  app.post("/api/auth/signup", async (req, res) => {
    const username = cleanText(req.body?.username);
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");
    const validationError = validateAuthPayload({ username, email, password }, true);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      return res.status(409).json({ error: "An account with that email already exists." });
    }

    const passwordHash = await hashPassword(password);
    const result = db
      .prepare("INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)")
      .run(username, email, passwordHash);
    const user = db
      .prepare("SELECT id, username, email, created_at FROM users WHERE id = ?")
      .get(result.lastInsertRowid);

    return res.status(201).json({
      user: publicUser(user),
      token: signToken(user, jwtSecret),
    });
  });

  app.post("/api/auth/signin", async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const password = String(req.body?.password || "");
    const validationError = validateAuthPayload({ email, password }, false);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    return res.json({
      user: publicUser(user),
      token: signToken(user, jwtSecret),
    });
  });

  app.get("/api/me", protect, (req, res) => {
    res.json({ user: req.user });
  });

  app.get("/api/sessions", protect, (req, res) => {
    const sessions = db
      .prepare(
        `SELECT id, subject, question, style, response, created_at
         FROM sessions
         WHERE user_id = ?
         ORDER BY datetime(created_at) DESC, id DESC
         LIMIT 20`,
      )
      .all(req.user.id)
      .map(sessionFromRow);

    res.json({ sessions });
  });

  app.post("/api/tutor", protect, async (req, res) => {
    const subject = cleanText(req.body?.subject);
    const question = cleanText(req.body?.question);
    const style = cleanText(req.body?.style) || "step-by-step";

    if (!subject || !question) {
      return res.status(400).json({ error: "Subject and question are required." });
    }

    try {
      const response = await generateTutorResponse({
        subject,
        question,
        style,
        username: req.user.username,
      });
      const result = db
        .prepare(
          `INSERT INTO sessions (user_id, subject, question, style, response)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(req.user.id, subject, question, style, response);
      const session = db
        .prepare(
          `SELECT id, subject, question, style, response, created_at
           FROM sessions
           WHERE id = ?`,
        )
        .get(result.lastInsertRowid);

      return res.status(201).json({ session: sessionFromRow(session) });
    } catch (error) {
      const missingKey = error.message === "Missing GEMINI_API_KEY";
      return res.status(missingKey ? 503 : 502).json({
        error: missingKey
          ? "Gemini is not configured yet. Add GEMINI_API_KEY to the server environment."
          : "Gemini could not generate a response right now. Please try again.",
      });
    }
  });

  if (existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(staticDir, "index.html"));
    });
  }

  return app;
}
