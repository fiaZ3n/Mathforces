import mongoose from 'mongoose';

const commentSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  body: { type: String, required: true, maxlength: 5000 },
  createdAt: { type: Date, default: Date.now },
});

const discussionSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  body: { type: String, required: true, maxlength: 12000 },
  topic: { type: String, default: 'General' },
  question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', default: null },
  comments: [commentSchema],
  votes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  isPinned: { type: Boolean, default: false },
}, { timestamps: true });

discussionSchema.index({ createdAt: -1 });
export default mongoose.model('Discussion', discussionSchema);
