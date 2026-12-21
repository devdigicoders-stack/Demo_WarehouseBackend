require('dotenv').config()
const fs = require('fs')
const path = require('path')
const mongoose = require('mongoose')
const { EJSON } = require('bson')

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/smartdepot_wms'

async function exportDatabase() {
  try {
    console.log('Connecting to MongoDB...')
    await mongoose.connect(MONGO_URI)
    const db = mongoose.connection.db
    const collections = await db.listCollections().toArray()

    const backup = {}
    let totalDocs = 0

    for (const colInfo of collections) {
      const colName = colInfo.name
      if (colName.startsWith('system.')) continue
      const docs = await db.collection(colName).find({}).toArray()
      backup[colName] = docs
      totalDocs += docs.length
      console.log(`Exported ${colName}: ${docs.length} documents`)
    }

    const outPath = path.join(__dirname, 'db_backup.json')
    fs.writeFileSync(outPath, EJSON.stringify(backup, null, 2))
    console.log(`\nExport complete! Saved ${totalDocs} documents across ${Object.keys(backup).length} collections to db_backup.json`)
  } catch (err) {
    console.error('Export failed:', err)
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}

exportDatabase()
