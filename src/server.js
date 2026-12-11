import { createServer } from 'node:http';
import process from 'node:process';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { UserStore } from './store/userStore.js';

try {
  process.loadEnvFile('.env');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const config = loadConfig();
const store = await UserStore.open(config.dataFile);
const app = createApp({ config, store });
const server = createServer(app);

server.listen(config.port, () => {
  const enabled = Object.entries(config.providers)
    .filter(([, credentials]) => credentials)
    .map(([id]) => id);
  console.log(`OAuth backend listening on http://localhost:${config.port} (base URL: ${config.baseUrl})`);
  console.log(`Enabled providers: ${enabled.length ? enabled.join(', ') : 'none - add credentials to .env'}`);
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}, shutting down...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
