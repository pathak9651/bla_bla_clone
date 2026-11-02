const jwt = require("jsonwebtoken");
const { jwtSecret } = require("../config/env");

function authenticate(request, response, next) {
  const authorization = request.get("authorization");
  const [scheme, token] = authorization ? authorization.split(" ") : [];

  if (scheme !== "Bearer" || !token) {
    return response.status(401).json({ error: "Authentication required" });
  }

  try {
    request.user = jwt.verify(token, jwtSecret);
    return next();
  } catch (_error) {
    return response.status(401).json({ error: "Invalid or expired token" });
  }
}

function requireRole(...roles) {
  return (request, response, next) => {
    if (!request.user || !roles.includes(request.user.role)) {
      return response.status(403).json({ error: "Insufficient permissions" });
    }
    return next();
  };
}

module.exports = { authenticate, requireRole };
