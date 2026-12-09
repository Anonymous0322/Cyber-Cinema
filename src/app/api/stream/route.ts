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

    const response = await fetch(upstream.toString(), { headers, redirect: 'follow' });
    const responseHeaders = new Headers();
    responseHeaders.set('Access-Control-Allow-Origin', '*');
    responseHeaders.set('Access-Control-Allow-Headers', 'Range');
    responseHeaders.set('Access-Control-Expose-Headers', 'Content-Length,Content-Range,Accept-Ranges');
    responseHeaders.set('Accept-Ranges', 'bytes');
    responseHeaders.set('Content-Type', response.headers.get('Content-Type') || 'video/mp4');

    for (const header of ['Content-Length', 'Content-Range', 'Cache-Control']) {
      const value = response.headers.get(header);
      if (value) responseHeaders.set(header, value);
    }

    return new NextResponse(response.body, { status: response.status, headers: responseHeaders });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Video oqimini yuklashda xatolik';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
