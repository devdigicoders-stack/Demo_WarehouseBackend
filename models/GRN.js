const mongoose = require('mongoose')

const grnItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
  productName: { type: String, required: true },
  sku: { type: String, default: '' },
  packageQty: { type: Number, default: 0, min: 0 },
  looseQty: { type: Number, default: 0 },
  packagingUnit: { type: String, default: 'Bags' },
  maxUnit: { type: String, default: 'Carton' },
  minUnit: { type: String, default: 'Packet' },
  packSize: { type: Number, default: 1 },
  breakdownSummary: { type: String, default: '' },
  totalBaseQty: { type: Number, default: 0 },
  baseUnit: { type: String, default: 'Kg' },
  batchNo: { type: String, default: '' },
  mfgDate: { type: String, required: [true, 'Manufacturing Date is mandatory'] },
  expiryDate: { type: String, required: [true, 'Expiry Date is mandatory'] },
  remarks: { type: String, default: '' },
  labTestRequired: { type: Boolean, default: true },
  labTestRequirement: { type: String, enum: ['needed', 'not_needed', ''], default: '' },
  location: { type: String, default: '' },
  putAwayStatus: { type: String, enum: ['Pending', 'Completed'], default: 'Pending' },
  putAwayAt: { type: Date, default: null },
}, { _id: false })

const grnSchema = new mongoose.Schema({
  grnNo: { type: String, unique: true },
  dateTime: { type: Date, default: Date.now },
  poNo: { type: String, required: true, trim: true, uppercase: true },
  supplier: { type: String, required: true, trim: true },
  vehicleNo: { type: String, required: true, trim: true, uppercase: true },
  gateEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'GateEntry', default: null },
  shadeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shade', default: null },
  shade: { type: String, default: 'General Storage' },
  itemsCount: { type: Number, default: 1 },
  totalQty: { type: String, default: '' },
  status: {
    type: String,
    enum: ['Completed', 'In Process', 'Pending', 'Rejected'],
    default: 'Completed',
  },
  receivedBy: { type: String, default: 'Warehouse Manager' },
  remarks: { type: String, default: '' },
  materials: [grnItemSchema],
}, { timestamps: true })

// Auto-generate grnNo before saving
grnSchema.pre('save', async function () {
  if (this.grnNo) return
  const year = new Date().getFullYear()
  const count = await mongoose.model('GRN').countDocuments()
  this.grnNo = `GRN-${year}-${String(count + 1).padStart(4, '0')}`
})

module.exports = mongoose.model('GRN', grnSchema)
