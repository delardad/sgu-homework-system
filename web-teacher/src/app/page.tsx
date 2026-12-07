'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/components/auth-provider';

export default function HomePage() {
  const { user, isReady } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isReady) return;
    router.replace(user ? '/homeworks' : '/login');
  }, [isReady, user, router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200/90 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-3 border-slate-200 border-t-[#2563EB]" />
        <p className="text-sm font-medium text-[#0F172A]">
          Перенаправление...
        </p>
      </div>
    </div>
  );
}
