import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  statement: { type: String, required: true, maxlength: 15000 },
  type: { type: String, enum: ['written', 'mcq'], default: 'written' },
  options: [{ label: String, text: String }],
  correctOption: { type: String, default: '', select: false },
  referenceApproach: { type: String, default: '', maxlength: 12000, select: false },
  topic: { type: String, default: 'General', trim: true },
  tags: [{ type: String, trim: true, lowercase: true }],
  difficulty: { type: String, enum: ['Easy', 'Medium', 'Hard'], default: 'Medium' },
  points: { type: Number, default: 10, min: 0 },
  source: { type: String, default: 'Community' },
  sourceContest: { type: mongoose.Schema.Types.ObjectId, ref: 'Contest', default: null },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  isArchived: { type: Boolean, default: false },
  attachments: [{ url: String, publicId: String, name: String, resourceType: String }],
}, { timestamps: true });

questionSchema.index({ topic: 1, difficulty: 1 });
export default mongoose.model('Question', questionSchema);
