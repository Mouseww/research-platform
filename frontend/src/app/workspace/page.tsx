'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  FolderOpen, 
  MessageSquare, 
  FileText, 
  Plus, 
  Clock,
  TrendingUp,
} from 'lucide-react';

export default function WorkspacePage() {
  const [stats, setStats] = useState({
    projects: 0,
    conversations: 0,
    files: 0,
  });

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gray-50">{/* 移除 AppLayout，由 root layout 提供 */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* 页面标题 */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">我的工作台</h1>
            <p className="text-gray-600">管理您的项目、对话和文件</p>
          </div>

          {/* 统计卡片 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-blue-50 rounded-lg">
                  <FolderOpen className="w-6 h-6 text-blue-600" />
                </div>
                <TrendingUp className="w-5 h-5 text-green-500" />
              </div>
              <div className="text-2xl font-bold text-gray-900 mb-1">{stats.projects}</div>
              <div className="text-sm text-gray-600">我的项目</div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-purple-50 rounded-lg">
                  <MessageSquare className="w-6 h-6 text-purple-600" />
                </div>
                <Clock className="w-5 h-5 text-gray-400" />
              </div>
              <div className="text-2xl font-bold text-gray-900 mb-1">{stats.conversations}</div>
              <div className="text-sm text-gray-600">对话历史</div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-green-50 rounded-lg">
                  <FileText className="w-6 h-6 text-green-600" />
                </div>
              </div>
              <div className="text-2xl font-bold text-gray-900 mb-1">{stats.files}</div>
              <div className="text-sm text-gray-600">我的文件</div>
            </div>
          </div>

          {/* 快速操作 */}
          <section className="mb-8">
            <h2 className="text-xl font-bold text-gray-900 mb-4">快速操作</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Link
                href="/"
                className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-200 hover:shadow-md transition-shadow"
              >
                <div className="p-2 bg-blue-50 rounded-lg">
                  <Plus className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <div className="font-medium text-gray-900">新建对话</div>
                  <div className="text-sm text-gray-600">开始与 AI 助手对话</div>
                </div>
              </Link>

              <Link
                href="/projects/new"
                className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-200 hover:shadow-md transition-shadow"
              >
                <div className="p-2 bg-purple-50 rounded-lg">
                  <FolderOpen className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <div className="font-medium text-gray-900">新建项目</div>
                  <div className="text-sm text-gray-600">创建研究项目</div>
                </div>
              </Link>

              <Link
                href="/workspace/files"
                className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-200 hover:shadow-md transition-shadow"
              >
                <div className="p-2 bg-green-50 rounded-lg">
                  <FileText className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <div className="font-medium text-gray-900">上传文件</div>
                  <div className="text-sm text-gray-600">上传研究资料</div>
                </div>
              </Link>
            </div>
          </section>

          {/* 最近项目 */}
          <section className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">最近项目</h2>
              <Link href="/projects" className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                查看全部 →
              </Link>
            </div>

            <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
              <FolderOpen className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600 mb-4">还没有项目</p>
              <Link
                href="/projects/new"
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                <Plus className="w-4 h-4" />
                创建第一个项目
              </Link>
            </div>
          </section>

          {/* 最近对话 */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">最近对话</h2>
              <Link href="/" className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                查看全部 →
              </Link>
            </div>

            <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
              <MessageSquare className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600 mb-4">还没有对话历史</p>
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                <Plus className="w-4 h-4" />
                开始新对话
              </Link>
            </div>
          </section>
        </div>
      </div>
  );
}
