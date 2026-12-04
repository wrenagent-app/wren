// Minimal structured JSON logger. Never pass secrets; keys matching the redact list are masked anyway.
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };
const REDACT = /(authorization|cookie|token|secret|signature|private|password|api[_-]?key|master|enc_key|confirm)/i;

function scrub(v, depth = 0) {
  if (v === null || typeof v !== 'object' || depth > 4) return v;
  if (v instanceof Error) return { name: v.name, message: v.message };
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => scrub(x, depth + 1));
  const out = {};
  for (const [k, val] of Object.entries(v)) out[k] = REDACT.test(k) ? '[redacted]' : scrub(val, depth + 1);
  return out;
}

export function createLogger(level = 'info') {
  const min = LEVELS[level] ?? 20;
  const emit = (lvl, msg, fields) => {
    if (LEVELS[lvl] < min) return;
    const line = JSON.stringify({ t: new Date().toISOString(), level: lvl, msg, ...scrub(fields || {}) });
    (lvl === 'error' || lvl === 'warn' ? process.stderr : process.stdout).write(line + '\n');
  };
  return {
    debug: (m, f) => emit('debug', m, f),
    info: (m, f) => emit('info', m, f),
    warn: (m, f) => emit('warn', m, f),
    error: (m, f) => emit('error', m, f),
  };
}
