// Simulate DNS answers pointing to private IPs and verify the connect-time guard (no external traffic).
import dns from "node:dns";
import http from "node:http";
const orig = dns.lookup;
const fake: Record<string, string> = { "rebind.test.example": "127.0.0.1", "meta.test.example": "169.254.169.254", "v6.test.example": "::ffff:10.0.0.1" };
// @ts-ignore
dns.lookup = (host: string, opts: any, cb: any) => {
  if (fake[host]) return opts.all ? cb(null, [{ address: fake[host], family: fake[host].includes(":") ? 6 : 4 }]) : cb(null, fake[host], 4);
  return (orig as any)(host, opts, cb);
};
// local target that would leak if reached
let hits = 0;
const srv = http.createServer((_q, r) => { hits++; r.writeHead(200, { "content-type": "text/html" }); r.end("<title>INTERNAL</title>"); }).listen(80, "127.0.0.1");
const { safeFetchHtml } = await import("../../src/lib/server/ssrf.ts");
for (const u of ["http://rebind.test.example/", "http://meta.test.example/latest/meta-data/", "http://v6.test.example/"]) {
  console.log(u, "->", JSON.stringify(await safeFetchHtml(u, { timeoutMs: 2000 })));
}
console.log("internal server hits:", hits);
srv.close();
