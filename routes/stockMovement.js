const express = require('express')
const StockMovement = require('../models/StockMovement')
const Rack = require('../models/Rack')
const Product = require('../models/Product')

const router = express.Router()

// Helper to find and update a cell by location code (supports -Ground/-Middle/-Upper suffixes)
async function findCellByLocation(locationCode) {
  if (!locationCode) return { rack: null, cell: null }

  const sMatch = locationCode.match(/SH[-_]?0?(\d+)/i)
  const rkMatch = locationCode.match(/RK[-_]?0?(\d+)/i)
  const rMatch = locationCode.match(/(?:^|[^K])R0?(\d+)/i)
  const cMatch = locationCode.match(/C0?(\d+)/i)

  const shadeNum = sMatch ? parseInt(sMatch[1]) : 1
  const rkNum = rkMatch ? parseInt(rkMatch[1]) : 1
  let rNum = rMatch ? parseInt(rMatch[1]) : 1
  if (/ground/i.test(locationCode)) rNum = 1
  else if (/middle/i.test(locationCode)) rNum = 2
  else if (/upper/i.test(locationCode)) rNum = 3
  const cNum = cMatch ? parseInt(cMatch[1]) : 1

  const shadeRegex = new RegExp(`SH[-_]?0?${shadeNum}$|^SH0?${shadeNum}`, 'i')
  const rackRegex = new RegExp(`RK[-_]?0?${rkNum}$|^RK0?${rkNum}`, 'i')

  let rack = await Rack.findOne({
    $or: [
      { 'cells.code': locationCode },
      { 'cells.code': new RegExp(locationCode.replace(/[-_]/g, '[-_]?'), 'i') },
      { shadeCode: shadeRegex, rackNumber: rackRegex },
      { shadeCode: shadeRegex },
    ],
  })

  let cell = null

  if (rack && rack.cells) {
    cell =
      rack.cells.find((c) => c.code === locationCode) ||
      rack.cells.find((c) => c.row === rNum && c.col === cNum)
  }

  if (!cell && !rack) {
    rack = await Rack.findOne({ shadeCode: shadeRegex })
    if (rack && rack.cells) {
      cell = rack.cells.find((c) => c.row === rNum && c.col === cNum)
    }
  }

  return { rack, cell }
}

// GET /api/stock-movement — fetch all recorded stock movements
router.get('/', async (req, res) => {
  try {
    const movements = await StockMovement.find().sort({ createdAt: -1 })
    res.json(movements)
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to fetch stock movements' })
  }
})

// POST /api/stock-movement — record a stock movement & update real rack bins
router.post('/', async (req, res) => {
  try {
    const {
      type = 'Internal',
      productId,
      productName,
      sku,
      batchNo,
      fromLocation,
      toLocation,
      quantity,
      unit = 'Kg',
      packagingSummary = '',
      reason = 'Intra-warehouse stock transfer',
      user = 'Warehouse Manager',
      operator,
    } = req.body

    if (!productName || !batchNo || !toLocation || !quantity) {
      return res.status(400).json({ message: 'Product, Batch, To Location, and Quantity are required' })
    }

    const moveQty = Number(quantity) || 1

    // 1. If Internal or Outward, deduct/clear stock from source bin
    if ((type === 'Internal' || type === 'Outward') && fromLocation) {
      const { rack: fromRack, cell: fromCell } = await findCellByLocation(fromLocation)
      if (fromRack && fromCell) {
        const remainingStock = Math.max(0, (Number(fromCell.currentStock) || 0) - moveQty)
        if (remainingStock <= 0) {
          fromCell.status = 'Empty'
          fromCell.productName = ''
          fromCell.batchNo = ''
          fromCell.currentStock = 0
        } else {
          fromCell.currentStock = remainingStock
        }
        fromRack.markModified('cells')
        await fromRack.save()
      }
    }

    // 2. If Internal, Inward, or Outward (Outside Shade), allocate/add stock to destination bin
    if ((type === 'Internal' || type === 'Inward' || type === 'Outward') && toLocation) {
      const { rack: toRack, cell: toCell } = await findCellByLocation(toLocation)
      if (toRack && toCell) {
        toCell.status = 'Occupied'
        toCell.code = `${toRack.shadeCode}-${toRack.rackNumber}-R${toCell.row}-C${toCell.col}`
        toCell.productName = productName
        toCell.batchNo = batchNo
        toCell.currentStock = moveQty
        toRack.markModified('cells')
        await toRack.save()
      }
    }

    // 3. Sync Product catalog binLocation
    if (productName && toLocation && (type === 'Internal' || type === 'Inward' || type === 'Outward')) {
      await Product.updateMany(
        { $or: [{ name: productName }, { batchNo: batchNo || '' }] },
        { $set: { binLocation: toLocation } }
      ).catch(() => {})
    }

    // 4. Sync GRN material location so old location is updated
    try {
      const GRN = require('../models/GRN')
      await GRN.updateMany(
        { 'materials.batchNo': batchNo },
        { $set: { 'materials.$[elem].location': toLocation } },
        { arrayFilters: [{ 'elem.batchNo': batchNo }] }
      )
    } catch (e) {
      console.warn('GRN sync note:', e)
    }

    // 5. Sync Batch registry location
    if (batchNo && toLocation) {
      try {
        const Batch = require('../models/Batch')
        await Batch.updateMany({ batchNo }, { $set: { location: toLocation } })
      } catch (e) {}
    }

    // 6. Create and save movement record in MongoDB
    const movement = new StockMovement({
      type,
      productId: productId || null,
      productName,
      sku: sku || '',
      batchNo,
      fromLocation: fromLocation || 'Dock / Staging',
      toLocation,
      quantity: moveQty,
      unit,
      packagingSummary: packagingSummary || `${moveQty} ${unit}`,
      reason,
      user: user || 'Warehouse Manager',
      operator: operator || user || 'Storekeeper',
      status: 'Completed',
    })

    await movement.save()
    res.status(201).json({ message: 'Stock movement executed successfully', movement })
  } catch (err) {
    res.status(400).json({ message: err.message || 'Failed to record stock movement' })
  }
})

// POST /api/stock-movement/swap — swap contents of two occupied bins
router.post('/swap', async (req, res) => {
  try {
    const { binA, binB, reason = 'Bin-to-Bin Swap', user = 'Warehouse Manager' } = req.body
    if (!binA || !binB) {
      return res.status(400).json({ message: 'Both Bin A and Bin B are required for swap' })
    }
    if (binA === binB) {
      return res.status(400).json({ message: 'Source and Target bins must be different' })
    }

    const foundA = await findCellByLocation(binA)
    const foundB = await findCellByLocation(binB)
    if (!foundA.rack || !foundA.cell || !foundB.rack || !foundB.cell) {
      return res.status(404).json({ message: 'One or both bins could not be found' })
    }

    const cellA = foundA.cell
    const cellB = foundB.cell

    const snapshotA = {
      status: cellA.status || 'Occupied',
      productName: cellA.productName || '',
      batchNo: cellA.batchNo || '',
      currentStock: Number(cellA.currentStock) || 0,
    }
    const snapshotB = {
      status: cellB.status || 'Occupied',
      productName: cellB.productName || '',
      batchNo: cellB.batchNo || '',
      currentStock: Number(cellB.currentStock) || 0,
    }

    cellA.status = snapshotB.productName ? 'Occupied' : 'Empty'
    cellA.productName = snapshotB.productName
    cellA.batchNo = snapshotB.batchNo
    cellA.currentStock = snapshotB.currentStock

    cellB.status = snapshotA.productName ? 'Occupied' : 'Empty'
    cellB.productName = snapshotA.productName
    cellB.batchNo = snapshotA.batchNo
    cellB.currentStock = snapshotA.currentStock

    foundA.rack.markModified('cells')
    await foundA.rack.save()
    if (String(foundA.rack._id) !== String(foundB.rack._id)) {
      foundB.rack.markModified('cells')
      await foundB.rack.save()
    }

    // Sync GRN & Batch locations if batchNo exists
    try {
      const GRN = require('../models/GRN')
      const Batch = require('../models/Batch')
      if (snapshotA.batchNo) {
        await GRN.updateMany(
          { 'materials.batchNo': snapshotA.batchNo },
          { $set: { 'materials.$[elem].location': binB } },
          { arrayFilters: [{ 'elem.batchNo': snapshotA.batchNo }] }
        )
        await Batch.updateMany({ batchNo: snapshotA.batchNo }, { $set: { location: binB } })
      }
      if (snapshotB.batchNo) {
        await GRN.updateMany(
          { 'materials.batchNo': snapshotB.batchNo },
          { $set: { 'materials.$[elem].location': binA } },
          { arrayFilters: [{ 'elem.batchNo': snapshotB.batchNo }] }
        )
        await Batch.updateMany({ batchNo: snapshotB.batchNo }, { $set: { location: binA } })
      }
    } catch (e) {
      console.warn('Swap sync note:', e)
    }

    const movement = new StockMovement({
      type: 'Internal',
      productName: `${snapshotA.productName || 'Item A'} ⇄ ${snapshotB.productName || 'Item B'}`,
      batchNo: snapshotA.batchNo || snapshotB.batchNo || 'SWAP',
      fromLocation: binA,
      toLocation: binB,
      quantity: snapshotA.currentStock || 1,
      unit: 'Swap',
      packagingSummary: `Swapped ${binA} ⇄ ${binB}`,
      reason,
      user,
      operator: user,
      status: 'Completed',
    })
    await movement.save()

    res.status(201).json({ message: 'Bins swapped successfully', movement })
  } catch (err) {
    console.error('Error swapping bins:', err)
    res.status(500).json({ message: 'Failed to swap bins', error: err.message })
  }
})

// POST /api/stock-movement/empty — empty/clear an occupied cell
router.post('/empty', async (req, res) => {
  try {
    const { locationCode, productName = '', batchNo = '', reason = 'Cell emptied / cleared', user = 'Warehouse Manager' } = req.body || {}
    if (!locationCode) {
      return res.status(400).json({ message: 'locationCode is required' })
    }

    let clearedQty = 0
    let resolvedProd = productName
    let resolvedBatch = batchNo

    const { rack, cell } = await findCellByLocation(locationCode)
    if (rack && cell) {
      clearedQty = Number(cell.currentStock) || 0
      if (!resolvedProd) resolvedProd = cell.productName || ''
      if (!resolvedBatch) resolvedBatch = cell.batchNo || ''
      cell.status = 'Empty'
      cell.productName = ''
      cell.batchNo = ''
      cell.currentStock = 0
      rack.markModified('cells')
      await rack.save()
    }

    // Clear matching GRN material location so LocationMaster & StockMovement see the cell as Empty
    try {
      const GRN = require('../models/GRN')
      await GRN.updateMany(
        { 'materials.location': locationCode },
        { $set: { 'materials.$[elem].location': '', 'materials.$[elem].putAwayStatus': 'Pending' } },
        { arrayFilters: [{ 'elem.location': locationCode }] }
      )
    } catch (e) {}

    const movement = new StockMovement({
      type: 'Adjust',
      productName: resolvedProd || 'Cleared Bin Stock',
      batchNo: resolvedBatch || 'CLEARED',
      fromLocation: locationCode,
      toLocation: 'Emptied / Staging',
      quantity: clearedQty || 1,
      unit: 'Units',
      packagingSummary: `Cell ${locationCode} emptied`,
      reason,
      user,
      operator: user,
      status: 'Completed',
    })
    await movement.save()

    res.json({ message: `Cell ${locationCode} emptied successfully`, movement })
  } catch (err) {
    res.status(500).json({ message: err.message || 'Failed to empty cell' })
  }
})

// DELETE /api/stock-movement/:id — delete a stock movement record
router.delete('/:id', async (req, res) => {
  try {
    const movement = await StockMovement.findByIdAndDelete(req.params.id)
    if (!movement) return res.status(404).json({ message: 'Movement record not found' })
    res.json({ message: 'Movement deleted successfully', movement })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

module.exports = router
