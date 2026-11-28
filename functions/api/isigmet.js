// functions/api/isigmet.js — Cloudflare Pages Function (2026-11-28)
// AWC (aviationweather.gov) の国際 SIGMET GeoJSON を中継し、CORS ヘッダーを付けて返す。
// AWC の API には Access-Control-Allow-Origin が無いため、ブラウザから直接 fetch できない。
// このファイルをプロジェクト直下の functions/api/ に置くと、
// https://<your-app>/api/isigmet で取得できるようになる。
// 上流への負荷軽減のため、Cloudflare のエッジで 5 分キャッシュする。
export async function onRequest() {
  const upstream = 'https://aviationweather.gov/api/data/isigmet?format=geojson';
  try {
    const res = await fetch(upstream, {
      cf: { cacheTtl: 300, cacheEverything: true },
      headers: { 'User-Agent': '7pt-pwa sigmet proxy' },
    });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=300',
      },
    });
  } catch (e) {
    return new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }
}
