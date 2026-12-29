const express = require('express')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const LoginLog = require('../models/LoginLog')
const AccessPin = require('../models/AccessPin')
const { createBackupFile } = require('./backup')

const router = express.Router()

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for']
  if (forwarded) return String(forwarded).split(',')[0].trim()
  const raw = req.socket?.remoteAddress || req.ip || ''
  return raw.replace(/^::ffff:/, '')
}

async function recordLoginLog(req, data) {
  try {
    await LoginLog.create({
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'] || '',
      loginAt: new Date(),
      ...data,
    })
  } catch (err) {
    console.error('Failed to save login log:', err.message)
  }
}

// POST /api/auth/login or /api/auth/login-pin - PIN login
router.post(['/login', '/login-pin'], async (req, res) => {
  try {
    const { pin } = req.body
    if (!pin || pin.length !== 4) {
      return res.status(400).json({ message: 'Valid 4-digit PIN required' })
    }

    const user = await User.findOne({ isActive: true })
    if (!user) {
      await recordLoginLog(req, {
        authMethod: 'PIN',
        status: 'Failed',
        reason: 'No active user found',
      })
      return res.status(401).json({ message: 'No active user found' })
    }

    // 1. Check Master PIN first
    const isMasterMatch = await user.comparePin(pin)
    let matchedTempPin = null

    if (!isMasterMatch) {
      // 2. Check Temporary User PINs
      const allTempPins = await AccessPin.find({ isActive: true })
      for (const tp of allTempPins) {
        const ok = await tp.comparePin(pin)
        if (ok) {
          matchedTempPin = tp
          break
        }
      }

      if (!matchedTempPin) {
        await recordLoginLog(req, {
          userId: user.userId,
          userName: user.name,
          role: user.role,
          department: user.department,
          terminal: user.terminal,
          authMethod: 'PIN',
          pinLabel: 'Unknown PIN',
          status: 'Failed',
          reason: 'Invalid PIN entered',
        })
        return res.status(401).json({ message: 'Invalid PIN. Please try again.' })
      }

      // Check expiry
      if (matchedTempPin.expiresAt && new Date(matchedTempPin.expiresAt) < new Date()) {
        await recordLoginLog(req, {
          userId: user.userId,
          userName: matchedTempPin.label,
          role: 'Temporary Operator',
          department: user.department,
          terminal: user.terminal,
          authMethod: 'User PIN',
          pinLabel: matchedTempPin.label,
          status: 'Failed',
          reason: `Temporary PIN (${matchedTempPin.label}) expired`,
        })
        return res.status(401).json({ message: `PIN for "${matchedTempPin.label}" has expired. Contact Master Admin.` })
      }

      matchedTempPin.lastUsedAt = new Date()
      await matchedTempPin.save()
    }

    const isMaster = isMasterMatch
    const displayUser = isMaster ? user.name : matchedTempPin.label
    const pinLabel = isMaster ? 'Master PIN (Admin)' : matchedTempPin.label
    const authMethod = isMaster ? 'Master PIN' : 'User PIN'
    const permissions = isMaster
      ? ['ALL']
      : (Array.isArray(matchedTempPin.permissions) && matchedTempPin.permissions.length > 0
          ? matchedTempPin.permissions
          : ['ALL'])

    const token = jwt.sign(
      { id: user._id, userId: user.userId, pinLabel, isMaster, permissions },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    )

    const loginTime = new Date().toISOString()
    await recordLoginLog(req, {
      userId: user.userId,
      userName: displayUser,
      role: isMaster ? user.role : 'Temporary Operator',
      department: user.department,
      terminal: user.terminal,
      authMethod,
      pinLabel,
      status: 'Success',
      reason: `Login using ${pinLabel}`,
      loginAt: new Date(loginTime),
    })

    createBackupFile('login-auto').catch((err) =>
      console.error('Login auto-backup failed:', err.message)
    )

    res.json({
      token,
      user: {
        userId: user.userId,
        name: displayUser,
        role: isMaster ? user.role : 'Operator',
        department: user.department,
        terminal: user.terminal,
        authMethod,
        pinLabel,
        isMaster,
        permissions,
        expiresAt: matchedTempPin?.expiresAt || null,
        loginTime,
      },
    })
  } catch (err) {
    res.status(500).json({ message: 'Server error' })
  }
})

// POST /api/auth/login-usb - USB Key File login
router.post('/login-usb', async (req, res) => {
  try {
    const { fileContent } = req.body
    if (!fileContent) {
      return res.status(400).json({ message: 'USB key file content required' })
    }

    // Match file content against env secret (trim whitespace/newlines)
    if (fileContent.trim() !== process.env.USB_FILE_SECRET.trim()) {
      await recordLoginLog(req, {
        authMethod: 'USB Token',
        status: 'Failed',
        reason: 'Invalid USB token file',
      })
      return res.status(401).json({ message: 'Invalid token. Access denied.' })
    }

    const user = await User.findOne({ isActive: true })
    if (!user) {
      await recordLoginLog(req, {
        authMethod: 'USB Token',
        status: 'Failed',
        reason: 'No active user found',
      })
      return res.status(401).json({ message: 'No active user found' })
    }

    const token = jwt.sign(
      { id: user._id, userId: user.userId },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    )

    const loginTime = new Date().toISOString()
    await recordLoginLog(req, {
      userId: user.userId,
      userName: user.name,
      role: user.role,
      department: user.department,
      terminal: user.terminal,
      authMethod: 'USB Token',
      status: 'Success',
      reason: 'Login successful via USB Token',
      loginAt: new Date(loginTime),
    })

    createBackupFile('login-auto').catch((err) =>
      console.error('Login auto-backup failed:', err.message)
    )

    res.json({
      token,
      user: {
        userId: user.userId,
        name: user.name,
        role: user.role,
        department: user.department,
        terminal: user.terminal,
        authMethod: 'USB Token',
        loginTime,
      },
    })
  } catch (err) {
    res.status(500).json({ message: 'Server error' })
  }
})

// POST /api/auth/logout - trigger automatic backup on logout
router.post('/logout', async (req, res) => {
  try {
    const result = await createBackupFile('logout-auto')
    res.json({ message: 'Logout backup created', fileName: result.fileName })
  } catch (err) {
    console.error('Logout auto-backup failed:', err.message)
    res.status(500).json({ message: 'Logout backup failed' })
  }
})

// POST /api/auth/verify-master-pin - verify Master PIN for Edit/Delete/Security actions
router.post('/verify-master-pin', async (req, res) => {
  try {
    const { masterPin } = req.body || {}
    if (!masterPin) {
      return res.status(400).json({ message: 'Master PIN is required' })
    }
    const user = await User.findOne({ isActive: true })
    if (!user) return res.status(401).json({ message: 'No active admin user found' })

    const ok = await user.comparePin(String(masterPin))
    if (!ok) {
      return res.status(401).json({ message: 'Invalid Master PIN' })
    }
    res.json({ valid: true })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// Middleware: only allow sessions authenticated via Master PIN
function requireMasterSession(req, res, next) {
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required. Please log in with Master PIN.' })
  }
  try {
    const token = authHeader.split(' ')[1]
    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    if (!decoded?.isMaster) {
      return res.status(403).json({ message: 'Only a Master PIN login session can create or manage Temporary PINs.' })
    }
    req.authUser = decoded
    next()
  } catch {
    return res.status(401).json({ message: 'Invalid or expired session. Please log in again.' })
  }
}

// GET /api/auth/pins - list temporary user PINs (never returns actual PIN)
router.get('/pins', requireMasterSession, async (req, res) => {
  try {
    const pins = await AccessPin.find().select('-pinHash').sort({ createdAt: -1 }).lean()
    res.json(pins)
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// POST /api/auth/pins - create temporary user PIN (requires Master PIN session + Master PIN)
router.post('/pins', requireMasterSession, async (req, res) => {
  try {
    const { masterPin, label, pin, expiryHours, expiresAt, permissions } = req.body || {}
    if (!masterPin) return res.status(400).json({ message: 'Master PIN is required' })
    if (!label || !label.trim()) return res.status(400).json({ message: 'User / Description name is required' })
    if (!pin || !/^\d{4}$/.test(String(pin))) {
      return res.status(400).json({ message: 'Temporary PIN must be exactly 4 digits' })
    }

    const user = await User.findOne({ isActive: true })
    if (!user || !(await user.comparePin(String(masterPin)))) {
      return res.status(401).json({ message: 'Invalid Master PIN. Cannot create temporary PIN.' })
    }

    if (await user.comparePin(String(pin))) {
      return res.status(400).json({ message: 'Temporary PIN cannot be the same as Master PIN' })
    }

    const existingPins = await AccessPin.find({ isActive: true })
    for (const ep of existingPins) {
      if (await ep.comparePin(String(pin))) {
        return res.status(400).json({ message: `This 4-digit PIN is already assigned to "${ep.label}"` })
      }
    }

    let resolvedExpiry = null
    if (expiresAt) {
      resolvedExpiry = new Date(expiresAt)
    } else if (expiryHours && Number(expiryHours) > 0) {
      resolvedExpiry = new Date(Date.now() + Number(expiryHours) * 3600 * 1000)
    }

    const resolvedPermissions =
      Array.isArray(permissions) && permissions.length > 0 ? permissions : ['ALL']

    const created = await AccessPin.create({
      label: label.trim(),
      pinHash: String(pin),
      expiresAt: resolvedExpiry,
      permissions: resolvedPermissions,
      isActive: true,
      createdBy: user.name || 'Master Admin',
    })

    const safeObj = created.toObject()
    delete safeObj.pinHash
    res.status(201).json(safeObj)
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// PUT /api/auth/pins/:id - update temporary user PIN permissions / expiry (requires Master PIN session)
router.put('/pins/:id', requireMasterSession, async (req, res) => {
  try {
    const { permissions, label } = req.body || {}
    const updateData = {}
    if (Array.isArray(permissions) && permissions.length > 0) {
      updateData.permissions = permissions
    }
    if (label && label.trim()) {
      updateData.label = label.trim()
    }
    const updated = await AccessPin.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true }
    ).select('-pinHash')
    if (!updated) return res.status(404).json({ message: 'PIN not found' })
    res.json(updated)
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// DELETE /api/auth/pins/:id - delete temporary user PIN (requires Master PIN session + Master PIN)
router.delete('/pins/:id', requireMasterSession, async (req, res) => {
  try {
    const masterPin = req.body?.masterPin || req.headers['x-master-pin']
    if (!masterPin) return res.status(400).json({ message: 'Master PIN is required to delete a PIN' })

    const user = await User.findOne({ isActive: true })
    if (!user || !(await user.comparePin(String(masterPin)))) {
      return res.status(401).json({ message: 'Invalid Master PIN' })
    }

    const deleted = await AccessPin.findByIdAndDelete(req.params.id)
    if (!deleted) return res.status(404).json({ message: 'PIN not found' })
    res.json({ message: `Deleted PIN for "${deleted.label}"` })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// POST /api/auth/change-master-pin - change Master PIN (only allowed on Master PIN login session)
router.post('/change-master-pin', requireMasterSession, async (req, res) => {
  try {
    const { currentMasterPin, newMasterPin } = req.body || {}
    if (!currentMasterPin || !/^\d{4}$/.test(String(currentMasterPin))) {
      return res.status(400).json({ message: 'Current Master PIN must be 4 digits' })
    }
    if (!newMasterPin || !/^\d{4}$/.test(String(newMasterPin))) {
      return res.status(400).json({ message: 'New Master PIN must be exactly 4 digits' })
    }
    if (String(currentMasterPin) === String(newMasterPin)) {
      return res.status(400).json({ message: 'New Master PIN must be different from current Master PIN' })
    }

    const user = await User.findOne({ isActive: true })
    if (!user || !(await user.comparePin(String(currentMasterPin)))) {
      return res.status(401).json({ message: 'Current Master PIN is incorrect' })
    }

    const existingTempPins = await AccessPin.find({ isActive: true })
    for (const tp of existingTempPins) {
      if (await tp.comparePin(String(newMasterPin))) {
        return res.status(400).json({ message: `New Master PIN cannot match Temporary PIN "${tp.label}"` })
      }
    }

    user.pin = String(newMasterPin)
    await user.save()

    res.json({ message: 'Master PIN changed successfully' })
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/auth/login-logs - fetch login audit history
router.get('/login-logs', async (req, res) => {
  try {
    const logs = await LoginLog.find().sort({ loginAt: -1 }).limit(500).lean()
    res.json(logs)
  } catch (err) {
    res.status(500).json({ message: err.message })
  }
})

// GET /api/auth/me - verify token
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'No token provided' })
    }
    const token = authHeader.split(' ')[1]
    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    const user = await User.findById(decoded.id).select('-pin')
    if (!user) return res.status(401).json({ message: 'User not found' })
    res.json({ user })
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' })
  }
})

module.exports = router
