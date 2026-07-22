'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  FolderOpen,
  UserPlus,
  Plus,
  Loader2,
  X,
  Trash2,
  RefreshCw,
} from 'lucide-react';

interface Member {
  id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
}

interface Project {
  id: string;
  name: string;
  description?: string;
  visibility?: string;
  status?: string;
  owner?: { full_name?: string; email?: string };
  updated_at?: string;
  created_at?: string;
}

interface TeamData {
  tenant: { id: string; name: string; display_name: string; status: string };
  stats: { members: number; projects: number; files: number; conversations: number };
  members: Member[];
  projects: Project[];
}

function authHeaders(): HeadersInit {
  const token =
    typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export default function TeamPage() {
  const [data, setData] = useState<TeamData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [showProject, setShowProject] = useState(false);
  const [saving, setSaving] = useState(false);
  const [invite, setInvite] = useState({
    email: '',
    full_name: '',
    password: '',
    role: 'researcher',
  });
  const [projectForm, setProjectForm] = useState({
    name: '',
    description: '',
    visibility: 'internal',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/team', { headers: authHeaders() });
      if (res.status === 401) {
        setError('未登录或登录已过期');
        return;
      }
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || '加载团队失败');
      }
      setData(await res.json());
    } catch (e: any) {
      setError(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const inviteMember = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/team/members', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(invite),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || '邀请失败');
      setShowInvite(false);
      setInvite({ email: '', full_name: '', password: '', role: 'researcher' });
      await load();
    } catch (e: any) {
      setError(e.message || '邀请失败');
    } finally {
      setSaving(false);
    }
  };

  const createProject = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/projects', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(projectForm),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || '创建项目失败');
      setShowProject(false);
      setProjectForm({ name: '', description: '', visibility: 'internal' });
      await load();
    } catch (e: any) {
      setError(e.message || '创建项目失败');
    } finally {
      setSaving(false);
    }
  };

  const deleteProject = async (id: string) => {
    if (!confirm('确定删除该项目？')) return;
    try {
      const res = await fetch(`/api/v1/projects/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || '删除失败');
      }
      await load();
    } catch (e: any) {
      setError(e.message || '删除失败');
    }
  };

  const roleLabel = (role: string) => {
    const m: Record<string, string> = {
      admin: '管理员',
      pi: '课题负责人',
      researcher: '研究员',
      guest: '访客',
      owner: 'Owner',
      member: 'Member',
    };
    return m[role] || role;
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">团队空间</h1>
            <p className="text-gray-600">与团队成员协作，共享项目和资源</p>
          </div>
          <button
            onClick={load}
            className="flex items-center gap-2 px-3 py-2 text-sm border rounded-lg bg-white hover:bg-gray-50"
          >
            <RefreshCw className="w-4 h-4" />
            刷新
          </button>
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
            {error}
          </div>
        )}

        <div className="mb-8 p-6 bg-white rounded-xl border border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">当前团队</h2>
              <p className="text-sm text-gray-600 mt-1">
                {data?.tenant?.display_name || data?.tenant?.name || '—'}
              </p>
            </div>
            <button
              onClick={() => setShowInvite(true)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              <UserPlus className="w-4 h-4" />
              邀请成员
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
            {[
              { label: '团队成员', value: data?.stats?.members ?? 0 },
              { label: '共享项目', value: data?.stats?.projects ?? 0 },
              { label: '共享文件', value: data?.stats?.files ?? 0 },
              { label: '团队对话', value: data?.stats?.conversations ?? 0 },
            ].map((s) => (
              <div key={s.label} className="p-4 bg-gray-50 rounded-lg text-center">
                <div className="text-2xl font-bold text-gray-900">{s.value}</div>
                <div className="text-sm text-gray-600 mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        <section className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">团队项目</h2>
            <button
              onClick={() => setShowProject(true)}
              className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> 新建项目
            </button>
          </div>

          {!data?.projects?.length ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
              <FolderOpen className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600 mb-4">还没有团队项目</p>
              <button
                onClick={() => setShowProject(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                创建第一个团队项目
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.projects.map((p) => (
                <div
                  key={p.id}
                  className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-sm transition-shadow"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/projects/${p.id}/files`}
                        className="font-semibold text-gray-900 hover:text-blue-600"
                      >
                        {p.name}
                      </Link>
                      <p className="text-sm text-gray-500 mt-1 line-clamp-2">
                        {p.description || '暂无描述'}
                      </p>
                    </div>
                    <button
                      onClick={() => deleteProject(p.id)}
                      className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded"
                      title="删除项目"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-xs text-gray-500">
                    <span>{p.visibility || 'private'}</span>
                    <span>{p.owner?.full_name || p.owner?.email || '—'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold text-gray-900">团队成员</h2>
            <Link href="/admin/users" className="text-blue-600 hover:text-blue-700 text-sm font-medium">
              管理成员 →
            </Link>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-200">
            {(data?.members || []).map((member) => (
              <div key={member.id} className="p-4 flex items-center justify-between hover:bg-gray-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-500 rounded-full flex items-center justify-center text-white font-medium">
                    {(member.full_name || member.email || '?')[0]}
                  </div>
                  <div>
                    <div className="font-medium text-gray-900">{member.full_name || '—'}</div>
                    <div className="text-sm text-gray-600">{member.email}</div>
                  </div>
                </div>
                <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm">
                  {roleLabel(member.role)}
                </span>
              </div>
            ))}
            {!data?.members?.length && (
              <div className="p-8 text-center text-gray-500">
                <Users className="w-10 h-10 mx-auto mb-2 text-gray-300" />
                暂无成员
              </div>
            )}
          </div>
        </section>
      </div>

      {showInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">邀请成员</h3>
              <button onClick={() => setShowInvite(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                placeholder="邮箱"
                value={invite.email}
                onChange={(e) => setInvite({ ...invite, email: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              />
              <input
                placeholder="姓名"
                value={invite.full_name}
                onChange={(e) => setInvite({ ...invite, full_name: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              />
              <input
                type="password"
                placeholder="初始密码（至少8位）"
                value={invite.password}
                onChange={(e) => setInvite({ ...invite, password: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              />
              <select
                value={invite.role}
                onChange={(e) => setInvite({ ...invite, role: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              >
                <option value="researcher">研究员</option>
                <option value="pi">课题负责人</option>
                <option value="admin">管理员</option>
                <option value="guest">访客</option>
              </select>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setShowInvite(false)} className="px-4 py-2 border rounded-lg text-sm">
                取消
              </button>
              <button
                onClick={inviteMember}
                disabled={saving || !invite.email || invite.password.length < 8}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50"
              >
                {saving ? '提交中...' : '邀请'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">新建项目</h3>
              <button onClick={() => setShowProject(false)} className="p-1 hover:bg-gray-100 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                placeholder="项目名称"
                value={projectForm.name}
                onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              />
              <textarea
                placeholder="项目描述"
                value={projectForm.description}
                onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg min-h-[80px]"
              />
              <select
                value={projectForm.visibility}
                onChange={(e) => setProjectForm({ ...projectForm, visibility: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              >
                <option value="private">私有</option>
                <option value="internal">团队内可见</option>
                <option value="public">公开</option>
              </select>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setShowProject(false)} className="px-4 py-2 border rounded-lg text-sm">
                取消
              </button>
              <button
                onClick={createProject}
                disabled={saving || !projectForm.name.trim()}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50"
              >
                {saving ? '创建中...' : '创建'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
