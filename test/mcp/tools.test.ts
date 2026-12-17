import { describe, expect, it } from 'vitest';
import { registry } from '../../src/manifest/registry.js';
import { getToolDefinitions, resolveTool } from '../../src/mcp/server.js';
import { TOOLS } from '../../src/mcp/tools.js';

describe('MCP tools', () => {
  it('exposes ~12 high-level tools + run escape hatch', () => {
    const names = TOOLS.map((t) => t.name);
    expect(names).toContain('bunny_deploy');
    expect(names).toContain('bunny_purge');
    expect(names).toContain('bunny_storage_ls');
    expect(names).toContain('bunny_storage_upload');
    expect(names).toContain('bunny_storage_rm');
    expect(names).toContain('bunny_storage_zone_list');
    expect(names).toContain('bunny_storage_zone_create');
    expect(names).toContain('bunny_storage_zone_delete');
    expect(names).toContain('bunny_cdn_list');
    expect(names).toContain('bunny_cdn_hostname_add');
    expect(names).toContain('bunny_dns_list');
    expect(names).toContain('bunny_dns_record_add');
    expect(names).toContain('bunny_storage_download');
    expect(names).toContain('bunny_whoami');
    expect(names).toContain('bunny_dns_record_delete');
    expect(names).toContain('bunny_manifest');
    expect(names).toContain('bunny_init');
    expect(names).toContain('bunny_run');
  });

  it('all tool names are unique', () => {
    const seen = new Set<string>();
    for (const t of TOOLS) {
      expect(seen.has(t.name), `duplicate: ${t.name}`).toBe(false);
      seen.add(t.name);
    }
  });

  it('every tool name matches ^[a-zA-Z0-9_-]{1,64}$ (no dots)', () => {
    for (const t of getToolDefinitions()) {
      expect(t.name).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
    }
  });

  it('hard-cap: ≤ 24 tools (keep the MCP surface small; bunny_run covers the long tail)', () => {
    expect(TOOLS.length).toBeLessThanOrEqual(24);
  });

  it('every tool has a non-empty description', () => {
    for (const t of TOOLS) {
      expect(t.description, `${t.name} missing description`).toBeTruthy();
      expect(t.description.length).toBeGreaterThan(20);
    }
  });

  it('inlines all schemas without $ref pointers', () => {
    const defs = getToolDefinitions();
    for (const def of defs) {
      expect(JSON.stringify(def.inputSchema), `${def.name} has $ref`).not.toContain('"$ref"');
    }

    const domainConnect = defs.find((d) => d.name === 'bunny_domain_connect');
    expect((domainConnect?.inputSchema.properties as Record<string, { anyOf?: unknown[] }>)?.dnsZone?.anyOf).toBeInstanceOf(Array);

    const dnsRecordAdd = defs.find((d) => d.name === 'bunny_dns_record_add');
    expect((dnsRecordAdd?.inputSchema.properties as Record<string, { anyOf?: unknown[] }>)?.pullZone?.anyOf).toBeInstanceOf(Array);
  });

  it('resolves bunny_* names and legacy bunny.* aliases', () => {
    expect(resolveTool('bunny_manifest')?.name).toBe('bunny_manifest');
    expect(resolveTool('bunny.manifest')?.name).toBe('bunny_manifest');
    expect(resolveTool('bunny.unknown')).toBeUndefined();
    expect(resolveTool('unknown')).toBeUndefined();
  });

  it('manifest tool runs and returns a registry shape', async () => {
    const tool = TOOLS.find((t) => t.name === 'bunny_manifest')!;
    const result = (await tool.run({})) as { binary: string; commands: unknown[] };
    expect(result.binary).toBe('bunny');
    expect(Array.isArray(result.commands)).toBe(true);
  });

  it('input validation rejects malformed args (storage_upload requires target)', async () => {
    const tool = TOOLS.find((t) => t.name === 'bunny_storage_upload')!;
    await expect(tool.run({ local: 'a', remote: 'b' })).rejects.toThrow();
  });

  it('every registry mcp annotation points at a real tool', () => {
    const names = new Set(TOOLS.map((t) => t.name));
    for (const c of registry.commands) {
      if (c.mcp) expect(names.has(c.mcp.tool), `${c.name} → ${c.mcp.tool}`).toBe(true);
    }
  });

  it('bunny_run refuses to spawn `mcp` (avoid recursion)', async () => {
    const tool = TOOLS.find((t) => t.name === 'bunny_run')!;
    await expect(tool.run({ args: ['mcp'] })).rejects.toThrowError(/Refusing/);
  });
});
