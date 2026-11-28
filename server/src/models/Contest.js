import mongoose from 'mongoose';

const contestSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, default: '', maxlength: 5000 },
  kind: { type: String, enum: ['contest', 'exam', 'event'], default: 'contest', index: true },
  startAt: { type: Date, required: true, index: true },
  durationMinutes: { type: Number, required: true, min: 1, max: 1440 },
  status: { type: String, enum: ['scheduled', 'live', 'ended'], default: 'scheduled', index: true },
  resultsStatus: { type: String, enum: ['not_started', 'in_review', 'published'], default: 'not_started', index: true },
  questions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Question' }],
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  rules: [{ type: String }],
  isRated: { type: Boolean, default: true },
  maxMarks: { type: Number, default: 0 },
  resultsPublishedAt: { type: Date, default: null },
}, { timestamps: true });

contestSchema.virtual('endsAt').get(function getEndsAt() {
  return new Date(new Date(this.startAt).getTime() + this.durationMinutes * 60_000);
});
contestSchema.set('toJSON', { virtuals: true });
contestSchema.set('toObject', { virtuals: true });
export default mongoose.model('Contest', contestSchema);
