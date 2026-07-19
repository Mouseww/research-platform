import { EventEmitter } from 'events';
import * as fs from 'fs/promises';
import * as path from 'path';

export interface SessionData {
  id: string;
  agentId: string;
  userId: string;
  projectId: string;
  state: string;
  messages: any[];
  metadata: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export class SessionManager extends EventEmitter {
  private storageDir: string;
  private cache: Map<string, SessionData> = new Map();

  constructor(storageDir: string = '/tmp/agent-sessions') {
    super();
    this.storageDir = storageDir;
  }

  /**
   * Initialize storage directory
   */
  async initialize(): Promise<void> {
    await fs.mkdir(this.storageDir, { recursive: true });
    console.log(`[SessionManager] Initialized with storage: ${this.storageDir}`);
  }

  /**
   * Save session to storage
   */
  async saveSession(session: SessionData): Promise<void> {
    try {
      const sessionFile = path.join(this.storageDir, `${session.id}.json`);
      await fs.writeFile(sessionFile, JSON.stringify(session, null, 2), 'utf-8');
      this.cache.set(session.id, session);
      this.emit('session:saved', session);
    } catch (error) {
      console.error(`[SessionManager] Failed to save session ${session.id}:`, error);
      throw error;
    }
  }

  /**
   * Load session from storage
   */
  async loadSession(sessionId: string): Promise<SessionData | null> {
    // Check cache first
    if (this.cache.has(sessionId)) {
      return this.cache.get(sessionId)!;
    }

    try {
      const sessionFile = path.join(this.storageDir, `${sessionId}.json`);
      const data = await fs.readFile(sessionFile, 'utf-8');
      const session = JSON.parse(data) as SessionData;
      
      // Convert date strings back to Date objects
      session.createdAt = new Date(session.createdAt);
      session.updatedAt = new Date(session.updatedAt);
      
      this.cache.set(sessionId, session);
      return session;
    } catch (error) {
      if ((error as any).code === 'ENOENT') {
        return null;
      }
      console.error(`[SessionManager] Failed to load session ${sessionId}:`, error);
      throw error;
    }
  }

  /**
   * Delete session from storage
   */
  async deleteSession(sessionId: string): Promise<void> {
    try {
      const sessionFile = path.join(this.storageDir, `${sessionId}.json`);
      await fs.unlink(sessionFile);
      this.cache.delete(sessionId);
      this.emit('session:deleted', sessionId);
    } catch (error) {
      if ((error as any).code !== 'ENOENT') {
        console.error(`[SessionManager] Failed to delete session ${sessionId}:`, error);
        throw error;
      }
    }
  }

  /**
   * List all sessions for a user
   */
  async listUserSessions(userId: string): Promise<SessionData[]> {
    try {
      const files = await fs.readdir(this.storageDir);
      const sessions: SessionData[] = [];

      for (const file of files) {
        if (!file.endsWith('.json')) {
          continue;
        }

        const sessionId = file.replace('.json', '');
        const session = await this.loadSession(sessionId);

        if (session && session.userId === userId) {
          sessions.push(session);
        }
      }

      return sessions.sort((a, b) => 
        b.updatedAt.getTime() - a.updatedAt.getTime()
      );
    } catch (error) {
      console.error(`[SessionManager] Failed to list sessions for user ${userId}:`, error);
      return [];
    }
  }

  /**
   * List all sessions for a project
   */
  async listProjectSessions(projectId: string): Promise<SessionData[]> {
    try {
      const files = await fs.readdir(this.storageDir);
      const sessions: SessionData[] = [];

      for (const file of files) {
        if (!file.endsWith('.json')) {
          continue;
        }

        const sessionId = file.replace('.json', '');
        const session = await this.loadSession(sessionId);

        if (session && session.projectId === projectId) {
          sessions.push(session);
        }
      }

      return sessions.sort((a, b) => 
        b.updatedAt.getTime() - a.updatedAt.getTime()
      );
    } catch (error) {
      console.error(`[SessionManager] Failed to list sessions for project ${projectId}:`, error);
      return [];
    }
  }

  /**
   * Archive old sessions
   */
  async archiveOldSessions(maxAgeMs: number = 7 * 24 * 60 * 60 * 1000): Promise<number> {
    try {
      const files = await fs.readdir(this.storageDir);
      const now = Date.now();
      let archivedCount = 0;

      for (const file of files) {
        if (!file.endsWith('.json')) {
          continue;
        }

        const sessionId = file.replace('.json', '');
        const session = await this.loadSession(sessionId);

        if (session && session.state === 'completed') {
          const age = now - session.updatedAt.getTime();
          
          if (age > maxAgeMs) {
            await this.deleteSession(sessionId);
            archivedCount++;
          }
        }
      }

      console.log(`[SessionManager] Archived ${archivedCount} old sessions`);
      return archivedCount;
    } catch (error) {
      console.error('[SessionManager] Failed to archive old sessions:', error);
      return 0;
    }
  }

  /**
   * Get session statistics
   */
  async getStats(): Promise<{
    totalSessions: number;
    activeSessions: number;
    completedSessions: number;
    errorSessions: number;
    sessionsByState: Map<string, number>;
  }> {
    try {
      const files = await fs.readdir(this.storageDir);
      const sessionsByState = new Map<string, number>();
      let totalSessions = 0;

      for (const file of files) {
        if (!file.endsWith('.json')) {
          continue;
        }

        const sessionId = file.replace('.json', '');
        const session = await this.loadSession(sessionId);

        if (session) {
          totalSessions++;
          sessionsByState.set(
            session.state,
            (sessionsByState.get(session.state) || 0) + 1
          );
        }
      }

      return {
        totalSessions,
        activeSessions: (sessionsByState.get('running') || 0) + (sessionsByState.get('idle') || 0),
        completedSessions: sessionsByState.get('completed') || 0,
        errorSessions: sessionsByState.get('error') || 0,
        sessionsByState,
      };
    } catch (error) {
      console.error('[SessionManager] Failed to get stats:', error);
      return {
        totalSessions: 0,
        activeSessions: 0,
        completedSessions: 0,
        errorSessions: 0,
        sessionsByState: new Map(),
      };
    }
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
    this.emit('cache:cleared');
  }

  /**
   * Export session
   */
  async exportSession(sessionId: string, outputPath: string): Promise<void> {
    const session = await this.loadSession(sessionId);
    if (!session) {
      throw new Error(`Session ${sessionId} not found`);
    }

    await fs.writeFile(outputPath, JSON.stringify(session, null, 2), 'utf-8');
    console.log(`[SessionManager] Exported session ${sessionId} to ${outputPath}`);
  }

  /**
   * Import session
   */
  async importSession(inputPath: string): Promise<SessionData> {
    const data = await fs.readFile(inputPath, 'utf-8');
    const session = JSON.parse(data) as SessionData;
    
    // Convert date strings
    session.createdAt = new Date(session.createdAt);
    session.updatedAt = new Date(session.updatedAt);
    
    await this.saveSession(session);
    console.log(`[SessionManager] Imported session ${session.id} from ${inputPath}`);
    
    return session;
  }
}

// Singleton instance
export const sessionManager = new SessionManager();
