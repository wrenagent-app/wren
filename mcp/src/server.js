// The MCP server: market tools (no key) and account tools (memory, vault, agents; need an API key).
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { VERSION, loadConfig } from './config.js';
import { CHAIN_IDS, getToken, newestTokens, checkToken } from './market.js';
import { accountClient } from './api.js';

const chain = z.enum(CHAIN_IDS).describe('Chain: ely = Elysium, base = Base, rh = Robinhood Chain, sol = Solana, hyp = HyperEVM, bnb = BNB Chain, eth = Ethereum, arb = Arbitrum, poly = Polygon, avax = Avalanche, op = Optimism');
const address = z.string().min(1).describe('Token contract address (0x…) or Solana mint');
const READ = { readOnlyHint: true, openWorldHint: true };
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

const ok = (data) => ({ content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
const fail = (e) => ({ isError: true, content: [{ type: 'text', text: e?.message || String(e) }] });
const wrap = (fn) => async (args) => { try { return ok(await fn(args)); } catch (e) { return fail(e); } };

export function createServer({ env = process.env } = {}) {
  const cfg = loadConfig(env);
  const acct = accountClient(cfg);
  const server = new McpServer({ name: 'wren', version: VERSION }, {
    instructions: 'Wren gives live onchain market data for Elysium, Base, Robinhood Chain, Solana, HyperEVM, BNB Chain, Ethereum, Arbitrum, Polygon, Avalanche and Optimism, a honeypot screen, and the user\'s Wren memory, vault and agents. Run check_token before suggesting anyone buy a token. None of these tools can sign, send, swap or move funds. Nothing returned is financial advice.',
  });
  const tool = (name, title, description, inputSchema, annotations, fn) => server.registerTool(name, { title, description, inputSchema, annotations }, wrap(fn));

  // ---- market (no key) ----
  tool('get_token', 'Token market data', 'Live price, market cap, liquidity, volume and top pools for one token, from GeckoTerminal, DexScreener and (on Elysium) Montra.', { chain, address }, READ, getToken);
  tool('newest_tokens', 'Newest tokens', 'The newest pools or launches on a chain (GeckoTerminal new pools; Montra launches on Elysium).', { chain, limit: z.number().int().min(1).max(50).optional().describe('How many, 1-50 (default 20)') }, READ, newestTokens);
  tool('check_token', 'Honeypot check', 'Screen a token for honeypot and contract risks before buying: GoPlus and a honeypot.is sell simulation on Base, BNB Chain and Ethereum; GoPlus on Robinhood Chain, Arbitrum, Polygon, Avalanche, Optimism and Solana. Returns a verdict: risky (honeypot-level problems, in reasons), caution (powers the deployer still holds, in cautions), no_flags or unknown.', { chain, address }, READ, checkToken);

  // ---- account (API key) ----
  tool('whoami', 'Wren account', 'Show which Wren account this MCP is signed in as.', {}, { readOnlyHint: true }, () => acct.me());
  tool('memory_add', 'Save a memory', 'Save a fact to the user\'s Wren memory. It shows up on the Memory page and in the Wren AI terminal.', {
    text: z.string().min(1).max(4000).describe('The fact to remember, in one or two sentences'),
    tags: z.array(z.string().max(40)).max(12).optional().describe('Optional lowercase tags'),
  }, WRITE, acct.memoryAdd);
  tool('memory_search', 'Search memory', 'Search the user\'s saved memories by words or tag. With no query it lists the newest.', {
    query: z.string().max(200).optional(), tag: z.string().max(40).optional(), limit: z.number().int().min(1).max(100).optional(),
  }, { readOnlyHint: true }, acct.memorySearch);
  tool('memory_delete', 'Delete a memory', 'Delete one memory by id.', { id: z.string().min(1) }, { readOnlyHint: false, destructiveHint: true }, acct.memoryDelete);
  tool('vault_list', 'List vault documents', 'List documents in the user\'s Wren vault, newest first. Optional title search.', {
    query: z.string().max(200).optional(), limit: z.number().int().min(1).max(100).optional(),
  }, { readOnlyHint: true }, acct.vaultList);
  tool('vault_get', 'Read a vault document', 'Read the current version of a vault document.', { id: z.string().min(1) }, { readOnlyHint: true }, acct.vaultGet);
  tool('vault_save', 'Save to the vault', 'Create a vault document, or with id save a new version of an existing one. Every version is kept.', {
    id: z.string().optional().describe('Existing document id; leave out to create a new document'),
    title: z.string().min(1).max(200).optional(), content: z.string().max(1_000_000).optional(),
    note: z.string().max(300).optional().describe('Short note for this version'),
  }, WRITE, ({ id, title, content, note }) => {
    if (id) return acct.vaultUpdate({ id, title, content, note });
    if (!title) throw new Error('title is required to create a document');
    return acct.vaultCreate({ title, content: content ?? '' });
  });
  tool('vault_versions', 'Vault version history', 'List every saved version of a vault document.', { id: z.string().min(1) }, { readOnlyHint: true }, acct.vaultVersions);
  tool('agent_list', 'List agents', 'List the user\'s Wren agents with their goal, status and schedule.', {}, { readOnlyHint: true }, () => acct.agentList());
  tool('agent_create', 'Create an agent', 'Create a Wren agent record with a goal. Agents are records and notes; they cannot move funds.', {
    name: z.string().min(1).max(100), goal: z.string().max(4000).optional(), schedule: z.string().max(100).optional().describe('How often the server runs the agent: hourly, every 6h, every 12h, daily, every 2 days or weekly. Runs need the AI on the server and count toward the daily AI allowance.'),
  }, WRITE, acct.agentCreate);
  tool('agent_note', 'Add an agent note', 'Add a note, learning or run log to an agent.', {
    id: z.string().min(1), text: z.string().min(1).max(4000), kind: z.enum(['note', 'learning', 'run']).optional(),
  }, WRITE, acct.agentNote);
  tool('agent_notes', 'Read agent notes', 'Read an agent\'s notes, newest first.', { id: z.string().min(1) }, { readOnlyHint: true }, acct.agentNotes);
  return server;
}
