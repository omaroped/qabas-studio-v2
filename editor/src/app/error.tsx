'use client';

import { useEffect } from 'react';

// Shown instead of a blank page if the studio crashes while rendering.
// Saved posts are not touched: they live on disk (laptop) or in this browser (web).
export default function StudioError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('Studio crashed:', error); }, [error]);
  const ar = typeof document !== 'undefined' && document.documentElement.lang === 'ar';
  return (
    <main dir={ar ? 'rtl' : 'ltr'} className="h-screen w-screen flex items-center justify-center bg-[#fafaf8] p-6">
      <div className="max-w-md text-center space-y-3">
        <h1 className="text-lg font-semibold">{ar ? 'حدث خطأ في الاستوديو' : 'Something went wrong in the studio'}</h1>
        <p className="text-sm text-neutral-600">{ar ? 'منشوراتك المحفوظة سليمة. جرّب مرة أخرى، أو أعد تحميل الصفحة.' : 'Your saved posts are safe. Try again, or reload the page.'}</p>
        <pre className="text-[11px] text-start bg-white border rounded p-2 overflow-auto max-h-32" dir="ltr">{error.message}</pre>
        <div className="flex gap-2 justify-center">
          <button className="px-3 py-1.5 rounded-md bg-black text-white text-sm" onClick={reset}>{ar ? 'حاول مرة أخرى' : 'Try again'}</button>
          <button className="px-3 py-1.5 rounded-md border text-sm" onClick={() => window.location.reload()}>{ar ? 'إعادة تحميل' : 'Reload'}</button>
        </div>
      </div>
    </main>
  );
}
