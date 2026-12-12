import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema({
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
  text: { type: String, default: '', maxlength: 20000 },
  selectedOption: { type: String, default: '' },
  marksAwarded: { type: Number, default: 0, min: 0 },
  feedback: { type: String, default: '', maxlength: 3000 },
}, { _id: false });

const fileSchema = new mongoose.Schema({
  url: String,
  publicId: String,
  name: String,
  format: String,
  resourceType: String,
  bytes: Number,
  storage: { type: String, enum: ['local', 'cloudinary'] },
  storageKey: String,
  mimeType: String,
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', default: null },
}, { _id: false });

const submissionSchema = new mongoose.Schema({
  contest: { type: mongoose.Schema.Types.ObjectId, ref: 'Contest', required: true, index: true },
  participant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  answers: [answerSchema],
  attachments: [fileSchema],
  status: { type: String, enum: ['submitted', 'graded'], default: 'submitted' },
  totalMarks: { type: Number, default: 0, min: 0 },
  maxMarks: { type: Number, default: 0, min: 0 },
  overallFeedback: { type: String, default: '', maxlength: 5000 },
  gradedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  gradedAt: { type: Date, default: null },
  leaderboardPoints: { type: Number, default: 0, min: 0 },
  rank: { type: Number, default: null },
  submittedAt: { type: Date, default: Date.now },
}, { timestamps: true });

submissionSchema.index({ contest: 1, participant: 1 }, { unique: true });
export default mongoose.model('Submission', submissionSchema);
