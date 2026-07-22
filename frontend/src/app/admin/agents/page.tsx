'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Edit, Trash2, Cpu, Check, AlertCircle } from 'lucide-react';
import api, { Agent } from '@/lib/api';

export default function AgentsAdminPage() {
  const router = useRouter();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAgents();
  }, []);

  const fetchAgents = async () => {
    try {
      setLoading(true);
      const data = await api.getAgents();
      setAgents(data);
      setError(null);
    } catch (err) {
      console.error('Failed to fetch agents:', err);
      setError('获取智能体列表失败');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这个智能体吗？')) return;

    try {
      await api.deleteAgent(id);
      setAgents(agents.filter(a => a.id !== id));
    } catch (err) {
      console.error('Delete failed:', err);
      alert('删除失败');
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 顶部导航 */}
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <Cpu className="w-6 h-6 text-blue-600" />
            <h1 className="text-2xl font-bold text-gray-900">智能体管理</h1>
          </div>
          <button 
            onClick={() => router.push('/admin/agents/new/edit')}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-5 h-5" />
            新建智能体
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* 错误提示 */}
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-600" />
            <span className="text-red-700">{error}</span>
          </div>
        )}

        {/* 加载状态 */}
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <p className="mt-4 text-gray-600">加载中...</p>
          </div>
        ) : agents.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
            <Cpu className="w-16 h-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">还没有智能体</h3>
            <p className="text-gray-600 mb-6">创建您的第一个智能体来开始使用</p>
            <button
              onClick={() => router.push('/admin/agents/new/edit')}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-5 h-5" />
              新建智能体
            </button>
          </div>
        ) : (
          /* 智能体列表 */
          <div className="grid grid-cols-1 gap-6">
            {agents.map((agent) => (
              <AgentCard 
                key={agent.id} 
                agent={agent} 
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}

        {/* OpenScience Agent 配置 */}
        <div className="mt-8 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">OpenScience Agent 配置</h3>
          <div className="space-y-4">
            <ConfigRow label="Agent Runtime" value="Enabled" />
            <ConfigRow label="Model Provider" value="Anthropic Claude" />
            <ConfigRow label="Default Agent" value="research" />
            <ConfigRow label="Skills Path" value="~/.openscience/skills/" />
            <ConfigRow label="MCP Servers" value="0 configured" />
          </div>
        </div>
      </div>
    </div>
  );
}

function AgentCard({ agent, onDelete }: { agent: Agent; onDelete: (id: string) => void }) {
  const router = useRouter();
  
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-4 flex-1">
          <div className="text-4xl">{agent.icon || '🤖'}</div>
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h3 className="text-xl font-semibold text-gray-900">{agent.name}</h3>
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                agent.status === 'active'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-gray-100 text-gray-700'
              }`}>
                {agent.status === 'active' ? '运行中' : '已停用'}
              </span>
              <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                {agent.type}
              </span>
            </div>
            <p className="text-gray-600 mb-3">{agent.description || '暂无描述'}</p>
            <div className="flex items-center gap-6 text-sm text-gray-500">
              <span>模型: {agent.model}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push(`/admin/agents/${agent.id}/edit`)}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            title="编辑"
          >
            <Edit className="w-5 h-5 text-gray-600" />
          </button>
          <button
            onClick={() => onDelete(agent.id)}
            className="p-2 hover:bg-red-50 rounded-lg transition-colors"
            title="删除"
          >
            <Trash2 className="w-5 h-5 text-red-600" />
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfigRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-gray-100 last:border-0">
      <span className="text-gray-600">{label}</span>
      <span className="flex items-center gap-2 text-gray-900 font-medium">
        {value}
        <Check className="w-4 h-4 text-green-600" />
      </span>
    </div>
  );
}
