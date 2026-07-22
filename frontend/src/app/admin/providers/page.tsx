'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, Plus, Check, X, AlertCircle, Loader2, RefreshCw, Trash2, Edit2 } from 'lucide-react';
import api, { Provider } from '@/lib/api';

export default function ProvidersPage() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingProvider, setEditingProvider] = useState<Provider | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    type: 'openai',
    api_key: '',
    base_url: '',
    enabled: true,
  });
  const [fetchingModels, setFetchingModels] = useState<string | null>(null);

  // 加载 Providers
  useEffect(() => {
    fetchProviders();
  }, []);

  const fetchProviders = async () => {
    try {
      const data = await api.getProviders();
      setProviders(data);
    } catch (err) {
      console.error('Error loading providers:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createProvider({
        name: formData.name,
        type: formData.type as Provider['type'],
        api_key: formData.api_key,
        base_url: formData.base_url || undefined,
        enabled: formData.enabled,
      });
      await fetchProviders();
      setShowAddForm(false);
      setFormData({ name: '', type: 'openai', api_key: '', base_url: '', enabled: true });
    } catch (err) {
      console.error('Error creating provider:', err);
      alert('创建失败');
    }
  };

  const handleEdit = (provider: Provider) => {
    setEditingProvider(provider);
    setFormData({
      name: provider.name,
      type: provider.type,
      api_key: provider.api_key,
      base_url: provider.base_url || '',
      enabled: provider.enabled,
    });
    setShowAddForm(false);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProvider) return;

    try {
      await api.updateProvider(editingProvider.id, {
        name: formData.name,
        type: formData.type as Provider['type'],
        api_key: formData.api_key,
        base_url: formData.base_url || undefined,
        enabled: formData.enabled,
      });
      await fetchProviders();
      setEditingProvider(null);
      setFormData({ name: '', type: 'openai', api_key: '', base_url: '', enabled: true });
    } catch (err) {
      console.error('Error updating provider:', err);
      alert('更新失败');
    }
  };

  const handleCancelEdit = () => {
    setEditingProvider(null);
    setFormData({ name: '', type: 'openai', api_key: '', base_url: '', enabled: true });
  };

  const handleFetchModels = async (provider: Provider) => {
    setFetchingModels(provider.id);
    try {
      const result = await api.syncProviderModels(provider.id);
      await fetchProviders();
      alert(`成功拉取并保存 ${result.count} 个模型！`);
    } catch (err: any) {
      console.error('Error syncing models:', err);
      alert(`拉取失败: ${err.error || err.message || '未知错误'}`);
    } finally {
      setFetchingModels(null);
    }
  };

  const handleToggleEnabled = async (provider: Provider) => {
    try {
      await api.updateProvider(provider.id, {
        enabled: !provider.enabled,
      });
      await fetchProviders();
    } catch (err) {
      console.error('Error updating provider:', err);
      alert('更新失败');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这个 Provider 吗？')) return;

    try {
      await api.deleteProvider(id);
      await fetchProviders();
    } catch (err) {
      console.error('Error deleting provider:', err);
      alert('删除失败');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <h1 className="text-2xl font-bold text-gray-900">Provider 管理</h1>
          </div>
          <button
            onClick={() => setShowAddForm(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-5 h-5" />
            添加 Provider
          </button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {(showAddForm || editingProvider) && (
          <div className="mb-6 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">
              {editingProvider ? '编辑 Provider' : '添加新 Provider'}
            </h3>
            <form onSubmit={editingProvider ? handleUpdate : handleAdd} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">名称 *</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">类型 *</label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                  >
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  API Key * {editingProvider && <span className="text-xs text-gray-500">(留空表示不修改)</span>}
                </label>
                <input
                  type="password"
                  value={formData.api_key}
                  onChange={(e) => setFormData({ ...formData, api_key: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                  required={!editingProvider}
                  placeholder={editingProvider ? '••••••••' : ''}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Base URL</label>
                <input
                  type="text"
                  value={formData.base_url}
                  onChange={(e) => setFormData({ ...formData, base_url: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                  placeholder="https://api.openai.com"
                />
              </div>
              <div className="flex gap-3">
                <button type="submit" className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                  {editingProvider ? '保存' : '创建'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm(false);
                    handleCancelEdit();
                  }}
                  className="px-6 py-2 border rounded-lg hover:bg-gray-50"
                >
                  取消
                </button>
              </div>
            </form>
          </div>
        )}

        {providers.length === 0 ? (
          <div className="bg-white rounded-xl p-12 text-center">
            <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-semibold mb-2">暂无 Provider</h3>
            <button onClick={() => setShowAddForm(true)} className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg">
              添加第一个 Provider
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {providers.map((provider) => (
              <div key={provider.id} className="bg-white rounded-xl border p-6">
                <div className="flex justify-between">
                  <div>
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-semibold">{provider.name}</h3>
                      <span className={`px-2 py-1 text-xs rounded-full ${
                        provider.enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100'
                      }`}>
                        {provider.enabled ? '已启用' : '已禁用'}
                      </span>
                    </div>
                    <div className="text-sm text-gray-600 space-y-1">
                      <p>类型: {provider.type}</p>
                      <p>可用模型: {provider.models?.length || 0} 个</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleFetchModels(provider)}
                      disabled={!provider.enabled || fetchingModels === provider.id}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg disabled:opacity-50"
                      title="拉取模型"
                    >
                      {fetchingModels === provider.id ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-5 h-5" />
                      )}
                    </button>
                    <button
                      onClick={() => handleEdit(provider)}
                      className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg"
                      title="编辑"
                    >
                      <Edit2 className="w-5 h-5" />
                    </button>
                    <button
                      onClick={() => handleToggleEnabled(provider)}
                      className="p-2 hover:bg-gray-100 rounded-lg"
                      title={provider.enabled ? '禁用' : '启用'}
                    >
                      {provider.enabled ? <X className="w-5 h-5" /> : <Check className="w-5 h-5" />}
                    </button>
                    <button
                      onClick={() => handleDelete(provider.id)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                      title="删除"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
