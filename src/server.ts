import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';

const mongoUri = process.env.MONGO_URI;
const port = Number(process.env.PORT ?? 4000);

if (!mongoUri) {
  console.error('MONGO_URI environment variable is required.');
  process.exit(1);
}

await mongoose.connect(mongoUri);
console.log('Connected to MongoDB');

const app = createApp();
const server = app.listen(port, () => {
  console.log(`Event booking API listening on http://localhost:${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(() => {
      void mongoose.disconnect().then(() => process.exit(0));
    });
  });
}
