'use client';

import dynamic from 'next/dynamic';

const Editor = dynamic(() => import('@/components/editor/Editor').then((m) => m.Editor), {
  ssr: false,
  loading: () => (
    <div className="h-screen w-screen flex items-center justify-center bg-[#fafaf8] text-[var(--studio-muted)] text-sm">
      Loading studio…
    </div>
  ),
});

export default function Home() {
  return <Editor />;
}
