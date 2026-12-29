const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const accessPinSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true }, // Description / Person Name e.g. "Ram", "Shyam"
    pinHash: { type: String, required: true },
    expiresAt: { type: Date, default: null }, // null = never expires
    permissions: { type: [String], default: ['ALL'] }, // ['ALL'] or array of module IDs e.g. ['dashboard', 'grn']
    isActive: { type: Boolean, default: true },
    createdBy: { type: String, default: 'Master Admin' },
    lastUsedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

accessPinSchema.pre('save', async function () {
  if (!this.isModified('pinHash')) return;
  if (!this.pinHash.startsWith('$2')) {
    this.pinHash = await bcrypt.hash(this.pinHash, 10);
  }
});

accessPinSchema.methods.comparePin = async function (candidatePin) {
  return bcrypt.compare(String(candidatePin), this.pinHash);
};

module.exports = mongoose.model('AccessPin', accessPinSchema);
