import { Repo } from '../config/repo.ts';

export async function generateNextOrderId(): Promise<string> {
  const updated = await Repo.settings.findOneAndUpdate(
    { key: 'store' },
    { $inc: { orderCounter: 1 } },
    { new: true, upsert: true }
  );
  const num = Number(updated?.orderCounter || 10026);
  return `MP-${num}`;
}
