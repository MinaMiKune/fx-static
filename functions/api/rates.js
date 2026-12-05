/**
 * Cloudflare Pages Function — GET /api/rates
 * 代理上游免费汇率接口，统一输出格式并做边缘缓存。
 * 返回：{ base: "USD", date: "2026-12-04", rates: { USD: 1, CNY: 6.66, ... } }
 */
const CACHE_SECONDS = 1800;

const UPSTREAMS = [
  {
    url: 'https://open.er-api.com/v6/latest/USD',
    pick(j) {
      if (!j || j.result !== 'success' || !j.rates) return null;
      return { rates: j.rates, date: isoDay(j.time_last_update_utc) };
    }
  },
  {
    url: 'https://api.frankfurter.dev/v1/latest?base=USD',
    pick(j) {
      if (!j || !j.rates) return null;
      return { rates: { ...j.rates, USD: 1 }, date: j.date || '' };
    }
  }
];

function isoDay(v) {
  if (!v) return '';
  const d = new Date(v);
  return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

function clean(rates) {
  const out = {};
  for (const [k, v] of Object.entries(rates || {})) {
    const n = Number(v);
    if (k.length === 3 && isFinite(n) && n > 0) out[k.toUpperCase()] = n;
  }
  out.USD = out.USD || 1;
  return out;
}

export async function onRequestGet() {
  for (const src of UPSTREAMS) {
    try {
      const res = await fetch(src.url, {
        headers: { Accept: 'application/json', 'User-Agent': 'fx-converter/1.0' },
        signal: AbortSignal.timeout(8000)
      });
      if (!res.ok) continue;

      const picked = src.pick(await res.json());
      if (!picked) continue;

      const rates = clean(picked.rates);
      if (Object.keys(rates).length < 20) continue;

      return new Response(
        JSON.stringify({ base: 'USD', date: picked.date, rates, source: src.url }),
        {
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': `public, max-age=${CACHE_SECONDS}, s-maxage=${CACHE_SECONDS}`,
            'access-control-allow-origin': '*'
          }
        }
      );
    } catch {
      // 尝试下一个上游
    }
  }

  return new Response(
    JSON.stringify({ error: 'upstream_unavailable' }),
    {
      status: 502,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store'
      }
    }
  );
}
