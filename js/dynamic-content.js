(function () {
  const API_BASE = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ? ''
    : 'https://actabiomedica.onrender.com';

  const SEED_IDS = new Set(['20131', '20080', '20009', '20000']);

  async function syncDynamicContent() {
    try {
      const articlesRes = await fetch(API_BASE + '/api/articles');
      if (articlesRes.ok) {
        const articles = await articlesRes.json();
        const customArticles = Array.isArray(articles)
          ? articles.filter((a) => !SEED_IDS.has(String(a.articleId)))
          : [];

        const isCurrentIssue = location.pathname.includes('current-issue');
        const isArchives = location.pathname.includes('archives');

        if (isCurrentIssue) {
          const heroH1 = document.querySelector('.hero-text h1');
          const crumb = document.querySelector('.cmp_breadcrumbs .current span');
          let latest = customArticles[0] || null;
          let latestIssueTitle = 'Current Issue';

          try {
            const archRes = await fetch(API_BASE + '/api/archives');
            if (archRes.ok) {
              const issues = await archRes.json();
              if (Array.isArray(issues)) {
                const withArticles = issues.filter((iss) => Array.isArray(iss.articles) && iss.articles.length > 0);
                if (withArticles.length > 0) {
                  const newestIssue = withArticles[0];
                  latestIssueTitle = newestIssue.title || 'Current Issue';
                  const art = newestIssue.articles[newestIssue.articles.length - 1];
                  latest = {
                    title: art.title,
                    authors: art.authors,
                    doi: art.doi,
                    section: art.section || 'CURRENT ISSUE',
                    slug: art.slug || art._id,
                    articleId: art._id,
                    pdfUrl: art.pdfUrl,
                    publishedDate: art.publishedDate || newestIssue.publishedDate || ''
                  };
                }
              }
            }
          } catch {}

          if (heroH1) heroH1.textContent = latestIssueTitle;
          if (crumb) crumb.textContent = latestIssueTitle;
          const pubVal = document.querySelector('.obj_issue_toc .published .value');
          if (pubVal && latest && latest.publishedDate) pubVal.textContent = latest.publishedDate;

          const sectionsEl = document.querySelector('.obj_issue_toc .sections');
          if (sectionsEl) {
            if (latest) {
              sectionsEl.innerHTML = `
                <div class="section">
                  <h2>${latest.section || 'CURRENT ISSUE'}</h2>
                  <ul class="cmp_article_list articles">
                    <li>
                      <div class="obj_article_summary">
                        <div class="title">
                          <a href="/article/${latest.slug || latest.articleId}" rel="noopener">${latest.title}</a>
                        </div>
                        ${latest.doi ? `<div class="doi" style="margin-top:4px;"><strong>DOI:</strong> <a href="${latest.doi}" target="_blank" rel="noopener">${latest.doi}</a></div>` : ''}
                        <div class="meta" style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
                          <div class="authors">${latest.authors || ''}</div>
                          <div class="pages">${latest.articleId || ''}</div>
                        </div>
                      </div>
                    </li>
                  </ul>
                </div>
              `;
            } else {
              sectionsEl.innerHTML = '<p style="padding: 20px 0; color: #666;">No articles published in the current issue yet.</p>';
            }
          }
          return;
        }

        if (isArchives) {
          const archivedArticles = customArticles.slice(1);
          const container = document.querySelector('#archives-list, .page_issue_archive .issues_list, .page_issue_archive');
          if (container && archivedArticles.length > 0) {
            const archHtml = `
              <div class="archived-articles-section" style="margin-bottom:28px;padding-bottom:18px;border-bottom:1px solid #e0e0e0;">
                <h3 style="font-size:1.15rem;font-weight:700;color:#b8331a;margin-bottom:12px;">Archived Articles</h3>
                <ul class="cmp_article_list articles" style="list-style:none;padding:0;margin:0;">
                  ${archivedArticles.map((a) => `
                    <li style="margin-bottom:14px;">
                      <div class="obj_article_summary">
                        <div class="title">
                          <a href="/article/${a.slug || a.articleId}" rel="noopener">${a.title}</a>
                        </div>
                        ${a.doi ? `<div class="doi" style="margin-top:4px;"><strong>DOI:</strong> <a href="${a.doi}" target="_blank" rel="noopener">${a.doi}</a></div>` : ''}
                        <div class="meta" style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
                          <div class="authors">${a.authors || ''}</div>
                          <div class="pages">${a.articleId || ''}</div>
                        </div>
                      </div>
                    </li>
                  `).join('')}
                </ul>
              </div>
            `;
            container.insertAdjacentHTML('afterbegin', archHtml);
          }
          return;
        }

        const listEl = document.querySelector('.online_first_articles ul.articles, .cmp_article_list, .articles');
        if (listEl && customArticles.length > 0) {
          const customHtml = customArticles.map((a) => `
            <li>
              <div class="obj_article_summary">
                <div class="title">
                  <a href="${a.pdfUrl || a.doi}" target="_blank" rel="noopener">${a.title}</a>
                </div>
                <div class="doi" style="margin-top:4px;">
                  <strong>DOI:</strong> <a href="${a.doi}" target="_blank" rel="noopener">${a.doi}</a>
                </div>
                <div class="meta" style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
                  <div class="authors">${a.authors}</div>
                  <div class="pages">${a.articleId}</div>
                </div>
              </div>
            </li>
          `).join('');
          listEl.insertAdjacentHTML('afterbegin', customHtml);
        }
      }
    } catch {
      // Static content remains intact
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncDynamicContent);
  } else {
    syncDynamicContent();
  }
})();
