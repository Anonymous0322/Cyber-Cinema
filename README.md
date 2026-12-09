# Cyber Cinema

Telegram Mini App ichida birgalikda kino tomosha qilish va WebRTC ovozli chat platformasi.

## Ishga tushirish

```bash
npm install
npm run dev
```

Lokal manzil: `http://127.0.0.1:3000`

## Supabase

1. Supabase loyihasi yarating.
2. `supabase/schema.sql` faylidagi SQL'ni Supabase SQL Editor'da bajaring.
3. `.env.local` ichiga quyidagilarni qo'ying:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
NEXT_PUBLIC_BOT_USERNAME=YOUR_TELEGRAM_BOT_USERNAME
```

Supabase sozlanmaganda ilova demo/localStorage rejimida ishlaydi.

## Asosiy sahifalar

- `/` - lobby, xona yaratish va ochiq xonalar
- `/room/UZB-XXX` - kinozal, video sinxronizatsiya va ovozli chat
- `/api/search?q=kino` - demo/veb kino qidiruv
- `/api/stream?url=...` - CORS va Range video proxy
