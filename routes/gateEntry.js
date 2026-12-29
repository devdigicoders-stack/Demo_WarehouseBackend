const express = require('express')
const GateEntry = require('../models/GateEntry')

const router = express.Router()

// GET /api/gate-entry — fetch all entries (latest first)
router.get('/', async (req, res) => {
  try {
    const entries = await GateEntry.find().sort({ createdAt: -1 })
    res.json(entries)
  } catch {
    res.status(500).json({ message: 'Server error' })
  }
})

// POST /api/gate-entry — create new gate entry
router.post('/', async (req, res) => {
  try {
    const { vehicleNumber, driverContact, challanNo, remarks, officerRemark } = req.body

    // 1. Phone number validation (optional, but if provided must be 10 digits)
    const cleanPhone = (driverContact || '').replace(/\D/g, '')
    if (cleanPhone.length > 0 && cleanPhone.length !== 10) {
      return res.status(400).json({ message: 'Driver phone number must be 10 digits if provided' })
    }

    // 2. Challan / PO validation (auto-generate fallback if omitted)
    let finalChallanNo = (challanNo || '').trim()
    if (!finalChallanNo) {
      finalChallanNo = `CH-Q-${Date.now().toString().slice(-6)}`
    }

    // 3. Duplicate vehicle check: prevent duplicate entry if vehicle is already inside
    const cleanVehicleNo = (vehicleNumber || '').trim().toUpperCase()
    const activeEntry = await GateEntry.findOne({
      vehicleNumber: cleanVehicleNo,
      status: { $ne: 'Gate Out / Cleared' },
    })

    if (activeEntry) {
      return res.status(400).json({
        message: `Vehicle ${cleanVehicleNo} is already inside warehouse premises (Pass: ${activeEntry.passNumber}). Clear Gate Out first before re-entry.`,
      })
    }

    const entry = new GateEntry({
      ...req.body,
      vehicleNumber: cleanVehicleNo,
      challanNo: finalChallanNo,
      officerRemark: officerRemark || remarks || '',
    })
    await entry.save()
    res.status(201).json(entry)
  } catch (err) {
    res.status(400).json({ message: err.message })
  }
})

// PATCH /api/gate-entry/:id/status — update status or assigned bay from queue / gate
router.patch('/:id/status', async (req, res) => {
  try {
    const { status, assignedBay, remarks } = req.body || {}
    const updateData = {}
    if (status) {
      updateData.status = status
      if (status === 'Gate Out / Cleared' || status === 'Completed') {
        updateData.outTime = new Date()
      }
    }
    if (assignedBay) updateData.assignedBay = assignedBay
    if (remarks) updateData.remarks = remarks

    const entry = await GateEntry.findByIdAndUpdate(req.params.id, updateData, { new: true })
    if (!entry) return res.status(404).json({ message: 'Entry not found' })
    res.json(entry)
  } catch (err) {
    res.status(500).json({ message: err.message || 'Server error' })
  }
})

// PUT / PATCH /api/gate-entry/:id — full edit / update
router.put('/:id', async (req, res) => {
  try {
    const body = { ...req.body }
    if (body.driverContact !== undefined) {
      const cleanPhone = String(body.driverContact || '').replace(/\D/g, '')
      if (cleanPhone.length > 0 && cleanPhone.length !== 10) {
        return res.status(400).json({ message: 'Driver phone number must be 10 digits if provided' })
      }
      body.driverContact = cleanPhone
    }
    if (body.vehicleNumber) {
      body.vehicleNumber = String(body.vehicleNumber).trim().toUpperCase()
    }
    if (body.officerRemark !== undefined) {
      body.remarks = body.officerRemark
    }
    const entry = await GateEntry.findByIdAndUpdate(req.params.id, { $set: body }, { new: true, runValidators: true })
    if (!entry) return res.status(404).json({ message: 'Entry not found' })
    res.json(entry)
  } catch (err) {
    res.status(400).json({ message: err.message || 'Server error' })
  }
})

// PATCH /api/gate-entry/:id — generic update
router.patch('/:id', async (req, res) => {
  try {
    const entry = await GateEntry.findByIdAndUpdate(req.params.id, req.body, { new: true })
    if (!entry) return res.status(404).json({ message: 'Entry not found' })
    res.json(entry)
  } catch (err) {
    res.status(500).json({ message: err.message || 'Server error' })
  }
})

// PATCH /api/gate-entry/:id/gate-out — mark vehicle as gate out with officer details & remarks
router.patch('/:id/gate-out', async (req, res) => {
  try {
    const { forceGateOut, remark, gateOutRemark, officerName, gateOutOfficerName, officerId, gateOutOfficerId } = req.body || {}
    const outRemark = gateOutRemark || remark || ''
    const outOfficer = gateOutOfficerName || officerName || 'Security Officer'
    const outId = gateOutOfficerId || officerId || 'SEC-01'

    const entry = await GateEntry.findById(req.params.id)
    if (!entry) return res.status(404).json({ message: 'Gate Entry not found' })

    if (entry.status === 'Gate Out / Cleared') {
      return res.status(400).json({ message: 'Vehicle is already cleared for Gate Out' })
    }

    // Validation: Vehicle cannot Gate Out without GRN and Put-Away completion (unless force bypassed)
    if (!forceGateOut) {
      const cleanVeh = (entry.vehicleNumber || '').trim()
      const cleanPo = (entry.poNumber || '').trim()
      const cleanChallan = (entry.challanNo || '').trim()

      const GRN = require('../models/GRN')
      const norm = (s) => String(s || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
      const targetVehNorm = norm(cleanVeh)
      const allGrns = await GRN.find().sort({ createdAt: -1 })
      const grn = allGrns.find((g) =>
        (g.gateEntryId && String(g.gateEntryId) === String(entry._id)) ||
        (targetVehNorm && norm(g.vehicleNo) === targetVehNorm) ||
        (cleanPo && g.poNo && norm(g.poNo) === norm(cleanPo))
      )

      if (!grn) {
        return res.status(400).json({
          message: `Cannot Gate Out: Goods Receiving (GRN) has not been created for vehicle ${entry.vehicleNumber} (Challan: ${cleanChallan}). Please generate GRN first.`,
        })
      }

      const pendingMaterials = (grn.materials || []).filter(
        (m) => m.putAwayStatus !== 'Completed' && !m.location
      )

      if (pendingMaterials.length > 0) {
        return res.status(400).json({
          message: `Cannot Gate Out: Put-Away check-in is incomplete for GRN (${grn.grnNo}). ${pendingMaterials.length} item(s) are still pending warehouse bin allocation.`,
        })
      }
    }

    entry.status = 'Gate Out / Cleared'
    entry.outTime = new Date()
    entry.gateOutRemark = outRemark
    entry.gateOutOfficerName = outOfficer
    entry.gateOutOfficerId = outId
    await entry.save()

    res.json(entry)
  } catch (err) {
    res.status(500).json({ message: err.message || 'Server error' })
  }
})

// DELETE /api/gate-entry/:id — delete specific gate entry
router.delete('/:id', async (req, res) => {
  try {
    const entry = await GateEntry.findByIdAndDelete(req.params.id)
    if (!entry) return res.status(404).json({ message: 'Entry not found' })
    res.json({ message: 'Gate entry deleted successfully', entry })
  } catch (err) {
    res.status(500).json({ message: err.message || 'Server error' })
  }
})

// DELETE /api/gate-entry — delete all gate entries
router.delete('/', async (req, res) => {
  try {
    const result = await GateEntry.deleteMany({})
    res.json({ message: 'All gate entries deleted successfully', count: result.deletedCount })
  } catch (err) {
    res.status(500).json({ message: err.message || 'Server error' })
  }
})

module.exports = router
