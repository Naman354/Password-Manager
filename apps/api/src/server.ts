import { createApp } from './app.js';
import { loadApiConfig } from './config.js';
import { logInfo } from './logger.js';

const config = loadApiConfig();
const app = createApp(config);

app.listen(config.port, () => {
  logInfo('api_started', {
    port: config.port,
    nodeEnv: config.nodeEnv,
  });
});
