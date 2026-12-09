import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';

const streamPattern = /(https?:\/\/[^\s"'<>]+\.m3u8(?:[^\s"'<>]*)|https?:\/\/[^\s"'<>]+\.mp4(?:[^\s"'<>]*))/gi;

function isAllowedUrl(value: string) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return false;
    const hostname = url.hostname.toLowerCase();
    return hostname !== 'localhost' && hostname !== '127.0.0.1' && !hostname.endsWith('.local');
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const source = req.nextUrl.searchParams.get('url')?.trim();
  if (!source || !isAllowedUrl(source)) {
    return NextResponse.json({ error: 'Noto‘g‘ri video havolasi' }, { status: 400 });
  }

  try {
    const sourceUrl = new URL(source);

    if (/\.(mp4|m3u8)(?:$|[?])/i.test(sourceUrl.pathname)) {
      return NextResponse.json({ streamUrl: sourceUrl.toString(), referer: sourceUrl.origin + '/' });
    }

    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
      Referer: sourceUrl.origin + '/',
    };

    const response = await fetch(sourceUrl.toString(), { headers, redirect: 'follow' });
    if (!response.ok) {
      return NextResponse.json({ error: `Manba javob qilmadi: ${response.status}` }, { status: 502 });
    }

    const html = await response.text();
    const found = html.match(streamPattern)?.[0];
    if (found && isAllowedUrl(found)) {
      return NextResponse.json({ streamUrl: found, referer: response.url || sourceUrl.origin + '/' });
    }

    const $ = cheerio.load(html);
    const candidates = new Set<string>();

    $('video source[src], video[src], iframe[src], [data-src]').each((_, element) => {
      const value = $(element).attr('src') || $(element).attr('data-src');
      if (value) candidates.add(new URL(value, response.url || sourceUrl.toString()).toString());
    });

    for (const candidate of candidates) {
      if (/\.(mp4|m3u8)(?:$|[?])/i.test(candidate)) {
        return NextResponse.json({ streamUrl: candidate, referer: response.url || sourceUrl.origin + '/' });
      }

      if (candidate.includes('iframe') || /[?&](embed|player)|\/embed\//i.test(candidate)) {
        try {
          const iframeResponse = await fetch(candidate, { headers: { ...headers, Referer: response.url || sourceUrl.origin + '/' }, redirect: 'follow' });
          if (!iframeResponse.ok) continue;
          const iframeHtml = await iframeResponse.text();
          const iframeStream = iframeHtml.match(streamPattern)?.[0];
          if (iframeStream && isAllowedUrl(iframeStream)) {
            return NextResponse.json({ streamUrl: iframeStream, referer: candidate });
          }
        } catch {
          continue;
        }
      }
    }

    return NextResponse.json({ error: 'Sahifadan to‘g‘ridan oqim havolasi topilmadi. Iframe yoki .mp4/.m3u8 havolasini kiriting.' }, { status: 404 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Havola tahlil qilinmadi';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
