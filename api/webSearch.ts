export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  source?: string;
  publishedAt?: string;
}

export interface WebSearchResponse {
  query: string;
  liveSummary?: string;
  results: WebSearchResult[];
}

const USER_AGENT = 'LongclawWorkspace/1.0 (+https://longclaw.vercel.app)';
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

interface CacheEntry {
  expiresAt: number;
  data: WebSearchResponse;
}

const SEARCH_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 3 * 60 * 1000;

function getCachedSearch(cacheKey: string): WebSearchResponse | null {
  const entry = SEARCH_CACHE.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    SEARCH_CACHE.delete(cacheKey);
    return null;
  }
  return entry.data;
}

function setCachedSearch(cacheKey: string, data: WebSearchResponse) {
  SEARCH_CACHE.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data,
  });
  if (SEARCH_CACHE.size > 120) {
    const oldestKey = SEARCH_CACHE.keys().next().value;
    if (oldestKey) SEARCH_CACHE.delete(oldestKey);
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

function stripTags(input: string): string {
  // Decode entities FIRST (e.g. Google News RSS wraps &lt;a href=...&gt; inside <description>), then strip tags, then decode remaining entities
  const decodedOnce = decodeHtmlEntities(input);
  return decodeHtmlEntities(decodedOnce.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizePublicHttpUrl(rawUrl: string): string | null {
  try {
    let candidate = decodeHtmlEntities(rawUrl.trim());
    if (candidate.startsWith('//')) {
      candidate = `https:${candidate}`;
    }
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }

    const host = parsed.hostname.toLowerCase();
    // Unwrap Bing News redirect wrappers
    if (host.endsWith('bing.com') && parsed.pathname.includes('apiclick')) {
      const target = parsed.searchParams.get('url');
      if (target) return sanitizePublicHttpUrl(target);
    }
    // Unwrap DuckDuckGo redirect wrappers
    if (host.endsWith('duckduckgo.com') && parsed.pathname.startsWith('/l/')) {
      const target = parsed.searchParams.get('uddg');
      if (target) return sanitizePublicHttpUrl(target);
    }

    // Block loopback/private hostnames
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.')
    ) {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

function hostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function looksTurkish(text: string): boolean {
  return (
    /[çğıİöşüÇĞÖŞÜ]/.test(text) ||
    /(?<![\p{L}\p{N}])(bugün|yarın|hava|durumu|kaç|fiyat|fiyatı|haber|haberler|son|maç|skoru|nedir|nasıl|kim|ne\s*zaman|dolar|euro|altın|tl)(?![\p{L}\p{N}])/iu.test(
      text
    )
  );
}

const WMO_WEATHER_CODES: Record<number, { en: string; tr: string }> = {
  0: { en: 'Clear sky', tr: 'Açık' },
  1: { en: 'Mainly clear', tr: 'Az bulutlu' },
  2: { en: 'Partly cloudy', tr: 'Parçalı bulutlu' },
  3: { en: 'Overcast', tr: 'Çok bulutlu' },
  45: { en: 'Foggy', tr: 'Sisli' },
  48: { en: 'Rime fog', tr: 'Kırağılı sis' },
  51: { en: 'Light drizzle', tr: 'Hafif çiseleme' },
  53: { en: 'Moderate drizzle', tr: 'Çiseleme' },
  55: { en: 'Dense drizzle', tr: 'Yoğun çiseleme' },
  61: { en: 'Slight rain', tr: 'Hafif yağmurlu' },
  63: { en: 'Moderate rain', tr: 'Yağmurlu' },
  65: { en: 'Heavy rain', tr: 'Şiddetli yağmurlu' },
  71: { en: 'Slight snow', tr: 'Hafif karlı' },
  73: { en: 'Moderate snow', tr: 'Karlı' },
  75: { en: 'Heavy snow', tr: 'Yoğun karlı' },
  80: { en: 'Light rain showers', tr: 'Hafif sağanak' },
  81: { en: 'Rain showers', tr: 'Sağanak yağışlı' },
  82: { en: 'Heavy rain showers', tr: 'Kuvvetli sağanak' },
  95: { en: 'Thunderstorm', tr: 'Gök gürültülü fırtına' },
  96: { en: 'Thunderstorm with hail', tr: 'Dolu ve fırtına' },
  99: { en: 'Severe thunderstorm with hail', tr: 'Şiddetli dolu ve fırtına' },
};

function foldTurkishAscii(input: string): string {
  return input
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'i')
    .replace(/Ş/g, 'S')
    .replace(/ş/g, 's')
    .replace(/Ğ/g, 'G')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'U')
    .replace(/ü/g, 'u')
    .replace(/Ö/g, 'O')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'C')
    .replace(/ç/g, 'c');
}

function extractWeatherLocation(query: string): string | null {
  if (
    !/(?<![\p{L}\p{N}])(weather|forecast|temperature|hava\s*durumu|hava|sıcaklık|yağmur|derece)(?![\p{L}\p{N}])/iu.test(
      query
    )
  ) {
    return null;
  }
  // Remove weather keywords, dates/months/years, and common filler words using Unicode-aware boundaries
  const stopWords =
    /(?<![\p{L}\p{N}])(current|live|today|today's|tomorrow|right\s+now|now|this\s+week|weekly|local|what\s+is|what's|how\s+is|tell\s+me|check|the|in|for|at|of|weather|forecast|temperature|degrees|celsius|fahrenheit|hava\s*durumu|hava|durumu|nasıl|bugün|bugünkü|yarın|şu\s*an|şu\s*anki|şu|an|şimdi|şimdiki|canlı|anlık|güncel|kaç\s*derece|kaç|derece|sıcaklık|sıcaklığı|tahmini|nedir|january|february|march|april|may|june|july|august|september|october|november|december|ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)(?![\p{L}\p{N}])/giu;

  let cleaned = query
    .replace(stopWords, ' ')
    .replace(stopWords, ' ')
    .replace(/\b\d{1,4}\b/g, ' ')
    // Strip common Turkish locative suffixes ('da, 'de, da, de, ta, te) when glued to city names
    .replace(/(['’]?(?:daki|deki|taki|teki|da|de|ta|te))(?![\p{L}\p{N}])/giu, '')
    .replace(/[?!.:;()"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^,+|,+$/g, '')
    .trim();

  if (!cleaned || cleaned.length < 2 || cleaned.length > 60) {
    return null;
  }
  return cleaned;
}

async function fetchLiveWeather(
  locationQuery: string,
  lang: 'en' | 'tr'
): Promise<{ summary: string; result: WebSearchResult } | null> {
  try {
    const primary = locationQuery.split(',')[0]?.trim() || '';
    const full = locationQuery.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    const candidates = Array.from(
      new Set(
        [primary, foldTurkishAscii(primary), full, foldTurkishAscii(full)].filter(
          (c): c is string => Boolean(c && c.length >= 2)
        )
      )
    );

    let place: any = null;
    for (const candidate of candidates) {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(candidate)}&count=1&language=${lang}&format=json`,
        {
          headers: { 'User-Agent': USER_AGENT },
          signal: AbortSignal.timeout(2500),
        }
      );
      if (!geoRes.ok) continue;
      const geoData: any = await geoRes.json();
      if (geoData?.results?.[0]) {
        place = geoData.results[0];
        break;
      }
    }
    if (!place || typeof place.latitude !== 'number' || typeof place.longitude !== 'number') {
      return null;
    }

    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=3`;
    const wxRes = await fetch(forecastUrl, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(2500),
    });
    if (!wxRes.ok) return null;
    const wx: any = await wxRes.json();
    const cur = wx?.current;
    if (!cur || typeof cur.temperature_2m !== 'number') return null;

    const codeInfo = WMO_WEATHER_CODES[Number(cur.weather_code)] || {
      en: 'Current conditions',
      tr: 'Güncel hava',
    };
    const cond = lang === 'tr' ? codeInfo.tr : codeInfo.en;
    const locName = [place.name, place.country].filter(Boolean).join(', ');
    const temp = Math.round(cur.temperature_2m);
    const feels =
      typeof cur.apparent_temperature === 'number' ? Math.round(cur.apparent_temperature) : temp;
    const humidity = cur.relative_humidity_2m;
    const wind = typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : null;

    const daily = wx?.daily;
    const todayMax =
      typeof daily?.temperature_2m_max?.[0] === 'number'
        ? Math.round(daily.temperature_2m_max[0])
        : null;
    const todayMin =
      typeof daily?.temperature_2m_min?.[0] === 'number'
        ? Math.round(daily.temperature_2m_min[0])
        : null;
    const rainProb =
      typeof daily?.precipitation_probability_max?.[0] === 'number'
        ? daily.precipitation_probability_max[0]
        : null;
    const tomorrowMax =
      typeof daily?.temperature_2m_max?.[1] === 'number'
        ? Math.round(daily.temperature_2m_max[1])
        : null;
    const tomorrowMin =
      typeof daily?.temperature_2m_min?.[1] === 'number'
        ? Math.round(daily.temperature_2m_min[1])
        : null;

    const summary =
      lang === 'tr'
        ? `${locName} canlı hava durumu (${cur.time || 'şimdi'}): ${temp}°C (hissedilen ${feels}°C), ${cond}${humidity != null ? `, nem %${humidity}` : ''}${wind != null ? `, rüzgar ${wind} km/sa` : ''}.${todayMax != null && todayMin != null ? ` Bugün en yüksek ${todayMax}°C / en düşük ${todayMin}°C` : ''}${rainProb != null ? `, yağış olasılığı %${rainProb}` : ''}.${tomorrowMax != null && tomorrowMin != null ? ` Yarın ${tomorrowMin}°C–${tomorrowMax}°C.` : ''}`
        : `Live weather for ${locName} (${cur.time || 'now'}): ${temp}°C (feels like ${feels}°C), ${cond}${humidity != null ? `, humidity ${humidity}%` : ''}${wind != null ? `, wind ${wind} km/h` : ''}.${todayMax != null && todayMin != null ? ` Today high ${todayMax}°C / low ${todayMin}°C` : ''}${rainProb != null ? `, precipitation chance ${rainProb}%` : ''}.${tomorrowMax != null && tomorrowMin != null ? ` Tomorrow ${tomorrowMin}°C–${tomorrowMax}°C.` : ''}`;

    return {
      summary,
      result: {
        title: lang === 'tr' ? `${locName} Canlı Hava Durumu — Open-Meteo` : `${locName} Live Weather — Open-Meteo`,
        url: 'https://open-meteo.com/',
        snippet: summary,
        source: 'open-meteo.com',
      },
    };
  } catch {
    return null;
  }
}

const CRYPTO_MATCHERS: Array<{ id: string; label: string; pattern: RegExp }> = [
  { id: 'bitcoin', label: 'Bitcoin (BTC)', pattern: /\b(bitcoin|btc)\b/i },
  { id: 'ethereum', label: 'Ethereum (ETH)', pattern: /\b(ethereum|eth)\b/i },
  { id: 'solana', label: 'Solana (SOL)', pattern: /\b(solana|sol)\b/i },
  { id: 'ripple', label: 'XRP', pattern: /\b(xrp|ripple)\b/i },
  { id: 'dogecoin', label: 'Dogecoin (DOGE)', pattern: /\b(dogecoin|doge)\b/i },
  { id: 'binancecoin', label: 'BNB', pattern: /\b(bnb|binance\s*coin)\b/i },
  { id: 'cardano', label: 'Cardano (ADA)', pattern: /\b(cardano)\b/i },
];

async function fetchLiveCrypto(
  query: string
): Promise<{ summary: string; result: WebSearchResult } | null> {
  if (!/\b(price|cost|worth|value|rate|chart|usd|eur|try|tl|fiyat|fiyatı|kaç|ne\s*kadar|kur|değeri)\b/i.test(query)) {
    return null;
  }
  const matched = CRYPTO_MATCHERS.filter((c) => c.pattern.test(query)).slice(0, 3);
  if (matched.length === 0) return null;

  try {
    const ids = matched.map((m) => m.id).join(',');
    const res = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd,eur,try&include_24hr_change=true`,
      {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(2500),
      }
    );
    if (!res.ok) return null;
    const data: any = await res.json();
    const lines: string[] = [];
    for (const m of matched) {
      const entry = data?.[m.id];
      if (!entry || typeof entry.usd !== 'number') continue;
      const usd = entry.usd.toLocaleString('en-US', { maximumFractionDigits: 2 });
      const eur =
        typeof entry.eur === 'number'
          ? entry.eur.toLocaleString('en-US', { maximumFractionDigits: 2 })
          : null;
      const tryVal =
        typeof entry.try === 'number'
          ? entry.try.toLocaleString('en-US', { maximumFractionDigits: 2 })
          : null;
      const chg =
        typeof entry.usd_24h_change === 'number'
          ? `${entry.usd_24h_change >= 0 ? '+' : ''}${entry.usd_24h_change.toFixed(2)}% (24h)`
          : '';
      lines.push(
        `${m.label}: $${usd} USD${eur ? ` / €${eur} EUR` : ''}${tryVal ? ` / ₺${tryVal} TRY` : ''} ${chg}`.trim()
      );
    }
    if (lines.length === 0) return null;
    const summary = `Live crypto prices (CoinGecko): ${lines.join(' | ')}`;
    return {
      summary,
      result: {
        title: `${matched[0].label} Live Price — CoinGecko`,
        url: `https://www.coingecko.com/en/coins/${matched[0].id}`,
        snippet: summary,
        source: 'coingecko.com',
      },
    };
  } catch {
    return null;
  }
}

async function fetchLiveFx(
  query: string
): Promise<{ summary: string; result: WebSearchResult } | null> {
  const hasFxCue =
    /\b(usd|eur|gbp|try|jpy|chf|cad|aud|dolar|euro|sterlin|tl|exchange\s*rate|döviz|kur|kuru)\b/i.test(
      query
    ) &&
    /\b(rate|price|to|in|vs|worth|today|now|kaç|tl|try|usd|eur|gbp|döviz|kur|kuru|ne\s*kadar)\b/i.test(
      query
    );
  if (!hasFxCue) return null;

  let base = 'USD';
  if (/\b(eur|euro)\b/i.test(query) && !/\b(usd|dolar)\b/i.test(query)) {
    base = 'EUR';
  } else if (/\b(gbp|sterlin|pound)\b/i.test(query) && !/\b(usd|dolar)\b/i.test(query)) {
    base = 'GBP';
  }

  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${base}`, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const rates = data?.rates;
    if (!rates || typeof rates !== 'object') return null;

    const targets = ['USD', 'EUR', 'GBP', 'TRY', 'JPY', 'CHF'].filter((c) => c !== base);
    const pairs = targets
      .filter((c) => typeof rates[c] === 'number')
      .map((c) => `1 ${base} = ${rates[c].toFixed(4)} ${c}`);
    if (pairs.length === 0) return null;

    const updated = data.time_last_update_utc ? ` (updated ${data.time_last_update_utc})` : '';
    const summary = `Live exchange rates${updated}: ${pairs.join(', ')}`;
    return {
      summary,
      result: {
        title: `Live ${base} Exchange Rates — ExchangeRate-API`,
        url: 'https://www.exchangerate-api.com/',
        snippet: summary,
        source: 'exchangerate-api.com',
      },
    };
  } catch {
    return null;
  }
}

function parseRssItems(xml: string): WebSearchResult[] {
  const results: WebSearchResult[] = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const m of itemMatches) {
    const body = m[1];
    const readTag = (tag: string) => {
      const match = body.match(
        new RegExp(`<${tag}(?:\\s[^>]*)?>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i')
      );
      return match ? stripTags(match[1]) : '';
    };
    const rawLink = readTag('link');
    const url = sanitizePublicHttpUrl(rawLink);
    const title = readTag('title');
    const snippet = readTag('description');
    const pubDate = readTag('pubDate');
    const newsSource = readTag('News:Source') || readTag('source');

    if (!url || !title) continue;
    results.push({
      title: title.slice(0, 160),
      url,
      snippet: snippet.slice(0, 320),
      source: newsSource || hostnameLabel(url),
      ...(pubDate ? { publishedAt: pubDate } : {}),
    });
  }
  return results;
}

async function fetchBingWebRss(query: string, isTr: boolean): Promise<WebSearchResult[]> {
  try {
    const mkt = isTr ? 'tr-TR' : 'en-US';
    const cc = isTr ? 'TR' : 'US';
    const setlang = isTr ? 'tr' : 'en';
    const url = `https://www.bing.com/search?format=rss&q=${encodeURIComponent(query)}&mkt=${mkt}&cc=${cc}&setlang=${setlang}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': isTr ? 'tr-TR,tr;q=0.9,en;q=0.7' : 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssItems(xml).slice(0, 8);
  } catch {
    return [];
  }
}

async function fetchBingNewsRss(query: string, isTr: boolean): Promise<WebSearchResult[]> {
  try {
    const mkt = isTr ? 'tr-TR' : 'en-US';
    const url = `https://www.bing.com/news/search?format=rss&q=${encodeURIComponent(query)}&mkt=${mkt}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': isTr ? 'tr-TR,tr;q=0.9,en;q=0.7' : 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssItems(xml).slice(0, 6);
  } catch {
    return [];
  }
}

async function fetchDuckDuckGoHtml(query: string): Promise<WebSearchResult[]> {
  try {
    const res = await fetch(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
      {
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (!res.ok) return [];
    const html = await res.text();
    const results: WebSearchResult[] = [];
    const blocks = html.split(/class="result\s+results_links/i).slice(1, 9);
    for (const block of blocks) {
      const linkMatch = block.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
      if (!linkMatch) continue;
      const url = sanitizePublicHttpUrl(linkMatch[1]);
      const title = stripTags(linkMatch[2]);
      const snipMatch = block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/i);
      const snippet = snipMatch ? stripTags(snipMatch[1]) : '';
      if (!url || !title) continue;
      results.push({
        title: title.slice(0, 160),
        url,
        snippet: snippet.slice(0, 320),
        source: hostnameLabel(url),
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function fetchGoogleNewsRss(query: string, isTr: boolean): Promise<WebSearchResult[]> {
  try {
    const hl = isTr ? 'tr' : 'en-US';
    const gl = isTr ? 'TR' : 'US';
    const ceid = isTr ? 'TR:tr' : 'US:en';
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': isTr ? 'tr-TR,tr;q=0.9,en;q=0.7' : 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(2800),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssItems(xml).slice(0, 6);
  } catch {
    return [];
  }
}

async function fetchWikipediaSummary(query: string, isTr: boolean): Promise<WebSearchResult[]> {
  try {
    const host = isTr ? 'tr.wikipedia.org' : 'en.wikipedia.org';
    const res = await fetch(
      `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=2`,
      {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(2200),
      }
    );
    if (!res.ok) return [];
    const data: any = await res.json();
    const items = Array.isArray(data?.query?.search) ? data.query.search : [];
    const baseResults: WebSearchResult[] = items
      .map((item: any) => {
        const title = String(item?.title || '').trim();
        if (!title) return null;
        const url = `https://${host}/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
        const snippet = stripTags(String(item?.snippet || ''));
        return {
          title: `${title} — Wikipedia`,
          url,
          snippet: snippet.slice(0, 400),
          source: host,
        };
      })
      .filter((x: WebSearchResult | null): x is WebSearchResult => Boolean(x));

    // Enrich top Wikipedia hit with full lead paragraph from REST summary endpoint for high factual precision
    if (baseResults.length > 0 && items[0]?.title) {
      try {
        const slug = encodeURIComponent(String(items[0].title).trim().replace(/\s+/g, '_'));
        const sumRes = await fetch(`https://${host}/api/rest_v1/page/summary/${slug}`, {
          headers: { 'User-Agent': USER_AGENT },
          signal: AbortSignal.timeout(1800),
        });
        if (sumRes.ok) {
          const sumData: any = await sumRes.json();
          const extract = typeof sumData?.extract === 'string' ? sumData.extract.trim() : '';
          if (extract && extract.length > baseResults[0].snippet.length) {
            baseResults[0].snippet = extract.slice(0, 650);
          }
        }
      } catch {}
    }

    return baseResults;
  } catch {
    return [];
  }
}

function extractQueryTerms(query: string): string[] {
  const stop = new Set([
    've', 'veya', 'ile', 'bir', 'bu', 'şu', 'ne', 'kadar', 'kaç', 'kim', 'kimdir', 'nedir',
    'nerede', 'nasıl', 'neden', 'hangi', 'için', 'olarak', 'göre', 'olan', 'mi', 'mı', 'mu', 'mü',
    'the', 'and', 'for', 'with', 'what', 'who', 'when', 'where', 'how', 'much', 'many', 'is', 'are', 'was', 'were', 'in', 'of', 'to', 'on', 'at',
  ]);
  return query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w))
    .slice(0, 8);
}

async function fetchPageExcerpt(url: string, query: string): Promise<string | null> {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    // Skip redirectors, heavy binary/social domains, or already-rich API sources
    if (
      host.includes('news.google.com') ||
      host.includes('youtube.com') ||
      host.includes('youtu.be') ||
      host.includes('twitter.com') ||
      host.includes('x.com') ||
      host.includes('instagram.com') ||
      host.includes('tiktok.com') ||
      host.includes('facebook.com') ||
      host.includes('wikipedia.org') ||
      host.includes('open-meteo.com') ||
      host.includes('coingecko.com') ||
      host.includes('exchangerate-api.com') ||
      /\.(pdf|png|jpe?g|webp|gif|mp4|zip)$/i.test(parsed.pathname)
    ) {
      return null;
    }

    const res = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(2600),
    });
    if (!res.ok) return null;
    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      return null;
    }
    const html = (await res.text()).slice(0, 180_000);
    const metaDescMatch =
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i) ||
      html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
    const metaDesc = metaDescMatch ? stripTags(metaDescMatch[1]) : '';

    const articleMatch =
      html.match(/<article(?:\s[^>]*)?>([\s\S]*?)<\/article>/i) ||
      html.match(/<main(?:\s[^>]*)?>([\s\S]*?)<\/main>/i);
    const bodyScope = articleMatch && articleMatch[1].length > 500 ? articleMatch[1] : html;

    const cleanedHtml = bodyScope
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<aside[\s\S]*?<\/aside>/gi, ' ')
      .replace(/<header[\s\S]*?<\/header>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');

    const queryTerms = extractQueryTerms(query);
    const blocks: Array<{ text: string; score: number; order: number }> = [];
    const blockMatches = cleanedHtml.matchAll(/<(?:p|h2|h3|li|tr|dd)(?:\s[^>]*)?>([\s\S]*?)<\/(?:p|h2|h3|li|tr|dd)>/gi);
    let idx = 0;
    for (const bm of blockMatches) {
      const txt = stripTags(bm[1]);
      if (
        txt.length < 30 ||
        txt.length > 900 ||
        /cookie|çerez|subscribe|abone\s+ol|sign\s+in|gizlilik\s+politikası|tüm\s+hakları\s+saklıdır|all\s+rights\s+reserved/i.test(
          txt
        )
      ) {
        continue;
      }
      const lower = txt.toLowerCase();
      let score = 0;
      for (const term of queryTerms) {
        if (lower.includes(term)) score += 3;
      }
      // Boost factual density: concrete figures, currencies, percentages, dates, and declarative facts
      if (/\d+[.,]\d+|\b\d{4}\b|\b(?:tl|try|usd|eur|%|milyon|milyar|billion|million)\b/i.test(txt)) {
        score += 2.5;
      }
      if (idx < 8) score += 1;
      blocks.push({ text: txt, score, order: idx });
      idx++;
      if (idx >= 80) break;
    }

    // Pick top highest-scoring blocks (preserving reading order) so facts in paragraphs 3-12 are never missed
    const picked = [...blocks]
      .sort((a, b) => b.score - a.score || a.order - b.order)
      .slice(0, 7)
      .sort((a, b) => a.order - b.order)
      .map((b) => b.text);

    const uniqueParts: string[] = [];
    const seenNorm = new Set<string>();
    for (const part of [metaDesc, ...picked]) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const key = trimmed.slice(0, 70).toLowerCase();
      if (seenNorm.has(key)) continue;
      seenNorm.add(key);
      uniqueParts.push(trimmed);
      if (uniqueParts.join(' ').length >= 1050) break;
    }

    const combined = uniqueParts.join(' | ').replace(/\s+/g, ' ').trim();
    if (combined.length < 60) return null;
    return combined.slice(0, 1150);
  } catch {
    return null;
  }
}

const HIGH_AUTHORITY_DOMAINS = [
  'wikipedia.org',
  'reuters.com',
  'apnews.com',
  'bbc.com',
  'bbc.co.uk',
  'theguardian.com',
  'nytimes.com',
  'bloomberg.com',
  'cnbc.com',
  'techcrunch.com',
  'theverge.com',
  'arstechnica.com',
  'github.com',
  'developer.mozilla.org',
  'stackoverflow.com',
  'open-meteo.com',
  'coingecko.com',
  'exchangerate-api.com',
  'aa.com.tr',
  'trthaber.com',
  'ntv.com.tr',
  'resmigazete.gov.tr',
  'tcmb.gov.tr',
  'tuik.gov.tr',
];

function scoreSearchResult(item: WebSearchResult, queryTerms: string[], originalIdx: number): number {
  let score = Math.max(0, 12 - originalIdx * 0.7);
  const host = hostnameLabel(item.url).toLowerCase();
  if (
    host.endsWith('.gov') ||
    host.endsWith('.gov.tr') ||
    host.endsWith('.edu') ||
    HIGH_AUTHORITY_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))
  ) {
    score += 4.5;
  }
  if (host.includes('pinterest.') || host.includes('quora.com')) {
    score -= 3;
  }
  const titleLower = item.title.toLowerCase();
  const snippetLower = item.snippet.toLowerCase();
  for (const term of queryTerms) {
    if (titleLower.includes(term)) score += 2.2;
    if (snippetLower.includes(term)) score += 1.2;
  }
  if (item.publishedAt) score += 1.0;
  if (item.snippet.length >= 120) score += 1.2;
  return score;
}

function deduplicateResults(items: WebSearchResult[], query = '', limit = 10): WebSearchResult[] {
  const seen = new Set<string>();
  const unique: Array<{ item: WebSearchResult; idx: number }> = [];
  for (const item of items) {
    const normUrl = item.url.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
    if (seen.has(normUrl)) continue;
    seen.add(normUrl);
    unique.push({ item, idx: unique.length });
  }
  const queryTerms = extractQueryTerms(query);
  if (queryTerms.length > 0 && unique.length > 2) {
    // Keep top live API hits (weather/crypto/fx) pinned first, rank web hits by relevance & authority
    const pinned = unique.filter(
      ({ item }) =>
        item.source === 'open-meteo.com' ||
        item.source === 'coingecko.com' ||
        item.source === 'exchangerate-api.com'
    );
    const pinnedSet = new Set(pinned.map((p) => p.item.url));
    const rest = unique
      .filter((u) => !pinnedSet.has(u.item.url))
      .sort(
        (a, b) =>
          scoreSearchResult(b.item, queryTerms, b.idx) -
          scoreSearchResult(a.item, queryTerms, a.idx)
      );
    return [...pinned, ...rest].slice(0, limit).map((u) => u.item);
  }
  return unique.slice(0, limit).map((u) => u.item);
}

export async function executeLiveWebSearch(
  rawQuery: string,
  options?: {
    lang?: 'en' | 'tr';
    topic?: 'general' | 'news' | 'weather' | 'finance';
  }
): Promise<WebSearchResponse> {
  const query = String(rawQuery || '').trim().slice(0, 260);
  if (!query) {
    return { query: '', results: [] };
  }

  const isTr = options?.lang === 'tr' ? looksTurkish(query) || !/[a-z]{4,}/i.test(query) : looksTurkish(query);
  const effectiveLang: 'en' | 'tr' = isTr ? 'tr' : options?.lang === 'tr' ? 'tr' : 'en';
  const topic = options?.topic || 'general';

  const cacheKey = `${effectiveLang}|${topic}|${query.toLowerCase()}`;
  const cached = getCachedSearch(cacheKey);
  if (cached) return cached;

  const isNewsLike =
    topic === 'news' ||
    /\b(news|latest|today|yesterday|this\s*week|breaking|announced|release|launched|won|winner|score|match|game|election|update|current|now|champion|coach|manager|ceo|president|prime\s*minister|wage|salary|inflation|2025|2026|2027|haber|haberler|son\s*dakika|gündem|bugün|dün|maç|skor|skoru|kazandı|yeni|güncel|şu\s*an|şampiyon|teknik\s*direktör|seçim|çıktı\s*mı|asgari\s*ücret|maaş|zam|enflasyon)\b/i.test(
      query
    );

  const weatherLoc = extractWeatherLocation(query);

  // Query multiple live engines in parallel — always include Bing News alongside Bing Web so Turkish/global queries never starve
  const [weatherHit, cryptoHit, fxHit, bingWeb, bingNews, googleNews, wikiResults] =
    await Promise.all([
      weatherLoc ? fetchLiveWeather(weatherLoc, effectiveLang) : Promise.resolve(null),
      fetchLiveCrypto(query),
      fetchLiveFx(query),
      fetchBingWebRss(query, isTr),
      fetchBingNewsRss(query, isTr),
      isNewsLike ? fetchGoogleNewsRss(query, isTr) : Promise.resolve([]),
      topic === 'weather' || topic === 'finance'
        ? Promise.resolve([])
        : fetchWikipediaSummary(query, isTr),
    ]);

  const liveSummaries: string[] = [];
  const merged: WebSearchResult[] = [];

  if (weatherHit) {
    liveSummaries.push(weatherHit.summary);
    merged.push(weatherHit.result);
  }
  if (cryptoHit) {
    liveSummaries.push(cryptoHit.summary);
    merged.push(cryptoHit.result);
  }
  if (fxHit) {
    liveSummaries.push(fxHit.summary);
    merged.push(fxHit.result);
  }

  // Interleave factual web results, news articles, and Wikipedia so clickbait headlines never crowd out factual pages
  if (isNewsLike) {
    merged.push(
      ...bingWeb.slice(0, 3),
      ...bingNews.slice(0, 4),
      ...googleNews.slice(0, 3),
      ...wikiResults.slice(0, 2),
      ...bingWeb.slice(3),
      ...bingNews.slice(4)
    );
  } else {
    merged.push(
      ...bingWeb.slice(0, 4),
      ...wikiResults.slice(0, 2),
      ...bingNews.slice(0, 3),
      ...googleNews.slice(0, 2),
      ...bingWeb.slice(4)
    );
  }

  // Fallback to DuckDuckGo only if all primary engines returned sparse hits
  if (merged.length < 3) {
    const ddgResults = await fetchDuckDuckGoHtml(query);
    merged.push(...ddgResults);
  }

  const deduped = deduplicateResults(merged, query, 10);

  // Enrich up to 4 non-Google-News web hits in parallel using query-aware factual excerpt extraction
  const candidatesToEnrich = deduped
    .map((item, idx) => ({ item, idx }))
    .filter(
      ({ item }) =>
        item.snippet.length < 480 &&
        !item.url.includes('news.google.com') &&
        !item.url.includes('wikipedia.org')
    )
    .slice(0, 4);

  if (candidatesToEnrich.length > 0) {
    const excerpts = await Promise.all(
      candidatesToEnrich.map(({ item }) => fetchPageExcerpt(item.url, query))
    );
    excerpts.forEach((excerpt, i) => {
      if (excerpt) {
        const target = deduped[candidatesToEnrich[i].idx];
        if (target && excerpt.length > target.snippet.length) {
          target.snippet = excerpt;
        }
      }
    });
  }

  const response: WebSearchResponse = {
    query,
    ...(liveSummaries.length > 0 ? { liveSummary: liveSummaries.join('\n') } : {}),
    results: deduped,
  };

  if (deduped.length > 0 || liveSummaries.length > 0) {
    setCachedSearch(cacheKey, response);
  }

  return response;
}

/**
 * Lightweight detector for Voice Chat mode (which uses structured JSON output and benefits
 * from automatic live search injection when the user asks about live/current-world info).
 */
export function shouldQuickSearchForVoice(transcript: string): boolean {
  const q = transcript.trim();
  if (q.length < 6) return false;
  return /(?<![\p{L}\p{N}])(weather|forecast|temperature|hava\s*durumu|hava|kaç\s*derece|sıcaklık|news|latest|headlines|happened|update|released|launch|haber|haberler|son\s*dakika|gündem|ne\s*oldu|bitcoin|btc|ethereum|eth|crypto|stock|share|price|cost|worth|gold|altın|dolar|euro|sterlin|exchange\s*rate|kur|kuru|fiyat|fiyatı|kaç\s*tl|ne\s*kadar|score|match|game|won|winner|champion|maç|skoru|kim\s*kazandı|şampiyon|who\s+is\s+the\s+(current|new)\s+(president|ceo|prime\s+minister|champion|coach|manager)|what\s+is\s+the\s+latest|current|today|yesterday|right\s+now|2025|2026|2027|şu\s*an|güncel|bugün|dün|yarın|yeni\s*sürüm|çıktı\s*mı)(?![\p{L}\p{N}])/iu.test(
    q
  );
}
