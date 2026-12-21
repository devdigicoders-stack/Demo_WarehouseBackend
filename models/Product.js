const mongoose = require('mongoose')

const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  sku: { type: String, required: true, unique: true, trim: true, uppercase: true },
  category: { type: String, required: true },
  brand: { type: String, default: 'Standard Commercial' },
  baseUnit: { type: String, required: true },
  outerPackaging: { type: String, default: 'Packs' },
  packSize: { type: Number, default: 1, min: 1 },
  maxUnit: { type: String, default: 'Carton' }, // Maximum Unit (e.g. Carton, Box, Bag)
  minUnit: { type: String, default: 'Packet' }, // Minimum Unit (e.g. Packet, Piece, Kg)
  conversionRatio: { type: Number, default: 1, min: 1 }, // Units per Max Unit
  subUnitSize: { type: Number, default: 0 }, // e.g. 500 (grams/ml per Packet)
  subUnit: { type: String, default: 'g' }, // e.g. g, ml, Kg, Ltr, Piece
  currentStock: { type: Number, default: 0 },
  reorderLevel: { type: Number, default: 50 },
  storageZone: { type: String, default: '' },
  shadeId: { type: String, default: '' },
  row: { type: String, default: 'R01' },
  col: { type: String, default: 'C01' },
  binLocation: { type: String, default: '' },
  batchNo: { type: String, default: '' },
  expiryDate: { type: String, default: '' },
  mfgDate: { type: String, default: '' },
  labStatus: { type: String, default: 'Pending QC' },
  labCertNo: { type: String, default: '' },
  reservedQty: { type: Number, default: 0 },
  barcode: { type: String, default: '' },
  hsnCode: { type: String, default: '' },
  description: { type: String, default: '' },
  status: { type: String, default: 'Active' },
}, { timestamps: true })

productSchema.pre('save', function (next) {
  if (this.maxUnit) this.outerPackaging = this.maxUnit
  else if (this.outerPackaging) this.maxUnit = this.outerPackaging

  if (this.minUnit) this.baseUnit = this.minUnit
  else if (this.baseUnit) this.minUnit = this.baseUnit

  if (this.conversionRatio) this.packSize = this.conversionRatio
  else if (this.packSize) this.conversionRatio = this.packSize

  if (typeof next === 'function') next()
})

module.exports = mongoose.model('Product', productSchema)
