'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Save, AlertCircle, Plus, X, Check } from 'lucide-react';

interface Model {
  id: string;
  provider_id: string;
  provider: string;
  type: string;
}

interface AgentFormData {
  name: string;
  type: string;
  description: string;
  icon: string;
  model: string;
  provider: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
  skills: string[];
  tools: string[];
  mcpServers: string[];
}

export default function AgentEditPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const isNew = params.id === 'new';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [availableModels, setAvailableModels] = useState<Model[]>([]);
  const [availableSkills, setAvailableSkills] = useState<string[]>([]);
  const [availableTools, setAvailableTools] = useState<string[]>([]);
  const [availableMCP, setAvailableMCP] = useState<string[]>([]);
  const [skillSearch, setSkillSearch] = useState('');

  const [formData, setFormData] = useState<AgentFormData>({
    name: '',
    type: 'research',
    description: '',
    icon: '🤖',
    model: '',
    provider: '',
    temperature: 0.7,
    maxTokens: 4000,
    systemPrompt: '',
    skills: [],
    tools: [],
    mcpServers: [],
  });

  useEffect(() => {
    fetchModels();
    fetchOpenScienceCapabilities();
    if (!isNew) {
      fetchAgent();
    }
  }, []);

  const fetchModels = async () => {
    try {
      const token = localStorage.getItem('access_token');
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
      
      if (!token) {
        console.warn('No access token found, redirecting to login...');
        window.location.href = '/auth/login';
        return;
      }
      
      const response = await fetch(`${apiUrl}/providers/models`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      
      if (response.status === 401) {
        console.warn('Token expired, redirecting to login...');
        localStorage.removeItem('access_token');
        window.location.href = '/auth/login';
        return;
      }
      
      const data = await response.json();
      setAvailableModels(data.data?.models || []);
    } catch (err) {
      console.error('Failed to fetch models:', err);
      setAvailableModels([]); // Fallback to empty array
    }
  };

  const fetchOpenScienceCapabilities = async () => {
    // 从平台 /skills API 读取真实 OpenScience skills
    try {
      const token = localStorage.getItem('access_token');
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
      if (!token) return;

      const res = await fetch(`${apiUrl}/skills?enabled=true`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const names = (data.data || [])
          .map((s: { name: string }) => s.name)
          .filter(Boolean)
          .sort();
        if (names.length > 0) {
          setAvailableSkills(names);
        }
      } else {
        console.warn('Failed to load OpenScience skills, using fallback');
      }
    } catch (err) {
      console.error('Failed to fetch OpenScience skills:', err);
    }

    setAvailableTools([
      'terminal', 'file', 'web', 'vision', 'browser', 'search',
      'coding', 'bash', 'webfetch', 'websearch', 'skill', 'codesearch',
    ]);
    setAvailableMCP([
      'filesystem', 'github', 'postgres', 'puppeteer', 'slack',
      'brave-search', 'fetch', 'memory', 'sequential-thinking',
    ]);
  };

  const fetchAgent = async () => {
    try {
      const token = localStorage.getItem('access_token');
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
      const response = await fetch(
        `${apiUrl}/agents/${params.id}`,
        {
          headers: { 'Authorization': `Bearer ${token}` },
        }
      );

      if (response.ok) {
        const data = await response.json();
        const agent = data.data;
        
        // 解析 skills / tools（支持数组或 {name:true} 对象）
        const skills = Array.isArray(agent.skills)
          ? agent.skills.map(String)
          : agent.skills
            ? Object.keys(agent.skills).filter((k: string) => !/^\d+$/.test(k) && agent.skills[k] !== false)
            : [];
        const tools = Array.isArray(agent.tools)
          ? agent.tools.map(String)
          : agent.tools
            ? Object.keys(agent.tools).filter((k: string) => !/^\d+$/.test(k) && agent.tools[k] !== false)
            : [];
        
        setFormData({
          name: agent.name || '',
          type: agent.type || 'research',
          description: agent.description || '',
          icon: agent.icon || '🤖',
          model: agent.model || '',
          provider: agent.provider || '',
          temperature: agent.temperature || 0.7,
          maxTokens: agent.max_tokens || 4000,
          systemPrompt: agent.system_prompt || '',
          skills,
          tools,
          mcpServers: [],
        });
      }
    } catch (err) {
      console.error('Failed to fetch agent:', err);
      setError('加载智能体失败');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('access_token');
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
      const url = isNew
        ? `${apiUrl}/agents`
        : `${apiUrl}/agents/${params.id}`;

      // skills 存为 OpenScience skill 名称数组；tools 仍可 map
      const toolsObj: Record<string, boolean> = {};
      formData.tools.forEach(tool => { toolsObj[tool] = true; });

      const response = await fetch(url, {
        method: isNew ? 'POST' : 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: formData.name,
          type: formData.type,
          description: formData.description,
          icon: formData.icon,
          model: formData.model,
          temperature: formData.temperature,
          max_tokens: formData.maxTokens,
          system_prompt: formData.systemPrompt,
          skills: formData.skills, // string[]
          tools: toolsObj,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || '保存失败');
      }

      router.push('/admin/agents');
    } catch (err: any) {
      setError(err.message || '保存失败');
    } finally {
      setLoading(false);
    }
  };

  const toggleSkill = (skill: string) => {
    setFormData(prev => ({
      ...prev,
      skills: prev.skills.includes(skill)
        ? prev.skills.filter(s => s !== skill)
        : [...prev.skills, skill],
    }));
  };

  const toggleTool = (tool: string) => {
    setFormData(prev => ({
      ...prev,
      tools: prev.tools.includes(tool)
        ? prev.tools.filter(t => t !== tool)
        : [...prev.tools, tool],
    }));
  };

  const toggleMCP = (mcp: string) => {
    setFormData(prev => ({
      ...prev,
      mcpServers: prev.mcpServers.includes(mcp)
        ? prev.mcpServers.filter(m => m !== mcp)
        : [...prev.mcpServers, mcp],
    }));
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between max-w-6xl mx-auto">
          <div className="flex items-center gap-3">
            <Link
              href="/admin/agents"
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-2xl font-bold text-gray-900">
              {isNew ? '新建智能体' : '编辑智能体'}
            </h1>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <span className="text-red-700">{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* 基本信息 */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">基本信息</h2>
            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  名称 *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="例如：通用研究助手"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  类型 *
                </label>
                <select
                  required
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="research">研究助手</option>
                  <option value="biology">生物学</option>
                  <option value="physics">物理学</option>
                  <option value="chemistry">化学</option>
                  <option value="ml">机器学习</option>
                  <option value="data">数据分析</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  图标
                </label>
                <input
                  type="text"
                  value={formData.icon}
                  onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="🤖"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  模型 *
                </label>
                <select
                  required
                  value={formData.model}
                  onChange={(e) => {
                    const selectedModel = availableModels.find(m => m.id === e.target.value);
                    setFormData({
                      ...formData,
                      model: e.target.value,
                      provider: selectedModel?.provider || '',
                    });
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">选择模型</option>
                  {availableModels.map((model) => (
                    <option key={`${model.provider_id}-${model.id}`} value={model.id}>
                      {model.id} ({model.provider})
                    </option>
                  ))}
                </select>
                {formData.provider && (
                  <p className="mt-1 text-sm text-gray-500">Provider: {formData.provider}</p>
                )}
                {availableModels.length === 0 && (
                  <p className="mt-1 text-sm text-yellow-600">
                    暂无可用模型。请先在 <Link href="/admin/providers" className="underline">Provider 管理</Link> 中配置并拉取模型。
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                描述
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={3}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="描述这个智能体的用途和特点..."
              />
            </div>
          </div>

          {/* 模型参数 */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">模型参数</h2>
            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Temperature: {formData.temperature}
                </label>
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  value={formData.temperature}
                  onChange={(e) => setFormData({ ...formData, temperature: parseFloat(e.target.value) })}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-gray-500 mt-1">
                  <span>精确</span>
                  <span>创造</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Max Tokens: {formData.maxTokens}
                </label>
                <input
                  type="range"
                  min="1000"
                  max="32000"
                  step="1000"
                  value={formData.maxTokens}
                  onChange={(e) => setFormData({ ...formData, maxTokens: parseInt(e.target.value) })}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-gray-500 mt-1">
                  <span>1K</span>
                  <span>32K</span>
                </div>
              </div>
            </div>
          </div>

          {/* System Prompt */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">System Prompt</h2>
            <textarea
              value={formData.systemPrompt}
              onChange={(e) => setFormData({ ...formData, systemPrompt: e.target.value })}
              rows={8}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono text-sm"
              placeholder="You are a helpful research assistant..."
            />
          </div>

          {/* OpenScience Skills */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">OpenScience Skills</h2>
            <p className="text-sm text-gray-500 mb-3">
              选择此智能体可使用的 OpenScience Skills。空选 = 使用全局已启用的全部 skills。
              已选 {formData.skills.length} / 可用 {availableSkills.length}
            </p>
            <input
              type="text"
              value={skillSearch}
              onChange={(e) => setSkillSearch(e.target.value)}
              placeholder="搜索 skill 名称..."
              className="w-full mb-3 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
            <div className="flex flex-wrap gap-2 max-h-64 overflow-y-auto p-1">
              {availableSkills
                .filter((skill) =>
                  !skillSearch || skill.toLowerCase().includes(skillSearch.toLowerCase())
                )
                .slice(0, 200)
                .map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => toggleSkill(skill)}
                  className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                    formData.skills.includes(skill)
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-blue-300'
                  }`}
                >
                  {formData.skills.includes(skill) && (
                    <Check className="w-3 h-3 inline mr-1" />
                  )}
                  {skill}
                </button>
              ))}
              {availableSkills.length === 0 && (
                <span className="text-sm text-gray-400">暂无可用 skills，请确认 /api/v1/skills 正常</span>
              )}
            </div>
            {formData.skills.length > 0 && (
              <button
                type="button"
                onClick={() => setFormData((prev) => ({ ...prev, skills: [] }))}
                className="mt-3 text-sm text-gray-500 hover:text-red-600"
              >
                清空选择（恢复使用全局 enabled）
              </button>
            )}
          </div>

          {/* Tools */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Tools</h2>
            <p className="text-sm text-gray-600 mb-4">
              选择此智能体可以使用的工具（已选 {formData.tools.length} 个）
            </p>
            <div className="grid grid-cols-4 gap-3">
              {availableTools.map((tool) => (
                <button
                  key={tool}
                  type="button"
                  onClick={() => toggleTool(tool)}
                  className={`px-4 py-2 rounded-lg border-2 transition-all flex items-center justify-between ${
                    formData.tools.includes(tool)
                      ? 'border-green-500 bg-green-50 text-green-700'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <span className="text-sm font-medium">{tool}</span>
                  {formData.tools.includes(tool) && (
                    <Check className="w-4 h-4 text-green-600" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* MCP Servers */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">MCP Servers</h2>
            <p className="text-sm text-gray-600 mb-4">
              选择此智能体可以连接的 MCP 服务器（已选 {formData.mcpServers.length} 个）
            </p>
            <div className="grid grid-cols-3 gap-3">
              {availableMCP.map((mcp) => (
                <button
                  key={mcp}
                  type="button"
                  onClick={() => toggleMCP(mcp)}
                  className={`px-4 py-2 rounded-lg border-2 transition-all flex items-center justify-between ${
                    formData.mcpServers.includes(mcp)
                      ? 'border-purple-500 bg-purple-50 text-purple-700'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <span className="text-sm font-medium">{mcp}</span>
                  {formData.mcpServers.includes(mcp) && (
                    <Check className="w-4 h-4 text-purple-600" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* 提交按钮 */}
          <div className="flex justify-end gap-4">
            <button
              type="button"
              onClick={() => router.push('/admin/agents')}
              className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  保存中...
                </>
              ) : (
                <>
                  <Save className="w-5 h-5" />
                  {isNew ? '创建智能体' : '保存更改'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
