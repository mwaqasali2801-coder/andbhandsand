import { Repo } from '../config/repo.ts';

export async function logAdminActivity(params: {
  user?: { _id?: string; name?: string; role?: string } | null;
  action: string;
  entity?: string;
  entityId?: string;
  details?: string;
  ip?: string;
}): Promise<void> {
  try {
    await Repo.activityLogs.create({
      userId: params.user?._id || '',
      userName: params.user?.name || 'System',
      userRole: params.user?.role || 'system',
      action: params.action,
      entity: params.entity || '',
      entityId: params.entityId || '',
      details: params.details || '',
      ip: params.ip || '',
    });
  } catch (err) {
    console.warn('[ActivityLog] Failed to record:', (err as Error).message);
  }
}

export async function logStockChange(params: {
  productId: string;
  productTitle: string;
  variantLabel?: string;
  previousStock: number;
  change: number;
  newStock: number;
  reason: string;
  orderId?: string;
  by?: string;
}): Promise<void> {
  try {
    await Repo.stockLogs.create({
      productId: params.productId,
      productTitle: params.productTitle,
      variantLabel: params.variantLabel || '',
      previousStock: params.previousStock,
      change: params.change,
      newStock: params.newStock,
      reason: params.reason,
      orderId: params.orderId || '',
      by: params.by || 'System',
    });
  } catch (err) {
    console.warn('[StockLog] Failed to record:', (err as Error).message);
  }
}
