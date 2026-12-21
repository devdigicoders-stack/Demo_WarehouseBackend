require('dotenv').config()
const fs = require('fs')
const path = require('path')
const mongoose = require('mongoose')
const { EJSON } = require('bson')

const LOCAL_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/smartdepot_wms'

async function importDatabase() {
  const backupPath = path.join(__dirname, 'db_backup.json')
  if (!fs.existsSync(backupPath)) {
    console.error('Error: db_backup.json not found in', __dirname)
    process.exit(1)
  }

  try {
    console.log('Connecting to localhost MongoDB:', LOCAL_URI)
    await mongoose.connect(LOCAL_URI)
    const db = mongoose.connection.db

    const raw = fs.readFileSync(backupPath, 'utf8')
    const backup = EJSON.parse(raw)

    let totalInserted = 0
    for (const [colName, docs] of Object.entries(backup)) {
      if (!Array.isArray(docs)) continue

      // Always clear existing collection so old data is deleted even when backup has 0 docs
      await db.collection(colName).deleteMany({})
      if (docs.length === 0) {
        console.log(`Cleared ${colName} (0 documents)`)
        continue
      }

      await db.collection(colName).insertMany(docs)
      totalInserted += docs.length
      console.log(`Imported ${colName}: ${docs.length} documents`)
    }

    console.log(`\nImport complete! Inserted ${totalInserted} documents into localhost MongoDB.`)
  } catch (err) {
    console.error('Import failed:', err)
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}

importDatabase()
