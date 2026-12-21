const express = require('express');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const Batch = require('../models/Batch');
const Dispatch = require('../models/Dispatch');
const GRN = require('../models/GRN');
const GateEntry = require('../models/GateEntry');
const GatePass = require('../models/GatePass');
const MasterOption = require('../models/MasterOption');
const Partner = require('../models/Partner');
const Product = require('../models/Product');
const QualityCheck = require('../models/QualityCheck');
const Rack = require('../models/Rack');
const Settings = require('../models/Settings');
const Shade = require('../models/Shade');
const StockAdjustment = require('../models/StockAdjustment');
const StockMovement = require('../models/StockMovement');
const User = require('../models/User');
const AccessPin = require('../models/AccessPin');
const LoginLog = require('../models/LoginLog');
const Visitor = require('../models/Visitor');

const router = express.Router();

const MODELS = {
  Batch,
  Dispatch,
  GRN,
  GateEntry,
  GatePass,
  MasterOption,
  Partner,
  Product,
  QualityCheck,
  Rack,
  Settings,
  Shade,
  StockAdjustment,
  StockMovement,
  User,
  AccessPin,
  LoginLog,
  Visitor,
};

const CONFIG_PATH = path.join(__dirname, '..', 'backup-config.json');
const DEFAULT_BACKUP_DIR =
  process.platform === 'win32'
    ? 'D:\\WMS\\Backup'
    : path.join(__dirname, '..', 'backups');

function loadConfig() {
  const defaults = {
    backupDir: DEFAULT_BACKUP_DIR,
    dailyEnabled: true,
    dailyTime: '23:00',
    lastAutoBackupDate: '',
  };
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      let dir = raw.backupDir || DEFAULT_BACKUP_DIR;
      if (process.platform === 'win32' && typeof dir === 'string' && dir.startsWith('/')) {
        dir = DEFAULT_BACKUP_DIR;
      }
      return { ...defaults, ...raw, backupDir: dir };
    }
  } catch (err) {
    console.error('Error reading backup-config.json:', err.message);
  }
  return defaults;
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatDateTimeForFile(date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const mi = pad2(date.getMinutes());
  const ss = pad2(date.getSeconds());
  return `${yyyy}-${mm}-${dd}_${hh}-${mi}-${ss}`;
}

function getNextBackupNumber(dirPath) {
  ensureDir(dirPath);
  const files = fs.readdirSync(dirPath);
  let maxNum = 0;
  for (const f of files) {
    const match = /^Backup_(\d+)_/i.exec(f);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  return maxNum + 1;
}

async function createBackupFile(trigger = 'manual') {
  const cfg = loadConfig();
  const dirPath = cfg.backupDir || DEFAULT_BACKUP_DIR;
  ensureDir(dirPath);

  const nextNum = getNextBackupNumber(dirPath);
  const now = new Date();
  const stamp = formatDateTimeForFile(now);
  const fileName = `Backup_${nextNum}_${stamp}.json`;
  const filePath = path.join(dirPath, fileName);

  const collections = {};
  const counts = {};
  let totalRecords = 0;

  for (const [name, Model] of Object.entries(MODELS)) {
    const docs = await Model.find({}).lean();
    collections[name] = docs;
    counts[name] = docs.length;
    totalRecords += docs.length;
  }

  const payload = {
    meta: {
      fileName,
      backupNumber: nextNum,
      trigger,
      createdAt: now.toISOString(),
      totalRecords,
      counts,
    },
    collections,
  };

  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');

  return {
    fileName,
    filePath,
    sizeBytes: fs.statSync(filePath).size,
    createdAt: now.toISOString(),
    trigger,
    totalRecords,
    counts,
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

function reviveDoc(val, key = '') {
  if (Array.isArray(val)) {
    return val.map((item) => reviveDoc(item, key));
  }
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = reviveDoc(v, k);
    }
    return out;
  }
  if (typeof val === 'string') {
    if (ISO_DATE_RE.test(val)) {
      return new Date(val);
    }
    if ((key === '_id' || key.endsWith('Id')) && OBJECT_ID_RE.test(val)) {
      return new mongoose.Types.ObjectId(val);
    }
  }
  return val;
}

async function restoreFromPayload(payload) {
  if (!payload || typeof payload !== 'object' || !payload.collections) {
    throw new Error('Invalid backup JSON format: missing collections');
  }

  const restoredCounts = {};
  for (const [name, Model] of Object.entries(MODELS)) {
    const docs = payload.collections[name];
    if (!Array.isArray(docs)) continue;

    await Model.deleteMany({});
    if (docs.length > 0) {
      const revived = docs.map((d) => reviveDoc(d));
      await Model.collection.insertMany(revived, { ordered: false });
    }
    restoredCounts[name] = docs.length;
  }

  return restoredCounts;
}

// GET /api/backup/config
router.get('/config', (req, res) => {
  const cfg = loadConfig();
  ensureDir(cfg.backupDir);
  res.json(cfg);
});

// PUT /api/backup/config
router.put('/config', (req, res) => {
  try {
    const current = loadConfig();
    const { backupDir, dailyEnabled, dailyTime } = req.body;
    const nextDir = backupDir && backupDir.trim() ? backupDir.trim() : current.backupDir;
    ensureDir(nextDir);

    const updated = {
      ...current,
      backupDir: nextDir,
      dailyEnabled: typeof dailyEnabled === 'boolean' ? dailyEnabled : current.dailyEnabled,
      dailyTime: dailyTime || current.dailyTime,
    };
    saveConfig(updated);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: `Invalid backup folder path: ${err.message}` });
  }
});

// GET /api/backup/list
router.get('/list', (req, res) => {
  try {
    const cfg = loadConfig();
    const dirPath = cfg.backupDir || DEFAULT_BACKUP_DIR;
    ensureDir(dirPath);

    const files = fs
      .readdirSync(dirPath)
      .filter((f) => f.endsWith('.json'))
      .map((fileName) => {
        const fullPath = path.join(dirPath, fileName);
        const stat = fs.statSync(fullPath);
        let meta = {};
        try {
          const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
          meta = parsed.meta || {};
        } catch (_) {
          // ignore unreadable metadata
        }
        return {
          fileName,
          filePath: fullPath,
          sizeBytes: stat.size,
          createdAt: meta.createdAt || stat.birthtime.toISOString(),
          trigger: meta.trigger || 'manual',
          totalRecords: meta.totalRecords ?? null,
          counts: meta.counts || null,
        };
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({ backupDir: dirPath, backups: files });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/backup/create
router.post('/create', async (req, res) => {
  try {
    const result = await createBackupFile('manual');
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/backup/download/:fileName
router.get('/download/:fileName', (req, res) => {
  try {
    const cfg = loadConfig();
    const safeName = path.basename(req.params.fileName);
    const fullPath = path.join(cfg.backupDir || DEFAULT_BACKUP_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ message: 'Backup file not found' });
    }
    res.download(fullPath, safeName);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/backup/restore/:fileName
router.post('/restore/:fileName', async (req, res) => {
  try {
    const cfg = loadConfig();
    const safeName = path.basename(req.params.fileName);
    const fullPath = path.join(cfg.backupDir || DEFAULT_BACKUP_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ message: 'Backup file not found' });
    }
    const payload = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const restoredCounts = await restoreFromPayload(payload);
    res.json({ message: `Database restored from ${safeName}`, restoredCounts });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/backup/restore-upload
router.post('/restore-upload', async (req, res) => {
  try {
    const restoredCounts = await restoreFromPayload(req.body);
    res.json({ message: 'Database restored from uploaded JSON backup', restoredCounts });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE /api/backup/:fileName
router.delete('/:fileName', (req, res) => {
  try {
    const cfg = loadConfig();
    const safeName = path.basename(req.params.fileName);
    const fullPath = path.join(cfg.backupDir || DEFAULT_BACKUP_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ message: 'Backup file not found' });
    }
    fs.unlinkSync(fullPath);
    res.json({ message: `Deleted ${safeName}` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Daily auto-backup scheduler (checks every 60s)
let schedulerStarted = false;
function startDailyBackupScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;

  setInterval(async () => {
    try {
      const cfg = loadConfig();
      if (!cfg.dailyEnabled) return;

      const now = new Date();
      const todayStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
      if (cfg.lastAutoBackupDate === todayStr) return;

      const [targetH, targetM] = (cfg.dailyTime || '23:00').split(':').map(Number);
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const targetMinutes = (targetH || 0) * 60 + (targetM || 0);

      if (currentMinutes >= targetMinutes) {
        const result = await createBackupFile('daily-auto');
        cfg.lastAutoBackupDate = todayStr;
        saveConfig(cfg);
        console.log(`[Auto-Backup] Daily backup created: ${result.fileName}`);
      }
    } catch (err) {
      console.error('[Auto-Backup] Error:', err.message);
    }
  }, 60 * 1000);
}

module.exports = { router, startDailyBackupScheduler, createBackupFile };
