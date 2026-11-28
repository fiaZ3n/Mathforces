import mongoose from 'mongoose';

const contributionSchema = new mongoose.Schema({
  contributor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['question', 'mcq', 'pdf', 'resource'], required: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, default: '', maxlength: 5000 },
  topic: { type: String, default: 'General' },
  difficulty: { type: String, enum: ['Easy', 'Medium', 'Hard'], default: 'Medium' },
  questionStatement: { type: String, default: '', maxlength: 15000 },
  options: [{ label: String, text: String }],
  correctOption: { type: String, default: '' },
  files: [{ url: String, publicId: String, name: String, resourceType: String, storage: String, storageKey: String, bytes: Number }],
  status: { type: String, enum: ['pending', 'published', 'rejected'], default: 'pending', index: true },
  reviewNote: { type: String, default: '' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  autoPublishAt: { type: Date, required: true, index: true },
  publishedAt: { type: Date, default: null },
  pointsAwarded: { type: Number, default: 0 },
  questionRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', default: null },
}, { timestamps: true });

export default mongoose.model('Contribution', contributionSchema);
