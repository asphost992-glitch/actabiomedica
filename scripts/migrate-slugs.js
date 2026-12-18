require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const ArchiveIssue = require('../models/ArchiveIssue');
const Article = require('../models/Article');
const { makeUniqueSlug } = require('../utils/slugify');

async function run() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/actabiomedica';
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  console.log('Connected to MongoDB for migration');

  const issues = await ArchiveIssue.find();
  const articles = await Article.find();

  // Backup before migration
  const backupDir = path.join(__dirname, '..', 'backups');
  if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, `backup-${Date.now()}.json`);
  fs.writeFileSync(backupFile, JSON.stringify({ issues, articles }, null, 2));
  console.log('Backup saved to:', backupFile);

  const usedIssueSlugs = new Set(issues.map((i) => i.slug).filter(Boolean));
  const usedArticleSlugs = new Set();
  issues.forEach((i) => (i.articles || []).forEach((a) => { if (a.slug) usedArticleSlugs.add(a.slug); }));
  articles.forEach((a) => { if (a.slug) usedArticleSlugs.add(a.slug); });

  let updatedIssues = 0;
  for (const issue of issues) {
    let changed = false;
    if (!issue.slug) {
      issue.slug = makeUniqueSlug(issue.title, usedIssueSlugs);
      changed = true;
    }
    for (const art of issue.articles || []) {
      if (!art.slug) {
        art.slug = makeUniqueSlug(art.title, usedArticleSlugs);
        changed = true;
      }
    }
    if (changed) {
      await issue.save();
      updatedIssues++;
    }
  }

  let updatedArticles = 0;
  for (const art of articles) {
    if (!art.slug) {
      art.slug = makeUniqueSlug(art.title, usedArticleSlugs);
      await art.save();
      updatedArticles++;
    }
  }

  console.log(`Migration complete. Updated ${updatedIssues} issues and ${updatedArticles} standalone articles.`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Migration error:', err.message);
  process.exit(1);
});
