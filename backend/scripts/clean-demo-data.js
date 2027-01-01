const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

async function main() {
  const envPath = path.resolve(__dirname, '..', '.env');
  const envTxt = fs.readFileSync(envPath, 'utf8');
  const uriLine = envTxt.split(/\r?\n/).find((l) => l.startsWith('MONGODB_URI='));
  const uri = uriLine ? uriLine.slice('MONGODB_URI='.length).trim() : 'mongodb://127.0.0.1:27017/sentra_security';

  const backupDir = path.resolve(__dirname, '..', '..', '..', 'sentra-mongo-backup');
  fs.mkdirSync(backupDir, { recursive: true });

  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  const cols = await db.listCollections().toArray();
  const backup = {};
  for (const c of cols) {
    backup[c.name] = await db.collection(c.name).find({}).toArray();
  }
  const backupFile = path.join(backupDir, `backup_${Date.now()}.json`);
  fs.writeFileSync(backupFile, JSON.stringify(backup, null, 2));
  console.log('BACKUP SAVED:', backupFile);

  const removed = {};
  const del = async (col, filter) => {
    const res = await db.collection(col).deleteMany(filter);
    removed[col] = (removed[col] || 0) + res.deletedCount;
  };

  await del('incidents', {
    $or: [
      { sourceType: 'seed' },
      { source: { $in: ['seed-demo', 'seed-script'] } },
      { incidentId: { $in: ['INC-4471', 'INC-4468', 'INC-DEMO-01'] } },
    ],
  });
  await del('securityevents', {
    $or: [
      { sourceType: 'seed' },
      { source: 'seed-script' },
      { eventId: { $in: ['LE-1', 'LE-2', 'LE-7', 'LE-DEMO-01'] } },
    ],
  });
  await del('threatdetections', {
    $or: [
      { sourceType: 'seed' },
      { source: 'seed-script' },
      { model: { $in: ['mock-behavioral-detector', 'seed-demo-fixture'] } },
    ],
  });
  await del('firewallrules', { ruleId: 'FWR-1' });
  await del('firewallevents', { eventId: { $in: ['FW-9931', 'FW-9929'] } });
  await del('responseactions', { actionId: { $in: ['RA-2210', 'RA-2209'] } });
  await del('shapexplanations', { incidentId: 'INC-4471' });
  await del('notifications', { notificationId: 'N-1' });
  await del('systemlogs', { message: 'Seed data loaded' });

  console.log('DEMO RECORDS REMOVED:', JSON.stringify(removed, null, 2));

  const remaining = {};
  for (const c of cols) {
    remaining[c.name] = await db.collection(c.name).countDocuments();
  }
  console.log('REMAINING COUNTS:', JSON.stringify(remaining, null, 2));
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
