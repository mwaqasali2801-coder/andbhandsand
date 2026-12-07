import mongoose from 'mongoose';

let mongoConnected = false;

export async function connectDatabase(): Promise<{ mode: 'mongodb' | 'local' }> {
  const uri = (process.env.MONGO_URI || '').trim();
  if (!uri) {
    mongoConnected = false;
    console.log('[DB] MONGO_URI not set — running with persistent local document engine (.data/memon-db.json)');
    return { mode: 'local' };
  }

  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    mongoConnected = true;
    console.log('[DB] Connected to MongoDB successfully');
    return { mode: 'mongodb' };
  } catch (err: any) {
    mongoConnected = false;
    console.warn(`[DB] MongoDB connection failed (${err?.message}). Falling back to local store.`);
    return { mode: 'local' };
  }
}

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}
