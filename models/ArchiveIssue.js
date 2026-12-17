const mongoose = require('mongoose');

const issueArticleSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  doi: { type: String, required: true, trim: true },
  authors: { type: String, required: true, trim: true },
  section: { type: String, default: 'ORIGINAL RESEARCH ARTICLE', trim: true },
  pdfUrl: { type: String, default: '', trim: true }
}, { _id: true });

const archiveIssueSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  publishedDate: { type: String, default: '15-12-2026', trim: true },
  coverPdfUrl: { type: String, default: '', trim: true },
  articles: [issueArticleSchema]
}, { timestamps: true });

module.exports = mongoose.model('ArchiveIssue', archiveIssueSchema);
