import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { v4 as uuidv4 } from 'uuid';

import { orchestrator, AgentConfig } from './orchestrator';
import { openscienceAdapter } from './openscience/adapter';
import { sseManager } from './streaming/sse';
import { sessionManager } from './sessions/manager';
import { policyEngine } from './policies/engine';

const app = new Hono();

// Initialize
(async () => {
  await sessionManager.initialize();
  policyEngine.loadDefaultPolicies();
  orchestrator.registerAdapter('openscience', openscienceAdapter);
  
  // Start SSE heartbeat
  sseManager.startHeartbeat(30000);
  
  console.log('[AgentRuntime] Initialization complete');
})();

// Health check
app.get('/health', (c) => {
  const stats = orchestrator.getStats();
  return c.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    stats,
  });
});

// Create agent session
app.post('/api/sessions', async (c) => {
  try {
    const body = await c.req.json();
    const { agent_id, user_id, project_id, config } = body;

    if (!agent_id || !user_id || !project_id) {
      return c.json({ error: 'Missing required fields' }, 400);
    }

    const agentConfig: AgentConfig = {
      id: agent_id,
      name: config?.name || 'OpenScience Agent',
      type: config?.type || 'openscience',
      model: config?.model || 'claude-3-5-sonnet-20241022',
      systemPrompt: config?.system_prompt,
      tools: config?.tools || [],
      maxTokens: config?.max_tokens || 4000,
      temperature: config?.temperature || 0.7,
    };

    const session = await orchestrator.createSession(
      agent_id,
      user_id,
      project_id,
      agentConfig
    );

    // Save to storage
    await sessionManager.saveSession({
      id: session.id,
      agentId: session.agentId,
      userId: session.userId,
      projectId: session.projectId,
      state: session.state,
      messages: session.messages,
      metadata: session.metadata,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    });

    return c.json({
      session_id: session.id,
      agent_id: session.agentId,
      status: session.state,
      created_at: session.createdAt.toISOString(),
    });
  } catch (error) {
    console.error('[AgentRuntime] Error creating session:', error);
    return c.json({ error: 'Failed to create session' }, 500);
  }
});

// Get session
app.get('/api/sessions/:sessionId', async (c) => {
  try {
    const sessionId = c.req.param('sessionId');
    const session = orchestrator.getSession(sessionId);

    if (!session) {
      return c.json({ error: 'Session not found' }, 404);
    }

    return c.json({
      session_id: session.id,
      agent_id: session.agentId,
      user_id: session.userId,
      project_id: session.projectId,
      status: session.state,
      message_count: session.messages.length,
      created_at: session.createdAt.toISOString(),
      updated_at: session.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error('[AgentRuntime] Error getting session:', error);
    return c.json({ error: 'Failed to get session' }, 500);
  }
});

// Send message
app.post('/api/sessions/:sessionId/messages', async (c) => {
  try {
    const sessionId = c.req.param('sessionId');
    const body = await c.req.json();
    const { message, streaming = false } = body;

    if (!message) {
      return c.json({ error: 'Message is required' }, 400);
    }

    const session = orchestrator.getSession(sessionId);
    if (!session) {
      return c.json({ error: 'Session not found' }, 404);
    }

    // Send message to orchestrator
    const result = await orchestrator.sendMessage(sessionId, message, streaming);

    // Update session in storage
    await sessionManager.saveSession({
      id: session.id,
      agentId: session.agentId,
      userId: session.userId,
      projectId: session.projectId,
      state: session.state,
      messages: session.messages,
      metadata: session.metadata,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    });

    if (!result.success) {
      return c.json({
        error: result.error,
        session_id: sessionId,
      }, 500);
    }

    return c.json({
      id: 'msg-' + uuidv4(),
      session_id: sessionId,
      role: 'assistant',
      content: result.output,
      artifacts: result.artifacts,
      metadata: result.metadata,
      created_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[AgentRuntime] Error sending message:', error);
    return c.json({ error: 'Failed to send message' }, 500);
  }
});

// Get session messages
app.get('/api/sessions/:sessionId/messages', async (c) => {
  try {
    const sessionId = c.req.param('sessionId');
    const messages = orchestrator.getSessionHistory(sessionId);

    return c.json({
      messages: messages.map((msg) => ({
        role: msg.role,
        content: msg.content,
        timestamp: msg.timestamp.toISOString(),
      })),
      session_id: sessionId,
      total: messages.length,
    });
  } catch (error) {
    console.error('[AgentRuntime] Error getting messages:', error);
    return c.json({ error: 'Failed to get messages' }, 500);
  }
});

// SSE streaming endpoint
app.get('/api/sessions/:sessionId/stream', async (c) => {
  const sessionId = c.req.param('sessionId');
  const userId = c.req.query('user_id');

  if (!userId) {
    return c.json({ error: 'user_id query parameter required' }, 400);
  }

  const session = orchestrator.getSession(sessionId);
  if (!session) {
    return c.json({ error: 'Session not found' }, 404);
  }

  // Register SSE client
  const clientId = uuidv4();
  
  return new Response(
    new ReadableStream({
      start(controller) {
        // Mock SSE response using Response instead of Express
        const encoder = new TextEncoder();
        
        const sendEvent = (event: string, data: any) => {
          controller.enqueue(encoder.encode(`event: ${event}\n`));
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        };

        // Send initial connection
        sendEvent('connected', {
          clientId,
          sessionId,
          timestamp: new Date().toISOString(),
        });

        // Listen to orchestrator events
        const onMessage = (data: any) => {
          if (data.sessionId === sessionId) {
            sendEvent('message', data.message);
          }
        };

        const onTaskComplete = (data: any) => {
          if (data.sessionId === sessionId) {
            sendEvent('complete', data.result);
          }
        };

        const onTaskFailed = (data: any) => {
          if (data.sessionId === sessionId) {
            sendEvent('error', { error: data.error });
          }
        };

        orchestrator.on('message:received', onMessage);
        orchestrator.on('task:completed', onTaskComplete);
        orchestrator.on('task:failed', onTaskFailed);

        // Listen to OpenScience streaming events
        const onStreamData = (data: any) => {
          if (data.sessionId === sessionId) {
            sendEvent('chunk', { chunk: data.chunk });
          }
        };

        openscienceAdapter.on('stream:data', onStreamData);

        // Cleanup on close
        return () => {
          orchestrator.off('message:received', onMessage);
          orchestrator.off('task:completed', onTaskComplete);
          orchestrator.off('task:failed', onTaskFailed);
          openscienceAdapter.off('stream:data', onStreamData);
        };
      },
    }),
    {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    }
  );
});

// Pause session
app.post('/api/sessions/:sessionId/pause', async (c) => {
  try {
    const sessionId = c.req.param('sessionId');
    await orchestrator.pauseSession(sessionId);

    return c.json({
      session_id: sessionId,
      status: 'paused',
    });
  } catch (error) {
    console.error('[AgentRuntime] Error pausing session:', error);
    return c.json({ error: 'Failed to pause session' }, 500);
  }
});

// Resume session
app.post('/api/sessions/:sessionId/resume', async (c) => {
  try {
    const sessionId = c.req.param('sessionId');
    await orchestrator.resumeSession(sessionId);

    return c.json({
      session_id: sessionId,
      status: 'idle',
    });
  } catch (error) {
    console.error('[AgentRuntime] Error resuming session:', error);
    return c.json({ error: 'Failed to resume session' }, 500);
  }
});

// End session
app.post('/api/sessions/:sessionId/end', async (c) => {
  try {
    const sessionId = c.req.param('sessionId');
    await orchestrator.endSession(sessionId);

    return c.json({
      session_id: sessionId,
      status: 'completed',
    });
  } catch (error) {
    console.error('[AgentRuntime] Error ending session:', error);
    return c.json({ error: 'Failed to end session' }, 500);
  }
});

// List user sessions
app.get('/api/users/:userId/sessions', async (c) => {
  try {
    const userId = c.req.param('userId');
    const sessions = await sessionManager.listUserSessions(userId);

    return c.json({
      sessions: sessions.map((s) => ({
        session_id: s.id,
        agent_id: s.agentId,
        project_id: s.projectId,
        status: s.state,
        message_count: s.messages.length,
        created_at: s.createdAt.toISOString(),
        updated_at: s.updatedAt.toISOString(),
      })),
      total: sessions.length,
    });
  } catch (error) {
    console.error('[AgentRuntime] Error listing sessions:', error);
    return c.json({ error: 'Failed to list sessions' }, 500);
  }
});

// Get stats
app.get('/api/stats', (c) => {
  const orchestratorStats = orchestrator.getStats();
  const sseStats = sseManager.getStats();

  return c.json({
    orchestrator: orchestratorStats,
    sse: {
      total_clients: sseStats.totalClients,
    },
    timestamp: new Date().toISOString(),
  });
});

// Policy check endpoint
app.post('/api/policies/check', async (c) => {
  try {
    const body = await c.req.json();
    const result = policyEngine.evaluate(body);

    return c.json(result);
  } catch (error) {
    console.error('[AgentRuntime] Error checking policy:', error);
    return c.json({ error: 'Failed to check policy' }, 500);
  }
});

const port = parseInt(process.env.PORT || '3001');

console.log(`[AgentRuntime] Starting on port ${port}`);

serve({
  fetch: app.fetch,
  port,
});
