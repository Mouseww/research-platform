import axios, { AxiosInstance } from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // 请求拦截器 - 添加 token
    this.client.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('access_token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // 响应拦截器 - 处理 token 过期
    this.client.interceptors.response.use(
      (response) => response,
      async (error) => {
        if (error.response?.status === 401) {
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          window.location.href = '/auth/login';
        }
        return Promise.reject(error);
      }
    );
  }

  // ==================== 通用方法 ====================
  
  async get<T = any>(url: string, config?: any): Promise<T> {
    const response = await this.client.get(url, config);
    return response.data;
  }

  async post<T = any>(url: string, data?: any, config?: any): Promise<T> {
    const response = await this.client.post(url, data, config);
    return response.data;
  }

  async put<T = any>(url: string, data?: any, config?: any): Promise<T> {
    const response = await this.client.put(url, data, config);
    return response.data;
  }

  async patch<T = any>(url: string, data?: any, config?: any): Promise<T> {
    const response = await this.client.patch(url, data, config);
    return response.data;
  }

  async delete<T = any>(url: string, config?: any): Promise<T> {
    const response = await this.client.delete(url, config);
    return response.data;
  }

  async download(url: string): Promise<Blob> {
    const response = await this.client.get(url, { responseType: 'blob' });
    return response.data;
  }

  // ==================== 认证 ====================
  
  async register(data: {
    email: string;
    password: string;
    full_name: string;
    role: string;
  }) {
    const response = await this.client.post('/auth/register', data);
    return response.data;
  }

  async login(email: string, password: string) {
    const response = await this.client.post('/auth/login', { email, password });
    const { access_token, refresh_token, user } = response.data;
    
    localStorage.setItem('access_token', access_token);
    localStorage.setItem('refresh_token', refresh_token);
    
    return { access_token, refresh_token, user };
  }

  async logout() {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
  }

  // ==================== 用户 ====================
  
  async getCurrentUser() {
    const response = await this.client.get('/users/me');
    return response.data;
  }

  async updateUserProfile(userId: string, data: {
    full_name?: string;
    research_field?: string;
    interests?: string[];
    institution?: string;
  }) {
    const response = await this.client.put(`/users/${userId}`, data);
    return response.data;
  }

  async completeOnboarding(data: {
    research_field: string;
    interests: string[];
  }) {
    const user = await this.getCurrentUser();
    await this.updateUserProfile(user.id, {
      research_field: data.research_field,
      interests: data.interests,
    });
    // 标记 onboarding 完成
    await this.client.patch(`/users/${user.id}/onboarding`, { completed: true });
    return { success: true };
  }

  // ==================== 项目 ====================
  
  async listProjects() {
    const response = await this.client.get('/projects');
    return response.data;
  }

  async getProject(id: string) {
    const response = await this.client.get(`/projects/${id}`);
    return response.data;
  }

  async createProject(data: {
    name: string;
    description?: string;
    visibility: string;
  }) {
    const response = await this.client.post('/projects', data);
    return response.data;
  }

  // ==================== 智能体 ====================
  
  async listAgents() {
    const response = await this.client.get('/agents');
    return response.data;
  }

  async getAgent(id: string) {
    const response = await this.client.get(`/agents/${id}`);
    return response.data;
  }

  async chatWithAgent(agentId: string, message: string, sessionId?: string) {
    const response = await this.client.post(`/agents/${agentId}/chat`, {
      message,
      session_id: sessionId,
    });
    return response.data;
  }

  // ==================== 文件 ====================
  
  async listFiles(projectId: string) {
    const response = await this.client.get(`/files?project_id=${projectId}`);
    return response.data;
  }

  async uploadFile(projectId: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('project_id', projectId);
    
    const response = await this.client.post('/files/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  }

  async downloadFile(fileId: string) {
    const response = await this.client.get(`/files/${fileId}/download`, {
      responseType: 'blob',
    });
    return response.data;
  }

  // ==================== 实验 ====================
  
  async listExperiments(projectId: string) {
    const response = await this.client.get(`/experiments?project_id=${projectId}`);
    return response.data;
  }

  async createExperiment(data: {
    project_id: string;
    name: string;
    description?: string;
    parameters: Record<string, any>;
  }) {
    const response = await this.client.post('/experiments', data);
    return response.data;
  }
}

export const apiClient = new ApiClient();
export default apiClient;
