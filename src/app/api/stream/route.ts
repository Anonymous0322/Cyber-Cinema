import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const videoUrl = req.nextUrl.searchParams.get('url');
  const referer = req.nextUrl.searchParams.get('referer') || 'https://asilmedia.org/';

  if (!videoUrl) {
    return NextResponse.json({ error: 'Video URL kiritilmadi' }, { status: 400 });
  }

  try {
    const upstream = new URL(videoUrl);
    if (!['http:', 'https:'].includes(upstream.protocol)) {
      throw new Error('Faqat HTTP(S) havolalar ruxsat etiladi');
    }

    const range = req.headers.get('range');
    const headers = new Headers({
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
      Referer: referer,
    });
    if (range) headers.set('Range', range);

    const upstreamResponse = await fetch(upstream.toString(), { headers, redirect: 'follow' });
    const responseHeaders = new Headers();
    responseHeaders.set('Access-Control-Allow-Origin', '*');
    responseHeaders.set('Access-Control-Allow-Headers', 'Range');
    responseHeaders.set('Access-Control-Expose-Headers', 'Content-Length,Content-Range,Accept-Ranges');
    responseHeaders.set('Accept-Ranges', 'bytes');

    const upstreamContentType = upstreamResponse.headers.get('Content-Type') || '';
    const isPlaylist = upstream.pathname.includes('.m3u8') || upstreamContentType.includes('mpegurl') || upstreamContentType.includes('application/vnd.apple');

    for (const header of ['Content-Length', 'Content-Range', 'Cache-Control']) {
      const value = upstreamResponse.headers.get(header);
      if (value) responseHeaders.set(header, value);
    }

    if (isPlaylist) {
      let playlist = await upstreamResponse.text();
      const baseUrl = upstreamResponse.url || upstream.toString();
      const sourceReferer = referer;

      playlist = playlist.split('\n').map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) {
          const resolvedLine = trimmed.startsWith('#') && (trimmed.includes('URI="') || trimmed.includes('URI='))
            ? trimmed
            : trimmed;
          if (resolvedLine.includes('URI="')) {
            return resolvedLine.replace(/URI="([^"]+)"/, (_match, uri: string) => {
              const absolute = new URL(uri, baseUrl).toString();
              return `URI="/api/stream?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent(sourceReferer)}"`;
            });
          }
          return trimmed;
        }

        const absolute = new URL(trimmed, baseUrl).toString();
        return `/api/stream?url=${encodeURIComponent(absolute)}&referer=${encodeURIComponent(sourceReferer)}`;
      }).join('\n');

      responseHeaders.set('Content-Type', 'application/vnd.apple.mpegurl');
      responseHeaders.set('Cache-Control', 'no-store');
      return new NextResponse(playlist, { status: upstreamResponse.status, headers: responseHeaders });
    }

    responseHeaders.set('Content-Type', upstreamContentType || 'video/mp4');
    return new NextResponse(upstreamResponse.body, { status: upstreamResponse.status, headers: responseHeaders });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Video oqimini yuklashda xatolik';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
