const express = require('express');
const fs = require('fs');
const path = require('path');
const ArchiveIssue = require('../models/ArchiveIssue');
const Article = require('../models/Article');
const {
  escapeHtml,
  getBaseUrl,
  resolveImageUrl,
  buildMetaTags,
  injectHeadMetadata
} = require('../utils/seoRenderer');

function createSeoRouter({ getDbConnected, getMemoryArchives, getMemoryArticles }) {
  const router = express.Router();

  async function findIssueBySlug(slug) {
    if (getDbConnected()) {
      return ArchiveIssue.findOne({ slug }).catch(() => null);
    }
    return getMemoryArchives().find((i) => i.slug === slug) || null;
  }

  async function findIssueById(id) {
    if (getDbConnected()) {
      return ArchiveIssue.findById(id).catch(() => null);
    }
    return getMemoryArchives().find((i) => i._id === id) || null;
  }

  async function findArticleBySlug(slug) {
    if (getDbConnected()) {
      const issue = await ArchiveIssue.findOne({ 'articles.slug': slug }).catch(() => null);
      if (issue) {
        const art = (issue.articles || []).find((a) => a.slug === slug);
        if (art) return { article: art, issue };
      }
      const standalone = await Article.findOne({ slug }).catch(() => null);
      if (standalone) return { article: standalone, issue: null };
      return null;
    }
    for (const issue of getMemoryArchives()) {
      const art = (issue.articles || []).find((a) => a.slug === slug);
      if (art) return { article: art, issue };
    }
    const standalone = getMemoryArticles().find((a) => a.slug === slug);
    return standalone ? { article: standalone, issue: null } : null;
  }

  // 301 Redirects from old URLs to new SEO-friendly URLs
  router.get(['/pages/issue-view', '/pages/issue-view.html'], async (req, res) => {
    const id = req.query.id;
    if (!id) return res.redirect(301, '/archives');
    const issue = await findIssueById(id);
    if (!issue || !issue.slug) return res.status(404).send('Issue not found');
    return res.redirect(301, `/issue/${encodeURIComponent(issue.slug)}`);
  });

  router.get(['/pages/archives', '/pages/archives.html'], (req, res) => res.redirect(301, '/archives'));
  router.get(['/pages/about', '/pages/about.html'], (req, res) => res.redirect(301, '/about'));
  router.get(['/pages/editorial-team', '/pages/editorial-team.html'], (req, res) => res.redirect(301, '/editorial-board'));
  router.get(['/pages/announcements', '/pages/announcements.html'], (req, res) => res.redirect(301, '/announcements'));
  router.get(['/pages/contact', '/pages/contact.html'], (req, res) => res.redirect(301, '/contact'));

  // Clean public page routes
  const staticPageMap = {
    '/archives': 'archives.html',
    '/about': 'about.html',
    '/editorial-board': 'editorial-team.html',
    '/announcements': 'announcements.html',
    '/contact': 'contact.html'
  };

  Object.entries(staticPageMap).forEach(([routePath, fileName]) => {
    router.get(routePath, (req, res) => {
      const filePath = path.join(__dirname, '..', 'pages', fileName);
      if (!fs.existsSync(filePath)) return res.status(404).send('Page not found');
      res.sendFile(filePath);
    });
  });

  // SSR Issue Page: /issue/:slug
  router.get('/issue/:slug', async (req, res) => {
    const issue = await findIssueBySlug(req.params.slug);
    if (!issue) return res.status(404).send('<h1>404 - Issue Not Found</h1>');

    const baseUrl = getBaseUrl(req);
    const canonical = issue.canonicalUrl || `${baseUrl}/issue/${encodeURIComponent(issue.slug)}`;
    const articles = issue.articles || [];
    const firstArt = articles[0] || null;
    const defaultIssueTitle = articles.length === 1 && firstArt ? firstArt.title : issue.title;
    const seoTitle = issue.seoTitle || defaultIssueTitle;
    const seoDesc = issue.seoDescription || (firstArt
      ? `${issue.title} — ${firstArt.authors || firstArt.title}`
      : `Published ${issue.publishedDate || ''} in Acta Biomedica Atenei Parmensis.`);
    const ogImage = resolveImageUrl(issue.ogImage || (firstArt && firstArt.ogImage), baseUrl);

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'PublicationIssue',
          name: issue.title,
          datePublished: issue.publishedDate || '',
          url: canonical,
          isPartOf: {
            '@type': 'Periodical',
            name: 'Acta Biomedica Atenei Parmensis',
            issn: ['0392-4203', '2531-6745']
          }
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
            { '@type': 'ListItem', position: 2, name: 'Archives', item: `${baseUrl}/archives` },
            { '@type': 'ListItem', position: 3, name: issue.title, item: canonical }
          ]
        },
        {
          '@type': 'Organization',
          name: 'Mattioli 1885 srl',
          url: baseUrl
        }
      ]
    };

    const metaBlock = buildMetaTags({
      title: seoTitle,
      description: seoDesc,
      keywords: issue.seoKeywords || 'Acta Biomedica, Medical Journal, Open Access',
      canonicalUrl: canonical,
      ogTitle: issue.ogTitle || seoTitle,
      ogDescription: issue.ogDescription || seoDesc,
      ogImage,
      ogType: 'website',
      ogUrl: canonical,
      jsonLd
    });

    let html = fs.readFileSync(path.join(__dirname, '..', 'pages', 'issue-view.html'), 'utf8');
    html = injectHeadMetadata(html, metaBlock);
    return res.send(html);
  });

  // SSR Article Page: /article/:slug
  router.get('/article/:slug', async (req, res) => {
    const found = await findArticleBySlug(req.params.slug);
    if (!found) return res.status(404).send('<h1>404 - Article Not Found</h1>');

    const { article, issue } = found;
    const baseUrl = getBaseUrl(req);
    const canonical = article.canonicalUrl || `${baseUrl}/article/${encodeURIComponent(article.slug)}`;
    const seoTitle = article.seoTitle || `${article.title} | Acta Biomedica Atenei Parmensis`;
    const seoDesc = article.seoDescription || article.abstract || `${article.title} — ${article.authors}`;
    const ogImage = resolveImageUrl(article.ogImage || article.imageUrl, baseUrl);
    const pdfFullUrl = article.pdfUrl
      ? (article.pdfUrl.startsWith('/') ? `${baseUrl}${article.pdfUrl}` : article.pdfUrl)
      : '';

    const citations = [
      { name: 'citation_title', content: article.title },
      { name: 'citation_journal_title', content: 'Acta Biomedica Atenei Parmensis' },
      { name: 'citation_issn', content: '0392-4203' },
      { name: 'citation_doi', content: article.doi },
      { name: 'citation_pdf_url', content: pdfFullUrl },
      { name: 'citation_publication_date', content: issue ? issue.publishedDate : '' }
    ];
    String(article.authors || '').split(',').map((a) => a.trim()).filter(Boolean).forEach((author) => {
      citations.push({ name: 'citation_author', content: author });
    });

    const jsonLd = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ScholarlyArticle',
          headline: article.title,
          description: seoDesc,
          author: String(article.authors || '').split(',').map((a) => ({ '@type': 'Person', name: a.trim() })).filter((p) => p.name),
          isPartOf: {
            '@type': 'Periodical',
            name: 'Acta Biomedica Atenei Parmensis',
            issn: '0392-4203'
          },
          url: canonical,
          sameAs: article.doi || undefined
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
            { '@type': 'ListItem', position: 2, name: 'Archives', item: `${baseUrl}/archives` },
            ...(issue ? [{ '@type': 'ListItem', position: 3, name: issue.title, item: `${baseUrl}/issue/${encodeURIComponent(issue.slug)}` }] : []),
            { '@type': 'ListItem', position: issue ? 4 : 3, name: article.title, item: canonical }
          ]
        }
      ]
    };

    const metaBlock = buildMetaTags({
      title: seoTitle,
      description: seoDesc,
      keywords: article.seoKeywords || '',
      canonicalUrl: canonical,
      ogTitle: article.ogTitle || article.title,
      ogDescription: article.ogDescription || seoDesc,
      ogImage,
      ogType: 'article',
      ogUrl: canonical,
      citations,
      jsonLd
    });

    const encodedUrl = encodeURIComponent(canonical);
    const encodedTitle = encodeURIComponent(article.title);
    const articleHtml = `
      <article class="obj_article_details">
        <h2 class="fw-bold mb-2" style="color:#b1401a;font-size:1.5rem;">${escapeHtml(article.title)}</h2>
        ${article.doi ? `<p class="mb-2"><strong>DOI:</strong> <a href="${escapeHtml(article.doi)}" target="_blank" rel="noopener" style="color:#b1401a;">${escapeHtml(article.doi)}</a></p>` : ''}
        <p class="text-muted mb-3"><strong>Authors:</strong> ${escapeHtml(article.authors)}</p>
        ${article.abstract ? `<div class="mb-4"><h3 class="h6 fw-bold text-uppercase text-muted">Abstract</h3><p>${escapeHtml(article.abstract)}</p></div>` : ''}
        ${pdfFullUrl ? `<p class="mb-4"><a href="${escapeHtml(pdfFullUrl)}" target="_blank" rel="noopener" class="btn btn-primary" style="background:#b1401a;border-color:#b1401a;"><i class="far fa-file-pdf me-1"></i> Download PDF</a></p>` : ''}
        <div class="border-top pt-3 mt-4">
          <h3 class="h6 fw-bold text-uppercase text-muted mb-2">Share This Article</h3>
          <div class="share-box">
            <a class="share-btn share-wa" href="https://wa.me/?text=${encodedTitle}%20${encodedUrl}" target="_blank" rel="noopener">WhatsApp</a>
            <a class="share-btn share-fb" href="https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}" target="_blank" rel="noopener">Facebook</a>
            <a class="share-btn share-li" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}" target="_blank" rel="noopener">LinkedIn</a>
            <a class="share-btn share-tg" href="https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}" target="_blank" rel="noopener">Telegram</a>
            <button type="button" id="copyLinkBtn" class="share-btn share-cp" onclick="copyArticleLink('${escapeHtml(canonical)}')">Copy Link</button>
          </div>
        </div>
      </article>`;

    let html = fs.readFileSync(path.join(__dirname, '..', 'pages', 'article-detail.html'), 'utf8');
    html = injectHeadMetadata(html, metaBlock)
      .replace('<h1 id="articleHeroSection">Article</h1>', `<h1 id="articleHeroSection">${escapeHtml(article.section || 'Article')}</h1>`)
      .replace('<span id="articleBreadcrumb">Article</span>', `<span id="articleBreadcrumb">${escapeHtml(article.title)}</span>`)
      .replace('<!--SSR_ARTICLE_CONTENT-->', articleHtml);

    if (issue) {
      html = html.replace(
        '<li id="breadcrumbIssueWrap" class="d-none"><a id="breadcrumbIssueLink" href="/archives">Issue</a> <span class="separator">/</span></li>',
        `<li id="breadcrumbIssueWrap"><a id="breadcrumbIssueLink" href="/issue/${encodeURIComponent(issue.slug)}">${escapeHtml(issue.title)}</a> <span class="separator">/</span></li>`
      );
    }

    return res.send(html);
  });

  // Dynamic XML Sitemap
  router.get('/sitemap.xml', async (req, res) => {
    const baseUrl = getBaseUrl(req);
    const urls = [
      `${baseUrl}/`,
      `${baseUrl}/archives`,
      `${baseUrl}/about`,
      `${baseUrl}/editorial-board`,
      `${baseUrl}/announcements`,
      `${baseUrl}/contact`
    ];

    const issues = getDbConnected()
      ? await ArchiveIssue.find().select('slug articles.slug').lean().catch(() => [])
      : getMemoryArchives();

    for (const issue of issues) {
      if (issue.slug) urls.push(`${baseUrl}/issue/${encodeURIComponent(issue.slug)}`);
      for (const art of issue.articles || []) {
        if (art.slug) urls.push(`${baseUrl}/article/${encodeURIComponent(art.slug)}`);
      }
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${escapeHtml(u)}</loc></url>`).join('\n')}\n</urlset>`;
    res.set('Content-Type', 'application/xml');
    res.send(xml);
  });

  return router;
}

module.exports = createSeoRouter;
