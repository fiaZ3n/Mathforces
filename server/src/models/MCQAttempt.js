import mongoose from 'mongoose';

const mcqAttemptSchema = new mongoose.Schema({
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  selectedOption: { type: String, default: '' },
  isCorrect: { type: Boolean, required: true },
  elapsedSeconds: { type: Number, min: 0, default: 0 },
  submittedAt: { type: Date, default: Date.now },
}, { timestamps: true });
mcqAttemptSchema.index({ question: 1, user: 1, submittedAt: -1 });
export default mongoose.model('MCQAttempt', mcqAttemptSchema);
