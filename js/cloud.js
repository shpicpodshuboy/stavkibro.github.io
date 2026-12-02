function cors(h) {
  return Object.assign({ "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" }, h);
}

function json(o) {
  return new Response(JSON.stringify(o), { headers: cors({ "Content-Type": "application/json" }) });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors({ "Access-Control-Allow-Methods": "GET" }) });
    }
    const match = url.searchParams.get("match");
    if (!match || !/^\d+$/.test(match)) return json({ error: "нужен параметр ?match=<числовой id матча>" });
    const res = await fetch(`https://www.hl.org/matches/${match}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        "Accept": "text/html",
        "Accept-Language": "en"
      }
    });
    const html = await res.text();
    return new Response(html, {
      status: res.status,
      headers: cors({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" })
    });
  }
};