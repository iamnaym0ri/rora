// Read-only, in-container: the RUNNING API's GET /auth/signup/mode for a few Cloudflare country headers.
// The origin-lock header is read from this container's own environment and never printed.
const port = process.env.PORT || 8080;
for (const country of ["PH", "NZ", "GB", "XX", null]) {
  const headers = { "x-rora-origin-auth": process.env.RORA_ORIGIN_LOCK_SECRET || "" };
  if (country) headers["cf-ipcountry"] = country;
  const r = await fetch(`http://127.0.0.1:${port}/rora/main/auth/signup/mode`, { headers });
  const b = await r.json().catch(() => ({}));
  console.log(JSON.stringify({ header: country ?? "(absent)", status: r.status, available: b.available, code: b.code ?? null, mode: b.mode }));
}
