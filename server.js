require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const Article = require('./models/Article');
const JournalInfo = require('./models/JournalInfo');
const Admin = require('./models/Admin');
const ArchiveIssue = require('./models/ArchiveIssue');
const UploadedFile = require('./models/UploadedFile');
const { makeUniqueSlug } = require('./utils/slugify');
const createSeoRouter = require('./routes/seoRoutes');

const app = express();
const PORT = process.env.PORT || 8080;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/actabiomedica';
const JWT_SECRET = process.env.JWT_SECRET || 'acta_biomedica_secret_2026';

app.use(cors());
app.use(express.json());
// Dynamic Open Graph meta tags for WhatsApp / social link previews on issue-view
app.get(['/pages/issue-view', '/pages/issue-view.html'], async (req, res, next) => {
  try {
    const id = req.query.id;
    let html = fs.readFileSync(path.join(__dirname, 'pages', 'issue-view.html'), 'utf8');
    if (id) {
      let issue = null;
      if (dbConnected) {
        issue = await ArchiveIssue.findById(id).catch(() => null);
      } else {
        issue = memoryArchives.find((i) => i._id === id) || null;
      }
      if (issue) {
        const firstArt = (issue.articles && issue.articles[0]) ? issue.articles[0] : null;
        const ogTitle = firstArt ? firstArt.title : issue.title;
        const ogDesc = firstArt
          ? `${issue.title} — ${firstArt.authors}`
          : `Published: ${issue.publishedDate || ''} | Acta Biomedica Atenei Parmensis`;
        const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
        const baseUrl = `${proto}://${req.get('host')}`;

        html = html
          .replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(ogTitle)} | Acta Biomedica Atenei Parmensis</title>`)
          .replace(/<meta property="og:title" content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${esc(ogTitle)}" />`)
          .replace(/<meta property="og:description" content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${esc(ogDesc)}" />`)
          .replace(/<meta property="og:image" content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${baseUrl}/assets/images/cover_en.png" />`);
      }
    }
    return res.send(html);
  } catch {
    next();
  }
});

app.get(['/issue/archives', '/issue/archives.html'], (req, res) => {
  return res.redirect(301, '/pages/archives');
});

app.get('/issue/:slug', (req, res) => {
  res.sendFile(path.join(__dirname, 'pages', 'issue-view.html'));
});

app.use((req, res, next) => {
  if (req.method === 'GET' && req.path.endsWith('.html')) {
    const cleanPath = req.path === '/index.html' ? '/' : req.path.slice(0, -5);
    const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
    return res.redirect(301, cleanPath + qs);
  }
  next();
});
app.use(express.static(path.join(__dirname), { extensions: ['html'] }));

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    cb(null, allowed.includes(file.mimetype));
  }
});

// Prevent indexing of admin routes
app.use('/admin', (req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

// Mount SEO routes (SSR /issue/:slug, /article/:slug, 301 redirects, /sitemap.xml)
app.use(createSeoRouter({
  getDbConnected: () => dbConnected,
  getMemoryArchives: () => memoryArchives,
  getMemoryArticles: () => memoryArticles
}));

let dbConnected = false;

// In-memory fallback when local MongoDB is not running yet
let memoryArticles = [
  {
    _id: 'mem-1',
    title: 'Inflamed blood, indifferent clot: systemic inflammatory indices do not track thrombus density on non-contrast CT in cerebral venous sinus thrombosis',
    doi: 'https://doi.org/10.23750/abm.2026.20131',
    authors: 'Ishmah Khairina, Muhammad Yunus Amran, Andi Kurnia Bintang, Isra Wahid, Muhammad Akbar, Mimi Lotisna, Faisal Budisasmita Paturungi Parawansa',
    articleId: '20131',
    section: 'ONLINE FIRST',
    pdfUrl: '',
    abstract: ''
  },
  {
    _id: 'mem-2',
    title: 'Global variation in childhood protein intake and its interpretation',
    doi: 'https://doi.org/10.23750/abm.2027.20080',
    authors: 'Ashraf T Soliman',
    articleId: '20080',
    section: 'ONLINE FIRST',
    pdfUrl: '',
    abstract: ''
  },
  {
    _id: 'mem-3',
    title: 'Generalized Lipodystrophy Masquerading as Severe Malnutrition in an Adolescent with Diabetes Mellitus: A Case Report',
    doi: 'https://doi.org/10.23750/abm.2027.20009',
    authors: 'Tyas Maslakhatien Nuzula, Raditya Bayu Erlangga, Rayi Kurnia Perwitasari, Yuni Hisbiyah, Muhammad Faizi, Nur Rochmah',
    articleId: '20009',
    section: 'ONLINE FIRST',
    pdfUrl: '',
    abstract: ''
  },
  {
    _id: 'mem-4',
    title: 'The Ideal Female Buttocks: An Integrated Geometric Framework for Aesthetic Analysis and Preoperative Planning as suggested by Classical Art',
    doi: 'https://doi.org/10.23750/abm.2027.20000',
    authors: 'Edoardo Raposio, Ilaria Baldelli, Andrea Antonini',
    articleId: '20000',
    section: 'ONLINE FIRST',
    pdfUrl: '',
    abstract: ''
  }
];

let memoryJournalInfo = {
  editorInChief: 'Maurizio Vanelli',
  language: 'English',
  frequency: '6 issues/year',
  issn: '0392-4203',
  eIssn: '2531-6745',
  citeScore: '2.8 (68th centile)',
  snip: '0.679',
  sjr: '0.427',
  indexedIn: 'Scopus, SJR, Portico, EMBASE, Elsevier BioBASE, Bibliovigilance, Biosis, Europe PMC, Google Scholar',
  metricsPeriod: 'In the last 6 months (From January to June 2026):',
  submissionToDecisionDays: '3',
  submissionToAcceptanceDays: '31',
  rejectionRate: '72%',
  acceptanceRate: '28%',
  heroCiteScore: 'CiteScore 2025: 2.8',
  heroDescription: 'Acta Biomedica (ActaBioMed) is an international Journal on Clinical and Surgical Aspects of Medicine, peer-reviewed, open access, bi-monthly. The Journal publishes international scientific activities from Mediterranean, Middle Eastern and Asian countries, but contributions from other countries are also welcome.'
};

let memoryLatestArticles = [
  { _id: 'la-1', title: 'Sociodemographic factors and intestinal inflammation biomarkers associated with stunting in children from East Nusa Tenggara, Indonesia', authors: 'Alpha Fardah Athiyyah, Reza Gunadi Ranuh, Andy Darma et al.', date: '30-10-2026', url: '#' },
  { _id: 'la-2', title: 'Real-time transthoracic three-dimensional echocardiography versus two-dimensional transthoracic echocardiography in the assessment of secondum type atrial septal defect in pediatrics', authors: 'Rawan Eldeeb, Osama Toulba, Raghda El Sheikh et al.', date: '30-10-2026', url: '#' },
  { _id: 'la-3', title: 'Fatal septic shock caused by axially torsed Meckel\'s diverticulum: A rare convergence of obstruction and necrotizing colitis', authors: 'To Uyen Pham, Minh Tri Huynh, Thanh Tan Vo et al.', date: '30-10-2026', url: '#' }
];

let memoryLatestIssues = [
  { _id: 'li-1', title: 'Latest issue - ABM 3/2026', url: 'pages/issues.html' },
  { _id: 'li-2', title: 'Latest issue - ABM 2/2026', url: 'pages/issues.html' }
];

let memoryKeywords = [
  'breast cancer', 'pi-rads v2.1', 'metabolic syndrome', 'air quality',
  'oncology nursing', 'bone metastases', 'cancer symptoms', 'sars-cov-2',
  'prostate cancer', 'metabolic cardiomyopathy', 'satisfaction', 'education'
];

let memoryArchives = [
  {
    _id: 'arch-1',
    title: 'Vol. 97 No. 6 (2026)',
    slug: 'vol-97-no-6-2026',
    publishedDate: '15-12-2026',
    coverPdfUrl: '',
    articles: [
      {
        _id: 'arch-art-1',
        title: 'Inflamed blood, indifferent clot: systemic inflammatory indices do not track thrombus density on non-contrast CT in cerebral venous sinus thrombosis',
        slug: 'inflamed-blood-indifferent-clot-systemic-inflammatory-indices-do-not-track-thrombus',
        doi: 'https://doi.org/10.23750/abm.2026.20131',
        authors: 'Ishmah Khairina, Muhammad Yunus Amran, Andi Kurnia Bintang, Isra Wahid, Muhammad Akbar, Mimi Lotisna',
        section: 'ORIGINAL RESEARCH ARTICLE',
        pdfUrl: ''
      }
    ]
  }
];

async function seedDatabase() {
  const adminUser = 'mattioli_admin';
  const adminPass = 'ActaBio#2026!Secure';
  const adminExists = await Admin.findOne({ username: adminUser });
  if (!adminExists) {
    const passwordHash = await bcrypt.hash(adminPass, 10);
    await Admin.create({ username: adminUser, passwordHash });
  }

  const infoExists = await JournalInfo.findOne();
  if (!infoExists) {
    await JournalInfo.create(memoryJournalInfo);
  }

  const articleCount = await Article.countDocuments();
  if (articleCount === 0) {
    await Article.insertMany(memoryArticles.map(({ _id, ...rest }) => rest));
  }

  const defaultArchiveVolumes = [
    { title: 'Vol. 97 No. 6 (2026)', publishedDate: '15-12-2026', coverPdfUrl: '' },
    { title: 'Vol. 97 No. 5 (2026)', publishedDate: '30-10-2026', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2026/10/00-COVER-ACTA-5-26.pdf' },
    { title: 'Vol. 97 No. 4 (2026)', publishedDate: '30-08-2026', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2026/08/00-COVER-ACTA-4-26.pdf' },
    { title: 'Vol. 97 No. 3 (2026)', publishedDate: '30-06-2026', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2026/06/00-COVER-ACTA-3-26.pdf' },
    { title: 'Vol. 97 No. 2 (2026)', publishedDate: '30-04-2026', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2026/04/00-COVER-ACTA-2-26.pdf' },
    { title: 'Vol. 97 No. 1 (2026)', publishedDate: '28-02-2026', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2026/02/00-COVER-ACTA-1-26.pdf' },
    { title: 'Vol. 96 No. 6 (2025)', publishedDate: '15-12-2025', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2025/12/00-COVER-ACTA-6-25.pdf' },
    { title: 'Vol. 96 No. 5 (2025)', publishedDate: '30-10-2025', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2025/10/00-COVER-ACTA-5-25.pdf' },
    { title: 'Vol. 96 No. 4 (2025)', publishedDate: '30-08-2025', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2025/08/00-COVER-ACTA-4-25.pdf' },
    { title: 'Vol. 96 No. 3 (2025)', publishedDate: '30-06-2025', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2025/06/00-COVER-ACTA-3-25.pdf' },
    { title: 'Vol. 96 No. 2 (2025)', publishedDate: '30-04-2025', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2025/04/00-COVER-ACTA-2-25.pdf' },
    { title: 'Vol. 96 No. 1 (2025)', publishedDate: '01-03-2025', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2025/03/00-COVER-ACTA-1-25.pdf' },
    { title: 'Vol. 95 No. 6 (2024)', publishedDate: '15-12-2024', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2024/12/00-cover-ABM-6-24.pdf' },
    { title: 'Vol. 95 No. 5 (2024)', publishedDate: '30-10-2024', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2024/10/00-cover-ABM-5-24.pdf' },
    { title: 'Vol. 95 No. 4 (2024)', publishedDate: '30-08-2024', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2024/08/cover-ABM-4-24.pdf' },
    { title: 'Vol. 95 No. 3 (2024)', publishedDate: '30-06-2024', coverPdfUrl: 'http://mattiolihealth.com/wp-content/uploads/2024/06/00-cover-ABM-3-24.pdf' },
    { title: 'Vol. 95 No. 2 (2024)', publishedDate: '30-04-2024', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2024/04/00-cover-ABM-2-24.pdf' },
    { title: 'Vol. 95 No. 1 (2024)', publishedDate: '28-02-2024', coverPdfUrl: '' },
    { title: 'Vol. 94 No. 6 (2023)', publishedDate: '15-12-2023', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2023/12/cover-ABM-6-2023.pdf' },
    { title: 'Vol. 94 No. 5 (2023)', publishedDate: '30-10-2023', coverPdfUrl: 'https://mattiolihealth.com/wp-content/uploads/2023/10/cover-ABM-5-2023.pdf' }
  ];

  const existingArchiveCount = await ArchiveIssue.countDocuments();
  if (existingArchiveCount === 0) {
    for (const vol of defaultArchiveVolumes) {
      await ArchiveIssue.create({ ...vol, articles: [] });
    }
  }
}

mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 3000 })
  .then(async () => {
    dbConnected = true;
    console.log('Connected to MongoDB:', MONGO_URI);
    await seedDatabase();
  })
  .catch((err) => {
    dbConnected = false;
    console.warn('MongoDB not reachable on', MONGO_URI, '- running with in-memory fallback. Error:', err.message);
  });

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Health & DB status
app.get('/api/health', (req, res) => {
  res.json({ ok: true, dbConnected, mode: dbConnected ? 'mongodb' : 'in-memory' });
});

// Auth routes
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required' });
  }

  if (dbConnected) {
    const admin = await Admin.findOne({ username });
    if (!admin) return res.status(401).json({ error: 'Invalid credentials' });
    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ id: admin._id, username: admin.username, role: admin.role }, JWT_SECRET, { expiresIn: '24h' });
    return res.json({ token, user: { username: admin.username, role: admin.role } });
  }

  // Fallback auth when MongoDB is offline
  if (username === 'mattioli_admin' && password === 'ActaBio#2026!Secure') {
    const token = jwt.sign({ id: 'mem-admin', username: 'mattioli_admin', role: 'admin' }, JWT_SECRET, { expiresIn: '24h' });
    return res.json({ token, user: { username: 'mattioli_admin', role: 'admin' } });
  }
  return res.status(401).json({ error: 'Invalid credentials' });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  res.json({ user: req.user });
});

// Articles routes
app.get('/api/articles', async (req, res) => {
  if (dbConnected) {
    const articles = await Article.find().sort({ createdAt: -1 });
    return res.json(articles);
  }
  return res.json(memoryArticles);
});

app.post('/api/articles', authMiddleware, async (req, res) => {
  const { title, doi, authors, articleId, section, imageUrl, pdfUrl, abstract } = req.body || {};
  if (!title || !doi || !authors || !articleId) {
    return res.status(400).json({ error: 'Title, DOI, Authors, and Article ID are required' });
  }

  if (dbConnected) {
    const created = await Article.create({ title, doi, authors, articleId, section: section || 'ONLINE FIRST', imageUrl: imageUrl || '', pdfUrl: pdfUrl || '', abstract: abstract || '' });
    return res.status(201).json(created);
  }

  const created = { _id: 'mem-' + Date.now(), title, doi, authors, articleId, section: section || 'ONLINE FIRST', imageUrl: imageUrl || '', pdfUrl: pdfUrl || '', abstract: abstract || '' };
  memoryArticles.unshift(created);
  return res.status(201).json(created);
});

app.put('/api/articles/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  if (dbConnected) {
    const updated = await Article.findByIdAndUpdate(id, req.body, { new: true });
    if (!updated) return res.status(404).json({ error: 'Article not found' });
    return res.json(updated);
  }

  const idx = memoryArticles.findIndex((a) => a._id === id);
  if (idx === -1) return res.status(404).json({ error: 'Article not found' });
  memoryArticles[idx] = { ...memoryArticles[idx], ...req.body };
  return res.json(memoryArticles[idx]);
});

app.delete('/api/articles/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  if (dbConnected) {
    const deleted = await Article.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: 'Article not found' });
    return res.json({ ok: true });
  }

  const idx = memoryArticles.findIndex((a) => a._id === id);
  if (idx === -1) return res.status(404).json({ error: 'Article not found' });
  memoryArticles.splice(idx, 1);
  return res.json({ ok: true });
});

// Journal Info routes
app.get('/api/journal-info', async (req, res) => {
  if (dbConnected) {
    let info = await JournalInfo.findOne();
    if (!info) info = await JournalInfo.create(memoryJournalInfo);
    return res.json(info);
  }
  return res.json(memoryJournalInfo);
});

app.put('/api/journal-info', authMiddleware, async (req, res) => {
  if (dbConnected) {
    let info = await JournalInfo.findOne();
    if (!info) {
      info = await JournalInfo.create(req.body);
    } else {
      Object.assign(info, req.body);
      await info.save();
    }
    return res.json(info);
  }

  memoryJournalInfo = { ...memoryJournalInfo, ...req.body };
  return res.json(memoryJournalInfo);
});

// Latest Articles (Sidebar)
app.get('/api/latest-articles', (req, res) => res.json(memoryLatestArticles));
app.post('/api/latest-articles', authMiddleware, (req, res) => {
  const { title, authors, date, url } = req.body || {};
  if (!title || !authors || !date) return res.status(400).json({ error: 'Title, Authors, and Date are required' });
  const item = { _id: 'la-' + Date.now(), title, authors, date, url: url || '#' };
  memoryLatestArticles.unshift(item);
  res.status(201).json(item);
});
app.delete('/api/latest-articles/:id', authMiddleware, (req, res) => {
  memoryLatestArticles = memoryLatestArticles.filter((x) => x._id !== req.params.id);
  res.json({ ok: true });
});

// Latest Issues
app.get('/api/latest-issues', (req, res) => res.json(memoryLatestIssues));
app.post('/api/latest-issues', authMiddleware, (req, res) => {
  const { title, url } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Issue title is required' });
  const item = { _id: 'li-' + Date.now(), title, url: url || 'pages/issues.html' };
  memoryLatestIssues.unshift(item);
  res.status(201).json(item);
});
app.delete('/api/latest-issues/:id', authMiddleware, (req, res) => {
  memoryLatestIssues = memoryLatestIssues.filter((x) => x._id !== req.params.id);
  res.json({ ok: true });
});

// Keywords
app.get('/api/keywords', (req, res) => res.json(memoryKeywords));
app.put('/api/keywords', authMiddleware, (req, res) => {
  const { keywords } = req.body || {};
  if (Array.isArray(keywords)) {
    memoryKeywords = keywords.map((k) => String(k).trim()).filter(Boolean);
  }
  res.json(memoryKeywords);
});

// PDF Upload (stored in MongoDB so files persist across Render restarts)
app.post('/api/upload-pdf', authMiddleware, upload.single('pdf'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  if (dbConnected) {
    const saved = await UploadedFile.create({
      filename: req.file.originalname,
      contentType: req.file.mimetype || 'application/pdf',
      data: req.file.buffer
    });
    return res.json({ url: '/api/files/' + saved._id });
  }
  const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
  const fname = Date.now() + '-' + safeName;
  fs.writeFileSync(path.join(uploadsDir, fname), req.file.buffer);
  res.json({ url: '/uploads/' + fname });
});

app.get('/api/files/:id', async (req, res) => {
  if (!dbConnected) return res.status(404).send('File not found');
  const file = await UploadedFile.findById(req.params.id);
  if (!file) return res.status(404).send('File not found');
  res.setHeader('Content-Type', file.contentType || 'application/pdf');
  res.setHeader('Content-Disposition', 'inline; filename="' + encodeURIComponent(file.filename) + '"');
  res.send(file.data);
});

// Image Upload (OG / Social Preview)
app.post('/api/upload-image', authMiddleware, imageUpload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Invalid image file (JPG, PNG, WEBP up to 5MB)' });
  res.json({ url: '/uploads/' + req.file.filename });
});

// Archive Issues & Issue Articles
app.get('/api/archives', async (req, res) => {
  if (dbConnected) {
    const issues = await ArchiveIssue.find().sort({ createdAt: -1 });
    return res.json(issues);
  }
  res.json(memoryArchives);
});

app.get('/api/archives/:id', async (req, res) => {
  if (dbConnected) {
    const issue = await ArchiveIssue.findById(req.params.id);
    if (!issue) return res.status(404).json({ error: 'Issue not found' });
    return res.json(issue);
  }
  const issue = memoryArchives.find((i) => i._id === req.params.id);
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  res.json(issue);
});

app.post('/api/archives', authMiddleware, async (req, res) => {
  const { title, slug, publishedDate, coverPdfUrl, seoTitle, seoDescription, seoKeywords, ogTitle, ogDescription, ogImage, canonicalUrl } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Issue title is required' });
  if (dbConnected) {
    const existing = await ArchiveIssue.find().select('slug').lean();
    const used = new Set(existing.map((i) => i.slug).filter(Boolean));
    const finalSlug = makeUniqueSlug(slug || title, used);
    const created = await ArchiveIssue.create({
      title,
      slug: finalSlug,
      publishedDate: publishedDate || '15-12-2026',
      coverPdfUrl: coverPdfUrl || '',
      seoTitle: seoTitle || '',
      seoDescription: seoDescription || '',
      seoKeywords: seoKeywords || '',
      ogTitle: ogTitle || '',
      ogDescription: ogDescription || '',
      ogImage: ogImage || '',
      canonicalUrl: canonicalUrl || '',
      articles: []
    });
    return res.status(201).json(created);
  }
  const used = new Set(memoryArchives.map((i) => i.slug).filter(Boolean));
  const finalSlug = makeUniqueSlug(slug || title, used);
  const created = { _id: 'arch-' + Date.now(), title, slug: finalSlug, publishedDate: publishedDate || '15-12-2026', coverPdfUrl: coverPdfUrl || '', seoTitle, seoDescription, seoKeywords, ogTitle, ogDescription, ogImage, canonicalUrl, articles: [] };
  memoryArchives.unshift(created);
  res.status(201).json(created);
});

app.put('/api/archives/:id', authMiddleware, async (req, res) => {
  if (dbConnected) {
    const updated = await ArchiveIssue.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ error: 'Issue not found' });
    return res.json(updated);
  }
  const idx = memoryArchives.findIndex((i) => i._id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Issue not found' });
  memoryArchives[idx] = { ...memoryArchives[idx], ...req.body };
  res.json(memoryArchives[idx]);
});

app.delete('/api/archives/:id', authMiddleware, async (req, res) => {
  if (dbConnected) {
    const deleted = await ArchiveIssue.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Issue not found' });
    return res.json({ ok: true });
  }
  memoryArchives = memoryArchives.filter((i) => i._id !== req.params.id);
  res.json({ ok: true });
});

app.post('/api/archives/:id/articles', authMiddleware, async (req, res) => {
  const { title, slug, doi, authors, publishedDate, authorDetails, section, pdfUrl, abstract, keywords, authorBios, references, seoTitle, seoDescription, seoKeywords, ogTitle, ogDescription, ogImage, canonicalUrl } = req.body || {};
  if (!title || !authors) {
    return res.status(400).json({ error: 'Title and Authors are required' });
  }
  if (dbConnected) {
    const issue = await ArchiveIssue.findById(req.params.id);
    if (!issue) return res.status(404).json({ error: 'Issue not found' });
    const allIssues = await ArchiveIssue.find().select('articles.slug').lean();
    const used = new Set();
    allIssues.forEach((i) => (i.articles || []).forEach((a) => { if (a.slug) used.add(a.slug); }));
    const finalSlug = makeUniqueSlug(slug || title, used);
    issue.articles.push({
      title,
      slug: finalSlug,
      doi,
      authors,
      publishedDate: publishedDate || '',
      authorDetails: authorDetails || '',
      section: section || 'ORIGINAL RESEARCH ARTICLE',
      pdfUrl: pdfUrl || '',
      abstract: abstract || '',
      keywords: keywords || '',
      authorBios: authorBios || '',
      references: references || '',
      seoTitle: seoTitle || '',
      seoDescription: seoDescription || '',
      seoKeywords: seoKeywords || '',
      ogTitle: ogTitle || '',
      ogDescription: ogDescription || '',
      ogImage: ogImage || '',
      canonicalUrl: canonicalUrl || ''
    });
    await issue.save();
    return res.status(201).json(issue);
  }
  const issue = memoryArchives.find((i) => i._id === req.params.id);
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  const used = new Set();
  memoryArchives.forEach((i) => (i.articles || []).forEach((a) => { if (a.slug) used.add(a.slug); }));
  const finalSlug = makeUniqueSlug(slug || title, used);
  issue.articles.push({ _id: 'arch-art-' + Date.now(), title, slug: finalSlug, doi, authors, section: section || 'ORIGINAL RESEARCH ARTICLE', pdfUrl: pdfUrl || '', abstract: abstract || '', seoTitle, seoDescription, seoKeywords, ogTitle, ogDescription, ogImage, canonicalUrl });
  res.status(201).json(issue);
});

app.put('/api/archives/:id/articles/:articleId', authMiddleware, async (req, res) => {
  const { title, slug, doi, authors, publishedDate, authorDetails, section, pdfUrl, abstract, keywords, authorBios, references, seoTitle, seoDescription, seoKeywords, ogTitle, ogDescription, ogImage, canonicalUrl } = req.body || {};
  if (dbConnected) {
    const issue = await ArchiveIssue.findById(req.params.id);
    if (!issue) return res.status(404).json({ error: 'Issue not found' });
    const art = (issue.articles || []).find((a) => String(a._id) === req.params.articleId);
    if (!art) return res.status(404).json({ error: 'Article not found' });

    if (title !== undefined) art.title = title;
    if (doi !== undefined) art.doi = doi;
    if (authors !== undefined) art.authors = authors;
    if (authorDetails !== undefined) art.authorDetails = authorDetails;
    if (section !== undefined) art.section = section;
    if (pdfUrl !== undefined) art.pdfUrl = pdfUrl;
    if (abstract !== undefined) art.abstract = abstract;
    if (keywords !== undefined) art.keywords = keywords;
    if (authorBios !== undefined) art.authorBios = authorBios;
    if (references !== undefined) art.references = references;
    if (seoTitle !== undefined) art.seoTitle = seoTitle;
    if (seoDescription !== undefined) art.seoDescription = seoDescription;
    if (seoKeywords !== undefined) art.seoKeywords = seoKeywords;
    if (ogTitle !== undefined) art.ogTitle = ogTitle;
    if (ogDescription !== undefined) art.ogDescription = ogDescription;
    if (ogImage !== undefined) art.ogImage = ogImage;
    if (canonicalUrl !== undefined) art.canonicalUrl = canonicalUrl;
    if (slug && slug !== art.slug) {
      const allIssues = await ArchiveIssue.find().select('articles.slug').lean();
      const used = new Set();
      allIssues.forEach((i) => (i.articles || []).forEach((a) => {
        if (a.slug && String(a._id) !== req.params.articleId) used.add(a.slug);
      }));
      art.slug = makeUniqueSlug(slug, used);
    }
    await issue.save();
    return res.json(issue);
  }
  const issue = memoryArchives.find((i) => i._id === req.params.id);
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  const art = (issue.articles || []).find((a) => String(a._id) === req.params.articleId);
  if (!art) return res.status(404).json({ error: 'Article not found' });
  Object.assign(art, req.body || {});
  res.json(issue);
});

app.delete('/api/archives/:id/articles/:articleId', authMiddleware, async (req, res) => {
  if (dbConnected) {
    const issue = await ArchiveIssue.findById(req.params.id);
    if (!issue) return res.status(404).json({ error: 'Issue not found' });
    issue.articles = issue.articles.filter((a) => String(a._id) !== req.params.articleId);
    await issue.save();
    return res.json(issue);
  }
  const issue = memoryArchives.find((i) => i._id === req.params.id);
  if (!issue) return res.status(404).json({ error: 'Issue not found' });
  issue.articles = issue.articles.filter((a) => String(a._id) !== req.params.articleId);
  res.json(issue);
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
