import { serve } from '@hono/node-server';
import { Store } from './db.ts';
import { createApp } from './app.ts';

const DB_PATH = process.env.EAR_TRAINING_DB ?? 'data/ear-training.db';
const PORT = Number(process.env.PORT ?? 3001);

const store = new Store(DB_PATH);
const app = createApp(store);

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`ear-training server listening on http://localhost:${info.port}`);
  console.log(`db: ${DB_PATH}`);
});
