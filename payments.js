const { createHmac, timingSafeEqual } = require("node:crypto");
function checkSignature(secret, body, signature) {
  if (
    !secret ||
    typeof signature !== "string" ||
    !/^[0-9a-f]{64}$/.test(signature)
  )
    return false;
  return timingSafeEqual(
    createHmac("sha256", secret).update(body).digest(),
    Buffer.from(signature, "hex"),
  );
}
async function razorpay(keys, path, body) {
  const auth = Buffer.from(keys.keyId + ":" + keys.secret).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/" + path, {
    headers: {
      authorization: "Basic " + auth,
      "content-type": "application/json",
    },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(9000),
    redirect: "error",
  });
  if (!res.ok)
    throw Object.assign(
      Error(
        res.status === 401
          ? "Razorpay rejected these credentials"
          : "Could not confirm with Razorpay. Please retry.",
      ),
      { status: 502 },
    );
  return res.json();
}
module.exports = { checkSignature, razorpay };
