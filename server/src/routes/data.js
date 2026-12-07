// Memory, Vault, Agents, API keys.
import { Router } from 'express';
import { bad, notFound, HttpError } from '../lib/errors.js';
import { newId, randomBase62, sha256Hex } from '../lib/crypto.js';
import { rowToMemory } from '../services/memory.js';
import { parseSchedule, nextRunAt, SCHEDULE_HELP } from '../services/agents.js';

const str = (v, name, { max = 10000, required = true, min = 1 } = {}) => {
  if (v === undefined || v === null) { if (required) throw bad(`${name} is required`); return undefined; }
  if (typeof v !== 'string') throw bad(`${name} must be a string`);
  const s = v.trim();
  if (s.length < min && required) throw bad(`${name} must not be empty`);
  if (s.length > max) throw bad(`${name} is too long (max ${max})`);
  return s;
};
const tagsOf = (v) => {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length > 20 || v.some((t) => typeof t !== 'string' || !t.trim() || t.length > 40)) throw bad('tags must be an array of up to 20 short strings');
  return [...new Set(v.map((t) => t.trim().toLowerCase()))];
};
const page = (q) => ({ limit: Math.min(Math.max(Number(q.limit) || 50, 1), 200), offset: Math.max(Number(q.offset) || 0, 0) });
const iso = (ms) => (ms ? new Date(ms).toISOString() : null);
const likeEsc = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

export function dataRoutes({ db, cfg, agentRunner, tiers, runLimiter }) {
  const r = Router();

  // ------------------------- Memory -------------------------
  r.get('/memory', (req, res) => {
    const { limit, offset } = page(req.query);
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const tag = typeof req.query.tag === 'string' ? req.query.tag.trim().toLowerCase() : '';
    let sql = 'SELECT * FROM memories WHERE user_id = ?';
    const args = [req.auth.userId];
    if (q) {
      for (const w of q.split(/\s+/).slice(0, 8)) { sql += " AND (text LIKE ? ESCAPE '\\' OR tags LIKE ? ESCAPE '\\')"; args.push(`%${likeEsc(w)}%`, `%${likeEsc(w.toLowerCase())}%`); }
    }
    if (tag) { sql += " AND EXISTS (SELECT 1 FROM json_each(memories.tags) WHERE value = ?)"; args.push(tag); }
    const total = db.prepare(sql.replace('SELECT *', 'SELECT COUNT(*) AS n')).get(...args).n;
    const rows = db.prepare(sql + ' ORDER BY created_at DESC LIMIT ? OFFSET ?').all(...args, limit, offset);
    res.json({ items: rows.map(rowToMemory), total, limit, offset });
  });

  r.post('/memory', (req, res) => {
    const text = str(req.body?.text, 'text', { max: 4000 });
    const tags = tagsOf(req.body?.tags) || [];
    let source = req.body?.source ?? (req.auth.kind === 'api_key' ? 'mcp' : 'app');
    if (typeof source !== 'string' || !/^[a-z0-9_.-]{1,32}$/i.test(source)) throw bad('source must be a short identifier like "app" or "mcp"');
    const now = Date.now();
    const id = newId('mem_');
    db.prepare('INSERT INTO memories (id, user_id, text, tags, source, created_at, updated_at) VALUES (?,?,?,?,?,?,?)').run(id, req.auth.userId, text, JSON.stringify(tags), source.toLowerCase(), now, now);
    res.status(201).json(rowToMemory(db.prepare('SELECT * FROM memories WHERE id = ?').get(id)));
  });

  const getMem = (req) => {
    const row = db.prepare('SELECT * FROM memories WHERE id = ? AND user_id = ?').get(req.params.id, req.auth.userId);
    if (!row) throw notFound('memory');
    return row;
  };
  r.get('/memory/:id', (req, res) => res.json(rowToMemory(getMem(req))));
  r.patch('/memory/:id', (req, res) => {
    const row = getMem(req);
    const text = str(req.body?.text, 'text', { max: 4000, required: false }) ?? row.text;
    const tags = tagsOf(req.body?.tags) ?? JSON.parse(row.tags);
    db.prepare('UPDATE memories SET text = ?, tags = ?, updated_at = ? WHERE id = ?').run(text, JSON.stringify(tags), Date.now(), row.id);
    res.json(rowToMemory(db.prepare('SELECT * FROM memories WHERE id = ?').get(row.id)));
  });
  r.delete('/memory/:id', (req, res) => {
    getMem(req);
    db.prepare('DELETE FROM memories WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
  });

  // ------------------------- Vault -------------------------
  const docOut = (d, v) => ({ id: d.id, title: d.title, version: d.current_version, createdAt: iso(d.created_at), updatedAt: iso(d.updated_at), ...(v ? { content: v.content } : {}) });
  const verOut = (v, withContent) => ({ version: v.version, title: v.title, source: v.source, note: v.note, createdAt: iso(v.created_at), size: v.size ?? v.content?.length, ...(withContent ? { content: v.content } : {}) });
  const getDoc = (req) => {
    const d = db.prepare('SELECT * FROM vault_docs WHERE id = ? AND user_id = ?').get(req.params.id, req.auth.userId);
    if (!d) throw notFound('document');
    return d;
  };
  const addVersion = (d, title, content, source, note) => {
    const v = d.current_version + 1;
    const now = Date.now();
    db.transaction(() => {
      db.prepare('INSERT INTO vault_versions (doc_id, version, title, content, source, note, created_at) VALUES (?,?,?,?,?,?,?)').run(d.id, v, title, content, source, note ?? null, now);
      db.prepare('UPDATE vault_docs SET title = ?, current_version = ?, updated_at = ? WHERE id = ?').run(title, v, now, d.id);
    })();
    return v;
  };
  const srcOf = (req) => (req.auth.kind === 'api_key' ? 'mcp' : 'app');

  r.get('/vault', (req, res) => {
    const { limit, offset } = page(req.query);
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    let sql = 'SELECT * FROM vault_docs WHERE user_id = ?';
    const args = [req.auth.userId];
    if (q) { sql += " AND title LIKE ? ESCAPE '\\'"; args.push(`%${likeEsc(q)}%`); }
    const rows = db.prepare(sql + ' ORDER BY updated_at DESC LIMIT ? OFFSET ?').all(...args, limit, offset);
    res.json({ items: rows.map((d) => docOut(d)), limit, offset });
  });
  r.post('/vault', (req, res) => {
    const title = str(req.body?.title, 'title', { max: 200 });
    const content = str(req.body?.content ?? '', 'content', { max: 1_000_000, min: 0 }) ?? '';
    const id = newId('doc_');
    const now = Date.now();
    db.transaction(() => {
      db.prepare('INSERT INTO vault_docs (id, user_id, title, current_version, created_at, updated_at) VALUES (?,?,?,?,?,?)').run(id, req.auth.userId, title, 1, now, now);
      db.prepare('INSERT INTO vault_versions (doc_id, version, title, content, source, note, created_at) VALUES (?,?,?,?,?,?,?)').run(id, 1, title, content, srcOf(req), null, now);
    })();
    res.status(201).json(docOut(db.prepare('SELECT * FROM vault_docs WHERE id = ?').get(id), { content }));
  });
  r.get('/vault/:id', (req, res) => {
    const d = getDoc(req);
    const v = db.prepare('SELECT * FROM vault_versions WHERE doc_id = ? AND version = ?').get(d.id, d.current_version);
    res.json(docOut(d, v));
  });
  // Save = new version (never overwrites history).
  r.put('/vault/:id', (req, res) => {
    const d = getDoc(req);
    const cur = db.prepare('SELECT * FROM vault_versions WHERE doc_id = ? AND version = ?').get(d.id, d.current_version);
    const title = str(req.body?.title, 'title', { max: 200, required: false }) ?? d.title;
    const content = req.body?.content === undefined ? cur.content : str(req.body.content, 'content', { max: 1_000_000, min: 0 });
    const note = str(req.body?.note, 'note', { max: 300, required: false });
    if (req.body?.baseVersion !== undefined && Number(req.body.baseVersion) !== d.current_version) {
      throw new HttpError(409, 'version_conflict', `document is at version ${d.current_version}, not ${req.body.baseVersion}`, { currentVersion: d.current_version });
    }
    addVersion(d, title, content, srcOf(req), note);
    const nd = db.prepare('SELECT * FROM vault_docs WHERE id = ?').get(d.id);
    res.json(docOut(nd, { content }));
  });
  r.get('/vault/:id/versions', (req, res) => {
    const d = getDoc(req);
    const rows = db.prepare('SELECT version, title, source, note, created_at, length(content) AS size FROM vault_versions WHERE doc_id = ? ORDER BY version DESC').all(d.id);
    res.json({ id: d.id, currentVersion: d.current_version, versions: rows.map((v) => verOut(v, false)) });
  });
  r.get('/vault/:id/versions/:version', (req, res) => {
    const d = getDoc(req);
    const v = db.prepare('SELECT * FROM vault_versions WHERE doc_id = ? AND version = ?').get(d.id, Number(req.params.version));
    if (!v) throw notFound('version');
    res.json({ id: d.id, ...verOut(v, true) });
  });
  // Restore = copy an old version forward as a new version.
  r.post('/vault/:id/restore', (req, res) => {
    const d = getDoc(req);
    const version = Number(req.body?.version);
    const v = db.prepare('SELECT * FROM vault_versions WHERE doc_id = ? AND version = ?').get(d.id, version);
    if (!v) throw notFound('version');
    addVersion(d, v.title, v.content, srcOf(req), `restored from v${version}`);
    const nd = db.prepare('SELECT * FROM vault_docs WHERE id = ?').get(d.id);
    res.json(docOut(nd, { content: v.content }));
  });
  r.delete('/vault/:id', (req, res) => {
    const d = getDoc(req);
    db.prepare('DELETE FROM vault_docs WHERE id = ?').run(d.id);
    res.json({ ok: true });
  });

  // ------------------------- Agents -------------------------
  // Agents are persistent records (goal, notes, schedule). When the AI is configured, an active agent with a
  // schedule the runner understands (services/agents.js) is run on that interval, and POST /agents/:id/run runs
  // it once now. Runs only get read-only market tools; signing endpoints also refuse API keys and agent runs.
  const STATUSES = ['active', 'paused', 'archived'];
  const agentOut = (a, notes, minMs = 0) => ({ id: a.id, name: a.name, goal: a.goal, status: a.status, schedule: a.schedule, scheduleIntervalMs: parseSchedule(a.schedule), lastRunAt: iso(a.last_run_at), lastRunStatus: a.last_run_status ?? null, nextRunAt: agentRunner?.enabled() ? iso(nextRunAt(a, minMs)) : null, canMoveFunds: false, createdAt: iso(a.created_at), updatedAt: iso(a.updated_at), ...(notes ? { notes } : {}) });
  const noteOut = (n) => ({ id: n.id, kind: n.kind, text: n.text, createdAt: iso(n.created_at) });
  const getAgent = (req) => {
    const a = db.prepare('SELECT * FROM agents WHERE id = ? AND user_id = ?').get(req.params.id, req.auth.userId);
    if (!a) throw notFound('agent');
    return a;
  };
  const statusOf = (v) => { if (v === undefined) return undefined; if (!STATUSES.includes(v)) throw bad(`status must be one of ${STATUSES.join(', ')}`); return v; };

  const scheduleOf = (v) => { if (v == null) return null; if (!parseSchedule(v)) throw bad(`schedule must be one of: ${SCHEDULE_HELP}`); return v.trim(); };
  // $WREN tier limits (plain limits while tiers are off)
  const limitsOf = async (userId) => (tiers ? tiers.limits(userId) : { maxAgents: null, minIntervalH: 1 });
  const minMsOf = (lim) => (lim.minIntervalH || 1) * 3600_000;
  const tierSchedule = (schedule, lim) => {
    if (schedule && parseSchedule(schedule) < minMsOf(lim)) {
      throw new HttpError(403, 'tier_schedule', `Your ${lim.name || 'current'} tier runs agents at most every ${lim.minIntervalH} hours. Pick a longer schedule, or hold more $WREN for hourly runs.`);
    }
  };

  r.get('/agents', async (req, res) => {
    const rows = db.prepare('SELECT * FROM agents WHERE user_id = ? ORDER BY updated_at DESC').all(req.auth.userId);
    const lim = await limitsOf(req.auth.userId);
    res.json({ items: rows.map((a) => agentOut(a, null, minMsOf(lim))), maxAgents: lim.maxAgents ?? null, minIntervalH: lim.minIntervalH || 1 });
  });
  r.post('/agents', async (req, res) => {
    const name = str(req.body?.name, 'name', { max: 100 });
    const goal = str(req.body?.goal ?? '', 'goal', { max: 4000, min: 0 }) ?? '';
    const status = statusOf(req.body?.status) || 'active';
    const schedule = scheduleOf(str(req.body?.schedule, 'schedule', { max: 100, required: false }) || null);
    const lim = await limitsOf(req.auth.userId);
    if (lim.maxAgents != null) {
      const count = db.prepare("SELECT COUNT(*) AS n FROM agents WHERE user_id = ? AND status != 'archived'").get(req.auth.userId).n;
      if (count >= lim.maxAgents) throw new HttpError(403, 'agent_limit', `Your ${lim.name} tier holds up to ${lim.maxAgents} agents. Archive or delete one, or hold more $WREN for a higher limit.`);
    }
    tierSchedule(schedule, lim);
    const id = newId('agt_');
    const now = Date.now();
    db.prepare('INSERT INTO agents (id, user_id, name, goal, status, schedule, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)').run(id, req.auth.userId, name, goal, status, schedule, now, now);
    res.status(201).json(agentOut(db.prepare('SELECT * FROM agents WHERE id = ?').get(id), [], minMsOf(lim)));
  });
  r.get('/agents/:id', (req, res) => {
    const a = getAgent(req);
    const notes = db.prepare('SELECT * FROM agent_notes WHERE agent_id = ? ORDER BY created_at DESC LIMIT 200').all(a.id).map(noteOut);
    res.json(agentOut(a, notes));
  });
  r.patch('/agents/:id', async (req, res) => {
    const a = getAgent(req);
    const name = str(req.body?.name, 'name', { max: 100, required: false }) ?? a.name;
    const goal = req.body?.goal === undefined ? a.goal : str(req.body.goal, 'goal', { max: 4000, min: 0 });
    const status = statusOf(req.body?.status) ?? a.status;
    const schedule = req.body?.schedule === undefined ? a.schedule : (req.body.schedule === null || req.body.schedule === '' ? null : scheduleOf(str(req.body.schedule, 'schedule', { max: 100 })));
    const lim = await limitsOf(req.auth.userId);
    if (schedule !== a.schedule) tierSchedule(schedule, lim);
    db.prepare('UPDATE agents SET name = ?, goal = ?, status = ?, schedule = ?, updated_at = ? WHERE id = ?').run(name, goal, status, schedule, Date.now(), a.id);
    res.json(agentOut(db.prepare('SELECT * FROM agents WHERE id = ?').get(a.id), null, minMsOf(lim)));
  });
  r.delete('/agents/:id', (req, res) => {
    const a = getAgent(req);
    db.prepare('DELETE FROM agents WHERE id = ?').run(a.id);
    res.json({ ok: true });
  });
  r.post('/agents/:id/run', ...(runLimiter ? [runLimiter] : []), async (req, res) => {
    const a = getAgent(req);
    if (!agentRunner?.enabled()) throw new HttpError(503, 'ai_unavailable', 'The AI is not configured on this server (ANTHROPIC_API_KEY is not set), so agents cannot run.');
    const out = await agentRunner.runAgent(a);
    if (out.status === 'busy') throw new HttpError(409, 'busy', out.text);
    if (out.status === 'skipped') throw new HttpError(429, 'daily_limit', out.text);
    res.json({ status: out.status, text: out.text, agent: agentOut(db.prepare('SELECT * FROM agents WHERE id = ?').get(a.id)) });
  });
  r.get('/agents/:id/notes', (req, res) => {
    const a = getAgent(req);
    res.json({ items: db.prepare('SELECT * FROM agent_notes WHERE agent_id = ? ORDER BY created_at DESC LIMIT 500').all(a.id).map(noteOut) });
  });
  r.post('/agents/:id/notes', (req, res) => {
    const a = getAgent(req);
    const text = str(req.body?.text, 'text', { max: 4000 });
    const kind = req.body?.kind ?? 'note';
    if (!['note', 'learning', 'run'].includes(kind)) throw bad('kind must be note, learning or run');
    const id = newId('note_');
    const now = Date.now();
    db.prepare('INSERT INTO agent_notes (id, agent_id, kind, text, created_at) VALUES (?,?,?,?,?)').run(id, a.id, kind, text, now);
    db.prepare('UPDATE agents SET updated_at = ? WHERE id = ?').run(now, a.id);
    res.status(201).json(noteOut({ id, kind, text, created_at: now }));
  });

  // ------------------------- API keys -------------------------
  const today = () => new Date().toISOString().slice(0, 10);
  const keyUsed = (id) => db.prepare('SELECT count FROM api_key_usage WHERE key_id = ? AND day = ?').get(id, today())?.count || 0;
  const keyRecent = (id) => db.prepare('SELECT day, count FROM api_key_usage WHERE key_id = ? ORDER BY day DESC LIMIT 30').all(id);
  const keyOut = (k) => ({ id: k.id, name: k.name, prefix: k.prefix, last4: k.last4, display: `${k.prefix}…${k.last4}`, createdAt: iso(k.created_at), lastUsedAt: iso(k.last_used_at), revokedAt: iso(k.revoked_at),
    dailyLimit: k.daily_limit || null, usedToday: keyUsed(k.id) });
  // null or absent = no daily limit (the per-minute rate limit still applies)
  const dailyLimitIn = (v) => {
    if (v === undefined || v === null || v === '') return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > cfg.keyDailyLimitMax) throw bad(`dailyLimit must be a whole number from 1 to ${cfg.keyDailyLimitMax}, or null for no limit`);
    return n;
  };
  const sessionOnly = (req) => { if (req.auth.kind !== 'session') throw new HttpError(403, 'session_required', 'API keys are managed from a wallet sign-in session'); };
  r.get('/keys', (req, res) => {
    if (req.auth.kind !== 'session') throw new HttpError(403, 'session_required', 'API keys are managed from a wallet sign-in session');
    const rows = db.prepare('SELECT * FROM api_keys WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC').all(req.auth.userId);
    res.json({ items: rows.map(keyOut), max: cfg.maxApiKeys, dailyLimitMax: cfg.keyDailyLimitMax, ratePerMin: cfg.rateLimit.generalPerMin });
  });
  r.post('/keys', (req, res) => {
    if (req.auth.kind !== 'session') throw new HttpError(403, 'session_required', 'API keys are managed from a wallet sign-in session');
    const name = str(req.body?.name, 'name', { max: 60, required: false }) || null;
    const dailyLimit = dailyLimitIn(req.body?.dailyLimit);
    const key = 'wren_sk_' + randomBase62(32);
    const id = newId('key_');
    const now = Date.now();
    const created = db.transaction(() => {
      const n = db.prepare('SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ? AND revoked_at IS NULL').get(req.auth.userId).n;
      if (n >= cfg.maxApiKeys) return false;
      db.prepare('INSERT INTO api_keys (id, user_id, name, key_hash, prefix, last4, created_at, daily_limit) VALUES (?,?,?,?,?,?,?,?)')
        .run(id, req.auth.userId, name, sha256Hex(key), key.slice(0, 12), key.slice(-4), now, dailyLimit);
      return true;
    }).immediate();
    if (!created) throw new HttpError(409, 'key_limit', `maximum of ${cfg.maxApiKeys} active API keys reached; revoke one first`);
    res.status(201).set('cache-control', 'no-store').json({ ...keyOut(db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id)), key, warning: 'Store this key now; it will not be shown again.' });
  });
  const ownKey = (req) => {
    const k = db.prepare('SELECT * FROM api_keys WHERE id = ? AND user_id = ? AND revoked_at IS NULL').get(req.params.id, req.auth.userId);
    if (!k) throw notFound('api key');
    return k;
  };
  r.patch('/keys/:id', (req, res) => {
    sessionOnly(req);
    const k = ownKey(req);
    const b = req.body || {};
    const name = 'name' in b ? str(b.name, 'name', { max: 60, required: false }) || null : k.name;
    const dailyLimit = 'dailyLimit' in b ? dailyLimitIn(b.dailyLimit) : k.daily_limit;
    db.prepare('UPDATE api_keys SET name = ?, daily_limit = ? WHERE id = ?').run(name, dailyLimit, k.id);
    res.json(keyOut(db.prepare('SELECT * FROM api_keys WHERE id = ?').get(k.id)));
  });
  r.get('/keys/:id/usage', (req, res) => {
    sessionOnly(req);
    const k = ownKey(req);
    res.json({ key: keyOut(k), recent: keyRecent(k.id) });
  });
  // what this account used: AI messages (terminal and agent runs) and requests per API key, by UTC day
  r.get('/usage', async (req, res) => {
    const t = tiers ? await tiers.forUser(req.auth.userId) : null;
    const perDay = t ? t.tier.aiPerDay : cfg.chatPerDay;
    const day = today();
    const aiUsed = db.prepare('SELECT count FROM chat_usage WHERE user_id = ? AND day = ?').get(req.auth.userId, day)?.count || 0;
    const aiRecent = db.prepare('SELECT day, count FROM chat_usage WHERE user_id = ? ORDER BY day DESC LIMIT 30').all(req.auth.userId);
    // a session sees every active key; an API key only sees itself
    const rows = req.auth.kind === 'session'
      ? db.prepare('SELECT * FROM api_keys WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC').all(req.auth.userId)
      : db.prepare('SELECT * FROM api_keys WHERE id = ?').all(req.auth.keyId);
    res.json({
      day,
      tier: t ? { enabled: t.enabled, id: t.tier.id, name: t.tier.name } : null,
      ai: { used: aiUsed, perDay: perDay || null, remaining: perDay ? Math.max(0, perDay - aiUsed) : null, recent: aiRecent },
      keys: rows.map((k) => ({ ...keyOut(k), recent: keyRecent(k.id) })),
      ratePerMin: cfg.rateLimit.generalPerMin,
    });
  });
  r.delete('/keys/:id', (req, res) => {
    if (req.auth.kind !== 'session') throw new HttpError(403, 'session_required', 'API keys are managed from a wallet sign-in session');
    const info = db.prepare('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL').run(Date.now(), req.params.id, req.auth.userId);
    if (!info.changes) throw notFound('api key');
    res.json({ ok: true });
  });

  return r;
}
