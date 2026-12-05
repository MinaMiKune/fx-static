/**
 * Cloudflare Pages Function — GET /api/history?from=USD&to=CNY&days=30
 * 代理 Frankfurter 历史汇率（ECB 参考汇率），统一输出格式。
 * 返回：{ base, to, rates: { "2026-12-01": 6.66, ... } }
 */
const CACHE_SECONDS = 21600;
const MAX_DAYS = 366;
const SUPPORTED = new Set(
  'AUD BGN BRL CAD CHF CNY CZK DKK EUR GBP HKD HUF IDR ILS INR ISK JPY KRW MXN '
  .concat('MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR')
  .split(' ')
);

function isoDay(d) {
  return d.toISOString().slice(0, 10);
}

function json(body, status = 200, cache = 'no-store') {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': cache,
      'access-control-allow-origin': '*'
    }
  });
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const from = (url.searchParams.get('from') || 'USD').toUpperCase();
  const to = (url.searchParams.get('to') || 'CNY').toUpperCase();
  const days = Math.min(MAX_DAYS, Math.max(2, Number(url.searchParams.get('days')) || 30));

  if (!SUPPORTED.has(from) || !SUPPORTED.has(to)) {
    return json({ error: 'unsupported_currency', supported: [...SUPPORTED] }, 400);
  }

  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  const upstream = `https://api.frankfurter.dev/v1/${isoDay(start)}..${isoDay(end)}`
    + `?base=${from}&symbols=${to}`;

  try {
    const res = await fetch(upstream, {
      headers: { Accept: 'application/json', 'User-Agent': 'fx-converter/1.0' },
      signal: AbortSignal.timeout(12000)
    });
    if (!res.ok) return json({ error: 'upstream_error', status: res.status }, 502);

    const data = await res.json();
    const rates = {};
    for (const [date, pair] of Object.entries(data.rates || {})) {
      const v = Number(pair && pair[to]);
      if (isFinite(v) && v > 0) rates[date] = v;
    }

    if (!Object.keys(rates).length) return json({ error: 'no_data' }, 404);

    return json(
      { base: from, to, rates },
      200,
      `public, max-age=${CACHE_SECONDS}, s-maxage=${CACHE_SECONDS}`
    );
  } catch {
    return json({ error: 'upstream_timeout' }, 504);
  }
}
