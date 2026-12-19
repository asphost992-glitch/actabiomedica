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
    const authorsListHtml = article.authorDetails
      ? String(article.authorDetails).split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
          const [name, aff, orcid] = line.split('|').map((s) => s.trim());
          return `<li>${name ? `<span class="name">${escapeHtml(name)}</span>` : ''}${aff ? `<span class="affiliation">${escapeHtml(aff)}</span>` : ''}${orcid ? `<span class="orcid"><a href="${escapeHtml(orcid)}" target="_blank" rel="noopener">${escapeHtml(orcid)}</a></span>` : ''}</li>`;
        }).join('')
      : String(article.authors || '').split(',').map((a) => a.trim()).filter(Boolean)
          .map((name) => `<li><span class="name">${escapeHtml(name)}</span></li>`).join('');
    const articleHtml = `
      <article class="obj_article_details">
        <div class="d-md-flex">
          <div class="main_entry">
            <section class="item">
              <h3 class="page_title">${escapeHtml(article.title)}</h3>
            </section>
            <section class="item authors">
              <h2 class="pkp_screen_reader">Authors</h2>
              <ul class="authors">${authorsListHtml}</ul>
            </section>
            ${article.keywords ? `<section class="item keywords"><h4 class="_label">Keywords</h4><p class="value">${escapeHtml(article.keywords)}</p></section>` : ''}
            ${article.abstract ? `<section class="item abstract"><h4 class="_label">Abstract</h4><p>${escapeHtml(article.abstract).replace(/\n/g, '<br>')}</p></section>` : ''}
            ${article.authorBios ? `<section class="item author_bios"><h4 class="_label">Author Biographies</h4><p>${escapeHtml(article.authorBios).replace(/\n/g, '<br>')}</p></section>` : ''}
            ${article.references ? `<section class="item references"><h4 class="_label">References</h4><div class="value">${escapeHtml(article.references).replace(/\n/g, '<br>')}</div></section>` : ''}
          </div>
          <div class="entry_details">
            ${pdfFullUrl ? `<div class="item galleys"><h2 class="pkp_screen_reader">Downloads</h2><ul class="value galleys_links"><li><a class="obj_galley_link btn btn-primary pdf" href="${escapeHtml(pdfFullUrl)}" target="_blank" rel="noopener">PDF</a></li></ul></div>` : ''}
            ${issue ? `<div class="item published"><section class="sub_item"><h2 class="label">Published</h2><div class="value"><span>${escapeHtml(issue.publishedDate || '')}</span></div></section></div>` : ''}
            ${issue ? `<div class="item issue"><section class="sub_item"><h2 class="label">Issue</h2><div class="value"><a class="title" href="/issue/${encodeURIComponent(issue.slug)}">${escapeHtml(issue.title)}</a></div></section><section class="sub_item"><h2 class="label">Section</h2><div class="value">${escapeHtml(article.section || 'ORIGINAL RESEARCH ARTICLE')}</div></section></div>` : ''}
            ${article.citationText ? `<div class="item citation"><section class="sub_item citation_display"><h2 class="label">How to Cite</h2><div class="value">${escapeHtml(article.citationText)}</div></section></div>` : ''}
            <div class="item copyright">
              <h2 class="label">License</h2>
              <p>This work is licensed under a <a rel="license" href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener">Creative Commons Attribution-NonCommercial 4.0 International License</a>.</p>
            </div>
            <div class="item">
              <h2 class="label">Share</h2>
              <div class="share-box">
                <a class="share-btn share-wa" href="https://wa.me/?text=${encodedTitle}%20${encodedUrl}" target="_blank" rel="noopener">WhatsApp</a>
                <a class="share-btn share-fb" href="https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}" target="_blank" rel="noopener">Facebook</a>
                <a class="share-btn share-li" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}" target="_blank" rel="noopener">LinkedIn</a>
                <button type="button" id="copyLinkBtn" class="share-btn share-cp" onclick="copyArticleLink('${escapeHtml(canonical)}')">Copy Link</button>
              </div>
            </div>
          </div>
        </div>
      </article>`;

    let html = fs.readFileSync(path.join(__dirname, '..', 'pages', 'article-view.html'), 'utf8');
    html = injectHeadMetadata(html, metaBlock)
      .replace('<h1 id="heroArticleTitle" data-aos="fade-up" data-aos-delay="">Inflamed blood, indifferent clot: systemic inflammatory indices do not track thrombus density on non-contrast CT in cerebral venous sinus thrombosis</h1>', `<h1 id="heroArticleTitle" data-aos="fade-up" data-aos-delay="">${escapeHtml(article.title)}</h1>`)
      .replace('<span id="bcSection" aria-current="page">ORIGINAL RESEARCH ARTICLE</span>', `<span id="bcSection" aria-current="page">${escapeHtml(article.section || 'ORIGINAL RESEARCH ARTICLE')}</span>`)
      .replace(/<article class="obj_article_details">[\s\S]*?<\/article>/, articleHtml);

    if (issue) {
      html = html.replace(
        '<a id="bcIssueLink" href="archives.html">Issue</a>',
        `<a id="bcIssueLink" href="/issue/${encodeURIComponent(issue.slug)}">${escapeHtml(issue.title)}</a>`
      );
    }

    return res.send(html);
  });

  router.get('/api/public/article/:slug', async (req, res) => {
    try {
      const found = await findArticleBySlug(req.params.slug);
      if (!found || !found.article) return res.status(404).json({ error: 'Article not found' });
      const { article, issue } = found;
      return res.json({ article, issue: issue ? { title: issue.title, slug: issue.slug, publishedDate: issue.publishedDate } : null });
    } catch (e) {
      return res.status(500).json({ error: 'Failed to load article' });
    }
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
