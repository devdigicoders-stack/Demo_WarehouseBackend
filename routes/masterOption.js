const express = require('express')
const MasterOption = require('../models/MasterOption')

const router = express.Router()

const DEFAULT_OPTIONS = [
  // Vehicle Types
  { type: 'vehicle_type', value: 'DD Vehicle', label: 'DD Vehicle' },
  { type: 'vehicle_type', value: 'Heavy Commercial Truck', label: 'Heavy Commercial Truck' },
  { type: 'vehicle_type', value: 'Covered Container', label: 'Covered Container' },
  { type: 'vehicle_type', value: 'Light Cargo Vehicle (LCV)', label: 'Light Cargo Vehicle (LCV)' },
  { type: 'vehicle_type', value: 'Mini Truck / Pickup', label: 'Mini Truck / Pickup' },
  { type: 'vehicle_type', value: 'Trailer (Multi-Axle)', label: 'Trailer (Multi-Axle)' },

  // Product Categories
  { type: 'category', value: 'Grains & Pulses', label: 'Grains & Pulses' },
  { type: 'category', value: 'Edible Oils & Liquids', label: 'Edible Oils & Liquids' },
  { type: 'category', value: 'Spices & Condiments', label: 'Spices & Condiments' },
  { type: 'category', value: 'FMCG & Packaged Foods', label: 'FMCG & Packaged Foods' },
  { type: 'category', value: 'Animal Feed & Agro', label: 'Animal Feed & Agro' },
  { type: 'category', value: 'Hygiene & Chemicals', label: 'Hygiene & Chemicals' },
  { type: 'category', value: 'General Goods', label: 'General Goods' },

  // Main Units
  { type: 'main_unit', value: 'Carton', label: 'Carton' },
  { type: 'main_unit', value: 'Bag', label: 'Bag' },
  { type: 'main_unit', value: 'Box', label: 'Box' },
  { type: 'main_unit', value: 'Tin', label: 'Tin' },
  { type: 'main_unit', value: 'Drum', label: 'Drum' },
  { type: 'main_unit', value: 'Crate', label: 'Crate' },
  { type: 'main_unit', value: 'Pallet', label: 'Pallet' },

  // Base Units
  { type: 'base_unit', value: 'Packet', label: 'Packet' },
  { type: 'base_unit', value: 'Piece', label: 'Piece' },
  { type: 'base_unit', value: 'Kg', label: 'Kg' },
  { type: 'base_unit', value: 'Ltr', label: 'Ltr' },
  { type: 'base_unit', value: 'Bottle', label: 'Bottle' },

  // Sub-Units
  { type: 'sub_unit', value: 'g', label: 'Gram (g)' },
  { type: 'sub_unit', value: 'ml', label: 'Milliliter (ml)' },
  { type: 'sub_unit', value: 'Kg', label: 'Kilogram (Kg)' },
  { type: 'sub_unit', value: 'Ltr', label: 'Liter (Ltr)' },
  { type: 'sub_unit', value: 'Piece', label: 'Piece' },

  // Movement Categories
  { type: 'movement_type', value: 'Internal', label: 'Within Shade' },
  { type: 'movement_type', value: 'Outward', label: 'Outside Shade' },
  { type: 'movement_type', value: 'Swap', label: 'Swap Bins' },
]

// GET /api/master-options (auto-seeds defaults if empty)
router.get('/', async (req, res) => {
  try {
    const count = await MasterOption.countDocuments()
    if (count === 0) {
      await MasterOption.insertMany(DEFAULT_OPTIONS)
    }
    const filter = req.query.type ? { type: req.query.type } : {}
    const items = await MasterOption.find(filter).sort({ type: 1, createdAt: 1 })
    res.json(items)
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch master options', error: err.message })
  }
})

// POST /api/master-options
router.post('/', async (req, res) => {
  try {
    const { type, value, label } = req.body
    if (!type || !label) {
      return res.status(400).json({ message: 'Type and Label are required' })
    }
    const created = await MasterOption.create({
      type,
      value: (value || label).trim(),
      label: label.trim(),
    })
    res.status(201).json(created)
  } catch (err) {
    res.status(400).json({ message: 'Failed to create option', error: err.message })
  }
})

// PUT /api/master-options/:id
router.put('/:id', async (req, res) => {
  try {
    const { value, label, active } = req.body
    const updated = await MasterOption.findByIdAndUpdate(
      req.params.id,
      {
        ...(label !== undefined ? { label: label.trim() } : {}),
        ...(value !== undefined ? { value: value.trim() } : {}),
        ...(active !== undefined ? { active } : {}),
      },
      { new: true }
    )
    if (!updated) return res.status(404).json({ message: 'Option not found' })
    res.json(updated)
  } catch (err) {
    res.status(400).json({ message: 'Failed to update option', error: err.message })
  }
})

// DELETE /api/master-options/:id
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await MasterOption.findByIdAndDelete(req.params.id)
    if (!deleted) return res.status(404).json({ message: 'Option not found' })
    res.json({ message: 'Option deleted' })
  } catch (err) {
    res.status(500).json({ message: 'Failed to delete option', error: err.message })
  }
})

module.exports = router
