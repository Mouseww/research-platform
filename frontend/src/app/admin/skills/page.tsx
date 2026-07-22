'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Search,
  Zap,
  Filter,
  RefreshCw,
  Check,
  X,
  Loader2,
} from 'lucide-react';

interface SkillInfo {
  name: string;
  description: string;
  category: string;
  tags: string[];
  version?: string;
  author?: string;
  location: string;
  enabled: boolean;
  entry?: boolean;
}

interface SkillsResponse {
  data: SkillInfo[];
  total: number;
  categories: Record<string, number>;
  disabled?: string[];
  stats?: {
    total: number;
    enabled: number;
    disabled: number;
  };
}

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('access_token');
}

function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL || '/api/v1';
}

export default function SkillsAdminPage() {
  const [skills, setSkills] = useState<SkillInfo[]>([]);
  const [categories, setCategories] = useState<Record<string, number>>({});
  const [stats, setStats] = useState({ total: 0, enabled: 0, disabled: 0 });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [enabledFilter, setEnabledFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const fetchSkills = useCallback(async (opts?: { refresh?: boolean }) => {
    setLoading(true);
    setError(null);
    try {
      const token = getToken();
      if (!token) {
        window.location.href = '/auth/login';
        return;
      }
      const params = new URLSearchParams();
      if (filter !== 'all') params.set('category', filter);
      if (search.trim()) params.set('search', search.trim());
      if (enabledFilter === 'enabled') params.set('enabled', 'true');
      if (enabledFilter === 'disabled') params.set('enabled', 'false');
      if (opts?.refresh) params.set('refresh', '1');

      const res = await fetch(`${apiBase()}/skills?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        localStorage.removeItem('access_token');
        window.location.href = '/auth/login';
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      const data: SkillsResponse = await res.json();
      setSkills(data.data || []);
      setCategories(data.categories || {});
      setStats(
        data.stats || {
          total: data.total || 0,
          enabled: (data.data || []).filter((s) => s.enabled).length,
          disabled: (data.disabled || []).length,
        },
      );
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '加载 Skills 失败');
      setSkills([]);
    } finally {
      setLoading(false);
    }
  }, [filter, search, enabledFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchSkills();
    }, 200);
    return () => clearTimeout(t);
  }, [fetchSkills]);

  const categoryList = useMemo(() => {
    return Object.entries(categories).sort((a, b) => b[1] - a[1]);
  }, [categories]);

  const toggleSkill = async (name: string, enabled: boolean) => {
    setBusy(name);
    try {
      const token = getToken();
      const res = await fetch(`${apiBase()}/skills/${encodeURIComponent(name)}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || '更新失败');
      }
      await fetchSkills();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '更新失败');
    } finally {
      setBusy(null);
    }
  };

  const batchSet = async (enabled: boolean) => {
    if (selected.size === 0) return;
    setBusy('batch');
    try {
      const token = getToken();
      const res = await fetch(`${apiBase()}/skills/batch`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ names: Array.from(selected), enabled }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || '批量更新失败');
      }
      setSelected(new Set());
      await fetchSkills();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '批量更新失败');
    } finally {
      setBusy(null);
    }
  };

  const reload = async () => {
    setBusy('reload');
    try {
      const token = getToken();
      await fetch(`${apiBase()}/skills/reload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      await fetchSkills({ refresh: true });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '重载失败');
    } finally {
      setBusy(null);
    }
  };

  const toggleSelect = (name: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <Zap className="w-6 h-6 text-yellow-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">OpenScience Skills</h1>
              <p className="text-sm text-gray-500">直接管理 OpenScience 引擎 skills，非平台副本</p>
            </div>
          </div>
          <button
            onClick={reload}
            disabled={busy === 'reload'}
            className="flex items-center gap-2 px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors disabled:opacity-50"
          >
            {busy === 'reload' ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <RefreshCw className="w-5 h-5" />
            )}
            重新扫描
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
            {error}
          </div>
        )}

        {/* Stats */}
        <div className="bg-gradient-to-r from-yellow-50 to-orange-50 rounded-xl p-6 mb-6 border border-yellow-200">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h3 className="text-2xl font-bold text-gray-900">
                {stats.total || skills.length} Skills
              </h3>
              <p className="text-gray-600 mt-1">
                来源：OpenScience <code className="text-xs bg-white/70 px-1 rounded">/openscience/backend/cli/skills</code>
              </p>
            </div>
            <div className="flex gap-6 text-center">
              <div>
                <div className="text-2xl font-bold text-green-600">{stats.enabled}</div>
                <div className="text-xs text-gray-600">已启用</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-red-500">{stats.disabled}</div>
                <div className="text-xs text-gray-600">已禁用</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-yellow-600">{categoryList.length}</div>
                <div className="text-xs text-gray-600">分类</div>
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 mb-4">
          <div className="flex-1 min-w-[220px] relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索 skill 名称 / 描述 / 标签..."
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500"
            />
          </div>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500"
          >
            <option value="all">全部分类 ({stats.total || Object.values(categories).reduce((a, b) => a + b, 0)})</option>
            {categoryList.map(([cat, n]) => (
              <option key={cat} value={cat}>
                {cat} ({n})
              </option>
            ))}
          </select>
          <select
            value={enabledFilter}
            onChange={(e) => setEnabledFilter(e.target.value as 'all' | 'enabled' | 'disabled')}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-500"
          >
            <option value="all">全部状态</option>
            <option value="enabled">仅启用</option>
            <option value="disabled">仅禁用</option>
          </select>
        </div>

        {/* Batch actions */}
        {selected.size > 0 && (
          <div className="mb-4 flex items-center gap-3 p-3 bg-white border border-gray-200 rounded-lg">
            <Filter className="w-4 h-4 text-gray-500" />
            <span className="text-sm text-gray-700">已选 {selected.size} 个</span>
            <button
              onClick={() => batchSet(true)}
              className="px-3 py-1 text-sm bg-green-600 text-white rounded-md hover:bg-green-700"
            >
              批量启用
            </button>
            <button
              onClick={() => batchSet(false)}
              className="px-3 py-1 text-sm bg-red-600 text-white rounded-md hover:bg-red-700"
            >
              批量禁用
            </button>
            <button
              onClick={() => setSelected(new Set())}
              className="px-3 py-1 text-sm text-gray-600 hover:bg-gray-100 rounded-md"
            >
              取消选择
            </button>
          </div>
        )}

        {/* List */}
        {loading ? (
          <div className="flex items-center justify-center py-20 text-gray-500">
            <Loader2 className="w-6 h-6 animate-spin mr-2" />
            加载 OpenScience skills...
          </div>
        ) : skills.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            没有匹配的 skills。确认 agent-runtime 已挂载 OpenScience 源码。
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
            {skills.map((skill) => (
              <div
                key={skill.name}
                className="flex items-start gap-3 p-4 hover:bg-gray-50 transition-colors"
              >
                <input
                  type="checkbox"
                  checked={selected.has(skill.name)}
                  onChange={() => toggleSelect(skill.name)}
                  className="mt-1.5 rounded border-gray-300"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-gray-900">{skill.name}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-50 text-yellow-800 border border-yellow-200">
                      {skill.category}
                    </span>
                    {!skill.enabled && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
                        已禁用
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-600 mt-1 line-clamp-2">
                    {skill.description || '（无描述）'}
                  </p>
                  {skill.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {skill.tags.slice(0, 6).map((tag) => (
                        <span
                          key={tag}
                          className="text-xs px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  onClick={() => toggleSkill(skill.name, !skill.enabled)}
                  disabled={busy === skill.name}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 ${
                    skill.enabled
                      ? 'bg-green-50 text-green-700 hover:bg-green-100 border border-green-200'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200 border border-gray-200'
                  }`}
                >
                  {busy === skill.name ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : skill.enabled ? (
                    <>
                      <Check className="w-4 h-4" /> 启用中
                    </>
                  ) : (
                    <>
                      <X className="w-4 h-4" /> 已禁用
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 text-sm text-gray-500">
          显示 {skills.length} 条
          {filter !== 'all' || search || enabledFilter !== 'all'
            ? '（已过滤）'
            : ` / 共 ${stats.total} 条`}
          。Agent 绑定的 skills 在「智能体编辑」页配置，运行时会通过 OpenScience permission.skill 生效。
        </div>
      </div>
    </div>
  );
}
