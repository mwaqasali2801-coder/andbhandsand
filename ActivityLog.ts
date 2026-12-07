import mongoose, { Schema } from 'mongoose';

const ActivityLogSchema = new Schema(
  {
    userId: { type: String, default: '' },
    userName: { type: String, default: 'System' },
    userRole: { type: String, default: 'system' },
    action: { type: String, required: true },
    entity: { type: String, default: '' },
    entityId: { type: String, default: '' },
    details: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: true }
);

export const ActivityLogModel =
  mongoose.models.ActivityLog || mongoose.model('ActivityLog', ActivityLogSchema);
