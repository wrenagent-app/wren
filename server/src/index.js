import { loadConfig } from './config.js';
import { createApp, VERSION } from './app.js';

let cfg;
try {
  cfg = loadConfig();
} catch (e) {
  process.stderr.write(`[wren] configuration error: ${e.message}\n`);
  process.exit(1);
}
const { app, db, log, agentRunner } = createApp(cfg);
const server = app.listen(cfg.port, cfg.host, () => {
  log.info('listening', { version: VERSION, host: cfg.host, port: cfg.port, db: cfg.dbPath, origins: cfg.frontendOrigins, signing: cfg.enableSigning, ai: !!cfg.anthropicApiKey });
  agentRunner.start();
  if (cfg.anthropicKeyProblem) log.warn('ai_key_invalid', { problem: cfg.anthropicKeyProblem });
  if (cfg.enableSigning) log.warn('wallet signing is ENABLED', { maxTxUsd: cfg.maxTxUsd, maxDailyUsd: cfg.maxDailyUsd });
});
server.requestTimeout = 0; // SSE chat streams can run long; per-route timeouts apply upstream
server.headersTimeout = 30_000;

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    log.info('shutting down', { sig });
    agentRunner.stop();
    server.close(() => { db.close(); process.exit(0); });
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
