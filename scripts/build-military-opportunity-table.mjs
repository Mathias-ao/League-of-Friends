#!/usr/bin/env node
/**
 * Build-exact civilization availability table for Living History military
 * opportunity sets (spec 08 section 7). Source: the pinned aoe2techtree per-
 * civilization trees for one build, plus the committed build catalogue's
 * land-military roles. Each node keeps the tree's civilization-specific age.
 * Nothing is inferred from names; nodes marked NotAvailable are omitted.
 * An entity is age evidence only when at least MIN_CONSENSUS civilizations
 * have it and every tree places it in the same age: a tree can omit a
 * civilization-specific earlier route (e.g. Serjeants from a Feudal Donjon).
 *
 *   node scripts/build-military-opportunity-table.mjs [--build 188329] [--primary-dir <aoe2techtree clone>]
 */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const execFileAsync = promisify(execFile);
const sha256 = value => createHash('sha256').update(value).digest('hex');
export const PRIMARY_COMMITS = { 188329: 'e56728e76b7d08301fba7b18d5f16bc8554c109a' };
const UNIT_NODES = new Set(['Unit', 'UniqueUnit', 'RegionalUnit']);
const UPGRADE_NODES = new Set(['UnitUpgrade']);
const TECH_NODES = new Set(['Research', 'UniqueTech']);
export const MIN_CONSENSUS = 5;

/** Pure: tree JSON by tree name -> table. `civIds` maps game civilization id -> tree name. */
export function buildOpportunityTable(trees, civIds, catalog, meta) {
  const landMilitary = id => (catalog.units[String(id)]?.roleKeys ?? []).includes('land_military');
  const civs = {}, ages = new Map();
  for (const name of new Set(Object.values(civIds))) {
    const tree = trees[name];
    if (!tree) continue;
    const nodes = [...tree.units_techs.filter(n => UNIT_NODES.has(n.node_type) || UPGRADE_NODES.has(n.node_type) || TECH_NODES.has(n.node_type))
      .map(n => [(TECH_NODES.has(n.node_type) ? 't' : 'u') + n.node_id, n]), ...tree.buildings.map(n => ['b' + n.node_id, n])];
    for (const [key, n] of nodes) {
      if (n.node_status === 'NotAvailable') continue;
      const row = ages.get(key) ?? new Set(); row.add(n.age_id); ages.set(key, row);
      ages.set(key + '#', (ages.get(key + '#') ?? 0) + 1);
    }
  }
  const consensus = key => ages.get(key)?.size === 1 && ages.get(key + '#') >= MIN_CONSENSUS;
  for (const [gameId, name] of Object.entries(civIds).sort((a, b) => Number(a[0]) - Number(b[0]))) {
    const tree = trees[name];
    if (!tree) continue;
    const units = { 1: [], 2: [], 3: [], 4: [] }, evidence = { 2: [], 3: [], 4: [] };
    const age = node => {
      if (![1, 2, 3, 4].includes(node.age_id)) throw new Error(`${name}: unexpected age ${node.age_id}`);
      return node.age_id;
    };
    for (const node of tree.units_techs) {
      if (node.node_status === 'NotAvailable') continue;
      const a = age(node), unit = UNIT_NODES.has(node.node_type) || UPGRADE_NODES.has(node.node_type);
      if (!unit && !TECH_NODES.has(node.node_type)) continue;
      if (UNIT_NODES.has(node.node_type) && landMilitary(node.node_id)) units[a].push(node.node_id);
      const key = (unit ? 'u' : 't') + node.node_id;
      if (a >= 2 && consensus(key)) evidence[a].push(key);
    }
    for (const node of tree.buildings) {
      if (node.node_status === 'NotAvailable') continue;
      const a = age(node);
      if (a >= 2 && consensus('b' + node.node_id)) evidence[a].push('b' + node.node_id);
    }
    const sorted = record => Object.fromEntries(Object.entries(record).map(([k, v]) =>
      [k, [...new Set(v)].sort((x, y) => (typeof x === 'number' ? x - y : x.localeCompare(y, 'en')))]));
    civs[gameId] = { tree: name, units: sorted(units), evidence: sorted(evidence) };
  }
  return { version: 'AOF_MILITARY_OPPORTUNITY_TABLE_V1', ...meta, minimumEvidenceConsensus: MIN_CONSENSUS, civs };
}

async function main() {
  const { values } = parseArgs({ options: { 'primary-dir': { type: 'string' }, build: { type: 'string', default: '188329' } } });
  const build = Number(values.build), commit = PRIMARY_COMMITS[build];
  if (!commit) throw new Error(`No pinned primary source for build ${values.build}`);
  async function read(relative) {
    if (values['primary-dir']) {
      const { stdout } = await execFileAsync('git', ['show', `${commit}:${relative}`],
        { cwd: values['primary-dir'], maxBuffer: 16 * 1024 * 1024 });
      return stdout;
    }
    const response = await fetch(`https://raw.githubusercontent.com/SiegeEngineers/aoe2techtree/${commit}/${relative}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${relative}`);
    return response.text();
  }
  const civSource = await fs.readFile(path.join(ROOT, 'functions/src/domain/civilizationCatalogue.ts'), 'utf8');
  const civIds = Object.fromEntries([...civSource.matchAll(/"id":"([A-Z_]+)","gameId":(\d+)/g)].map(m => [m[2], m[1]]));
  const catalogPath = `replay-tools/entity-catalog/aoe2de-${build}-v2.json`;
  const catalogText = await fs.readFile(path.join(ROOT, catalogPath), 'utf8');
  const trees = {}, treeHashes = {};
  for (const name of Object.values(civIds)) {
    const relative = `data/trees/${name}.json`;
    let text;
    try { text = await read(relative); } catch { continue; }
    trees[name] = JSON.parse(text); treeHashes[relative] = sha256(text);
  }
  const table = buildOpportunityTable(trees, civIds, JSON.parse(catalogText), {
    gameBuild: build, source: { repository: 'SiegeEngineers/aoe2techtree', commit, treeHashes },
    catalogSha256: sha256(catalogText) });
  const out = path.join(ROOT, `functions/src/engines/personalityV1/militaryOpportunity${build}.ts`);
  await fs.writeFile(out, `// GENERATED by scripts/build-military-opportunity-table.mjs from pinned sources; do not edit.\n` +
    `export const MILITARY_OPPORTUNITY_${build}=${JSON.stringify(table)} as const;\n`);
  console.log(`Wrote ${out}: ${Object.keys(table.civs).length} civilizations`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
