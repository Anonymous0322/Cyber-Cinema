import { Suspense } from 'react';
import RoomClient from './RoomClient';

export default function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<main className="app-shell grid min-h-dvh place-items-center"><p className="eyebrow">Xona tayyorlanmoqda</p></main>}>
      <RoomClient params={params} />
    </Suspense>
  );
}
