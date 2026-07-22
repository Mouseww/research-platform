// API Client for Research Platform
import axios, { AxiosInstance, AxiosResponse } from 'axios';

// 使用相对路径，通过 Next.js 代理转发到后端
// 在 Docker 环境中，next.config.js 会将 /api/v1/* 代理到 backend:8000/api/v1/*
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

class APIClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: 180000, // 对话/文献检索可能超过 60s
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Request interceptor - add auth token
    this.client.interceptors.request.use(
      (config) => {
        if (typeof window !== 'undefined') {
          const token = localStorage.getItem('access_token');
          if (token) {
            config.headers.Authorization = `Bearer ${token}`;
          }
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor - handle errors
    this.client.interceptors.response.use(
      (response) => response.data,
      (error) => {
        if (error.response?.status === 401) {
          if (typeof window !== 'undefined') {
            localStorage.removeItem('access_token');
            window.location.href = '/auth/login';
          }
        }
        // Normalize error to always-safe shape for UI (never throw raw objects into React)
        const data = error.response?.data;
        if (data && typeof data === 'object') {
          const msg = data.message || data.error || error.message || 'Request failed';
          return Promise.reject({ ...data, message: String(msg) });
        }
        return Promise.reject({
          message: error.message || 'Request failed',
          error: String(error.message || 'Request failed'),
        });
      }
    );
  }

  // Generic HTTP methods
  async get<T>(url: string, params?: any): Promise<T> {
    return this.client.get(url, { params });
  }

  async post<T>(url: string, data?: any): Promise<T> {
    return this.client.post(url, data);
  }

  async put<T>(url: string, data?: any): Promise<T> {
    return this.client.put(url, data);
  }

  async delete<T>(url: string): Promise<T> {
    return this.client.delete(url);
  }

  async download(url: string): Promise<Blob> {
    const response = await this.client.get(url, { responseType: 'blob' });
    return response.data;
  }

  // ======================
  // Provider API
  // ======================
  
  async getProviders(params?: { page?: number; limit?: number }): Promise<Provider[]> {
    const response = await this.get<{ data: { providers: Provider[]; pagination: any } }>('/providers', params);
    return response.data.providers;
  }

  async createProvider(data: CreateProviderRequest): Promise<Provider> {
    const response = await this.post<{ success: boolean; data: Provider }>('/providers', data);
    return response.data;
  }

  async getProvider(id: string): Promise<Provider> {
    const response = await this.get<{ success: boolean; data: Provider }>(`/providers/${id}`);
    return response.data;
  }

  async updateProvider(id: string, data: UpdateProviderRequest): Promise<Provider> {
    const response = await this.put<{ success: boolean; data: Provider }>(`/providers/${id}`, data);
    return response.data;
  }

  async deleteProvider(id: string): Promise<void> {
    await this.delete(`/providers/${id}`);
  }

  async testProvider(id: string): Promise<TestResult> {
    const response = await this.post<{ data: TestResult }>(`/providers/${id}/test`);
    return response.data;
  }

  async fetchModels(type: string, baseUrl: string, apiKey: string): Promise<string[]> {
    const response = await this.post<{ success: boolean; data: { models: string[] } }>('/providers/fetch-models', {
      type,
      base_url: baseUrl,
      api_key: apiKey,
    });
    return response.data.models;
  }

  async syncProviderModels(id: string): Promise<{ models: string[]; count: number }> {
    const response = await this.post<{ success: boolean; data: { models: string[]; count: number } }>(`/providers/${id}/sync`, {});
    return response.data;
  }

  async getProviderModels(id: string): Promise<string[]> {
    const response = await this.get<{ data: { models: string[] } }>(`/providers/${id}/models`);
    return response.data.models;
  }

  // ======================
  // Project API
  // ======================

  async listProjects(params?: { page?: number; limit?: number; status?: string }): Promise<Project[]> {
    const response = await this.get<any>('/projects', params);
    if (Array.isArray(response)) return response;
    if (Array.isArray(response?.data)) return response.data;
    return response?.data?.projects ?? [];
  }

  async createProject(data: CreateProjectRequest): Promise<Project> {
    const response = await this.post<any>('/projects', data);
    return response?.data ?? response;
  }

  async getProject(id: string): Promise<Project> {
    const response = await this.get<any>(`/projects/${id}`);
    return response?.data ?? response;
  }

  async updateProject(id: string, data: UpdateProjectRequest): Promise<Project> {
    const response = await this.put<any>(`/projects/${id}`, data);
    return response?.data ?? response;
  }

  async deleteProject(id: string): Promise<void> {
    await this.delete(`/projects/${id}`);
  }

  // ======================
  // Agent API
  // ======================
  
  async getAgents(params?: { page?: number; limit?: number; type?: string; status?: string }): Promise<Agent[]> {
    const response = await this.get<{ data: Agent[] }>('/agents', params);
    return response.data;
  }

  async createAgent(data: CreateAgentRequest): Promise<Agent> {
    const response = await this.post<{ data: Agent }>('/agents', data);
    return response.data;
  }

  async getAgent(id: string): Promise<Agent> {
    const response = await this.get<{ data: Agent }>(`/agents/${id}`);
    return response.data;
  }

  async updateAgent(id: string, data: UpdateAgentRequest): Promise<Agent> {
    const response = await this.put<{ data: Agent }>(`/agents/${id}`, data);
    return response.data;
  }

  async deleteAgent(id: string): Promise<void> {
    await this.delete(`/agents/${id}`);
  }

  // ======================
  // Conversation API
  // ======================
  

  // OpenScience Skills
  async getSkills(params?: { category?: string; search?: string; enabled?: boolean; refresh?: boolean }) {
    const q = new URLSearchParams();
    if (params?.category) q.set('category', params.category);
    if (params?.search) q.set('search', params.search);
    if (params?.enabled !== undefined) q.set('enabled', String(params.enabled));
    if (params?.refresh) q.set('refresh', '1');
    const qs = q.toString();
    return this.get<{
      data: Array<{
        name: string;
        description: string;
        category: string;
        tags: string[];
        enabled: boolean;
        location: string;
      }>;
      total: number;
      categories: Record<string, number>;
      stats?: { total: number; enabled: number; disabled: number };
    }>(`/skills${qs ? `?${qs}` : ''}`);
  }

  async updateSkill(name: string, enabled: boolean) {
    return this.put<{ data: { name: string; enabled: boolean } }>(
      `/skills/${encodeURIComponent(name)}`,
      { enabled },
    );
  }

  async batchUpdateSkills(names: string[], enabled: boolean) {
    return this.post<{ updated: number; disabled: string[] }>('/skills/batch', {
      names,
      enabled,
    });
  }

  async reloadSkills() {
    return this.post<{ reloaded: boolean; total: number; enabled: number }>('/skills/reload', {});
  }

  async getConversations(params?: { page?: number; limit?: number }): Promise<Conversation[]> {
    const response = await this.get<{ data: Conversation[] }>('/conversations', params);
    return response.data;
  }

  async createConversation(data: CreateConversationRequest): Promise<Conversation> {
    // Backend returns the conversation object directly (not wrapped in {data})
    const response = await this.post<Conversation | { data: Conversation }>('/conversations', data);
    return (response as any).data ?? (response as Conversation);
  }

  async getConversation(id: string): Promise<Conversation> {
    const response = await this.get<Conversation | { data: Conversation }>(`/conversations/${id}`);
    return (response as any).data ?? (response as Conversation);
  }

  async deleteConversation(id: string): Promise<void> {
    await this.delete(`/conversations/${id}`);
  }

  async getMessages(conversationId: string, params?: { page?: number; limit?: number }): Promise<Message[]> {
    const response = await this.get<any>(`/conversations/${conversationId}/messages`, params);
    // Backend may return {data: []} or {messages: []} or bare array
    if (Array.isArray(response)) return response;
    return response.data ?? response.messages ?? [];
  }

  async sendMessage(conversationId: string, content: string): Promise<Message> {
    // Backend returns the message object directly
    const response = await this.post<Message | { data: Message }>(`/conversations/${conversationId}/messages`, {
      role: 'user',
      content,
    });
    return (response as any).data ?? (response as Message);
  }

  // ======================
  // Agent Chat API (核心)
  // ======================
  
  async chat(message: string, conversationId?: string, agentId?: string): Promise<ChatResponse> {
    // 如果没有 conversationId，先创建对话
    if (!conversationId) {
      const conversation = await this.createConversation({
        title: message.substring(0, 50),
        agent_id: agentId,
      });
      conversationId = conversation.id;
    }

    // 使用新的 messages API
    const messageResponse = await this.post<Message>(`/conversations/${conversationId}/messages`, {
      content: message,
    });

    // 转换为 ChatResponse 格式
    return {
      message: messageResponse,
      conversation_id: conversationId,
    };
  }

  // 流式对话（SSE）
  async *streamChat(message: string, conversationId?: string, agentId?: string): AsyncGenerator<ChatChunk> {
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : '';
    
    // API_BASE_URL 已经包含 /api/v1，直接使用相对路径
    const response = await fetch(`${API_BASE_URL}/agent/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
        agent_id: agentId,
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const reader = response.body?.getReader();
    const decoder = new TextDecoder();

    if (!reader) {
      throw new Error('No response body');
    }

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.substring(6);
          if (data === '[DONE]') {
            return;
          }
          try {
            yield JSON.parse(data);
          } catch (e) {
            console.error('Failed to parse SSE data:', data);
          }
        }
      }
    }
  }

  // ======================
  // Auth API
  // ======================
  
  async register(data: RegisterRequest): Promise<AuthResponse> {
    const response = await this.post<AuthResponse>('/auth/register', data);
    if (typeof window !== 'undefined' && response.token) {
      localStorage.setItem('access_token', response.token);
    }
    return response;
  }

  async login(email: string, password: string): Promise<AuthResponse> {
    const response = await this.post<AuthResponse>('/auth/login', {
      email,
      password,
    });
    if (typeof window !== 'undefined' && response.token) {
      localStorage.setItem('access_token', response.token);
    }
    return response;
  }

  async getMe(): Promise<User> {
    // Backend returns user object directly from /auth/me or /users/me
    try {
      return await this.get<User>('/users/me');
    } catch {
      return await this.get<User>('/auth/me');
    }
  }

  // Users API
  async getUsers(): Promise<{ users: User[]; total: number }> {
    const response = await this.get<{ users: User[]; total: number }>('/users');
    return response;
  }

  // Onboarding
  async uploadKnowledgeFile(file: File): Promise<{ file_id: string; path: string }> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('folder', 'knowledge');

    // Get token from localStorage
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
    if (!token) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`${API_BASE_URL}/files/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to upload file');
    }

    return response.json();
  }

  async completeOnboarding(data: OnboardingRequest): Promise<OnboardingResponse> {
    const response = await this.post<OnboardingResponse>('/onboarding/complete', data);
    return response;
  }

  async updateUser(id: string, data: Partial<User> & { password?: string; institution?: string; research_field?: string; metadata?: any }): Promise<User> {
    return this.put<User>(`/users/${id}`, data);
  }

  async createUser(data: { email: string; password: string; full_name?: string; role?: string; status?: string }): Promise<User> {
    return this.post<User>('/users', data);
  }

  async deleteUser(id: string): Promise<void> {
    await this.delete(`/users/${id}`);
  }

  async changePassword(current_password: string, new_password: string): Promise<void> {
    await this.post('/users/me/password', { current_password, new_password });
  }

  async getTeam() {
    return this.get<any>('/team');
  }

  async getDatabaseTables() {
    return this.get<{ total_tables: number; total_size: string; tables: any[] }>('/database/tables');
  }

  async getDatabaseHealth() {
    return this.get<any>('/database/health');
  }

  async getProjects(): Promise<Project[]> {
    return this.listProjects();
  }
}

// Type definitions
export interface Provider {
  id: string;
  tenant_id: string;
  name: string;
  type: 'openai' | 'anthropic' | 'azure' | 'local' | 'custom';
  api_key: string;
  base_url?: string;
  models: string[];
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateProviderRequest {
  name: string;
  type: Provider['type'];
  api_key: string;
  base_url?: string;
  models?: string[];
  enabled?: boolean;
}

export interface UpdateProviderRequest extends Partial<CreateProviderRequest> {}

export interface TestResult {
  success: boolean;
  message: string;
  latency?: number;
}

export interface Project {
  id: string;
  tenant_id: string;
  name: string;
  description?: string;
  owner_id: string;
  visibility: 'public' | 'private' | 'shared';
  status: 'active' | 'archived';
  storage_path: string;
  tags?: string[];
  metadata?: any;
  created_at: string;
  updated_at: string;
}

export interface CreateProjectRequest {
  name: string;
  description?: string;
  visibility?: Project['visibility'];
  tags?: string[];
  metadata?: any;
}

export interface UpdateProjectRequest extends Partial<CreateProjectRequest> {}

export interface Agent {
  id: string;
  tenant_id: string;
  name: string;
  type: 'research' | 'biology' | 'ml' | 'physics' | 'general';
  description?: string;
  icon?: string;
  model: string;
  temperature: number;
  max_tokens: number;
  system_prompt?: string;
  tools: string[];
  skills: string[];
  status: 'active' | 'inactive' | 'archived';
  created_at: string;
  updated_at: string;
}

export interface CreateAgentRequest {
  name: string;
  type: Agent['type'];
  description?: string;
  icon?: string;
  model?: string;
  temperature?: number;
  max_tokens?: number;
  system_prompt?: string;
  tools?: string[];
  skills?: string[];
}

export interface UpdateAgentRequest extends Partial<CreateAgentRequest> {}

export interface Conversation {
  id: string;
  user_id: string;
  agent_id?: string;
  title: string;
  status: 'active' | 'archived' | 'deleted';
  metadata?: any;
  last_message?: string;
  created_at: string;
  updated_at: string;
}

export interface CreateConversationRequest {
  agent_id?: string;
  title?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata?: any;
  created_at: string;
}

export interface ChatResponse {
  message: Message;
  conversation_id: string;
}

export interface ChatChunk {
  type: 'token' | 'tool_call' | 'done' | 'error';
  content?: string;
  tool?: any;
  error?: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  full_name: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
  status: string;
  tenant_id: string;
  created_at: string;
}

export interface OnboardingRequest {
  role: string;
  agent_type: string;
  knowledge_files?: string[];
}

export interface OnboardingResponse {
  message: string;
  redirect: string;
}

// Export singleton instance
const apiClient = new APIClient();
export default apiClient;
