import mongoose from 'mongoose';

const questionApproachSchema = new mongoose.Schema({
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true, index: true },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  body: { type: String, required: true, trim: true, maxlength: 12000 },
}, { timestamps: true });
questionApproachSchema.index({ question: 1, createdAt: -1 });
export default mongoose.model('QuestionApproach', questionApproachSchema);
