import mongoose from 'mongoose';

const mcqQuizSessionSchema = new mongoose.Schema({
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  startedAt: { type: Date, required: true, default: Date.now },
  expiresAt: { type: Date, required: true },
  completedAt: { type: Date, default: null },
}, { timestamps: true });
mcqQuizSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 86400 });
export default mongoose.model('MCQQuizSession', mcqQuizSessionSchema);
