const mongoose = require('mongoose')

const masterOptionSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: ['vehicle_type', 'category', 'main_unit', 'base_unit', 'sub_unit', 'movement_type'],
      index: true,
    },
    value: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
)

module.exports = mongoose.model('MasterOption', masterOptionSchema)
