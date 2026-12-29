// noticias-eolica.pages.dev serves the live WindBrief edition: every request is passed on to the
// place where the edition is rebuilt every 15 minutes, so this address is never out of date.
const ORIGIN = "https://synimproject-admin.github.io/windbrief";
export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });
    const res = await fetch(ORIGIN + url.pathname + url.search, { method: request.method, headers: { accept: request.headers.get("accept") ?? "*/*" }, redirect: "follow" });
    if (res.status === 404) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    const headers = new Headers(res.headers);
    for (const h of [...headers.keys()]) if (/^x-(github|fastly)/i.test(h)) headers.delete(h);
    for (const h of ["x-github-request-id", "x-served-by", "x-fastly-request-id", "via", "x-cache", "x-cache-hits", "x-timer", "x-proxy-cache", "x-origin-cache", "server", "access-control-allow-origin"]) headers.delete(h);
    headers.set("cache-control", /\/data\/|\/sw\.js$|\/$|\.html$/.test(url.pathname) ? "no-cache" : "public, max-age=600");
    return new Response(res.body, { status: res.status, headers });
  },
};
