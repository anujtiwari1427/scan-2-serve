const { OAuth2Client } = require("google-auth-library");
const { randomBytes } = require("node:crypto");
const client = new OAuth2Client();
const cookieOptions = {
  httpOnly: true,
  secure: !!process.env.VERCEL,
  sameSite: "strict",
  path: "/api",
};
const cookieName = (role) => (role === "kitchen" ? "gsi_kitchen" : "gsi_owner");
function clientId() {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  return /^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(id)
    ? id
    : null;
}
function config(req, res) {
  const id = clientId();
  if (!id) return res.json({ enabled: false });
  const nonce = randomBytes(32).toString("hex");
  res.cookie(cookieName(req.query.role), nonce, {
    ...cookieOptions,
    maxAge: 10 * 60 * 1000,
  });
  res.json({ enabled: true, clientId: id, nonce });
}
function fail(status, message) {
  throw Object.assign(Error(message), { status });
}
async function verify(req, role) {
  const audience = clientId();
  if (!audience) fail(503, "Google sign-in is not configured.");
  const idToken = req.body.credential;
  const name = cookieName(role);
  const nonce = req.headers.cookie
    ?.split(/; */)
    .find((s) => s.startsWith(name + "="))
    ?.slice(name.length + 1);
  if (!nonce || typeof idToken !== "string" || idToken.length > 8192)
    fail(401, "Refresh the page and try Google sign-in again.");
  let claims;
  try {
    const ticket = await client.verifyIdToken({ idToken, audience });
    claims = ticket.getPayload();
  } catch {
    fail(401, "Google could not verify your sign-in. Please try again.");
  }
  if (
    !claims?.sub ||
    claims.nonce !== nonce ||
    claims.email_verified !== true ||
    !claims.email ||
    claims.exp <= Date.now() / 1000
  )
    fail(401, "Use a verified Google account and try again.");
  return { sub: claims.sub, email: claims.email };
}
function clear(res, role) {
  res.clearCookie(cookieName(role), cookieOptions);
}
module.exports = { config, verify, clear };
