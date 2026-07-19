'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import apiClient from '@/lib/api';

interface Project {
  id: string;
  name: string;
  description?: string;
  created_at: string;
}

interface Agent {
  id: string;
  name: string;
  description?: string;
  agent_type: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [projectsData, agentsData] = await Promise.all([
        apiClient.listProjects(),
        apiClient.listAgents(),
      ]);
      
      setProjects(projectsData.projects || []);
      setAgents(agentsData.agents || []);
    } catch (error: any) {
      if (error.response?.status === 401) {
        router.push('/auth/login');
      } else {
        toast.error('加载数据失败');
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">加载中...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold text-gray-900">工作台</h1>
            <button
              onClick={() => {
                apiClient.logout();
                router.push('/auth/login');
              }}
              className="text-gray-600 hover:text-gray-900"
            >
              退出登录
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* 快速操作 */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Link
            href="/projects/new"
            className="bg-white p-6 rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <div className="text-blue-600 text-3xl mb-2">📁</div>
            <h3 className="font-semibold text-gray-900 mb-1">创建项目</h3>
            <p className="text-sm text-gray-600">开始新的研究项目</p>
          </Link>

          <Link
            href="/agents"
            className="bg-white p-6 rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <div className="text-purple-600 text-3xl mb-2">🤖</div>
            <h3 className="font-semibold text-gray-900 mb-1">智能体中心</h3>
            <p className="text-sm text-gray-600">浏览可用的AI助手</p>
          </Link>

          <Link
            href="/files"
            className="bg-white p-6 rounded-lg shadow hover:shadow-md transition-shadow"
          >
            <div className="text-green-600 text-3xl mb-2">📄</div>
            <h3 className="font-semibold text-gray-900 mb-1">文件管理</h3>
            <p className="text-sm text-gray-600">管理您的研究文件</p>
          </Link>
        </div>

        {/* 最近项目 */}
        <section className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900">最近项目</h2>
            <Link href="/projects" className="text-blue-600 hover:underline text-sm">
              查看全部
            </Link>
          </div>

          {projects.length === 0 ? (
            <div className="bg-white rounded-lg shadow p-8 text-center text-gray-600">
              还没有项目，<Link href="/projects/new" className="text-blue-600 hover:underline">创建第一个项目</Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.slice(0, 6).map((project) => (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="bg-white p-5 rounded-lg shadow hover:shadow-md transition-shadow"
                >
                  <h3 className="font-semibold text-gray-900 mb-2">{project.name}</h3>
                  <p className="text-sm text-gray-600 line-clamp-2 mb-3">
                    {project.description || '暂无描述'}
                  </p>
                  <p className="text-xs text-gray-500">
                    创建于 {new Date(project.created_at).toLocaleDateString('zh-CN')}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* 智能体 */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-900">可用智能体</h2>
            <Link href="/agents" className="text-blue-600 hover:underline text-sm">
              查看全部
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {agents.slice(0, 6).map((agent) => (
              <Link
                key={agent.id}
                href={`/agents/${agent.id}`}
                className="bg-white p-5 rounded-lg shadow hover:shadow-md transition-shadow"
              >
                <div className="flex items-center mb-3">
                  <div className="text-2xl mr-3">🤖</div>
                  <div>
                    <h3 className="font-semibold text-gray-900">{agent.name}</h3>
                    <span className="text-xs text-gray-500">{agent.agent_type}</span>
                  </div>
                </div>
                <p className="text-sm text-gray-600 line-clamp-2">
                  {agent.description || '暂无描述'}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
