import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';

export interface AgentConfig {
  id: string;
  name: string;
  type: 'openscience' | 'custom';
  model?: string;
  systemPrompt?: string;
  tools?: string[];
  maxTokens?: number;
  temperature?: number;
}

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
}

export interface AgentSession {
  id: string;
  agentId: string;
  userId: string;
  projectId: string;
  messages: Message[];
  state: 'idle' | 'running' | 'paused' | 'completed' | 'error';
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskResult {
  success: boolean;
  output?: string;
  error?: string;
  artifacts?: string[];
  metadata?: Record<string, any>;
}

export class AgentOrchestrator extends EventEmitter {
  private sessions: Map<string, AgentSession> = new Map();
  private adapters: Map<string, any> = new Map();
  
  constructor() {
    super();
  }

  /**
   * Register an agent adapter
   */
  registerAdapter(type: string, adapter: any): void {
    this.adapters.set(type, adapter);
    console.log(`[Orchestrator] Registered adapter: ${type}`);
  }

  /**
   * Create a new agent session
   */
  async createSession(
    agentId: string,
    userId: string,
    projectId: string,
    config: AgentConfig
  ): Promise<AgentSession> {
    const sessionId = uuidv4();
    
    const session: AgentSession = {
      id: sessionId,
      agentId,
      userId,
      projectId,
      messages: [],
      state: 'idle',
      metadata: {
        config,
        startedAt: new Date(),
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.sessions.set(sessionId, session);
    this.emit('session:created', session);
    
    console.log(`[Orchestrator] Created session ${sessionId} for agent ${agentId}`);
    return session;
  }

  /**
   * Get session by ID
   */
  getSession(sessionId: string): AgentSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * List all sessions for a user
   */
  listSessions(userId: string): AgentSession[] {
    return Array.from(this.sessions.values()).filter(
      (session) => session.userId === userId
    );
  }

  /**
   * Send a message to an agent session
   */
  async sendMessage(
    sessionId: string,
    content: string,
    streaming: boolean = false
  ): Promise<TaskResult> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    // Add user message
    const userMessage: Message = {
      role: 'user',
      content,
      timestamp: new Date(),
    };
    session.messages.push(userMessage);
    session.state = 'running';
    session.updatedAt = new Date();

    this.emit('message:sent', { sessionId, message: userMessage });

    try {
      // Get adapter for agent type
      const config = session.metadata.config as AgentConfig;
      const adapter = this.adapters.get(config.type);
      
      if (!adapter) {
        throw new Error(`No adapter found for agent type: ${config.type}`);
      }

      // Execute agent task
      const result = await adapter.execute({
        session,
        message: content,
        config,
        streaming,
      });

      // Add assistant response
      if (result.success && result.output) {
        const assistantMessage: Message = {
          role: 'assistant',
          content: result.output,
          timestamp: new Date(),
        };
        session.messages.push(assistantMessage);
        this.emit('message:received', { sessionId, message: assistantMessage });
      }

      session.state = result.success ? 'idle' : 'error';
      session.updatedAt = new Date();

      if (result.artifacts) {
        session.metadata.artifacts = [
          ...(session.metadata.artifacts || []),
          ...result.artifacts,
        ];
      }

      this.emit('task:completed', { sessionId, result });
      return result;

    } catch (error) {
      session.state = 'error';
      session.metadata.lastError = error instanceof Error ? error.message : String(error);
      session.updatedAt = new Date();

      const errorResult: TaskResult = {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };

      this.emit('task:failed', { sessionId, error: errorResult.error });
      return errorResult;
    }
  }

  /**
   * Pause an agent session
   */
  async pauseSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    if (session.state !== 'running') {
      throw new Error(`Session ${sessionId} is not running`);
    }

    session.state = 'paused';
    session.updatedAt = new Date();
    this.emit('session:paused', session);
  }

  /**
   * Resume a paused session
   */
  async resumeSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    if (session.state !== 'paused') {
      throw new Error(`Session ${sessionId} is not paused`);
    }

    session.state = 'idle';
    session.updatedAt = new Date();
    this.emit('session:resumed', session);
  }

  /**
   * End an agent session
   */
  async endSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    session.state = 'completed';
    session.metadata.endedAt = new Date();
    session.updatedAt = new Date();
    
    this.emit('session:ended', session);
    
    // Optionally remove from active sessions after some time
    setTimeout(() => {
      this.sessions.delete(sessionId);
    }, 3600000); // 1 hour
  }

  /**
   * Get session history
   */
  getSessionHistory(sessionId: string): Message[] {
    const session = this.sessions.get(sessionId);
    return session ? session.messages : [];
  }

  /**
   * Clear session history
   */
  clearSessionHistory(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.messages = [];
      session.updatedAt = new Date();
      this.emit('session:cleared', session);
    }
  }

  /**
   * Get orchestrator stats
   */
  getStats(): {
    totalSessions: number;
    activeSessions: number;
    completedSessions: number;
    errorSessions: number;
  } {
    const sessions = Array.from(this.sessions.values());
    return {
      totalSessions: sessions.length,
      activeSessions: sessions.filter((s) => s.state === 'running' || s.state === 'idle').length,
      completedSessions: sessions.filter((s) => s.state === 'completed').length,
      errorSessions: sessions.filter((s) => s.state === 'error').length,
    };
  }
}

// Singleton instance
export const orchestrator = new AgentOrchestrator();
