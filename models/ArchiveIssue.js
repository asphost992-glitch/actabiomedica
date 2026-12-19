const mongoose = require('mongoose');

const issueArticleSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  slug: { type: String, trim: true, lowercase: true, index: true },
  doi: { type: String, default: '', trim: true },
  authors: { type: String, required: true, trim: true },
  authorDetails: { type: String, default: '', trim: true },
  section: { type: String, default: 'ORIGINAL RESEARCH ARTICLE', trim: true },
  pdfUrl: { type: String, default: '', trim: true },
  abstract: { type: String, default: '', trim: true },
  keywords: { type: String, default: '', trim: true },
  authorBios: { type: String, default: '', trim: true },
  references: { type: String, default: '', trim: true },
  citationText: { type: String, default: '', trim: true },
  seoTitle: { type: String, default: '', trim: true },
  seoDescription: { type: String, default: '', trim: true },
  seoKeywords: { type: String, default: '', trim: true },
  ogTitle: { type: String, default: '', trim: true },
  ogDescription: { type: String, default: '', trim: true },
  ogImage: { type: String, default: '', trim: true },
  canonicalUrl: { type: String, default: '', trim: true }
}, { _id: true });

const archiveIssueSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  slug: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
  publishedDate: { type: String, default: '15-12-2026', trim: true },
  coverPdfUrl: { type: String, default: '', trim: true },
  seoTitle: { type: String, default: '', trim: true },
  seoDescription: { type: String, default: '', trim: true },
  seoKeywords: { type: String, default: '', trim: true },
  ogTitle: { type: String, default: '', trim: true },
  ogDescription: { type: String, default: '', trim: true },
  ogImage: { type: String, default: '', trim: true },
  canonicalUrl: { type: String, default: '', trim: true },
  articles: [issueArticleSchema]
}, { timestamps: true });

module.exports = mongoose.model('ArchiveIssue', archiveIssueSchema);
