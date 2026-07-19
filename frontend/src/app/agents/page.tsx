'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import apiClient from '@/lib/api';

interface Agent {
  id: string;
  name: string;
  description?: string;
  agent_type: string;
  capabilities: string[];
}

const agentIcons: Record<string, string> = {
  literature: '📚',
  data_analysis: '📊',
  experiment: '🔬',
  writing: '✍️',
  code: '💻',
  general: '🤖',
};

const agentTypeNames: Record<string, string> = {
  literature: '文献助手',
  data_analysis: '数据分析',
  experiment: '实验助手',
  writing: '写作助手',
  code: '代码助手',
  general: '通用助手',
};

export default function AgentsPage() {
  const router = useRouter();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');

  useEffect(() => {
    loadAgents();
  }, []);

  const loadAgents = async () => {
    try {
      const data = await apiClient.listAgents();
      setAgents(data.agents || []);
    } catch (error: any) {
      if (error.response?.status === 401) {
        router.push('/auth/login');
      } else {
        toast.error('加载智能体失败');
      }
    } finally {
      setLoading(false);
    }
  };

  const filteredAgents = filter === 'all'
    ? agents
    : agents.filter((a) => a.agent_type === filter);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">加载中...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold text-gray-900">智能体中心</h1>
            <Link href="/dashboard" className="text-blue-600 hover:underline">
              返回工作台
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* 过滤器 */}
        <div className="mb-6 flex items-center space-x-2 overflow-x-auto pb-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-full font-medium whitespace-nowrap transition-colors ${
              filter === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            全部
          </button>
          {Object.entries(agentTypeNames).map(([type, name]) => (
            <button
              key={type}
              onClick={() => setFilter(type)}
              className={`px-4 py-2 rounded-full font-medium whitespace-nowrap transition-colors ${
                filter === type
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              {agentIcons[type]} {name}
            </button>
          ))}
        </div>

        {/* 智能体网格 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredAgents.map((agent) => (
            <Link
              key={agent.id}
              href={`/agents/${agent.id}`}
              className="bg-white rounded-lg shadow hover:shadow-lg transition-shadow p-6"
            >
              <div className="flex items-start mb-4">
                <div className="text-4xl mr-4">
                  {agentIcons[agent.agent_type] || '🤖'}
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-900 mb-1">
                    {agent.name}
                  </h3>
                  <span className="inline-block px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded-full">
                    {agentTypeNames[agent.agent_type] || agent.agent_type}
                  </span>
                </div>
              </div>

              <p className="text-gray-600 text-sm mb-4 line-clamp-3">
                {agent.description || '暂无描述'}
              </p>

              {agent.capabilities && agent.capabilities.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {agent.capabilities.slice(0, 3).map((cap: string, idx: number) => (
                    <span
                      key={idx}
                      className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded"
                    >
                      {cap}
                    </span>
                  ))}
                  {agent.capabilities.length > 3 && (
                    <span className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded">
                      +{agent.capabilities.length - 3}
                    </span>
                  )}
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100">
                <span className="text-blue-600 text-sm font-medium">
                  开始对话 →
                </span>
              </div>
            </Link>
          ))}
        </div>

        {filteredAgents.length === 0 && (
          <div className="text-center py-12 text-gray-600">
            没有找到匹配的智能体
          </div>
        )}
      </main>
    </div>
  );
}
