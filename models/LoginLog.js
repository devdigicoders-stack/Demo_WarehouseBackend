const mongoose = require('mongoose');

const loginLogSchema = new mongoose.Schema(
  {
    userId: { type: String, default: 'UNKNOWN' },
    userName: { type: String, default: 'Unknown User' },
    role: { type: String, default: '' },
    department: { type: String, default: '' },
    terminal: { type: String, default: '' },
    authMethod: { type: String, enum: ['PIN', 'User PIN', 'Master PIN', 'USB Token'], default: 'PIN' },
    pinLabel: { type: String, default: '' }, // Description/name of PIN used (never actual PIN)
    status: { type: String, enum: ['Success', 'Failed'], required: true },
    reason: { type: String, default: '' },
    ipAddress: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    loginAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('LoginLog', loginLogSchema);
