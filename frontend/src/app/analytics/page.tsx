'use client';

import React from 'react';
import { ChartBarIcon } from '@heroicons/react/24/outline';

export default function AnalyticsPage() {
  return (
    <div className="flex h-screen flex-col bg-gray-50">
      <div className="border-b border-gray-200 bg-white px-6 py-6">
        <h1 className="text-3xl font-bold text-gray-900">数据分析</h1>
        <p className="mt-2 text-sm text-gray-600">
          可视化和分析研究数据
        </p>
      </div>
      <div className="flex flex-1 items-center justify-center">
        <div className="text-center">
          <ChartBarIcon className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">功能开发中</h3>
          <p className="mt-1 text-sm text-gray-500">数据分析功能即将上线</p>
        </div>
      </div>
    </div>
  );
}
