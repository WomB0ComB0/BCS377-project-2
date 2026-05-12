# AI Study Coach

AI Study Coach is a full-stack GenAI tutoring app. Students can create an account, sign in, ask study questions, choose a response style, and review recent AI tutoring sessions.

https://github.com/user-attachments/assets/e4892448-275e-4634-8a07-f89ee68bd8e3

## Features

- Sign up and sign in pages
- Protected dashboard available only after authentication
- Gemini-powered tutor responses
- Markdown-rendered AI answers with support for lists, code blocks, tables, links, and math
- Saved tutoring session history
- SQLite database for users and sessions
- Password hashing with bcrypt
- JWT-based authentication
- Production build served by Express

## Tech Stack

- Frontend: React + Vite
- Backend: Node.js + Express
- Database: SQLite with `better-sqlite3`
- AI API: Google Gemini API through `@google/genai`
- Markdown and math rendering: `react-markdown`, `remark-gfm`, `remark-math`, and `rehype-katex`
- Auth: bcrypt password hashing + JSON Web Tokens

## Database Schema

### `users`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | INTEGER | Primary key |
| `username` | TEXT | Required |
| `email` | TEXT | Required, unique |
| `password_hash` | TEXT | Required bcrypt hash |
| `created_at` | TEXT | Defaults to current timestamp |

### `sessions`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | INTEGER | Primary key |
| `user_id` | INTEGER | Foreign key to `users.id` |
| `subject` | TEXT | Required |
| `question` | TEXT | Required |
| `style` | TEXT | Required |
| `response` | TEXT | Required Gemini response |
| `created_at` | TEXT | Defaults to current timestamp |

## API Routes

- `POST /api/auth/signup`: create a user account
- `POST /api/auth/signin`: sign in with email and password
- `GET /api/me`: return the signed-in user
- `GET /api/sessions`: return the signed-in user's recent sessions
- `POST /api/tutor`: generate a Gemini tutoring response and save it

## Rubric Coverage

| Criteria | How this project satisfies it |
| --- | --- |
| Frontend Design + Deployment | React/Vite frontend with sign-in/sign-up UI, protected study dashboard, responsive CSS, production build, Express static serving, and Render deployment config in `render.yaml`. |
| Signup/Signin + Server setup | Express server with `/api/auth/signup`, `/api/auth/signin`, `/api/me`, password hashing, JWT tokens, validation, and protected route middleware. |
| Database + Data Persistence | SQLite database stores `users` and `sessions`; user information includes username, email, and hashed password; tutoring sessions persist and are tied to the signed-in user. |
| API + Data Parsing | Server calls Google Gemini through `@google/genai`, extracts the returned text, sends JSON responses to the frontend, and stores AI responses in SQLite. |

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. Create an environment file:

```bash
cp .env.example .env
```

3. Add your Gemini key to `.env`:

```bash
GEMINI_API_KEY=your-google-gemini-api-key
JWT_SECRET=replace-this-with-a-long-random-secret
SEED_TEST_USER=false
```

4. Run the app in development:

```bash
npm run dev
```

The React app runs at `http://localhost:5173` and proxies API requests to the Express server on `http://localhost:3000`.

## Build And Start

```bash
npm run build
npm start
```

After building, Express serves the production frontend and API from `http://localhost:3000`.

## Tests

```bash
npm test
```

The tests use temporary SQLite databases and a mock Gemini generator, so they do not call the real Gemini API.

## Deployment On Render

Create a free Render Web Service connected to this GitHub repository. This repo includes `render.yaml`, so Render can detect the service settings automatically.

- Build command: `npm install && npm run build`
- Start command: `npm start`
- Environment variables:
  - `GEMINI_API_KEY`
  - `JWT_SECRET`
  - `DATABASE_PATH=data/study-coach.sqlite`
  - `GEMINI_MODEL=gemini-2.5-flash`
  - `SEED_TEST_USER=true`
  - `TEST_USER_USERNAME=professor`
  - `TEST_USER_EMAIL=professor@example.com`
  - `TEST_USER_PASSWORD=password123`

Do not enter payment details; the free web service tier is enough for this project.

After deployment, open the Render URL, sign in with the seeded test account below, ask one tutor question, and confirm the session appears in the history list. Submit the GitHub repository URL, Render web app URL, and the test credentials.

## Suggested Test Account

For submission, this account is automatically created on the deployed app when `SEED_TEST_USER=true`:

- Username: `professor`
- Email: `professor@example.com`
- Password: `password123`

Submit the email and password as the test login credentials.
