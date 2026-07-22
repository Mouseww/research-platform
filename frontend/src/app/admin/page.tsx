'use client';

import Link from 'next/link';
import { Settings, Cpu, Package, Zap, Database, Users, Globe } from 'lucide-react';

function AdminCard({ title, description, icon: Icon, href, color }: {
  title: string;
  description: string;
  icon: typeof Settings;
  href: string;
  color: string;
}) {
  return (
    <Link
      href={href}
      className="p-6 bg-white rounded-xl border border-gray-200 hover:shadow-lg transition-shadow group"
    >
      <div className={`w-12 h-12 rounded-lg ${color} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
        <Icon className="w-6 h-6 text-white" />
      </div>
      <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
      <p className="text-sm text-gray-600">{description}</p>
    </Link>
  );
}

export default function AdminPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gray-50">{/* 移除 AppLayout，由 root layout 提供 */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* 页面标题 */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">系统管理</h1>
            <p className="text-gray-600">配置和管理平台设置、智能体、Skills 和 MCP 服务器</p>
          </div>

          {/* 统计概览 */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <div className="p-6 bg-white rounded-xl border border-gray-200">
              <div className="text-2xl font-bold text-gray-900 mb-1">4</div>
              <div className="text-sm text-gray-600">智能体</div>
            </div>
            <div className="p-6 bg-white rounded-xl border border-gray-200">
              <div className="text-2xl font-bold text-gray-900 mb-1">290+</div>
              <div className="text-sm text-gray-600">Skills</div>
            </div>
            <div className="p-6 bg-white rounded-xl border border-gray-200">
              <div className="text-2xl font-bold text-gray-900 mb-1">4</div>
              <div className="text-sm text-gray-600">MCP 服务器</div>
            </div>
            <div className="p-6 bg-white rounded-xl border border-gray-200">
              <div className="text-2xl font-bold text-gray-900 mb-1">✅</div>
              <div className="text-sm text-gray-600">OpenScience 集成</div>
            </div>
          </div>

          {/* 管理模块 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <AdminCard
              title="LLM Provider 配置"
              description="管理大语言模型提供商和 API 密钥"
              icon={Globe}
              href="/admin/providers"
              color="bg-gradient-to-br from-blue-500 to-blue-600"
            />

            <AdminCard
              title="智能体管理"
              description="配置和管理 AI 研究助手"
              icon={Cpu}
              href="/admin/agents"
              color="bg-gradient-to-br from-purple-500 to-purple-600"
            />

            <AdminCard
              title="Skills 管理"
              description="管理 290+ 科研工具和数据源"
              icon={Zap}
              href="/admin/skills"
              color="bg-gradient-to-br from-yellow-500 to-orange-500"
            />

            <AdminCard
              title="MCP 服务器"
              description="管理 Model Context Protocol 服务"
              icon={Package}
              href="/admin/mcp"
              color="bg-gradient-to-br from-green-500 to-green-600"
            />

            <AdminCard
              title="数据库管理"
              description="管理项目、用户和实验数据"
              icon={Database}
              href="/admin/database"
              color="bg-gradient-to-br from-red-500 to-red-600"
            />

            <AdminCard
              title="用户管理"
              description="管理用户账户和权限"
              icon={Users}
              href="/admin/users"
              color="bg-gradient-to-br from-indigo-500 to-indigo-600"
            />
          </div>

          {/* OpenScience 状态 */}
          <section className="mt-8 p-6 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">OpenScience 集成状态</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white rounded-lg p-4">
                <div className="text-sm text-gray-600 mb-1">Agent Runtime</div>
                <div className="font-medium text-green-600">✅ 运行中</div>
              </div>
              <div className="bg-white rounded-lg p-4">
                <div className="text-sm text-gray-600 mb-1">Skills</div>
                <div className="font-medium text-gray-900">290+ 可用</div>
              </div>
              <div className="bg-white rounded-lg p-4">
                <div className="text-sm text-gray-600 mb-1">MCP 支持</div>
                <div className="font-medium text-green-600">✅ 已启用</div>
              </div>
            </div>
          </section>
        </div>
      </div>
  );
}
