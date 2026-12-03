import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true, minlength: 3, maxlength: 24 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, select: false },
  googleId: { type: String, sparse: true, unique: true },
  // Existing accounts remain verified by default; manual signups explicitly set false.
  emailVerified: { type: Boolean, default: true, index: true },
  emailVerificationTokenHash: { type: String, default: undefined, select: false },
  emailVerificationExpiresAt: { type: Date, default: null, select: false },
  pendingEmail: { type: String, default: '', lowercase: true, trim: true, select: false },
  pendingEmailTokenHash: { type: String, default: undefined, select: false },
  pendingEmailExpiresAt: { type: Date, default: null, select: false },
  institution: { type: String, default: '', trim: true, maxlength: 120 },
  phone: { type: String, default: '', trim: true, maxlength: 30 },
  gender: { type: String, default: 'Prefer not to say', enum: ['Female', 'Male', 'Non-binary', 'Prefer not to say', 'Other'] },
  department: { type: String, default: '', trim: true, maxlength: 100 },
  role: { type: String, enum: ['user', 'problem_setter', 'moderator', 'admin'], default: 'user', index: true },
  permissions: { type: [String], default: [] },
  accountStatus: { type: String, enum: ['active', 'suspended', 'deleted'], default: 'active', index: true },
  suspendedAt: { type: Date, default: null },
  suspensionReason: { type: String, default: '', maxlength: 500 },
  deletedAt: { type: Date, default: null },
  tokenVersion: { type: Number, default: 0 },
  passwordResetTokenHash: { type: String, default: undefined, select: false },
  passwordResetExpiresAt: { type: Date, default: null, select: false },
  avatarUrl: { type: String, default: '' },
  avatarPublicId: { type: String, default: '' },
  profileVisibility: { type: String, enum: ['public', 'private'], default: 'public' },
  bio: { type: String, default: '', maxlength: 300 },
  profileCompleted: { type: Boolean, default: false },
  termsAcceptedAt: { type: Date, default: null },
  points: { type: Number, default: 0, min: 0, index: true },
  solvedProblems: { type: Number, default: 0, min: 0 },
  contestsParticipated: { type: Number, default: 0, min: 0 },
  contributionPoints: { type: Number, default: 0, min: 0 },
  bookmarks: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Question' }],
  questionProgress: [{ question: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true }, status: { type: String, enum: ['done', 'solve_later'], required: true }, updatedAt: { type: Date, default: Date.now } }],
  lastActiveAt: { type: Date, default: Date.now },
  activityLog: [{ date: { type: String }, activeSeconds: { type: Number, default: 0, min: 0 } }],
}, { timestamps: true });

userSchema.pre('save', async function hashPassword() {
  if (this.isModified('password') && this.password) this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return this.password ? bcrypt.compare(candidate, this.password) : false;
};

userSchema.methods.toPublicJSON = function toPublicJSON() {
  const obj = this.toObject ? this.toObject() : { ...this };
  delete obj.password;
  delete obj.googleId;
  delete obj.phone;
  delete obj.email;
  delete obj.avatarPublicId;
  delete obj.bookmarks;
  delete obj.questionProgress;
  return obj;
};

export default mongoose.model('User', userSchema);
