/**
 * OpenScience Skills Catalog
 *
 * Scans OpenScience backend/cli/skills tree for SKILL.md files and manages
 * platform-level enable or disable state.
 *
 * State file: OPENSCIENCE_CONFIG_DIR/platform-skills-state.json
 * {
 *   "disabled": ["skill-a", "skill-b"],
 *   "updated_at": "..."
 * }
 */
import * as fs from 'fs/promises';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'fs';
import * as path from 'path';

export interface SkillInfo {
  name: string;
  description: string;
  category: string;
  tags: string[];
  version?: string;
  author?: string;
  location: string;
  enabled: boolean;
  entry?: boolean;
}

export interface SkillsState {
  disabled: string[];
  updated_at?: string;
}

const DEFAULT_SKILLS_ROOT =
  process.env.OPENSCIENCE_SKILLS_DIR ||
  '/openscience/backend/cli/skills';

const DEFAULT_STATE_DIR =
  process.env.OPENSCIENCE_CONFIG_DIR || '/app/openscience-config';

function statePath(dir?: string): string {
  return path.join(dir || DEFAULT_STATE_DIR, 'platform-skills-state.json');
}

function parseFrontmatter(content: string): Record<string, any> {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const body = m[1];
  const out: Record<string, any> = {};
  let currentKey = '';
  let currentList: string[] | null = null;

  for (const raw of body.split(/\r?\n/)) {
    const line = raw;
    // list item under previous key
    if (currentList && /^\s+-\s+/.test(line)) {
      const v = line.replace(/^\s+-\s+/, '').trim().replace(/^["']|["']$/g, '');
      currentList.push(v);
      continue;
    }
    if (currentList && currentKey) {
      out[currentKey] = currentList;
      currentList = null;
      currentKey = '';
    }

    // key: value
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    let val = kv[2].trim();

    if (val === '' || val === '|' || val === '>') {
      // maybe nested / multi-line — treat as empty for now
      currentKey = key;
      currentList = [];
      continue;
    }

    // inline array [a, b]
    if (val.startsWith('[') && val.endsWith(']')) {
      const inner = val.slice(1, -1).trim();
      out[key] = inner
        ? inner.split(',').map((s) => s.trim().replace(/^["']|["']$/g, ''))
        : [];
      continue;
    }

    // strip quotes
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  if (currentList && currentKey) {
    out[currentKey] = currentList;
  }
  return out;
}

function walkSkillMds(root: string): string[] {
  const results: string[] = [];
  if (!existsSync(root)) return results;

  const walk = (dir: string) => {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      const full = path.join(dir, name);
      let st;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        walk(full);
      } else if (name === 'SKILL.md') {
        results.push(full);
      }
    }
  };
  walk(root);
  return results;
}

export class SkillsCatalog {
  private skillsRoot: string;
  private stateDir: string;
  private cache: SkillInfo[] | null = null;
  private cacheAt = 0;
  private cacheTtlMs = 30_000;

  constructor(opts?: { skillsRoot?: string; stateDir?: string }) {
    this.skillsRoot = opts?.skillsRoot || DEFAULT_SKILLS_ROOT;
    this.stateDir = opts?.stateDir || DEFAULT_STATE_DIR;
  }

  async loadState(): Promise<SkillsState> {
    const p = statePath(this.stateDir);
    try {
      const raw = await fs.readFile(p, 'utf8');
      const j = JSON.parse(raw);
      return {
        disabled: Array.isArray(j.disabled) ? j.disabled.map(String) : [],
        updated_at: j.updated_at,
      };
    } catch {
      return { disabled: [] };
    }
  }

  async saveState(state: SkillsState): Promise<void> {
    if (!existsSync(this.stateDir)) {
      mkdirSync(this.stateDir, { recursive: true });
    }
    const p = statePath(this.stateDir);
    const payload: SkillsState = {
      disabled: Array.from(new Set(state.disabled)).sort(),
      updated_at: new Date().toISOString(),
    };
    await fs.writeFile(p, JSON.stringify(payload, null, 2), 'utf8');
    this.cache = null;
  }

  async scan(force = false): Promise<SkillInfo[]> {
    const now = Date.now();
    if (!force && this.cache && now - this.cacheAt < this.cacheTtlMs) {
      return this.cache;
    }

    const state = await this.loadState();
    const disabled = new Set(state.disabled.map((s) => s.toLowerCase()));
    const files = walkSkillMds(this.skillsRoot);
    const skills: SkillInfo[] = [];
    const seen = new Set<string>();

    for (const file of files) {
      let content = '';
      try {
        content = readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      const fm = parseFrontmatter(content);
      const rel = path.relative(this.skillsRoot, file);
      const parts = rel.split(path.sep);
      const categoryFromPath = parts.length > 1 ? parts[0] : 'other';
      const dirName = parts.length >= 2 ? parts[parts.length - 2] : parts[0];

      const name = String(fm.name || dirName || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const tags = Array.isArray(fm.tags)
        ? fm.tags.map(String)
        : typeof fm.tags === 'string'
          ? [String(fm.tags)]
          : [];

      skills.push({
        name,
        description: String(fm.description || '').trim(),
        category: String(fm.category || categoryFromPath || 'other').trim(),
        tags,
        version: fm.version ? String(fm.version) : undefined,
        author: fm.author
          ? String(fm.author)
          : fm.metadata?.['skill-author']
            ? String(fm.metadata['skill-author'])
            : undefined,
        location: file,
        enabled: !disabled.has(key),
        entry: fm.entry === undefined ? true : Boolean(fm.entry),
      });
    }

    skills.sort((a, b) => {
      if (a.category !== b.category) return a.category.localeCompare(b.category);
      return a.name.localeCompare(b.name);
    });

    this.cache = skills;
    this.cacheAt = now;
    return skills;
  }

  async list(opts?: {
    category?: string;
    search?: string;
    enabled?: boolean;
  }): Promise<{ skills: SkillInfo[]; total: number; categories: Record<string, number> }> {
    let skills = await this.scan();
    if (opts?.category && opts.category !== 'all') {
      const c = opts.category.toLowerCase();
      skills = skills.filter((s) => s.category.toLowerCase() === c);
    }
    if (opts?.search) {
      const q = opts.search.toLowerCase();
      skills = skills.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q)) ||
          s.category.toLowerCase().includes(q),
      );
    }
    if (opts?.enabled !== undefined) {
      skills = skills.filter((s) => s.enabled === opts.enabled);
    }

    // category counts from full scan (not filtered)
    const all = await this.scan();
    const categories: Record<string, number> = {};
    for (const s of all) {
      categories[s.category] = (categories[s.category] || 0) + 1;
    }

    return { skills, total: skills.length, categories };
  }

  async get(name: string): Promise<SkillInfo | null> {
    const skills = await this.scan();
    const key = name.toLowerCase();
    return skills.find((s) => s.name.toLowerCase() === key) || null;
  }

  async setEnabled(name: string, enabled: boolean): Promise<SkillInfo | null> {
    const skill = await this.get(name);
    if (!skill) return null;
    const state = await this.loadState();
    const key = skill.name;
    const set = new Set(state.disabled);
    if (enabled) {
      set.delete(key);
      // also remove case variants
      for (const d of Array.from(set)) {
        if (d.toLowerCase() === key.toLowerCase()) set.delete(d);
      }
    } else {
      set.add(key);
    }
    await this.saveState({ disabled: Array.from(set) });
    return this.get(name);
  }

  async setMany(names: string[], enabled: boolean): Promise<number> {
    const state = await this.loadState();
    const set = new Set(state.disabled);
    let n = 0;
    for (const name of names) {
      const skill = await this.get(name);
      if (!skill) continue;
      n++;
      if (enabled) {
        for (const d of Array.from(set)) {
          if (d.toLowerCase() === skill.name.toLowerCase()) set.delete(d);
        }
      } else {
        set.add(skill.name);
      }
    }
    await this.saveState({ disabled: Array.from(set) });
    return n;
  }

  /**
   * Build OpenScience permission.skill object for a run.
   *
   * Rules:
   * - Global disabled skills → deny
   * - If agentSkills is non-empty → only those allow, rest deny (agent binding)
   * - If agentSkills empty → all non-disabled allow
   * - Always allow "*" fallback only when no agent binding
   */
  async buildSkillPermission(agentSkills?: string[]): Promise<Record<string, 'allow' | 'deny'>> {
    const all = await this.scan();
    const disabled = new Set(
      all.filter((s) => !s.enabled).map((s) => s.name.toLowerCase()),
    );

    const bound =
      agentSkills && agentSkills.length > 0
        ? new Set(agentSkills.map((s) => s.toLowerCase()).filter(Boolean))
        : null;

    const perm: Record<string, 'allow' | 'deny'> = {};

    if (bound) {
      // deny all by default, allow only bound ∩ not-disabled
      perm['*'] = 'deny';
      for (const name of bound) {
        if (!disabled.has(name)) {
          // find canonical name
          const skill = all.find((s) => s.name.toLowerCase() === name);
          perm[skill?.name || name] = 'allow';
        }
      }
    } else {
      perm['*'] = 'allow';
      for (const s of all) {
        if (!s.enabled) {
          perm[s.name] = 'deny';
        }
      }
    }

    return perm;
  }

  /** Normalize agents.skills JSONB (array | object map) → string[] */
  static normalizeAgentSkills(raw: unknown): string[] {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.map(String).filter((s) => s && s !== '0' && !/^\d+$/.test(s));
    }
    if (typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      // { skillName: true } or { "0": true, web_search: true }
      return Object.entries(obj)
        .filter(([k, v]) => {
          if (/^\d+$/.test(k)) return false;
          if (v === false || v === 0 || v === 'false') return false;
          return true;
        })
        .map(([k]) => k);
    }
    if (typeof raw === 'string') {
      try {
        return SkillsCatalog.normalizeAgentSkills(JSON.parse(raw));
      } catch {
        return raw ? [raw] : [];
      }
    }
    return [];
  }

  invalidate() {
    this.cache = null;
    this.cacheAt = 0;
  }
}

export const skillsCatalog = new SkillsCatalog();
