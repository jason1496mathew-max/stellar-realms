#!/usr/bin/env node
// Rewrites the deployed-contract table in README.md from
// web/src/deployed.contracts.json. Called by scripts/deploy.sh and by the
// "Deploy testnet" workflow. Node is on every GitHub Actions Ubuntu runner.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const jsonPath = resolve(root, process.argv[2] ?? 'web/src/deployed.contracts.json');
const readmePath = resolve(root, 'README.md');

const ids = JSON.parse(readFileSync(jsonPath, 'utf8'));
const explorer = 'https://stellar.expert/explorer/testnet/contract/';
const link = (id) => (id ? `[${id.slice(0, 6)}...${id.slice(-4)}](${explorer}${id})` : 'not deployed');

const rows = [
  ['Registry', ids.registry],
  ['Boss rules', ids.bossRules],
  ['Puzzle rules', ids.puzzleRules],
  ['Native XLM token (pay token)', ids.payToken],
];

const table = [
  `Network: ${ids.network ?? 'testnet'}${ids.deployedAt ? ` · deployed ${ids.deployedAt}` : ''}`,
  '',
  '| Contract | ID |',
  '|---|---|',
  ...rows.map(([name, id]) => `| ${name} | ${link(id)} |`),
  '',
  `Boss quest id: ${ids.bossQuestId ?? 'not registered'} · Puzzle quest id: ${ids.puzzleQuestId ?? 'not registered'} · Admin: ${ids.admin ?? 'not set'}`,
].join('\n');

const START = '<!-- CONTRACT_IDS_START -->';
const END = '<!-- CONTRACT_IDS_END -->';
const readme = readFileSync(readmePath, 'utf8');
const start = readme.indexOf(START);
const end = readme.indexOf(END);

if (start === -1 || end === -1 || end < start) {
  console.error('README.md is missing the CONTRACT_IDS markers.');
  process.exit(1);
}

const next = `${readme.slice(0, start + START.length)}\n${table}\n${readme.slice(end)}`;
writeFileSync(readmePath, next);
console.log('README.md contract table updated.');
