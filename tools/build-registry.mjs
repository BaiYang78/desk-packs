#!/usr/bin/env node
/**
 * 扫描包目录，生成 registry.json（客户端唯一要读的清单）。
 *
 * 规则很简单：themes/ iconpacks/ wallpapers/ 下面一个子目录 = 一个包。
 * 每个包必须有 pack.json；pack.json 的 file 指向本体（一个文件）。
 * 本体的字节数与 sha256 在这里算好写进清单，客户端下载后自己校验。
 *
 * 用法：
 *   node tools/build-registry.mjs
 *   PACK_BASE=https://cdn.jsdelivr.net/gh/你/仓库@main node tools/build-registry.mjs
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 优先级：PACK_BASE 环境变量 > packs.config.json 的 base > 占位符 */
function resolveBase() {
  const fromEnv = process.env.PACK_BASE?.trim();
  if (fromEnv) return fromEnv;
  const cfgPath = path.join(ROOT, 'packs.config.json');
  if (existsSync(cfgPath)) {
    try {
      const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
      if (typeof cfg.base === 'string' && cfg.base.trim()) return cfg.base.trim();
    } catch {
      /* 配置坏了就退回占位符 */
    }
  }
  return 'https://cdn.jsdelivr.net/gh/OWNER/REPO@main';
}

const BASE = resolveBase().replace(/\/+$/, '');

const KINDS = [
  ['theme', 'themes'],
  ['iconpack', 'iconpacks'],
  ['wallpaper', 'wallpapers'],
];

const REQUIRED = ['id', 'kind', 'name', 'en', 'author', 'version', 'desc', 'file'];

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

async function readPack(dir, kind) {
  const metaPath = path.join(dir, 'pack.json');
  const meta = JSON.parse(await readFile(metaPath, 'utf8'));

  for (const key of REQUIRED) {
    if (!meta[key]) throw new Error(`${metaPath} 缺少字段 ${key}`);
  }
  if (meta.kind !== kind) throw new Error(`${metaPath} 的 kind 应为 ${kind}，实际 ${meta.kind}`);

  const bodyPath = path.join(dir, meta.file);
  if (!existsSync(bodyPath)) throw new Error(`${metaPath} 指向的本体不存在：${meta.file}`);

  const body = await readFile(bodyPath);
  const rel = path.relative(ROOT, bodyPath).split(path.sep).join('/');
  const relDir = path.relative(ROOT, dir).split(path.sep).join('/');

  const entry = {
    id: meta.id,
    kind: meta.kind,
    name: meta.name,
    en: meta.en,
    author: meta.author,
    version: meta.version,
    desc: meta.desc,
    tags: meta.tags ?? [],
    palette: meta.palette ?? ['#22262E', '#2E3440', '#8FD4C4'],
    file: rel,
    bytes: body.byteLength,
    sha256: sha256(body),
    url: `${BASE}/${rel}`,
  };

  // 缩略图可选：没有就让客户端用 palette 现画（列表页因此永远不缺图）
  for (const name of ['thumb.webp', 'thumb.png', 'thumb.svg']) {
    if (existsSync(path.join(dir, name))) {
      entry.thumb = `${BASE}/${relDir}/${name}`;
      break;
    }
  }

  if (meta.minApp) entry.minApp = meta.minApp;
  return entry;
}

const packs = [];
const seen = new Set();

for (const [kind, folder] of KINDS) {
  const abs = path.join(ROOT, folder);
  if (!existsSync(abs)) continue;
  const dirs = (await readdir(abs, { withFileTypes: true })).filter((d) => d.isDirectory());
  for (const d of dirs) {
    const entry = await readPack(path.join(abs, d.name), kind);
    if (seen.has(entry.id)) throw new Error(`包 id 重复：${entry.id}`);
    seen.add(entry.id);
    packs.push(entry);
  }
}

packs.sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));

const registry = {
  schema: 1,
  updated: new Date().toISOString(),
  base: BASE,
  count: packs.length,
  packs,
};

await writeFile(path.join(ROOT, 'registry.json'), JSON.stringify(registry, null, 2) + '\n', 'utf8');

const total = packs.reduce((sum, p) => sum + p.bytes, 0);
console.log(`registry.json 已生成：${packs.length} 个包，本体合计 ${(total / 1024).toFixed(1)} KB`);
for (const p of packs) {
  console.log(`  ${p.kind.padEnd(9)} ${p.id.padEnd(16)} ${String(p.bytes).padStart(8)} B  ${p.sha256.slice(0, 12)}…`);
}
