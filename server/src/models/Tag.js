import mongoose from 'mongoose';
const tagSchema = new mongoose.Schema({ name: { type: String, required: true, trim: true, unique: true, maxlength: 40 }, slug: { type: String, required: true, unique: true, lowercase: true, trim: true }, description: { type: String, default: '', maxlength: 240 }, isActive: { type: Boolean, default: true } }, { timestamps: true });
export default mongoose.model('Tag', tagSchema);
