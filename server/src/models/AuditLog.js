import mongoose from 'mongoose';
const schema = new mongoose.Schema({ actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, actorUsername: { type: String, default: '' }, action: { type: String, required: true, index: true }, targetType: { type: String, default: '' }, targetId: { type: String, default: '' }, summary: { type: String, required: true, maxlength: 500 }, metadata: { type: mongoose.Schema.Types.Mixed, default: {} }, ip: { type: String, default: '' } }, { timestamps: true });
schema.index({ createdAt: -1 });
export default mongoose.model('AuditLog', schema);
