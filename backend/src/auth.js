const jwt = require('jsonwebtoken');
const config = require('./config');

function signToken(user) {
  return jwt.sign({ sub: String(user.id), name: user.name, email: user.email }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

// Middleware: wajib header Authorization: Bearer <token>
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Token tidak ada. Silakan login.' });
  }
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const id = Number(payload.sub);
    if (!Number.isInteger(id) || id <= 0) throw new Error('sub tidak valid');
    req.user = { id, name: payload.name, email: payload.email };
    return next();
  } catch (err) {
    const msg = err.name === 'TokenExpiredError' ? 'Sesi habis. Silakan login lagi.' : 'Token tidak valid.';
    return res.status(401).json({ error: msg });
  }
}

module.exports = { signToken, requireAuth };
