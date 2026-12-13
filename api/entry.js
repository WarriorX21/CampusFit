import { connectApp } from "../server/runtime.js";

let runtime;
export default async function handler(req, res) {
  // Share the pool across concurrent requests on a warm instance.
  runtime ??= connectApp(
    process.env.MONGODB_URI,
    process.env.SESSION_SECRET,
    true,
  ).catch((error) => {
    runtime = undefined;
    console.error("CampusFit initialization failed", error.name, error.code);
    return null;
  });
  const instance = await runtime;
  if (!instance) {
    res.writeHead(503, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    return res.end(
      JSON.stringify({
        error:
          "Service unavailable. Check server configuration and database connectivity.",
      }),
    );
  }
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/entry") {
    const route = url.searchParams.get("route");
    if (route === "health" || route?.startsWith("api/")) req.url = "/" + route;
  }
  return instance.app(req, res);
}
