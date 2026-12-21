const express = require('express')
const Dispatch = require('../models/Dispatch')
const Product = require('../models/Product')
const Rack = require('../models/Rack')

const router = express.Router()

// GET all dispatches
router.get('/', async (req, res) => {
  try {
    const dispatches = await Dispatch.find().sort({ createdAt: -1 })
    res.json(dispatches)
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET single dispatch
router.get('/:id', async (req, res) => {
  try {
    const dispatch = await Dispatch.findById(req.params.id)
    if (!dispatch) return res.status(404).json({ message: 'Dispatch not found' })
    res.json(dispatch)
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// Helper to deduct stock when dispatch is finalized
async function processDispatchStockDeduction(items) {
  if (!Array.isArray(items)) return
  for (const item of items) {
    const qtyToDeduct =
      Number(item.baseQty) ||
      (Number(item.pickedQty) && Number(item.packSize) ? Number(item.pickedQty) * Number(item.packSize) : 0) ||
      Number(item.pickedQty) ||
      Number(item.requestedQty) ||
      0

    if (qtyToDeduct > 0) {
      let prod = null
      if (item.productId) {
        prod = await Product.findById(item.productId)
      }
      if (!prod && item.sku) {
        prod = await Product.findOne({ sku: item.sku })
      }
      if (!prod && item.productName) {
        prod = await Product.findOne({ name: item.productName })
      }

      if (prod) {
        let finalDeduct = Number(item.baseQty)
        if (!finalDeduct || finalDeduct <= 0) {
          const packRatio = Number(item.packSize) > 1 ? Number(item.packSize) : (prod.packSize || 1)
          finalDeduct = (Number(item.pickedQty) || Number(item.requestedQty) || 1) * packRatio
        }
        prod.currentStock = Math.max(0, (prod.currentStock || 0) - finalDeduct)
        await prod.save()
      }

      // If locationCode provided, also deduct from cell (handle -Lower/-Upper suffixes)
      const rawLoc = item.locationCode || item.location
      if (rawLoc) {
        const cleanLoc = String(rawLoc).replace(/-(Lower|Upper)$/i, '')
        const rack = await Rack.findOne({ 'cells.code': { $in: [rawLoc, cleanLoc] } })
        if (rack) {
          const cell = rack.cells.find((c) => c.code === rawLoc || c.code === cleanLoc)
          if (cell) {
            cell.currentStock = Math.max(0, (cell.currentStock || 0) - qtyToDeduct)
            if (cell.currentStock === 0) {
              cell.status = 'Empty'
              cell.productId = null
              cell.productName = ''
              cell.batchNo = ''
            }
            rack.markModified('cells')
            await rack.save()
          }
        }
      }
    }
  }
}

// POST create dispatch order / picklist
router.post('/', async (req, res) => {
  try {
    const dispatch = new Dispatch(req.body)
    await dispatch.save()

    // Deduct stock if marked as Dispatched or immediate deduction requested
    if (dispatch.status === 'Dispatched' || req.body.deductStock) {
      await processDispatchStockDeduction(dispatch.items)
    }

    res.status(201).json(dispatch)
  } catch (err) {
    res.status(400).json({ message: err.message })
  }
})

// PATCH update status (e.g. 'Dispatched' or 'Gate Out / Cleared')
router.patch('/:id/status', async (req, res) => {
  try {
    const { status, remarks } = req.body
    const existing = await Dispatch.findById(req.params.id)
    if (!existing) return res.status(404).json({ message: 'Dispatch not found' })

    const prevStatus = existing.status
    existing.status = status
    if (remarks) existing.remarks = remarks
    await existing.save()

    // When status changes to Dispatched or Delivered (if not already deducted), deduct inventory
    const isFinalStatus = status === 'Dispatched' || status === 'Delivered' || status === 'Gate Out / Cleared'
    const wasAlreadyDeducted = prevStatus === 'Dispatched' || prevStatus === 'Delivered' || prevStatus === 'Gate Out / Cleared'
    if (isFinalStatus && !wasAlreadyDeducted) {
      await processDispatchStockDeduction(existing.items)
    }

    res.json(existing)
  } catch (err) {
    res.status(400).json({ message: err.message })
  }
})

// POST verify item QR scan
router.post('/:id/verify-item', async (req, res) => {
  try {
    const { sku, batchNo, locationCode } = req.body
    const dispatch = await Dispatch.findById(req.params.id)
    if (!dispatch) return res.status(404).json({ message: 'Dispatch not found' })

    const item = dispatch.items.find(
      (i) => (i.sku === sku || !sku) && (i.batchNo === batchNo || !batchNo)
    )
    if (item) {
      item.verified = true
      item.pickedQty = item.requestedQty
      if (locationCode) item.locationCode = locationCode
      await dispatch.save()
      return res.json({ message: 'Item verified successfully', dispatch })
    }

    res.status(404).json({ message: 'Item matching scan not found in this dispatch order' })
  } catch (err) {
    res.status(400).json({ message: err.message })
  }
})

// PUT update dispatch
router.put('/:id', async (req, res) => {
  try {
    const updated = await Dispatch.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })
    if (!updated) return res.status(404).json({ message: 'Dispatch not found' })
    res.json(updated)
  } catch (err) {
    res.status(400).json({ message: err.message })
  }
})

// DELETE dispatch
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Dispatch.findByIdAndDelete(req.params.id)
    if (!deleted) return res.status(404).json({ message: 'Dispatch not found' })
    res.json({ message: 'Dispatch deleted successfully', id: req.params.id })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

module.exports = router
