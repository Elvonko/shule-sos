/**
 * Public marketing pages: reachability, SEO, security headers, URL rewrites and
 * the rule that a school host still lands in the staff app.
 *
 * Run with the dev server up: npm run verify:marketing
 */
const base = process.env.SMOKE_URL || "http://localhost:3000";
let failures = 0;

function check(name: string, condition: boolean, detail = "") {
  if (condition) console.log(`PASS  ${name}`);
  else {
    failures += 1;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

async function get(path: string) {
  const response = await fetch(`${base}${path}`, {
    redirect: "manual",
    signal: AbortSignal.timeout(60_000),
  });
  return {
    status: response.status,
    location: response.headers.get("location"),
    headers: response.headers,
    body: await response.text(),
  };
}

async function main() {
  console.log("Marketing pages\n");

  const pages = [
    { path: "/", marker: "Run the whole school from one secure system." },
    { path: "/features", marker: "Versioned by academic year, checked for clashes." },
    { path: "/pricing", marker: "Pay per learner, per term" },
    { path: "/blog", marker: "Practical notes on running a calmer school." },
    { path: "/contact", marker: "Talk to a team that knows schools." },
  ];

  for (const page of pages) {
    const response = await get(page.path);
    check(`${page.path} returns 200`, response.status === 200, `status ${response.status}`);
    check(`${page.path} renders its content`, response.body.includes(page.marker));
    check(
      `${page.path} is indexable`,
      response.body.includes('content="index, follow"'),
      "missing robots index metadata",
    );
  }

  console.log("\nURL compatibility\n");

  for (const legacy of [
    "/index.html",
    "/features.html",
    "/pricing.html",
    "/blog.html",
    "/contact.html",
  ]) {
    const response = await get(legacy);
    check(`${legacy} rewrites to a page`, response.status === 200, `status ${response.status}`);
  }

  const tenantRoot = await get("/?tenant=kianda");
  check(
    "a school host sends staff to login",
    tenantRoot.status === 307 && tenantRoot.location === "/login",
    `status ${tenantRoot.status} -> ${tenantRoot.location}`,
  );

  const cms = await get("/admin/blog?tenant=kianda");
  check(
    "the blog CMS requires a session",
    cms.status === 307 && cms.location === "/login",
    `status ${cms.status} -> ${cms.location}`,
  );

  console.log("\nSecurity headers\n");

  const home = await get("/");
  const csp = home.headers.get("content-security-policy") || "";
  check("marketing pages carry a CSP", csp.includes("default-src 'self'"));
  check("the CSP uses a per-request nonce", /'nonce-[A-Za-z0-9+/=]+'/.test(csp));
  check("the CSP blocks framing", csp.includes("frame-ancestors 'none'"));
  check("X-Frame-Options is DENY", home.headers.get("x-frame-options") === "DENY");
  check("nosniff is set", home.headers.get("x-content-type-options") === "nosniff");
  check(
    "referrer policy is set",
    home.headers.get("referrer-policy") === "strict-origin-when-cross-origin",
  );
  check("no X-Powered-By header", home.headers.get("x-powered-by") === null);

  const login = await get("/login");
  check(
    "the staff app stays noindex",
    login.body.includes('content="noindex, nofollow"'),
    "login page is missing robots noindex",
  );

  console.log("\nSearch engine files\n");

  const robots = await get("/robots.txt");
  check("robots.txt returns 200", robots.status === 200);
  check("robots.txt blocks the portal", robots.body.includes("Disallow: /portal"));
  check("robots.txt blocks the dashboard", robots.body.includes("Disallow: /dashboard"));
  check("robots.txt blocks the blog CMS", robots.body.includes("Disallow: /admin"));
  check("robots.txt points at the sitemap", robots.body.includes("Sitemap:"));

  const sitemap = await get("/sitemap.xml");
  check("sitemap.xml returns 200", sitemap.status === 200);
  const locations = sitemap.body.match(/<loc>/g) || [];
  check("sitemap lists the public pages", locations.length >= 5, `${locations.length} locations`);
  check("sitemap includes the blog index", sitemap.body.includes("/blog</loc>"));

  console.log("");
  if (failures > 0) {
    console.error(`${failures} marketing check(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("All marketing checks passed.");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
