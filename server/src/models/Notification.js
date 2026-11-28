import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true },
  message: { type: String, default: '' },
  type: { type: String, enum: ['contest', 'submission', 'contribution', 'discussion', 'system'], default: 'system' },
  href: { type: String, default: '' },
  readAt: { type: Date, default: null },
}, { timestamps: true });

export default mongoose.model('Notification', notificationSchema);
