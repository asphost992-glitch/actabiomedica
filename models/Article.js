const mongoose = require('mongoose');

const articleSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  doi: { type: String, required: true, trim: true },
  authors: { type: String, required: true, trim: true },
  articleId: { type: String, required: true, trim: true },
  section: { type: String, default: 'ONLINE FIRST', trim: true },
  imageUrl: { type: String, default: '', trim: true },
  pdfUrl: { type: String, default: '', trim: true },
  abstract: { type: String, default: '', trim: true },
  publishedAt: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('Article', articleSchema);
