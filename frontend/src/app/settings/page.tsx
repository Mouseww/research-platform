'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  User as UserIcon,
  Lock,
  Bell,
  Palette,
  Save,
  Loader2,
  Check,
} from 'lucide-react';

type Tab = 'profile' | 'password' | 'preferences';

interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  tenant_id: string;
  metadata?: any;
  tenant?: { name?: string; display_name?: string };
}

function token() {
  return typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
}

export default function SettingsPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('profile');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [fullName, setFullName] = useState('');
  const [institution, setInstitution] = useState('');
  const [researchField, setResearchField] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [prefs, setPrefs] = useState({
    theme: 'system',
    language: 'zh-CN',
    notify_email: true,
    notify_done: true,
  });

  const load = useCallback(async () => {
    const t = token();
    if (!t) {
      router.push('/auth/login');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/v1/users/me', {
        headers: { Authorization: `Bearer ${t}` },
      });
      if (res.status === 401) {
        localStorage.removeItem('access_token');
        router.push('/auth/login');
        return;
      }
      if (!res.ok) throw new Error('加载失败');
      const data = await res.json();
      setProfile(data);
      setFullName(data.full_name || '');
      let meta: any = {};
      if (typeof data.metadata === 'string' && data.metadata) {
        try { meta = JSON.parse(data.metadata); } catch { meta = {}; }
      } else if (data.metadata && typeof data.metadata === 'object') {
        meta = data.metadata;
      }
      setInstitution(meta.institution || '');
      setResearchField(meta.research_field || '');
      if (meta.preferences) {
        setPrefs((p) => ({ ...p, ...meta.preferences }));
      }
    } catch (e: any) {
      setMessage({ type: 'err', text: e.message || '加载失败' });
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  const saveProfile = async () => {
    if (!profile) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/v1/users/${profile.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          full_name: fullName,
          institution,
          research_field: researchField,
        }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || '保存失败');
      }
      setMessage({ type: 'ok', text: '个人资料已保存' });
      await load();
    } catch (e: any) {
      setMessage({ type: 'err', text: e.message || '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  const savePassword = async () => {
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'err', text: '两次输入的新密码不一致' });
      return;
    }
    if (newPassword.length < 8) {
      setMessage({ type: 'err', text: '新密码至少 8 位' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/v1/users/me/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '修改失败');
      setMessage({ type: 'ok', text: '密码已更新' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (e: any) {
      setMessage({ type: 'err', text: e.message || '修改失败' });
    } finally {
      setSaving(false);
    }
  };

  const savePrefs = async () => {
    if (!profile) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/v1/users/${profile.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token()}`,
        },
        body: JSON.stringify({
          metadata: { preferences: prefs },
        }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || '保存失败');
      }
      setMessage({ type: 'ok', text: '偏好已保存' });
    } catch (e: any) {
      setMessage({ type: 'err', text: e.message || '保存失败' });
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: 'profile', label: '个人资料', icon: UserIcon },
    { id: 'password', label: '修改密码', icon: Lock },
    { id: 'preferences', label: '偏好设置', icon: Palette },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="border-b border-gray-200 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 flex items-center gap-4">
          <Link href="/" className="p-2 rounded-lg hover:bg-gray-100 text-gray-600">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">系统设置</h1>
            <p className="text-sm text-gray-500 mt-0.5">管理个人资料、密码与偏好</p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        {message && (
          <div
            className={`mb-4 px-4 py-3 rounded-lg text-sm flex items-center gap-2 ${
              message.type === 'ok'
                ? 'bg-green-50 text-green-800 border border-green-200'
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}
          >
            {message.type === 'ok' ? <Check className="w-4 h-4" /> : null}
            {message.text}
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-6">
          <aside className="md:w-52 shrink-0 space-y-1">
            {tabs.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => { setTab(item.id); setMessage(null); }}
                  className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    tab === item.id
                      ? 'bg-teal-50 text-teal-700'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </aside>

          <div className="flex-1 bg-white rounded-xl border border-gray-200 p-6">
            {loading ? (
              <div className="flex items-center justify-center py-16 text-gray-400">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
            ) : tab === 'profile' ? (
              <div className="space-y-5">
                <h2 className="text-lg font-semibold text-gray-900">个人资料</h2>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">邮箱</label>
                  <input
                    disabled
                    value={profile?.email || ''}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-500"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">显示名称</label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">机构</label>
                    <input
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                      placeholder="例如：某某大学"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-600 mb-1">研究方向</label>
                    <input
                      value={researchField}
                      onChange={(e) => setResearchField(e.target.value)}
                      placeholder="例如：分子生物学"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm text-gray-500">
                  <div>角色：<span className="text-gray-800 font-medium">{profile?.role}</span></div>
                  <div>租户：<span className="text-gray-800 font-medium">{profile?.tenant?.display_name || profile?.tenant?.name || '—'}</span></div>
                </div>
                <button
                  onClick={saveProfile}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  保存资料
                </button>
              </div>
            ) : tab === 'password' ? (
              <div className="space-y-5 max-w-md">
                <h2 className="text-lg font-semibold text-gray-900">修改密码</h2>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">当前密码</label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">新密码</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">确认新密码</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                  />
                </div>
                <button
                  onClick={savePassword}
                  disabled={saving || !currentPassword || !newPassword}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  更新密码
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <h2 className="text-lg font-semibold text-gray-900">偏好设置</h2>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">界面语言</label>
                  <select
                    value={prefs.language}
                    onChange={(e) => setPrefs({ ...prefs, language: e.target.value })}
                    className="w-full max-w-xs px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    <option value="zh-CN">简体中文</option>
                    <option value="en">English</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">主题</label>
                  <select
                    value={prefs.theme}
                    onChange={(e) => setPrefs({ ...prefs, theme: e.target.value })}
                    className="w-full max-w-xs px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    <option value="system">跟随系统</option>
                    <option value="light">浅色</option>
                    <option value="dark">深色</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={prefs.notify_email}
                    onChange={(e) => setPrefs({ ...prefs, notify_email: e.target.checked })}
                    className="rounded border-gray-300 text-teal-600"
                  />
                  <Bell className="w-4 h-4 text-gray-400" />
                  邮件通知
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={prefs.notify_done}
                    onChange={(e) => setPrefs({ ...prefs, notify_done: e.target.checked })}
                    className="rounded border-gray-300 text-teal-600"
                  />
                  任务完成提醒
                </label>
                <button
                  onClick={savePrefs}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  保存偏好
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
