'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Send, Menu, Plus, Sparkles, User as UserIcon, Bot, Lightbulb, ChevronDown, Settings, LogOut, Paperclip, StopCircle, FolderOpen, Users, Check, Trash2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import apiClient from '@/lib/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface Conversation {
  id: string;
  title: string;
  lastMessage: string;
  timestamp: Date;
}

interface Agent {
  id: string;
  name: string;
  icon: string;
  type: string;
  description?: string;
}

const quickPrompts = [
  {
    icon: '📚',
    title: '文献检索',
    text: '帮我搜索最近关于 CRISPR 基因编辑的顶级期刊论文',
  },
  {
    icon: '🧬',
    title: '实验设计',
    text: '设计一个蛋白质表达纯化的实验方案',
  },
  {
    icon: '📊',
    title: '数据分析',
    text: '分析这组 RNA-seq 数据，找出差异表达基因',
  },
  {
    icon: '✍️',
    title: '论文撰写',
    text: '帮我润色这段 Materials and Methods 部分',
  },
];

export default function HomePage() {
  const router = useRouter();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [currentAgent, setCurrentAgent] = useState<Agent>({
    id: 'default',
    name: '科研助手',
    icon: '🤖',
    type: '通用',
  });
  const [showAgentSelector, setShowAgentSelector] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    console.log('[HomePage] useEffect mounted');
    const token = localStorage.getItem('access_token');
    console.log('[HomePage] Token exists:', !!token);
    setIsLoggedIn(!!token);
    
    // 加载对话历史和智能体列表
    if (token) {
      console.log('[HomePage] Loading conversations and agents...');
      loadConversations();
      fetchAgents();
    } else {
      console.log('[HomePage] No token, skipping data load');
    }
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    adjustTextareaHeight();
  }, [message]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const adjustTextareaHeight = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = Math.min(textarea.scrollHeight, 200) + 'px';
    }
  };

  const loadConversations = async () => {
    try {
      const data = await apiClient.getConversations({ limit: 50 });
      const formattedConversations: Conversation[] = (Array.isArray(data) ? data : []).map((conv: any) => {
        // backend last_message is a full Message object, not a string
        const lm = conv.last_message;
        let lastMessage = '';
        if (typeof lm === 'string') {
          lastMessage = lm;
        } else if (lm && typeof lm === 'object') {
          const c = (lm as any).content;
          lastMessage = typeof c === 'string' ? c : '';
        }
        return {
          id: conv.id,
          title: conv.title || '新对话',
          lastMessage,
          timestamp: new Date(conv.updated_at || conv.created_at),
        };
      });
      setConversations(formattedConversations);
    } catch (err) {
      console.error('Failed to load conversations:', err);
      // 失败时使用空数组，不显示错误给用户
      setConversations([]);
    }
  };

  const fetchAgents = async () => {
    try {
      const token = localStorage.getItem('access_token');
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
      console.log('[fetchAgents] API URL:', apiUrl);
      console.log('[fetchAgents] Token exists:', !!token);
      
      const response = await fetch(`${apiUrl}/agents`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      
      console.log('[fetchAgents] Response status:', response.status);
      const data = await response.json();
      console.log('[fetchAgents] Response data:', { has_data: !!data.data, count: data.data?.length || 0 });
      
      if (data.data && data.data.length > 0) {
        setAgents(data.data);
        // 设置第一个智能体为默认
        setCurrentAgent(data.data[0]);
        console.log('[fetchAgents] Set current agent:', data.data[0].name);
      } else {
        console.warn('[fetchAgents] No agents in response');
      }
    } catch (err) {
      console.error('[fetchAgents] Error:', err);
    }
  };

  const handleAgentChange = (agent: Agent) => {
    setCurrentAgent(agent);
    setShowAgentSelector(false);
    
    // 添加系统消息提示切换
    const systemMessage: Message = {
      id: Date.now().toString(),
      role: 'assistant',
      content: `已切换到 **${agent.name}** ${agent.icon}`,
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, systemMessage]);
  };

  const handleSend = async () => {
    if (!message.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: message,
      timestamp: new Date(),
    };
    
    setMessages(prev => [...prev, userMessage]);
    const messageToSend = message;
    setMessage('');
    setIsLoading(true);

    try {
      // 如果没有当前对话，先创建一个新对话
      let conversationId = currentConversationId;
      if (!conversationId) {
        // agent_id: 只有当 currentAgent.id 是有效 UUID 时才传递，否则传 undefined
        const agentId = currentAgent.id && currentAgent.id !== 'default' && currentAgent.id.length > 0 
          ? currentAgent.id 
          : undefined;
        
        const newConversation = await apiClient.createConversation({
          agent_id: agentId,
          title: messageToSend.substring(0, 50), // 使用前50个字符作为标题
        });
        conversationId = newConversation.id;
        setCurrentConversationId(conversationId);
        // 重新加载对话列表
        loadConversations();
      }

      // 调用 Agent Chat API
      // agent_id: 只有当是有效值时才传递
      const chatAgentId = currentAgent.id && currentAgent.id !== 'default' && currentAgent.id.length > 0
        ? currentAgent.id
        : undefined;
      
      const response = await apiClient.chat(
        messageToSend,
        conversationId,
        chatAgentId
      );

      // 防御性检查：确保响应格式正确
      if (!response || !response.message) {
        throw new Error('Invalid response from server');
      }

      const rawContent = response.message?.content;
      const content =
        typeof rawContent === 'string'
          ? rawContent
          : rawContent && typeof rawContent === 'object'
            ? JSON.stringify(rawContent)
            : '抱歉，我无法生成回复。';

      const assistantMessage: Message = {
        id: String(response.message?.id || Date.now()),
        role: 'assistant',
        content: content || '抱歉，我无法生成回复。',
        timestamp: response.message?.created_at ? new Date(response.message.created_at) : new Date(),
      };
      
      setMessages(prev => [...prev, assistantMessage]);
    } catch (error: any) {
      console.error('Chat error:', error);
      // error may be an object from API interceptor — never interpolate object into React children
      const errText =
        typeof error === 'string'
          ? error
          : error?.message || error?.error || (error ? JSON.stringify(error) : '未知错误');
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `抱歉，发生了错误：${errText}。请稍后再试。`,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleNewChat = () => {
    setCurrentConversationId(null);
    setMessages([]);
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (!confirm('确定删除这个对话吗？')) return;
    try {
      await apiClient.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (currentConversationId === id) {
        setCurrentConversationId(null);
        setMessages([]);
      }
    } catch (err) {
      console.error('Failed to delete conversation:', err);
      alert('删除失败，请重试');
    }
  };

  const handleSelectConversation = async (id: string) => {
    setCurrentConversationId(id);
    setIsLoading(true);
    try {
      // 从 API 加载该对话的消息历史
      const messagesData = await apiClient.getMessages(id);
      const formattedMessages: Message[] = (Array.isArray(messagesData) ? messagesData : []).map((msg: any) => {
        const raw = msg?.content;
        const content =
          typeof raw === 'string'
            ? raw
            : raw && typeof raw === 'object'
              ? JSON.stringify(raw)
              : String(raw ?? '');
        return {
          id: String(msg.id ?? Date.now()),
          role: msg.role === 'user' ? 'user' : 'assistant',
          content,
          timestamp: new Date(msg.created_at || Date.now()),
        };
      });
      setMessages(formattedMessages);
    } catch (err) {
      console.error('Failed to load messages:', err);
      setMessages([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    router.push('/auth/login');
  };

  const formatTime = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / 86400000);
    
    if (days === 0) return '今天';
    if (days === 1) return '昨天';
    if (days < 7) return `${days} 天前`;
    return date.toLocaleDateString('zh-CN');
  };

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center px-4">
        <div className="max-w-4xl w-full text-center">
          <div className="mb-8">
            <Sparkles className="w-16 h-16 text-blue-600 mx-auto mb-4" />
            <h1 className="text-5xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent mb-4">
              科研智能体助手
            </h1>
            <p className="text-xl text-gray-600">
              AI 驱动的科研工作平台
            </p>
          </div>

          {/* 快捷提示 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            {quickPrompts.map((prompt, index) => (
              <div
                key={index}
                className="p-6 bg-gray-50 rounded-xl border border-gray-200 hover:shadow-lg transition-shadow text-left"
              >
                <div className="text-3xl mb-2">{prompt.icon}</div>
                <h3 className="font-semibold text-gray-900 mb-1">{prompt.title}</h3>
                <p className="text-sm text-gray-600">{prompt.text}</p>
              </div>
            ))}
          </div>

          {/* 特点说明 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="p-4">
              <div className="text-4xl mb-2">🔗</div>
              <h3 className="font-semibold text-gray-900 mb-1">290+ 数据源</h3>
              <p className="text-sm text-gray-600">
                PubMed, arXiv, UniProt, PDB 等科研数据库
              </p>
            </div>
            <div className="p-4">
              <div className="text-4xl mb-2">🤖</div>
              <h3 className="font-semibold text-gray-900 mb-1">多智能体协作</h3>
              <p className="text-sm text-gray-600">
                专业领域智能体协同工作
              </p>
            </div>
            <div className="p-4">
              <div className="text-4xl mb-2">⚡</div>
              <h3 className="font-semibold text-gray-900 mb-1">全流程支持</h3>
              <p className="text-sm text-gray-600">
                从文献检索到论文撰写
              </p>
            </div>
          </div>

          {/* 登录/注册按钮 */}
          <div className="flex gap-4 justify-center">
            <button
              onClick={() => router.push('/auth/login')}
              className="px-8 py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors"
            >
              立即登录
            </button>
            <button
              onClick={() => router.push('/auth/register')}
              className="px-8 py-3 bg-white border-2 border-blue-600 text-blue-600 rounded-xl font-semibold hover:bg-blue-50 transition-colors"
            >
              免费注册
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 已登录 - ChatGPT 风格界面
  return (
    <div className="flex h-screen bg-gray-50">
      {/* 左侧边栏 - 对话历史 */}
      <div
        className={`${
          showSidebar ? 'w-64' : 'w-0'
        } bg-gray-900 text-white transition-all duration-300 flex flex-col overflow-hidden`}
      >
        {/* 新对话按钮 */}
        <div className="p-3">
          <button
            onClick={handleNewChat}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg border border-gray-700 hover:bg-gray-800 transition-colors"
          >
            <Plus className="w-5 h-5" />
            <span className="font-medium">新对话</span>
          </button>
        </div>

        {/* 对话历史列表 */}
        <div className="flex-1 overflow-y-auto px-3 space-y-1 sidebar-scroll">
          {conversations.length === 0 ? (
            <div className="text-xs text-gray-500 px-3 py-6 text-center">暂无对话</div>
          ) : (
            ['今天', '昨天', '更早'].map((group) => {
              const items = conversations.filter((c) => {
                const label = formatTime(c.timestamp);
                if (group === '今天') return label === '今天';
                if (group === '昨天') return label === '昨天';
                return label !== '今天' && label !== '昨天';
              });
              if (items.length === 0) return null;
              return (
                <div key={group} className="mb-2">
                  <div className="text-xs font-semibold text-gray-400 px-3 py-2 sticky top-0 bg-gray-900/95 backdrop-blur-sm z-10">
                    {group}
                  </div>
                  {items.map((conv) => (
                    <div
                      key={conv.id}
                      className={`group relative flex items-center rounded-lg transition-colors ${
                        currentConversationId === conv.id ? 'bg-gray-800' : 'hover:bg-gray-800/80'
                      }`}
                    >
                      <button
                        onClick={() => handleSelectConversation(conv.id)}
                        className="flex-1 min-w-0 text-left px-3 py-2 pr-9"
                      >
                        <div className="text-sm font-medium truncate">{conv.title}</div>
                        {conv.lastMessage ? (
                          <div className="text-xs text-gray-500 truncate mt-0.5">{conv.lastMessage}</div>
                        ) : null}
                      </button>
                      <button
                        onClick={(e) => handleDeleteConversation(conv.id, e)}
                        title="删除对话"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-gray-500 opacity-0 group-hover:opacity-100 hover:text-red-400 hover:bg-gray-700 transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              );
            })
          )}
        </div>

        {/* 底部用户菜单 */}
        <div className="border-t border-gray-700 p-3">
          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-gray-800 transition-colors"
            >
              <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
                <UserIcon className="w-5 h-5" />
              </div>
              <div className="flex-1 text-left">
                <div className="text-sm font-medium">管理员</div>
                <div className="text-xs text-gray-400">admin@research.local</div>
              </div>
              <ChevronDown className="w-4 h-4" />
            </button>

            {showUserMenu && (
              <div className="absolute bottom-full left-0 right-0 mb-2 bg-gray-800 rounded-lg shadow-lg border border-gray-700 overflow-hidden">
                <Link
                  href="/workspace"
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-700 transition-colors"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span className="text-sm">工作台</span>
                </Link>
                <Link
                  href="/team"
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-700 transition-colors border-t border-gray-700"
                >
                  <Users className="w-4 h-4" />
                  <span className="text-sm">团队</span>
                </Link>
                <Link
                  href="/projects"
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-700 transition-colors border-t border-gray-700"
                >
                  <FolderOpen className="w-4 h-4" />
                  <span className="text-sm">项目</span>
                </Link>
                <Link
                  href="/admin"
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-700 transition-colors border-t border-gray-700"
                >
                  <Settings className="w-4 h-4" />
                  <span className="text-sm">管理后台</span>
                </Link>
                <button
                  onClick={() => router.push('/settings')}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-700 transition-colors border-t border-gray-700"
                >
                  <Settings className="w-4 h-4" />
                  <span className="text-sm">个人设置</span>
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-red-900/30 transition-colors border-t border-gray-700 text-red-400 hover:text-red-300"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="text-sm">退出登录</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 主对话区域 */}
      <div className="flex-1 flex flex-col">
        {/* 顶部工具栏 */}
        <div className="h-14 border-b border-gray-200 bg-white flex items-center justify-between px-4">
          <button
            onClick={() => setShowSidebar(!showSidebar)}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
          
          {/* Agent Selector */}
          <div className="relative">
            <button
              onClick={() => setShowAgentSelector(!showAgentSelector)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <span className="text-xl">{currentAgent.icon}</span>
              <span className="font-semibold text-gray-900 text-sm">{currentAgent.name}</span>
              <ChevronDown className="w-4 h-4 text-gray-500" />
            </button>

            {showAgentSelector && (
              <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-72 bg-white rounded-xl shadow-lg border border-gray-200 py-2 z-50">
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
          
          <div className="w-9" /> {/* 占位，保持居中 */}
        </div>

        {/* 点击外部关闭 Agent Selector */}
        {showAgentSelector && (
          <div
            className="fixed inset-0 z-40"
            onClick={() => setShowAgentSelector(false)}
          />
        )}

        {/* 消息区域 */}
        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            /* 空状态 - 欢迎页面 */
            <div className="flex flex-col items-center justify-center h-full px-4">
              <div className="max-w-3xl w-full">
                <div className="text-center mb-8">
                  <Sparkles className="w-12 h-12 text-blue-600 mx-auto mb-4" />
                  <h2 className="text-3xl font-bold text-gray-900 mb-2">
                    您好！我能帮您什么？
                  </h2>
                  <p className="text-gray-600">
                    我是您的科研助手，可以帮助您进行文献检索、实验设计、数据分析等工作
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {quickPrompts.map((prompt, index) => (
                    <button
                      key={index}
                      onClick={() => setMessage(prompt.text)}
                      className="p-4 bg-white border border-gray-200 rounded-xl hover:shadow-md hover:border-blue-300 transition-all text-left group"
                    >
                      <div className="text-2xl mb-2">{prompt.icon}</div>
                      <h3 className="font-semibold text-gray-900 mb-1 group-hover:text-blue-600 transition-colors">
                        {prompt.title}
                      </h3>
                      <p className="text-sm text-gray-600">{prompt.text}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* 消息列表 */
            <div className="max-w-3xl mx-auto px-4 py-8">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-4 mb-6 ${
                    msg.role === 'user' ? 'justify-end' : ''
                  }`}
                >
                  {msg.role === 'assistant' && (
                    <div className="flex-shrink-0 w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
                      <Bot className="w-5 h-5 text-white" />
                    </div>
                  )}
                  
                  <div
                    className={`flex-1 max-w-[80%] ${
                      msg.role === 'user'
                        ? 'bg-blue-600 text-white rounded-2xl rounded-tr-sm px-5 py-3'
                        : 'text-gray-900'
                    }`}
                  >
                    {msg.role === 'assistant' ? (
                      <div className="prose prose-sm max-w-none">
                        <ReactMarkdown>{typeof msg.content === 'string' ? msg.content : String(msg.content ?? '')}</ReactMarkdown>
                      </div>
                    ) : (
                      <div className="whitespace-pre-wrap">{typeof msg.content === 'string' ? msg.content : String(msg.content ?? '')}</div>
                    )}
                  </div>

                  {msg.role === 'user' && (
                    <div className="flex-shrink-0 w-8 h-8 bg-gray-700 rounded-full flex items-center justify-center">
                      <UserIcon className="w-5 h-5 text-white" />
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="flex gap-4 mb-6">
                  <div className="flex-shrink-0 w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
                    <Bot className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex-1">
                    <div className="flex gap-1">
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                      <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* 底部输入区域 */}
        <div className="border-t border-gray-200 bg-white p-4">
          <div className="max-w-3xl mx-auto">
            <div className="relative flex items-end gap-2">
              <button className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors">
                <Paperclip className="w-5 h-5" />
              </button>
              
              <div className="flex-1 relative">
                <textarea
                  ref={textareaRef}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="输入消息... (Shift + Enter 换行)"
                  className="w-full resize-none rounded-2xl border border-gray-300 px-4 py-3 pr-12 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent max-h-[200px]"
                  rows={1}
                  disabled={isLoading}
                />
                <button
                  onClick={handleSend}
                  disabled={!message.trim() || isLoading}
                  className="absolute right-2 bottom-2 p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {isLoading ? (
                    <StopCircle className="w-5 h-5" />
                  ) : (
                    <Send className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>
            
            <div className="text-xs text-gray-500 text-center mt-2">
              AI 可能会犯错。请核实重要信息。
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
