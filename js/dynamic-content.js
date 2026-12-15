(function () {
  // Only fetch dynamic articles if an API backend URL is explicitly configured
  // (prevents 404 errors on static-only hosting).
  if (!window.ABM_API_BASE) return;

  const SEED_IDS = new Set(['20131', '20080', '20009', '20000']);

  async function syncDynamicContent() {
    try {
      const articlesRes = await fetch(window.ABM_API_BASE + '/api/articles');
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
      // Static content remains intact
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncDynamicContent);
  } else {
    syncDynamicContent();
  }
})();
