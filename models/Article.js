const mongoose = require('mongoose');

const articleSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  slug: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
  doi: { type: String, required: true, trim: true },
  authors: { type: String, required: true, trim: true },
  articleId: { type: String, required: true, trim: true },
  section: { type: String, default: 'ONLINE FIRST', trim: true },
  imageUrl: { type: String, default: '', trim: true },
  pdfUrl: { type: String, default: '', trim: true },
  abstract: { type: String, default: '', trim: true },
  seoTitle: { type: String, default: '', trim: true },
  seoDescription: { type: String, default: '', trim: true },
  seoKeywords: { type: String, default: '', trim: true },
  ogTitle: { type: String, default: '', trim: true },
  ogDescription: { type: String, default: '', trim: true },
  ogImage: { type: String, default: '', trim: true },
  canonicalUrl: { type: String, default: '', trim: true },
  publishedAt: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('Article', articleSchema);
