import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const TOKEN_EXPIRES_IN = "7d";

export function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    created_at: user.created_at,
  };
}

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export function hashPasswordSync(password) {
  return bcrypt.hashSync(password, 10);
}

export async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

export function signToken(user, jwtSecret) {
  return jwt.sign({ sub: String(user.id) }, jwtSecret, { expiresIn: TOKEN_EXPIRES_IN });
}

export function requireAuth(db, jwtSecret) {
  return (req, res, next) => {
    const authHeader = req.get("authorization") || "";
    const [scheme, token] = authHeader.split(" ");

    if (scheme !== "Bearer" || !token) {
      return res.status(401).json({ error: "Please sign in to continue." });
    }

    try {
      const payload = jwt.verify(token, jwtSecret);
      const user = db
        .prepare("SELECT id, username, email, created_at FROM users WHERE id = ?")
        .get(payload.sub);

      if (!user) {
        return res.status(401).json({ error: "Please sign in to continue." });
      }

      req.user = publicUser(user);
      return next();
    } catch {
      return res.status(401).json({ error: "Please sign in to continue." });
    }
  };
}
