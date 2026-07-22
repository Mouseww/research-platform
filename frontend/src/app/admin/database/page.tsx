'use client';

import { useState, useEffect, useCallback } from 'react';
import { Database, Table, RefreshCw, AlertCircle, Activity, HardDrive } from 'lucide-react';

interface TableInfo {
  name: string;
  rows: number;
  size: string;
  updated_at?: string;
}

interface DbStats {
  total_tables: number;
  total_size: string;
  tables: TableInfo[];
}

interface HealthInfo {
  status: string;
  healthy: boolean;
  version?: string;
  connections?: {
    open: number;
    in_use: number;
    idle: number;
    max_open: number;
  };
}

function authHeaders(): HeadersInit {
  const token =
    typeof window !== 'undefined'
      ? localStorage.getItem('access_token') || localStorage.getItem('token')
      : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function DatabasePage() {
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [totalSize, setTotalSize] = useState('—');
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<TableInfo | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [tablesRes, healthRes] = await Promise.all([
        fetch('/api/v1/database/tables', { headers: authHeaders() }),
        fetch('/api/v1/database/health', { headers: authHeaders() }),
      ]);

      if (tablesRes.status === 401 || healthRes.status === 401) {
        setError('未登录或登录已过期，请重新登录');
        setLoading(false);
        return;
      }

      if (!tablesRes.ok) {
        const err = await tablesRes.json().catch(() => ({}));
        throw new Error(err.error || err.details || `获取表信息失败 (${tablesRes.status})`);
      }

      const data: DbStats = await tablesRes.json();
      setTables(data.tables || []);
      setTotalSize(data.total_size || '—');

      if (healthRes.ok) {
        setHealth(await healthRes.json());
      }
    } catch (err: any) {
      setError(err.message || '获取数据库信息失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const versionShort = health?.version
    ? health.version.split(',')[0].replace('PostgreSQL ', 'PostgreSQL ')
    : 'PostgreSQL';

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
            <Database className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">数据库管理</h1>
            <p className="text-sm text-gray-500">查看数据库表和统计信息</p>
          </div>
        </div>

        <button
          onClick={fetchAll}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          刷新
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="text-sm text-gray-500 mb-1 flex items-center gap-1">
            <Database className="w-3.5 h-3.5" /> 数据库
          </div>
          <div className="text-lg font-semibold text-gray-900 truncate" title={health?.version}>
            {versionShort}
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="text-sm text-gray-500 mb-1 flex items-center gap-1">
            <Activity className="w-3.5 h-3.5" /> 连接状态
          </div>
          <div className="flex items-center gap-2">
            <div
              className={`w-2 h-2 rounded-full ${
                health?.healthy ? 'bg-green-500' : loading ? 'bg-yellow-400' : 'bg-red-500'
              }`}
            />
            <div className="text-lg font-semibold text-gray-900">
              {health?.healthy ? '已连接' : loading ? '检测中' : '异常'}
            </div>
          </div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="text-sm text-gray-500 mb-1">总表数</div>
          <div className="text-lg font-semibold text-gray-900">{tables.length} 个表</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="text-sm text-gray-500 mb-1 flex items-center gap-1">
            <HardDrive className="w-3.5 h-3.5" /> 数据库大小
          </div>
          <div className="text-lg font-semibold text-gray-900">{totalSize}</div>
        </div>
      </div>

      {health?.connections && (
        <div className="mb-6 text-sm text-gray-600 bg-white border border-gray-200 rounded-lg px-4 py-3">
          连接池：open={health.connections.open} · in_use={health.connections.in_use} · idle=
          {health.connections.idle} · max_open={health.connections.max_open}
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <div className="font-medium text-red-900">错误</div>
            <div className="text-sm text-red-700">{error}</div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <RefreshCw className="w-8 h-8 text-gray-400 animate-spin" />
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  表名
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  行数
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  大小
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  最近更新
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {tables.map((table) => (
                <tr key={table.name} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <Table className="w-4 h-4 text-gray-400" />
                      <span className="font-mono text-sm font-medium text-gray-900">{table.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-700">
                    {(table.rows ?? 0).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-700">{table.size || '—'}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">
                    {table.updated_at
                      ? new Date(table.updated_at).toLocaleString('zh-CN')
                      : '—'}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => setSelected(table)}
                      className="text-sm text-teal-600 hover:text-teal-700 font-medium"
                    >
                      查看详情
                    </button>
                  </td>
                </tr>
              ))}
              {tables.length === 0 && !error && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                    没有可显示的表
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">表详情</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-500">表名</dt>
                <dd className="font-mono font-medium">{selected.name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">行数</dt>
                <dd>{(selected.rows ?? 0).toLocaleString()}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">大小</dt>
                <dd>{selected.size || '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-gray-500">最近更新</dt>
                <dd>
                  {selected.updated_at
                    ? new Date(selected.updated_at).toLocaleString('zh-CN')
                    : '—'}
                </dd>
              </div>
            </dl>
            <button
              onClick={() => setSelected(null)}
              className="mt-6 w-full py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium"
            >
              关闭
            </button>
          </div>
        </div>
      )}

      <div className="mt-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-yellow-800">
            <strong>注意：</strong>本页只读展示表统计。直接修改数据库可能导致数据不一致，请通过应用
            API 管理数据。
          </div>
        </div>
      </div>
    </div>
  );
}
