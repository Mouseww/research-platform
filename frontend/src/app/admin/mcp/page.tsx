'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Package, Plus, Play, Square, RefreshCw } from 'lucide-react';

interface McpServer {
  id: string;
  name: string;
  description: string;
  status: string;
  url: string;
  tools: string[];
}

export default function McpAdminPage() {
  const [servers, setServers] = useState<McpServer[]>([
    {
      id: 'uniprot',
      name: 'UniProt',
      description: '蛋白质序列和功能数据库',
      status: 'stopped',
      url: 'https://www.uniprot.org/help/api',
      tools: ['搜索蛋白质', '获取序列', '功能注释'],
    },
    {
      id: 'pdb',
      name: 'PDB',
      description: '蛋白质数据库（结构）',
      status: 'stopped',
      url: 'https://www.rcsb.org/',
      tools: ['结构搜索', 'PDB 下载', '结构可视化'],
    },
    {
      id: 'arxiv',
      name: 'arXiv',
      description: '预印本论文库',
      status: 'stopped',
      url: 'https://arxiv.org/',
      tools: ['论文搜索', 'PDF 下载', '引用提取'],
    },
    {
      id: 'pubmed',
      name: 'PubMed',
      description: '生物医学文献数据库',
      status: 'stopped',
      url: 'https://pubmed.ncbi.nlm.nih.gov/',
      tools: ['文献搜索', '摘要提取', 'MeSH 标签'],
    },
  ]);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 顶部导航 */}
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <Package className="w-6 h-6 text-green-600" />
            <h1 className="text-2xl font-bold text-gray-900">MCP 服务器管理</h1>
          </div>
          <button className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors">
            <Plus className="w-5 h-5" />
            添加 MCP 服务器
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* MCP 介绍 */}
        <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl p-6 mb-6 border border-green-200">
          <h3 className="text-lg font-semibold text-gray-900 mb-2">什么是 MCP (Model Context Protocol)?</h3>
          <p className="text-gray-600 mb-3">
            MCP 是一种标准化协议，让 AI 模型能够连接和使用外部工具、数据源和服务。
            每个 MCP 服务器提供一组工具（tools），智能体可以调用这些工具来完成特定任务。
          </p>
          <div className="flex gap-4 text-sm">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-green-500 rounded-full"></div>
              <span className="text-gray-700">运行中: 0</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-gray-400 rounded-full"></div>
              <span className="text-gray-700">已停止: {servers.length}</span>
            </div>
          </div>
        </div>

        {/* MCP 服务器列表 */}
        <div className="grid grid-cols-1 gap-6">
          {servers.map((server) => (
            <McpServerCard key={server.id} server={server} />
          ))}
        </div>

        {/* OpenScience MCP 配置 */}
        <div className="mt-8 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">OpenScience MCP 配置</h3>
          <div className="space-y-3">
            <ConfigRow label="MCP 支持" value="Enabled" />
            <ConfigRow label="配置文件" value="~/.openscience/mcp.json" />
            <ConfigRow label="已注册服务器" value="0" />
            <ConfigRow label="可用工具" value="0" />
          </div>
          <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
            <p className="text-sm text-yellow-800">
              💡 提示: OpenScience 默认将科研数据库集成为内置 Skills，无需额外配置 MCP 服务器。
              如果需要连接自定义数据源或服务，可以添加 MCP 服务器。
            </p>
          </div>
        </div>

        {/* 快速开始指南 */}
        <div className="mt-8 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">如何添加 MCP 服务器?</h3>
          <ol className="space-y-3 text-sm text-gray-600">
            <li className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 bg-green-100 text-green-800 rounded-full flex items-center justify-center font-semibold">
                1
              </span>
              <span>准备 MCP 服务器的 URL 或本地路径（支持 HTTP 和 stdio 两种模式）</span>
            </li>
            <li className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 bg-green-100 text-green-800 rounded-full flex items-center justify-center font-semibold">
                2
              </span>
              <span>点击"添加 MCP 服务器"按钮，填写服务器信息</span>
            </li>
            <li className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 bg-green-100 text-green-800 rounded-full flex items-center justify-center font-semibold">
                3
              </span>
              <span>启动服务器并测试连接</span>
            </li>
            <li className="flex gap-3">
              <span className="flex-shrink-0 w-6 h-6 bg-green-100 text-green-800 rounded-full flex items-center justify-center font-semibold">
                4
              </span>
              <span>智能体即可调用该服务器提供的工具</span>
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}

function McpServerCard({ server }: { server: McpServer }) {
  const [status, setStatus] = useState(server.status);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-4 flex-1">
          <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
            <Package className="w-6 h-6 text-green-600" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h3 className="text-lg font-semibold text-gray-900">{server.name}</h3>
              <span
                className={`px-2 py-1 text-xs font-medium rounded-full ${
                  status === 'running'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {status === 'running' ? '运行中' : '已停止'}
              </span>
            </div>
            <p className="text-gray-600 mb-2">{server.description}</p>
            <a
              href={server.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-blue-600 hover:underline"
            >
              {server.url}
            </a>
            <div className="mt-3 flex flex-wrap gap-2">
              {server.tools.map((tool: string, index: number) => (
                <span
                  key={index}
                  className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded"
                >
                  {tool}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {status === 'stopped' ? (
            <button
              onClick={() => setStatus('running')}
              className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
              title="启动"
            >
              <Play className="w-5 h-5" />
            </button>
          ) : (
            <button
              onClick={() => setStatus('stopped')}
              className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              title="停止"
            >
              <Square className="w-5 h-5" />
            </button>
          )}
          <button
            className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
            title="重启"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

function ConfigRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      <span className="text-sm text-gray-600 font-mono">{value}</span>
    </div>
  );
}
