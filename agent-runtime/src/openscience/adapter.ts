/**
 * OpenScience Adapter
 *
 * 所有平台智能体统一走真实 OpenScience CLI。
 * OpenScience 的 LLM 出口固定为平台 /v1 网关（baseURL + LLM_GATEWAY_KEY）。
 *
 * 链路：
 *   Platform Agent → Runtime adapter → OpenScience run
 *     → provider "platform" (openai-compatible)
 *     → http://backend:8000/v1/chat/completions
 *     → 上游 Hakimi/router/...
 */
import { EventEmitter } from 'events';
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import * as fs from 'fs/promises';
import * as path from 'path';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { skillsCatalog, SkillsCatalog } from './skills';

export interface ProviderConfig {
  provider_type?: string;
  api_key?: string;
  base_url?: string;
  provider_id?: string;
}

export interface OpenScienceConfig {
  apiKey?: string;
  baseURL?: string;
  model?: string;
  systemPrompt?: string;
  workingDir?: string;
  maxTokens?: number;
  temperature?: number;
  provider?: ProviderConfig;
  /** OpenScience agent name: research | biology | physics | ml */
  agent?: string;
  /** Disable tools for fast one-shot replies */
  bare?: boolean;
  /** Path to OpenScience CLI entry (bun src/index.ts) */
  cliEntry?: string;
  /** Directory for openscience.json */
  configDir?: string;
}

export interface ExecuteOptions {
  session: any;
  message: string;
  config: any;
  streaming?: boolean;
}

const DEFAULT_MODELS: Record<string, any> = {
  'claude-sonnet-4.5': { name: 'claude-sonnet-4.5', limit: { context: 200000, output: 8192 } },
  'claude-haiku-4.5': { name: 'claude-haiku-4.5', limit: { context: 200000, output: 8192 } },
  'kimi-k2.6': { name: 'kimi-k2.6', limit: { context: 128000, output: 8192 } },
  'agnes-2.0-flash': { name: 'agnes-2.0-flash', limit: { context: 128000, output: 8192 } },
  'glm-5.1': { name: 'glm-5.1', limit: { context: 128000, output: 8192 } },
  'claude-3-sonnet-20240229': {
    name: 'claude-3-sonnet-20240229',
    limit: { context: 200000, output: 8192 },
  },
  'gpt-4': { name: 'gpt-4', limit: { context: 128000, output: 8192 } },
  'gpt-4o': { name: 'gpt-4o', limit: { context: 128000, output: 8192 } },
};

const AGENT_TYPE_MAP: Record<string, string> = {
  research: 'research',
  biology: 'biology',
  physics: 'physics',
  ml: 'ml',
  general: 'research',
  openscience: 'research',
  custom: 'research',
};

function stripModelPrefix(model: string): string {
  // Accept "platform/claude-sonnet-4.5" or bare model ids
  if (!model) return 'claude-sonnet-4.5';
  const idx = model.indexOf('/');
  if (idx > 0) return model.slice(idx + 1);
  return model;
}

export class OpenScienceAdapter extends EventEmitter {
  private config: OpenScienceConfig;
  private processes: Map<string, ChildProcessWithoutNullStreams> = new Map();

  constructor(config: OpenScienceConfig = {}) {
    super();
    this.config = {
      model: config.model || process.env.OPENSCIENCE_DEFAULT_MODEL || 'claude-sonnet-4.5',
      workingDir: config.workingDir || process.env.OPENSCIENCE_WORK_DIR || '/tmp/openscience',
      maxTokens: config.maxTokens || 4096,
      temperature: config.temperature ?? 0.7,
      bare: config.bare ?? process.env.OPENSCIENCE_BARE === '1',
      cliEntry:
        config.cliEntry ||
        process.env.OPENSCIENCE_CLI ||
        '/openscience/backend/cli/src/index.ts',
      configDir:
        config.configDir ||
        process.env.OPENSCIENCE_CONFIG_DIR ||
        '/app/openscience-config',
      ...config,
    };
  }

  /** Ensure OpenScience is configured to use platform LLM gateway. */
  ensurePlatformConfig(opts?: { baseURL?: string; apiKey?: string; model?: string }) {
    const baseURL =
      opts?.baseURL ||
      process.env.PLATFORM_LLM_BASE_URL ||
      process.env.OPENAI_BASE_URL ||
      'http://backend:8000/v1';
    const apiKey =
      opts?.apiKey ||
      process.env.LLM_GATEWAY_KEY ||
      process.env.OPENAI_API_KEY ||
      '';
    const model = stripModelPrefix(opts?.model || this.config.model || 'claude-sonnet-4.5');

    const dir = this.config.configDir!;
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

    const cfg = {
      $schema: 'https://syntheticsciences.ai/config.json',
      enabled_providers: ['platform'],
      model: `platform/${model}`,
      small_model: 'platform/claude-haiku-4.5',
      default_agent: 'research',
      permission: { '*': 'allow' },
      provider: {
        platform: {
          name: 'Research Platform LLM Gateway',
          npm: '@ai-sdk/openai-compatible',
          options: {
            baseURL: baseURL.replace(/\/+$/, ''),
            apiKey,
          },
          models: DEFAULT_MODELS,
        },
      },
    };

    const file = path.join(dir, 'openscience.json');
    writeFileSync(file, JSON.stringify(cfg, null, 2), 'utf-8');
    return file;
  }

  private resolveAgentName(config: any): string {
    const raw =
      config?.openscienceAgent ||
      config?.openscience_agent ||
      config?.agent ||
      // Never use engine type "openscience" as domain agent name
      (config?.type && config.type !== 'openscience' ? config.type : undefined) ||
      this.config.agent ||
      'research';
    const key = String(raw).toLowerCase();
    return AGENT_TYPE_MAP[key] || 'research';
  }

  private resolveModel(config: any): string {
    const raw =
      config?.model ||
      this.config.model ||
      process.env.OPENSCIENCE_DEFAULT_MODEL ||
      'claude-sonnet-4.5';
    return stripModelPrefix(String(raw));
  }

  private parseJsonEvents(stdout: string): { text: string; sessionID?: string; error?: string } {
    const lines = stdout.split(/\r?\n/).filter((l) => l.trim().startsWith('{'));
    let text = '';
    let sessionID: string | undefined;
    let error: string | undefined;

    for (const line of lines) {
      try {
        const ev = JSON.parse(line);
        if (ev.sessionID) sessionID = ev.sessionID;
        if (ev.type === 'text' && ev.part?.text) {
          // Prefer final full text if present; otherwise append
          text = ev.part.text;
        }
        if (ev.type === 'error') {
          error = typeof ev.error === 'string' ? ev.error : JSON.stringify(ev.error);
        }
      } catch {
        // ignore non-json noise
      }
    }

    // Fallback: if no structured text, try last non-empty line
    if (!text) {
      const plain = stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('{'))
        .join('\n')
        .trim();
      if (plain) text = plain;
    }

    return { text, sessionID, error };
  }

  async execute(options: ExecuteOptions): Promise<any> {
    const { session, message, config } = options;
    const sessionId = session.id;
    const model = this.resolveModel(config);
    const agentName = this.resolveAgentName(config);
    const bare = config?.bare ?? this.config.bare ?? false;

    // Prefer per-request gateway credentials from platform backend
    const provider = config?.provider || this.config.provider || {};
    const baseURL =
      provider.base_url ||
      provider.baseURL ||
      process.env.PLATFORM_LLM_BASE_URL ||
      'http://backend:8000/v1';
    const apiKey =
      provider.api_key ||
      process.env.LLM_GATEWAY_KEY ||
      process.env.OPENAI_API_KEY ||
      '';

    // Agent-bound OpenScience skills (array or {name:true} map)
    const agentSkills = SkillsCatalog.normalizeAgentSkills(
      config?.skills ?? config?.enabled_skills ?? [],
    );

    try {
      if (!apiKey) {
        throw new Error(
          'LLM_GATEWAY_KEY missing. Platform must pass internal gateway key to Runtime.',
        );
      }

      const configFile = this.ensurePlatformConfig({ baseURL, apiKey, model });
      const workDir = path.join(this.config.workingDir!, sessionId);
      await fs.mkdir(workDir, { recursive: true });

      // Skill permissions: global denylist + optional agent allowlist
      const skillPerm = await skillsCatalog.buildSkillPermission(agentSkills);
      const permission = {
        '*': 'allow',
        skill: skillPerm,
      };

      // Prepend system prompt into the user message for OpenScience run
      // (OpenScience agents have their own system prompts; platform prompt is extra context)
      const systemPrompt =
        config?.systemPrompt ||
        config?.system_prompt ||
        this.config.systemPrompt ||
        '';
      const skillsHint =
        agentSkills.length > 0
          ? `\n[Enabled Skills]\nPrefer these OpenScience skills when relevant: ${agentSkills.join(', ')}\n`
          : '';
      const fullMessage = systemPrompt
        ? `[Platform System Instructions]\n${systemPrompt}${skillsHint}\n[User Message]\n${message}`
        : skillsHint
          ? `${skillsHint}\n${message}`
          : message;

      const cliEntry = this.config.cliEntry!;
      if (!existsSync(cliEntry)) {
        throw new Error(
          `OpenScience CLI not found at ${cliEntry}. Mount /openscience into the runtime container.`,
        );
      }

      const args = [
        cliEntry,
        'run',
        fullMessage,
        '--model',
        `platform/${model}`,
        '--agent',
        agentName,
        '--format',
        'json',
        '--title',
        `platform-${sessionId.slice(0, 8)}`,
      ];
      if (bare) args.push('--bare');

      const env = {
        ...process.env,
        OPENSCIENCE_CONFIG: configFile,
        OPENSCIENCE_CONFIG_DIR: this.config.configDir!,
        OPENSCIENCE_PERMISSION: JSON.stringify(permission),
        // Also expose as OpenAI-compatible env for any fallback path inside OpenScience
        OPENAI_API_KEY: apiKey,
        OPENAI_BASE_URL: baseURL.replace(/\/+$/, ''),
        PLATFORM_LLM_BASE_URL: baseURL.replace(/\/+$/, ''),
        LLM_GATEWAY_KEY: apiKey,
        // Avoid interactive prompts
        CI: '1',
        NO_COLOR: '1',
      };

      console.log(
        `[OpenScience] session=${sessionId} agent=${agentName} model=platform/${model} baseURL=${baseURL} bare=${bare} skills=${agentSkills.length || 'all-enabled'}`,
      );

      const { stdout, stderr, code } = await this.runProcess('bun', args, {
        cwd: workDir,
        env,
        timeoutMs: Number(process.env.OPENSCIENCE_TIMEOUT_MS || 300000),
        sessionId,
      });

      const parsed = this.parseJsonEvents(stdout);
      const content =
        parsed.text ||
        (code === 0
          ? ''
          : `OpenScience 执行失败 (exit ${code}): ${parsed.error || stderr.slice(0, 500)}`);

      if (!content) {
        throw new Error(
          parsed.error ||
            stderr.slice(0, 800) ||
            `OpenScience returned empty output (exit ${code})`,
        );
      }

      const outputFile = path.join(workDir, 'output.txt');
      await fs.writeFile(outputFile, content, 'utf-8');
      if (stdout) await fs.writeFile(path.join(workDir, 'events.jsonl'), stdout, 'utf-8');
      if (stderr) await fs.writeFile(path.join(workDir, 'stderr.log'), stderr, 'utf-8');

      return {
        success: code === 0 && !parsed.error,
        output: content,
        content,
        workDir,
        artifacts: [outputFile],
        metadata: {
          engine: 'openscience',
          model: `platform/${model}`,
          agent: agentName,
          baseURL,
          sessionID: parsed.sessionID,
          exitCode: code,
        },
      };
    } catch (error: any) {
      console.error(`[OpenScience] Error session=${sessionId}:`, error);
      const errorContent =
        '抱歉，OpenScience 调用失败：' +
        (error.message || '未知错误') +
        '\n\n请确认：\n1) Runtime 已挂载 /openscience\n2) 平台 LLM 网关 /v1 可用\n3) Agent 已绑定 Provider';

      return {
        success: false,
        output: errorContent,
        content: errorContent,
        error: error.message,
        metadata: { engine: 'openscience' },
      };
    }
  }

  private runProcess(
    cmd: string,
    args: string[],
    opts: { cwd: string; env: NodeJS.ProcessEnv; timeoutMs: number; sessionId: string },
  ): Promise<{ stdout: string; stderr: string; code: number }> {
    return new Promise((resolve, reject) => {
      const child = spawn(cmd, args, {
        cwd: opts.cwd,
        env: opts.env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      this.processes.set(opts.sessionId, child);

      let stdout = '';
      let stderr = '';
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill('SIGTERM');
        setTimeout(() => child.kill('SIGKILL'), 3000);
        reject(new Error(`OpenScience timed out after ${opts.timeoutMs}ms`));
      }, opts.timeoutMs);

      child.stdout.on('data', (buf) => {
        const chunk = buf.toString();
        stdout += chunk;
        this.emit('stream:data', { sessionId: opts.sessionId, chunk });
      });
      child.stderr.on('data', (buf) => {
        stderr += buf.toString();
      });
      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.processes.delete(opts.sessionId);
        reject(err);
      });
      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.processes.delete(opts.sessionId);
        resolve({ stdout, stderr, code: code ?? 1 });
      });
    });
  }

  async killProcess(sessionId: string): Promise<void> {
    const proc = this.processes.get(sessionId);
    if (proc) {
      proc.kill('SIGTERM');
      this.processes.delete(sessionId);
    }
    console.log('[OpenScience] Killed session ' + sessionId);
  }

  async checkAvailability(): Promise<boolean> {
    try {
      return existsSync(this.config.cliEntry!);
    } catch {
      return false;
    }
  }

  async getSupportedModels(): Promise<string[]> {
    return Object.keys(DEFAULT_MODELS);
  }
}

export const openscienceAdapter = new OpenScienceAdapter();
