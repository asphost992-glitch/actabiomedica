function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getBaseUrl(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const host = req.get('host') || 'mattiolihealths.com';
  if (host.includes('localhost') || host.includes('127.0.0.1')) {
    return `${req.protocol || 'http'}://${host}`;
  }
  return `https://${host}`;
}

function resolveImageUrl(imgPath, baseUrl) {
  if (!imgPath) return `${baseUrl}/assets/images/og-banner.png`;
  if (/^https?:\/\//i.test(imgPath)) return imgPath;
  return `${baseUrl}${imgPath.startsWith('/') ? '' : '/'}${imgPath}`;
}

function buildMetaTags({
  title,
  description,
  keywords,
  canonicalUrl,
  ogTitle,
  ogDescription,
  ogImage,
  ogType = 'website',
  ogUrl,
  citations = [],
  jsonLd = null
}) {
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeOgTitle = escapeHtml(ogTitle || title);
  const safeOgDesc = escapeHtml(ogDescription || description);
  const safeOgImage = escapeHtml(ogImage);
  const safeCanonical = escapeHtml(canonicalUrl);
  const safeOgUrl = escapeHtml(ogUrl || canonicalUrl);

  let tags = `
<title>${safeTitle}</title>
<meta name="description" content="${safeDesc}" />
${keywords ? `<meta name="keywords" content="${escapeHtml(keywords)}" />` : ''}
<link rel="canonical" href="${safeCanonical}" />
<meta property="og:type" content="${escapeHtml(ogType)}" />
<meta property="og:site_name" content="Acta Biomedica Atenei Parmensis" />
<meta property="og:locale" content="en_US" />
<meta property="og:title" content="${safeOgTitle}" />
<meta property="og:description" content="${safeOgDesc}" />
<meta property="og:url" content="${safeOgUrl}" />
<meta property="og:image" content="${safeOgImage}" />
<meta property="og:image:secure_url" content="${safeOgImage}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:type" content="image/png" />
<meta property="og:image:alt" content="${safeOgTitle}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${safeOgTitle}" />
<meta name="twitter:description" content="${safeOgDesc}" />
<meta name="twitter:image" content="${safeOgImage}" />`;

  for (const c of citations) {
    if (c && c.name && c.content) {
      tags += `\n<meta name="${escapeHtml(c.name)}" content="${escapeHtml(c.content)}" />`;
    }
  }

  if (jsonLd) {
    const jsonStr = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
    tags += `\n<script type="application/ld+json">${jsonStr}</script>`;
  }

  return tags;
}

function injectHeadMetadata(html, metaBlock) {
  return html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>/gi, '')
    .replace(/<meta\s+property="og:[^"]*"[^>]*>/gi, '')
    .replace(/<meta\s+name="twitter:[^"]*"[^>]*>/gi, '')
    .replace(/<head([^>]*)>/i, `<head$1>\n${metaBlock}`);
}

module.exports = {
  escapeHtml,
  getBaseUrl,
  resolveImageUrl,
  buildMetaTags,
  injectHeadMetadata
};
