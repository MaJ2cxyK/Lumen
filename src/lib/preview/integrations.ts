import type { ExtensionItem, Provider } from '../types';
import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';

export const INTEGRATION_COMMANDS = [
  'providers_list',
  'provider_upsert',
  'provider_delete',
  'provider_test',
  'provider_models',
  'extensions_list',
  'extension_upsert',
  'extension_toggle',
  'extensions_health',
  'extension_delete',
] as const satisfies readonly PreviewCommand[];

export function handleIntegrations<T>(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): T {
  const { db, now, uid, save, emit: emitLocal } = ctx;

  switch (cmd) {
    case 'providers_list':
      return [...db.providers] as T;
    case 'provider_upsert': {
      const name = String(args.name ?? '').trim();
      if (!name) throw new Error('供应商名称不能为空');
      const baseUrl = String(args.baseUrl ?? '').trim().replace(/\/+$/, '');
      if (!/^https?:\/\//.test(baseUrl)) {
        throw new Error('Base URL 必须以 http:// 或 https:// 开头');
      }
      const protocol = args.protocol === 'openai' ? 'openai' : 'anthropic';
      const key = args.apiKey ? String(args.apiKey).trim() : '';
      const existing = db.providers.find((p) => p.id === args.id);
      if (existing) {
        existing.name = name;
        existing.protocol = protocol;
        existing.baseUrl = baseUrl;
        existing.model = args.model ? String(args.model) : null;
        if (Array.isArray(args.models)) existing.models = args.models.map(String);
        existing.enabled = args.enabled !== false;
        existing.keyHint = key ? `••••${key.slice(-4)}` : existing.keyHint ?? null;
        existing.updatedAt = now;
        save();
        return existing.id as T;
      }
      const provider: Provider = {
        id: uid('prov'),
        name,
        protocol,
        baseUrl,
        model: args.model ? String(args.model) : null,
        models: Array.isArray(args.models) ? args.models.map(String) : [],
        keyHint: key ? `••••${key.slice(-4)}` : null,
        enabled: args.enabled !== false,
        createdAt: now,
        updatedAt: now,
      };
      db.providers.push(provider);
      save();
      return provider.id as T;
    }
    case 'provider_delete': {
      db.providers = db.providers.filter((p) => p.id !== args.id);
      db.agents.forEach((agent) => {
        if (agent.providerId === args.id) agent.providerId = null;
      });
      save();
      return undefined as T;
    }
    case 'provider_test': {
      const provider = db.providers.find((p) => p.id === args.id);
      if (!provider) throw new Error('供应商不存在');
      if (!provider.model) throw new Error('请先填写模型名称再测试连接');
      return {
        ok: true,
        status: 200,
        latencyMs: 120,
        message: '浏览器预览模式：模拟连接成功（不会发起真实请求）',
      } as T;
    }
    case 'provider_models': {
      const baseUrl = String(args.baseUrl ?? '').trim();
      if (!/^https?:\/\//.test(baseUrl)) {
        throw new Error('Base URL 必须以 http:// 或 https:// 开头');
      }
      return (args.protocol === 'openai'
        ? ['gpt-4.1', 'gpt-4.1-mini', 'o4-mini']
        : ['claude-sonnet-4-5', 'claude-opus-4-1', 'claude-haiku-4-5']) as T;
    }
    case 'extensions_list':
      return [...db.extensions] as T;
    case 'extension_upsert': {
      const kind = String(args.kind ?? '').trim();
      if (!['mcp', 'hook', 'skill', 'plugin'].includes(kind)) {
        throw new Error('未知的扩展类型');
      }
      const name = String(args.name ?? '').trim();
      if (!name) throw new Error('扩展名称不能为空');
      const config = { ...(args.config ?? {}) } as Record<string, unknown>;
      if (kind === 'mcp') {
        const transport = String(config.transport ?? 'stdio');
        if (transport === 'stdio' && !String(config.command ?? '').trim()) {
          throw new Error('stdio 类型的 MCP 需要填写启动命令');
        }
        if (transport !== 'stdio' && !/^https?:\/\//.test(String(config.url ?? ''))) {
          throw new Error('远程 MCP 需要填写 http/https 地址');
        }
      }
      if (kind === 'hook' && !String(config.command ?? '').trim()) {
        throw new Error('Hook 需要填写执行命令');
      }
      if (kind === 'skill' && !String(config.content ?? '').trim()) {
        throw new Error('Skill 内容不能为空');
      }
      if (kind === 'plugin' && !String(config.path ?? '').trim()) {
        throw new Error('请填写插件目录或 .zip 路径');
      }
      const existing = db.extensions.find((e) => e.id === args.id);
      if (existing) {
        existing.kind = kind as ExtensionItem['kind'];
        existing.name = name;
        existing.description = args.description ? String(args.description) : null;
        existing.config = config;
        existing.enabled = args.enabled !== false;
        existing.updatedAt = now;
        save();
        return existing.id as T;
      }
      const extension: ExtensionItem = {
        id: uid('ext'),
        kind: kind as ExtensionItem['kind'],
        name,
        description: args.description ? String(args.description) : null,
        config,
        enabled: args.enabled !== false,
        createdAt: now,
        updatedAt: now,
      };
      db.extensions.push(extension);
      save();
      return extension.id as T;
    }
    case 'extension_toggle': {
      const extension = db.extensions.find((e) => e.id === args.id);
      if (extension) {
        extension.enabled = Boolean(args.enabled);
        extension.updatedAt = now;
        save();
      }
      return undefined as T;
    }
    case 'extensions_health':
      return db.extensions.map((item) => ({
        id: item.id,
        name: item.name,
        kind: item.kind,
        enabled: item.enabled,
        status: 'ok',
        message: '预览模式：配置结构有效',
      })) as T;
    case 'extension_delete':
      db.extensions = db.extensions.filter((e) => e.id !== args.id);
      save();
      return undefined as T;
    default:
      throw new Error(`unhandled integrations command: ${cmd}`);
  }
}