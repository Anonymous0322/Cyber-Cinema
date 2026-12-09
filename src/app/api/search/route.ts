import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';

const demoMovies = [
  {
    title: 'Sintel',
    posterUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/43/Sintel_poster.jpg/320px-Sintel_poster.jpg',
    streamUrl: 'https://bitdash-a.akamaihd.net/content/sintel/hls/playlist.m3u8',
    source: 'Ochiq demo',
  },
  {
    title: 'Big Buck Bunny',
    posterUrl: 'https://upload.wikimedia.org/wikipedia/commons/c/c5/Big_buck_bunny_poster_big.jpg',
    streamUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    source: 'Ochiq demo',
  },
];

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get('q')?.trim();
  if (!query) return NextResponse.json({ error: 'Qidiruv matni kiritilmadi' }, { status: 400 });

  try {
    const candidates = ['https://asilmedia.org/search/' + encodeURIComponent(query), 'https://uzmovi.com/search?q=' + encodeURIComponent(query)];
    const results: Array<{ title: string; posterUrl: string; streamUrl: string; source: string }> = [];

    for (const searchUrl of candidates) {
      try {
        const response = await fetch(searchUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124 Safari/537.36' },
        });
        if (!response.ok) continue;

        const html = await response.text();
        const $ = cheerio.load(html);
        const links = new Set<string>();

        $('a[href], [data-src], [poster]').each((_, element) => {
          const el = $(element);
          for (const value of [el.attr('href'), el.attr('data-src'), el.attr('poster')]) {
            if (value && /^https?:\/\//.test(value)) links.add(value);
          }
        });

        for (const href of links) {
          if (/\.(mp4|m3u8)(?:$|[?])/i.test(href)) {
            results.push({
              title: $('title').text().trim().slice(0, 100) || query,
              posterUrl: $('meta[property="og:image"]').attr('content') || '',
              streamUrl: href,
              source: new URL(searchUrl).hostname,
            });
          }
        }
      } catch {
        continue;
      }
    }

    const fallback = demoMovies.filter((movie) => movie.title.toLowerCase().includes(query.toLowerCase()));
    const merged = [...results, ...(fallback.length ? fallback : demoMovies.slice(0, 2))]
      .filter((item, index, list) => list.findIndex((other) => other.streamUrl === item.streamUrl) === index)
      .slice(0, 12);

    return NextResponse.json({ query, results: merged });
  } catch (error) {
    return NextResponse.json({ query, results: demoMovies }, { status: 200 });
  }
}
