import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { v4 as uuidv4 } from 'uuid';

import { orchestrator, AgentConfig } from './orchestrator';
import { openscienceAdapter } from './openscience/adapter';
import { skillsCatalog } from './openscience/skills';
import { sseManager } from './streaming/sse';
import { sessionManager } from './sessions/manager';
import { policyEngine } from './policies/engine';

const app = new Hono();

// Initialize — 所有智能体类型统一走 OpenScience 适配器
(async () => {
  await sessionManager.initialize();
  policyEngine.loadDefaultPolicies();

  // 引擎：OpenScience（唯一）
  orchestrator.registerAdapter('openscience', openscienceAdapter);
  // 兼容平台 Agent.type（research/biology/...）也路由到 OpenScience
  for (const t of ['research', 'biology', 'physics', 'ml', 'general', 'custom']) {
    orchestrator.registerAdapter(t, openscienceAdapter);
  }

  // 预写平台 LLM 网关配置（OpenScience provider=platform）
  try {
    openscienceAdapter.ensurePlatformConfig();
    console.log('[AgentRuntime] OpenScience → platform LLM gateway configured');
  } catch (e) {
    console.warn('[AgentRuntime] Failed to seed OpenScience platform config:', e);
  }

  // Start SSE heartbeat
  sseManager.startHeartbeat(30000);

  console.log('[AgentRuntime] Initialization complete (engine=openscience, exit=platform /v1)');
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

// Get available capabilities (Skills, Tools, MCP)
// Get available capabilities (OpenScience Skills, Tools, MCP)
app.get('/capabilities', async (c) => {
  try {
    const result = await skillsCatalog.list();
    const skillNames = result.skills.filter((s) => s.enabled).map((s) => s.name);
    return c.json({
      skills: skillNames,
      skills_detail: result.skills,
      categories: result.categories,
      tools: [
        'terminal', 'file', 'web', 'vision', 'browser', 'search',
        'coding', 'bash', 'webfetch', 'websearch', 'skill', 'codesearch',
      ],
      mcp_servers: [
        'filesystem', 'github', 'postgres', 'puppeteer', 'slack',
        'notion', 'google_drive', 'linear',
      ],
      stats: {
        total_skills: result.skills.length,
        enabled_skills: skillNames.length,
        total_categories: Object.keys(result.categories).length,
        engine: 'openscience',
        skills_root: process.env.OPENSCIENCE_SKILLS_DIR || '/openscience/backend/cli/skills',
      },
    });
  } catch (error: any) {
    console.error('[Capabilities] Error:', error);
    return c.json({ error: error.message || 'Failed to load capabilities' }, 500);
  }
});

// ── OpenScience Skills management API (platform proxy target) ──

app.get('/api/skills', async (c) => {
  try {
    const category = c.req.query('category') || undefined;
    const search = c.req.query('search') || undefined;
    const enabledQ = c.req.query('enabled');
    const enabled =
      enabledQ === 'true' ? true : enabledQ === 'false' ? false : undefined;
    const force = c.req.query('refresh') === '1';
    if (force) skillsCatalog.invalidate();
    const result = await skillsCatalog.list({ category, search, enabled });
    const state = await skillsCatalog.loadState();
    return c.json({
      data: result.skills,
      total: result.total,
      categories: result.categories,
      disabled: state.disabled,
      stats: {
        total: (await skillsCatalog.scan()).length,
        enabled: (await skillsCatalog.scan()).filter((s) => s.enabled).length,
        disabled: state.disabled.length,
      },
    });
  } catch (error: any) {
    console.error('[Skills] list error:', error);
    return c.json({ error: error.message || 'Failed to list skills' }, 500);
  }
});

app.get('/api/skills/:name', async (c) => {
  try {
    const name = c.req.param('name');
    const skill = await skillsCatalog.get(name);
    if (!skill) return c.json({ error: 'Skill not found' }, 404);
    return c.json({ data: skill });
  } catch (error: any) {
    return c.json({ error: error.message || 'Failed to get skill' }, 500);
  }
});

app.put('/api/skills/:name', async (c) => {
  try {
    const name = c.req.param('name');
    const body = await c.req.json().catch(() => ({}));
    if (typeof body.enabled !== 'boolean') {
      return c.json({ error: 'enabled boolean required' }, 400);
    }
    const skill = await skillsCatalog.setEnabled(name, body.enabled);
    if (!skill) return c.json({ error: 'Skill not found' }, 404);
    return c.json({ data: skill });
  } catch (error: any) {
    return c.json({ error: error.message || 'Failed to update skill' }, 500);
  }
});

app.post('/api/skills/batch', async (c) => {
  try {
    const body = await c.req.json();
    const names: string[] = Array.isArray(body.names) ? body.names : [];
    if (!names.length || typeof body.enabled !== 'boolean') {
      return c.json({ error: 'names[] and enabled required' }, 400);
    }
    const n = await skillsCatalog.setMany(names, body.enabled);
    const state = await skillsCatalog.loadState();
    return c.json({ updated: n, disabled: state.disabled });
  } catch (error: any) {
    return c.json({ error: error.message || 'Failed to batch update' }, 500);
  }
});

app.post('/api/skills/reload', async (c) => {
  try {
    skillsCatalog.invalidate();
    const skills = await skillsCatalog.scan(true);
    return c.json({
      reloaded: true,
      total: skills.length,
      enabled: skills.filter((s) => s.enabled).length,
    });
  } catch (error: any) {
    return c.json({ error: error.message || 'Failed to reload' }, 500);
  }
});

// Create agent session
app.post('/api/sessions', async (c) => {
  try {
    const body = await c.req.json();
    const { agent_id, user_id, project_id, config } = body;

    if (!agent_id || !user_id || !project_id) {
      return c.json({ error: 'Missing required fields' }, 400);
    }

    // 强制所有 session 使用 OpenScience 引擎；领域 agent 放在 config.openscience_agent
    const agentConfig: AgentConfig = {
      id: agent_id,
      name: config?.name || 'OpenScience Agent',
      type: 'openscience',
      model: config?.model || process.env.OPENSCIENCE_DEFAULT_MODEL || 'claude-sonnet-4.5',
      systemPrompt: config?.system_prompt || config?.systemPrompt,
      tools: config?.tools || [],
      maxTokens: config?.max_tokens || config?.maxTokens || 4000,
      temperature: config?.temperature ?? 0.7,
      // 平台网关凭证（内部 key，非上游真实 key）
      provider: config?.provider || undefined,
      // 透传 OpenScience 领域 agent 与 bare 模式
      ...(config?.openscience_agent
        ? { openscienceAgent: config.openscience_agent }
        : {}),
      ...(config?.bare !== undefined ? { bare: config.bare } : {}),
      skills: Array.isArray(config?.skills)
        ? config.skills
        : config?.skills
          ? Object.keys(config.skills).filter((k) => !/^\d+$/.test(k) && config.skills[k] !== false)
          : [],
    } as AgentConfig;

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

    // Prefer returning assistant content even on soft failures so backend can persist it
    const content = result.output || result.content || result.error || '';
    if (!content) {
      return c.json({
        error: result.error || 'empty response',
        session_id: sessionId,
      }, 500);
    }

    return c.json({
      id: 'msg-' + uuidv4(),
      session_id: sessionId,
      role: 'assistant',
      content,
      artifacts: result.artifacts,
      metadata: {
        ...(result.metadata || {}),
        success: !!result.success,
        error: result.error,
      },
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

console.log(`[AgentRuntime] Starting HTTP server on port ${port}...`);

serve({
  fetch: app.fetch,
  port,
}, (info) => {
  console.log(`[AgentRuntime] Server listening on http://localhost:${info.port}`);
});
