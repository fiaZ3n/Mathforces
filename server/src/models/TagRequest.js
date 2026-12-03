import mongoose from 'mongoose';
const schema = new mongoose.Schema({ name: { type: String, required: true, trim: true, maxlength: 40 }, normalized: { type: String, required: true, lowercase: true, trim: true, index: true }, description: { type: String, default: '', maxlength: 240 }, requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true }, reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, reviewedAt: { type: Date, default: null }, reviewNote: { type: String, default: '' } }, { timestamps: true });
schema.index({ normalized: 1, requestedBy: 1 }, { unique: true });
export default mongoose.model('TagRequest', schema);
