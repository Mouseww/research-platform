'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function WorkspaceSettingsPage() {
  const router = useRouter();

  useEffect(() => {
    // 重定向到全局设置页面
    router.replace('/settings');
  }, [router]);

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p className="text-gray-600">跳转到设置页面...</p>
      </div>
    </div>
  );
}
