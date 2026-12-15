(function () {
  // Keep all original static content from mattioli1885journals.com intact.
  // Only prepend newly added articles from the Admin Panel (beyond the 4 initial seed items).
  const SEED_IDS = new Set(['20131', '20080', '20009', '20000']);

  async function syncDynamicContent() {
    try {
      const articlesRes = await fetch('/api/articles');
      if (articlesRes.ok) {
        const articles = await articlesRes.json();
        const customArticles = Array.isArray(articles)
          ? articles.filter((a) => !SEED_IDS.has(String(a.articleId)))
          : [];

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
      // Static content from mattioli1885journals.com remains intact
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncDynamicContent);
  } else {
    syncDynamicContent();
  }
})();
