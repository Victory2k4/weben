const jwt = require('jsonwebtoken');

if (!process.env.JWT_SECRET && (process.env.NODE_ENV === 'production' || process.env.VERCEL)) {
  throw new Error('JWT_SECRET environment variable is required in production');
}

if (!process.env.JWT_SECRET) {
  console.warn('⚠️ JWT_SECRET is not set; using development fallback secret.');
}

const JWT_SECRET = process.env.JWT_SECRET || 'flashcard_dev_secret_only';

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = { authMiddleware, JWT_SECRET };
