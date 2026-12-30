// The smallest possible memory server, so recall-check works before you connect your own.
import { appendFileSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const FILE = process.env.NOTES_FILE || 'notes.jsonl';
const all = () => { try { return readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };
const words = s => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
const string = { type: 'string' };
const tools = [
  { name: 'save_note', description: 'Save a note', inputSchema: { type: 'object', properties: { topic: string, text: string }, required: ['topic', 'text'] } },
  { name: 'search_notes', description: 'Search notes by keywords. The newest note for a topic wins.', inputSchema: { type: 'object', properties: { query: string }, required: ['query'] } },
];

function call(name, a) {
  if (name === 'save_note') { appendFileSync(FILE, `${JSON.stringify({ topic: a.topic, text: a.text })}\n`); return 'saved'; }
  if (name !== 'search_notes') throw new Error(`no tool ${name}`);
  const want = words(a.query);
  const latest = [...new Map(all().map(n => [n.topic, n])).values()];
  const scored = latest.map(n => [[...words(n.text)].filter(w => want.has(w)).length, n]).filter(([s]) => s).sort((x, y) => y[0] - x[0]);
  return scored.slice(0, 1).map(([, n]) => n.text).join('\n') || 'nothing found';
}

createInterface({ input: process.stdin }).on('line', line => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.id === undefined) return;
  let result;
  if (m.method === 'initialize') result = { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'notes', version: '0.1.0' } };
  else if (m.method === 'tools/list') result = { tools };
  else if (m.method === 'tools/call') {
    try { result = { content: [{ type: 'text', text: call(m.params.name, m.params.arguments) }] }; }
    catch (e) { result = { content: [{ type: 'text', text: e.message }], isError: true }; }
  } else result = {};
  process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', id: m.id, result })}\n`);
});
