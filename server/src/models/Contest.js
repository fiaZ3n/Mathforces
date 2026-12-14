import mongoose from 'mongoose';

const contestSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, default: '', maxlength: 5000 },
  kind: { type: String, enum: ['contest', 'exam', 'event'], default: 'contest', index: true },
  startAt: { type: Date, required: true, index: true },
  durationMinutes: { type: Number, required: true, min: 1, max: 1440 },
  status: { type: String, enum: ['scheduled', 'live', 'ended', 'cancelled'], default: 'scheduled', index: true },
  resultsStatus: { type: String, enum: ['not_started', 'in_review', 'published'], default: 'not_started', index: true },
  questions: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Question' }],
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  rules: [{ type: String }],
  isRated: { type: Boolean, default: true },
  maxMarks: { type: Number, default: 0 },
  resultsPublishedAt: { type: Date, default: null },
  officialSolutionText: { type: String, default: '', maxlength: 25000 },
  officialSolutionAttachments: [{
    url: String, publicId: String, name: String, format: String, resourceType: String,
    bytes: Number, storage: { type: String, enum: ['local', 'cloudinary'] }, storageKey: String, mimeType: String,
  }],
  solutionPublishedAt: { type: Date, default: null },
  solutionPublishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  cancelledAt: { type: Date, default: null },
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  cancellationReason: { type: String, default: '', maxlength: 500 },
}, { timestamps: true });

contestSchema.virtual('endsAt').get(function getEndsAt() {
  return new Date(new Date(this.startAt).getTime() + this.durationMinutes * 60_000);
});
contestSchema.set('toJSON', { virtuals: true });
contestSchema.set('toObject', { virtuals: true });
export default mongoose.model('Contest', contestSchema);
