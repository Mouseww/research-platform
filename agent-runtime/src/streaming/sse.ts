import { EventEmitter } from 'events';

export interface SSEClient {
  id: string;
  writer: WritableStreamDefaultWriter;
  sessionId: string;
  userId: string;
  connectedAt: Date;
}

export class SSEManager extends EventEmitter {
  private clients: Map<string, SSEClient> = new Map();

  /**
   * Register a new SSE client
   */
  registerClient(
    clientId: string,
    writer: WritableStreamDefaultWriter,
    sessionId: string,
    userId: string
  ): void {
    const client: SSEClient = {
      id: clientId,
      writer,
      sessionId,
      userId,
      connectedAt: new Date(),
    };

    this.clients.set(clientId, client);
    this.emit('client-connected', client);

    // Send initial connection message
    this.sendToClient(clientId, {
      type: 'connected',
      clientId,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Unregister an SSE client
   */
  unregisterClient(clientId: string): void {
    const client = this.clients.get(clientId);
    if (client) {
      this.clients.delete(clientId);
      this.emit('client-disconnected', client);
    }
  }

  /**
   * Send message to a specific client
   */
  async sendToClient(clientId: string, data: any): Promise<boolean> {
    const client = this.clients.get(clientId);
    if (!client) {
      return false;
    }

    try {
      const message = `data: ${JSON.stringify(data)}\n\n`;
      await client.writer.write(new TextEncoder().encode(message));
      return true;
    } catch (error) {
      console.error(`Error sending to client ${clientId}:`, error);
      this.unregisterClient(clientId);
      return false;
    }
  }

  /**
   * Send message to all clients in a session
   */
  async sendToSession(sessionId: string, data: any): Promise<number> {
    let sentCount = 0;
    
    for (const [clientId, client] of this.clients.entries()) {
      if (client.sessionId === sessionId) {
        const sent = await this.sendToClient(clientId, data);
        if (sent) sentCount++;
      }
    }

    return sentCount;
  }

  /**
   * Send message to all clients of a user
   */
  async sendToUser(userId: string, data: any): Promise<number> {
    let sentCount = 0;
    
    for (const [clientId, client] of this.clients.entries()) {
      if (client.userId === userId) {
        const sent = await this.sendToClient(clientId, data);
        if (sent) sentCount++;
      }
    }

    return sentCount;
  }

  /**
   * Broadcast message to all clients
   */
  async broadcast(data: any): Promise<number> {
    let sentCount = 0;
    
    for (const clientId of this.clients.keys()) {
      const sent = await this.sendToClient(clientId, data);
      if (sent) sentCount++;
    }

    return sentCount;
  }

  /**
   * Get active clients count
   */
  getClientCount(): number {
    return this.clients.size;
  }

  /**
   * Get clients by session
   */
  getSessionClients(sessionId: string): SSEClient[] {
    return Array.from(this.clients.values()).filter(
      (client) => client.sessionId === sessionId
    );
  }

  /**
   * Get clients by user
   */
  getUserClients(userId: string): SSEClient[] {
    return Array.from(this.clients.values()).filter(
      (client) => client.userId === userId
    );
  }

  /**
   * Cleanup idle connections
   */
  cleanupIdleConnections(maxIdleMinutes: number = 30): number {
    const now = Date.now();
    const maxIdleMs = maxIdleMinutes * 60 * 1000;
    let cleanedCount = 0;

    for (const [clientId, client] of this.clients.entries()) {
      const idleTime = now - client.connectedAt.getTime();
      if (idleTime > maxIdleMs) {
        this.unregisterClient(clientId);
        cleanedCount++;
      }
    }

    return cleanedCount;
  }

  /**
   * Start heartbeat to keep connections alive
   */
  private heartbeatInterval?: NodeJS.Timeout;

  startHeartbeat(intervalMs: number = 30000): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }

    this.heartbeatInterval = setInterval(() => {
      this.broadcast({
        type: 'heartbeat',
        timestamp: new Date().toISOString(),
      });
    }, intervalMs);
  }

  stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = undefined;
    }
  }

  /**
   * Get statistics
   */
  getStats() {
    return {
      totalClients: this.clients.size,
      sessions: new Set(Array.from(this.clients.values()).map(c => c.sessionId)).size,
      users: new Set(Array.from(this.clients.values()).map(c => c.userId)).size,
    };
  }
}

/**
 * Create SSE response handler for Hono
 */
export function createSSEHandler(sseManager: SSEManager) {
  return async (c: any) => {
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();

    // Extract client info from context
    const clientId = c.req.query('client_id') || crypto.randomUUID();
    const sessionId = c.req.query('session_id') || '';
    const userId = c.get('userId') || 'anonymous';

    // Register client
    sseManager.registerClient(clientId, writer, sessionId, userId);

    // Cleanup on connection close
    c.req.raw.signal.addEventListener('abort', () => {
      sseManager.unregisterClient(clientId);
      writer.close();
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  };
}

// Export a global instance for convenience
export const sseManager = new SSEManager();
