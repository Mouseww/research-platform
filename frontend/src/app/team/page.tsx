'use client';

import React from 'react';
import { UserGroupIcon } from '@heroicons/react/24/outline';

export default function TeamPage() {
  return (
    <div className="flex h-screen flex-col bg-gray-50">
      <div className="border-b border-gray-200 bg-white px-6 py-6">
        <h1 className="text-3xl font-bold text-gray-900">团队协作</h1>
        <p className="mt-2 text-sm text-gray-600">
          管理团队成员和协作权限
        </p>
      </div>
      <div className="flex flex-1 items-center justify-center">
        <div className="text-center">
          <UserGroupIcon className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">功能开发中</h3>
          <p className="mt-1 text-sm text-gray-500">团队协作功能即将上线</p>
        </div>
      </div>
    </div>
  );
}
