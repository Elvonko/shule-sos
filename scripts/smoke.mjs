const base = process.env.SMOKE_URL || "http://localhost:3000";
const timeout = 60_000;
let failures = 0;

function check(name, condition, detail = "") {
  if (condition) {
    console.log(`PASS  ${name}`);
  } else {
    failures += 1;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function request(path, options = {}) {
  return fetch(`${base}${path}`, { ...options, signal: AbortSignal.timeout(timeout) });
}

const health = await request("/api/health");
const healthBody = await health.json().catch(() => ({}));
check("health endpoint returns 200", health.status === 200);
check("health endpoint reports ok", healthBody.ok === true);

const studentsApi = await request("/api/students");
check("unauthenticated student API is 401", studentsApi.status === 401);

const dashboard = await request("/dashboard", { redirect: "manual" });
check(
  "unauthenticated dashboard redirects to login",
  dashboard.status >= 300 && dashboard.status < 400 && (dashboard.headers.get("location") || "").includes("/login"),
  `status ${dashboard.status} location ${dashboard.headers.get("location")}`,
);

const tenantOverride = await request("/students?tenant=kianda", { redirect: "manual" });
check(
  "?tenant= override resolves a tenant and requires auth",
  tenantOverride.status >= 300 && tenantOverride.status < 400 && (tenantOverride.headers.get("location") || "").includes("/login"),
  `status ${tenantOverride.status}`,
);

const feesUnauth = await request("/fees", { redirect: "manual" });
check(
  "unauthenticated fees page redirects to login",
  feesUnauth.status >= 300 && feesUnauth.status < 400 && (feesUnauth.headers.get("location") || "").includes("/login"),
  `status ${feesUnauth.status}`,
);

const login = await request("/login");
const csp = login.headers.get("content-security-policy") || "";
check("login page returns 200", login.status === 200);
check("CSP is present", csp.length > 0);
check("CSP contains a nonce", /'nonce-[^']+'/.test(csp));
check("CSP blocks framing", csp.includes("frame-ancestors 'none'"));
check("X-Frame-Options is DENY", login.headers.get("x-frame-options") === "DENY");
check("X-Content-Type-Options is nosniff", login.headers.get("x-content-type-options") === "nosniff");
check("X-Powered-By is not disclosed", !login.headers.get("x-powered-by"));

const html = await login.text();
check("login page renders the seeded school", html.includes("Kianda School"));
check("login form has no inline event handlers", !/\son(click|load|error)=/i.test(html));

console.log("");
if (failures > 0) {
  console.error(`${failures} smoke check(s) failed against ${base}`);
  process.exit(1);
}
console.log(`All smoke checks passed against ${base}`);
