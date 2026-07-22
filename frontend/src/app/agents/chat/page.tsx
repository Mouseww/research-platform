'use client';

import { useState, useRef, useEffect } from 'react';
import { Send, Plus, Menu, Sparkles, ChevronDown, Bot, Check, Settings, Users, FolderOpen, LayoutGrid, LogOut, ChevronRight } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  tools?: ToolCall[];
}

interface ToolCall {
  name: string;
  status: 'running' | 'success' | 'error';
  output?: string;
}

interface Agent {
  id: string;
  name: string;
  icon: string;
  type: string;
}

interface Session {
  id: string;
  title: string;
  last_message: string;
  updated_at: string;
}

export default function AgentChatPage() {
  const router = useRouter();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: '你好！我是你的科研助手。我可以帮你：\n\n• 📚 文献检索和综述\n• 🧪 实验设计和数据分析\n• 💻 编写和调试代码\n• 📊 生成图表和可视化\n• 📝 撰写论文和报告\n\n有什么我可以帮助你的吗？',
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showAgentSelector, setShowAgentSelector] = useState(false);
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [currentAgent, setCurrentAgent] = useState<Agent>({
    id: 'general',
    name: '通用研究助手',
    icon: '🤖',
    type: 'research',
  });
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetchAgents();
    fetchSessions();
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const fetchAgents = async () => {
    try {
      const token = localStorage.getItem('access_token');
      // NEXT_PUBLIC_API_URL 已经包含 /api/v1，所以路径只需 /agents
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
      console.log('[Chat fetchAgents] API URL:', apiUrl);
      console.log('[Chat fetchAgents] Token exists:', !!token);
      
      const response = await fetch(`${apiUrl}/agents`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      
      console.log('[Chat fetchAgents] Response status:', response.status);
      const data = await response.json();
      console.log('[Chat fetchAgents] Response data:', { has_data: !!data.data, count: data.data?.length || 0 });
      
      if (data.data) {
        setAgents(data.data);
        console.log('[Chat fetchAgents] Set agents count:', data.data.length);
      } else {
        console.warn('[Chat fetchAgents] No data.data in response');
      }
    } catch (err) {
      console.error('[Chat fetchAgents] Error:', err);
    }
  };

  const fetchSessions = async () => {
    // Mock sessions for now
    setSessions([
      { id: '1', title: '当前对话', last_message: '你好！我是你的科研助手...', updated_at: '刚刚' },
      { id: '2', title: '蛋白质结构预测', last_message: 'AlphaFold3 的最新进展...', updated_at: '2小时前' },
      { id: '3', title: '数据分析脚本', last_message: '使用 pandas 处理数据...', updated_at: '昨天' },
      { id: '4', title: '文献综述', last_message: '关于深度学习在生物...', updated_at: '2天前' },
    ]);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    // Auto-resize textarea
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }

    try {
      // Simulate AI response
      setTimeout(() => {
        const aiMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: '这是一个模拟回复。真实的 AI 对话功能正在开发中...',
          timestamp: new Date(),
        };
        setMessages(prev => [...prev, aiMessage]);
        setIsLoading(false);
      }, 1500);
    } catch (error) {
      console.error('Chat error:', error);
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleAgentChange = (agent: Agent) => {
    setCurrentAgent(agent);
    setShowAgentSelector(false);
    // Add system message
    const systemMessage: Message = {
      id: Date.now().toString(),
      role: 'system',
      content: `已切换到 **${agent.name}** ${agent.icon}`,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, systemMessage]);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    // Auto-resize
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
  };

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Sidebar - Session History */}
      {sidebarOpen && (
        <div className="w-64 bg-white border-r border-gray-200 flex flex-col">
          <div className="p-3 border-b border-gray-200">
            <button
              onClick={() => {/* 创建新会话 */}}
              className="w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-lg flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              新对话
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            <div className="p-2">
              {sessions.map((session, idx) => (
                <button
                  key={session.id}
                  className={`w-full text-left px-3 py-2.5 rounded-lg mb-1 transition-colors ${
                    idx === 0
                      ? 'bg-teal-50 border border-teal-200 text-teal-900'
                      : 'hover:bg-gray-100 text-gray-700'
                  }`}
                >
                  <div className="font-medium text-sm truncate">{session.title}</div>
                  <div className="text-xs text-gray-500 truncate mt-0.5">
                    {session.last_message}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">{session.updated_at}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 border-t border-gray-200">
            {/* 快捷菜单 */}
            <div className="mb-3">
              <div className="relative">
                <button
                  onClick={() => setShowQuickMenu(!showQuickMenu)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <LayoutGrid className="w-4 h-4 text-gray-600" />
                    <span className="text-sm font-medium text-gray-700">快捷菜单</span>
                  </div>
                  <ChevronRight className={`w-4 h-4 text-gray-500 transition-transform ${showQuickMenu ? 'rotate-90' : ''}`} />
                </button>

                {showQuickMenu && (
                  <div className="mt-2 space-y-1">
                    <Link
                      href="/workspace"
                      className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors group"
                    >
                      <FolderOpen className="w-4 h-4 text-gray-500 group-hover:text-teal-600" />
                      <span className="text-sm text-gray-700 group-hover:text-teal-600">工作台</span>
                    </Link>
                    <Link
                      href="/team"
                      className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors group"
                    >
                      <Users className="w-4 h-4 text-gray-500 group-hover:text-teal-600" />
                      <span className="text-sm text-gray-700 group-hover:text-teal-600">团队</span>
                    </Link>
                    <Link
                      href="/projects"
                      className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors group"
                    >
                      <FolderOpen className="w-4 h-4 text-gray-500 group-hover:text-teal-600" />
                      <span className="text-sm text-gray-700 group-hover:text-teal-600">项目</span>
                    </Link>
                    <Link
                      href="/admin"
                      className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-100 transition-colors group"
                    >
                      <Settings className="w-4 h-4 text-gray-500 group-hover:text-teal-600" />
                      <span className="text-sm text-gray-700 group-hover:text-teal-600">管理后台</span>
                    </Link>
                    <button
                      onClick={() => {
                        localStorage.removeItem('access_token');
                        router.push('/auth/login');
                      }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-red-50 transition-colors group"
                    >
                      <LogOut className="w-4 h-4 text-gray-500 group-hover:text-red-600" />
                      <span className="text-sm text-gray-700 group-hover:text-red-600">退出登录</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 用户信息 */}
            <div className="flex items-center gap-3 px-2 py-1.5">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-teal-500 to-blue-500 flex items-center justify-center">
                <span className="text-sm font-semibold text-white">A</span>
              </div>
              <div className="flex-1 text-sm">
                <div className="font-medium text-gray-900">Admin</div>
                <div className="text-gray-500 text-xs">研究员</div>
              </div>
              <button
                onClick={() => router.push('/workspace/settings')}
                className="p-1.5 hover:bg-gray-100 rounded-lg transition-colors"
                title="设置"
              >
                <Settings className="w-4 h-4 text-gray-500" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <Menu className="w-5 h-5 text-gray-600" />
            </button>
            
            {/* Agent Selector */}
            <div className="relative">
              <button
                onClick={() => setShowAgentSelector(!showAgentSelector)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <span className="text-xl">{currentAgent.icon}</span>
                <span className="font-semibold text-gray-900">{currentAgent.name}</span>
                <ChevronDown className="w-4 h-4 text-gray-500" />
              </button>

              {showAgentSelector && (
                <div className="absolute top-full left-0 mt-2 w-72 bg-white rounded-xl shadow-lg border border-gray-200 py-2 z-50">
                  <div className="px-3 py-2 text-xs font-medium text-gray-500 border-b border-gray-100">
                    选择智能体
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {agents.length > 0 ? (
                      agents.map((agent) => (
                        <button
                          key={agent.id}
                          onClick={() => handleAgentChange(agent)}
                          className="w-full px-3 py-2.5 hover:bg-gray-50 flex items-center gap-3 transition-colors"
                        >
                          <span className="text-2xl">{agent.icon}</span>
                          <div className="flex-1 text-left">
                            <div className="font-medium text-gray-900 text-sm">{agent.name}</div>
                            <div className="text-xs text-gray-500">{agent.type}</div>
                          </div>
                          {agent.id === currentAgent.id && (
                            <Check className="w-4 h-4 text-teal-600" />
                          )}
                        </button>
                      ))
                    ) : (
                      <div className="px-3 py-8 text-center text-sm text-gray-500">
                        <Bot className="w-8 h-8 mx-auto mb-2 text-gray-400" />
                        暂无可用智能体
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 text-sm text-gray-600">
            <span className="px-2 py-1 bg-green-50 text-green-700 rounded-md text-xs font-medium">
              在线
            </span>
            <span className="hidden sm:inline">120+ 技能</span>
          </div>
        </div>

        {/* Messages - 固定高度，独立滚动 */}
        <div className="flex-1 overflow-y-auto p-4" style={{ height: 'calc(100vh - 140px)' }}>
          <div className="max-w-3xl mx-auto space-y-4">
            {messages.map(message => (
              <div
                key={message.id}
                className={`flex gap-3 ${
                  message.role === 'user' ? 'justify-end' : 
                  message.role === 'system' ? 'justify-center' : ''
                }`}
              >
                {message.role === 'assistant' && (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-teal-500 to-blue-500 flex-shrink-0 flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-white" />
                  </div>
                )}

                <div
                  className={`flex-1 max-w-2xl ${
                    message.role === 'user'
                      ? 'bg-teal-600 text-white rounded-2xl px-4 py-3'
                      : message.role === 'system'
                      ? 'bg-gray-100 text-gray-600 rounded-lg px-4 py-2 text-sm text-center max-w-md'
                      : ''
                  }`}
                >
                  {message.role === 'assistant' ? (
                    <div className="prose prose-sm max-w-none prose-p:my-2 prose-headings:mt-4 prose-headings:mb-2">
                      <ReactMarkdown>{message.content}</ReactMarkdown>
                    </div>
                  ) : (
                    <div className="whitespace-pre-wrap">{message.content}</div>
                  )}

                  {/* Tool Calls */}
                  {message.tools && message.tools.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {message.tools.map((tool, idx) => (
                        <div
                          key={idx}
                          className="flex items-center gap-2 p-2 bg-gray-50 rounded-lg text-sm border border-gray-200"
                        >
                          <Bot className="w-4 h-4 text-gray-600" />
                          <span className="font-medium text-gray-700">{tool.name}</span>
                          {tool.status === 'success' && (
                            <span className="text-green-600 text-xs">✓</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {message.role === 'user' && (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex-shrink-0 flex items-center justify-center">
                    <span className="text-sm font-semibold text-white">U</span>
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-teal-500 to-blue-500 flex-shrink-0 flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-white animate-pulse" />
                </div>
                <div className="flex items-center gap-2 text-gray-500">
                  <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                  <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                  <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Area - 固定在底部 */}
        <div className="bg-white border-t border-gray-200 p-4 flex-shrink-0">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-end gap-2 bg-white border-2 border-gray-200 rounded-xl shadow-sm focus-within:border-teal-500 transition-colors">
              <textarea
                ref={inputRef}
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyPress}
                placeholder="输入消息... (Shift+Enter 换行)"
                className="flex-1 px-4 py-3 border-0 focus:outline-none resize-none bg-transparent"
                rows={1}
                style={{ maxHeight: '120px' }}
                disabled={isLoading}
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() || isLoading}
                className="m-2 p-2.5 bg-teal-600 text-white rounded-lg hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Send className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-2 text-xs text-center text-gray-500">
              由 OpenScience 提供支持 · {agents.length} 个智能体可用
            </div>
          </div>
        </div>
      </div>

      {/* 点击外部关闭 Agent Selector */}
      {showAgentSelector && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowAgentSelector(false)}
        />
      )}
    </div>
  );
}
