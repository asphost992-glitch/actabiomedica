(function ($) {
  'use strict';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getPrefix() {
    return window.location.pathname.indexOf('/pages/') !== -1 ? '../' : '';
  }

  function renderArticleSummary(art, prefix, headingTag) {
    var tag = headingTag || 'h4';
    var href = prefix + 'pages/article.html?id=' + encodeURIComponent(art.id) + '&type=' + encodeURIComponent(art.kind || 'article');
    var html = '<div class="obj_article_summary">';
    html += '<' + tag + ' class="title"><a id="article-' + escapeHtml(art.id) + '" href="' + href + '">' + escapeHtml(art.title) + '</a></' + tag + '>';
    if (art.doi) {
      html += '<div id="doi_article-' + escapeHtml(art.id) + '" class="doiInSummary"><strong>DOI:</strong> <a href="' + escapeHtml(art.doi) + '" target="_blank" rel="noopener">' + escapeHtml(art.doi) + '</a></div>';
    }
    html += '<div class="meta">';
    if (art.authors) {
      html += '<div class="authors">' + escapeHtml(art.authors) + '</div>';
    }
    if (art.pages) {
      html += '<div class="pages">' + escapeHtml(art.pages) + '</div>';
    }
    html += '</div>';
    if (art.pdfUrl) {
      html += '<ul class="galleys_links"><li><a class="obj_galley_link btn btn-primary pdf" href="' + escapeHtml(art.pdfUrl) + '" target="_blank" rel="noopener">PDF</a></li></ul>';
    }
    html += '</div>';
    return html;
  }

  // Client-side Online First pagination when data is available
  window.getresult = function (url) {
    var m = String(url).match(/page=(\d+)/);
    var page = m ? parseInt(m[1], 10) : 1;
    var prefix = getPrefix();
    var pagesData = window.ABM_ONLINEFIRST_PAGES;
    var $target = $('.online_first_issue_toc > .issueTocPublishArticles');
    if (pagesData && pagesData[page]) {
      $target.find('.section').addClass('OF-loading');
      setTimeout(function () {
        $target.html(pagesData[page]);
        $target.find('a[href*="onlinefirst/view/"], a[href*="article/view/"]').each(function () {
          var h = $(this).attr('href');
          var idMatch = h.match(/\/(onlinefirst|article)\/view\/(\d+)/);
          if (idMatch) {
            $(this).attr('href', prefix + 'pages/article.html?id=' + idMatch[2] + '&type=' + idMatch[1]);
          }
        });
      }, 120);
      return;
    }

    // Fallback: paginate from window.ABM_ARTICLES
    var allOf = Object.values(window.ABM_ARTICLES || {}).filter(function (a) {
      return a && a.kind === 'onlinefirst';
    });
    if (!allOf.length || !$target.length) return;

    var perPage = 10;
    var totalPages = Math.max(1, Math.ceil(allOf.length / perPage));
    if (page < 1) page = 1;
    if (page > totalPages) page = totalPages;

    var slice = allOf.slice((page - 1) * perPage, page * perPage);
    var listHtml = '<div class="section"><ul class="cmp_article_list articles">';
    slice.forEach(function (art) {
      listHtml += '<li>' + renderArticleSummary(art, prefix, 'h4') + '</li>';
    });
    listHtml += '</ul></div>';

    // Build pagination bar
    var pagHtml = '<div id="pagination" style="margin-top:15px;">';
    pagHtml += '<a class="link' + (page === 1 ? ' disabled' : '') + '" onclick="getresult(\'?page=1\')">&#171;</a>';
    pagHtml += '<a class="link' + (page === 1 ? ' disabled' : '') + '" onclick="getresult(\'?page=' + Math.max(1, page - 1) + '\')">&#8249;</a>';
    for (var p = 1; p <= totalPages; p++) {
      if (p === page) {
        pagHtml += '<span class="link current">' + p + '</span>';
      } else {
        pagHtml += '<a class="link" onclick="getresult(\'?page=' + p + '\')">' + p + '</a>';
      }
    }
    pagHtml += '<a class="link' + (page === totalPages ? ' disabled' : '') + '" onclick="getresult(\'?page=' + Math.min(totalPages, page + 1) + '\')">&#8250;</a>';
    pagHtml += '<a class="link' + (page === totalPages ? ' disabled' : '') + '" onclick="getresult(\'?page=' + totalPages + '\')">&#187;</a>';
    pagHtml += '</div>';

    $target.find('.section').addClass('OF-loading');
    setTimeout(function () {
      $target.html(listHtml + pagHtml);
    }, 100);
  };

  $(function () {
    // Support Online First load_more links
    $(document).on('click', 'a#load_more', function (e) {
      e.preventDefault();
      var url = $(this).attr('href');
      window.getresult(url);
    });

    // Ensure accordion collapses toggle cleanly with MDB or fallback
    $(document).on('click', '.accordion-button[data-mdb-toggle="collapse"]', function () {
      var targetSel = $(this).attr('data-mdb-target');
      if (!targetSel) return;
      var $panel = $(targetSel);
      if ($panel.length && typeof mdb === 'undefined') {
        $panel.toggleClass('show');
        $(this).toggleClass('collapsed');
      }
    });

    // Search page interactive results
    if ($('.page_search').length) {
      var params = new URLSearchParams(window.location.search);
      var q = (params.get('query') || '').trim();
      var $form = $('.page_search form');
      var $input = $form.find('input[name="query"]');
      if ($input.length && q) {
        $input.val(q);
      }

      function runSearch(queryText) {
        var articles = window.ABM_ARTICLES || {};
        var list = Object.keys(articles).map(function (k) { return articles[k]; });
        var ql = queryText.toLowerCase();
        var matches = ql
          ? list.filter(function (a) {
              return (
                (a.title && a.title.toLowerCase().indexOf(ql) !== -1) ||
                (a.authors && a.authors.toLowerCase().indexOf(ql) !== -1) ||
                (a.doi && a.doi.toLowerCase().indexOf(ql) !== -1) ||
                (a.id && a.id.indexOf(ql) !== -1)
              );
            })
          : list.slice(0, 15);

        var $res = $('.search_results');
        if (!$res.length) {
          $res = $('<div class="search_results mt-4"></div>').insertAfter($form);
        }
        if (!matches.length) {
          $res.html('<p class="text-muted mt-3">No results found for <strong>' + escapeHtml(queryText) + '</strong>.</p>');
          return;
        }
        var out = '<h3 class="mt-3 mb-3">Search Results (' + matches.length + ')</h3><ul class="cmp_article_list articles list-unstyled">';
        matches.forEach(function (a) {
          out += '<li class="mb-3">' + renderArticleSummary(a, getPrefix(), 'h4') + '</li>';
        });
        out += '</ul>';
        $res.html(out);
      }

      if (q) {
        runSearch(q);
      }

      $form.on('submit', function (e) {
        e.preventDefault();
        var val = ($input.val() || '').trim();
        var nextUrl = window.location.pathname + (val ? '?query=' + encodeURIComponent(val) : '');
        window.history.replaceState(null, '', nextUrl);
        runSearch(val);
      });
    }

    // Article detail viewer page
    if ($('#abm-article-detail').length) {
      var p = new URLSearchParams(window.location.search);
      var aid = p.get('id');
      var articles = window.ABM_ARTICLES || {};
      var art = aid && articles[aid] ? articles[aid] : null;
      var $box = $('#abm-article-detail');
      if (art) {
        $('#abm-hero-title').text(art.kind === 'onlinefirst' ? 'Online First' : 'Article View');
        $('#abm-breadcrumb-title').text(art.title);
        var html = '<article class="obj_article_details">';
        html += '<h1 class="page_title" style="font-size:1.75rem;font-weight:700;color:#000;margin-bottom:1rem;">' + escapeHtml(art.title) + '</h1>';
        html += '<div class="row mt-4">';
        html += '<div class="col-md-8">';
        if (art.authors) {
          html += '<section class="item authors mb-4"><h2 class="label" style="font-size:1rem;font-weight:700;color:#555;text-transform:uppercase;">Authors</h2><p style="color:#222;">' + escapeHtml(art.authors) + '</p></section>';
        }
        if (art.doi) {
          html += '<section class="item doi mb-4"><h2 class="label" style="font-size:1rem;font-weight:700;color:#555;text-transform:uppercase;">DOI</h2><p><a href="' + escapeHtml(art.doi) + '" target="_blank" rel="noopener">' + escapeHtml(art.doi) + '</a></p></section>';
        }
        html += '<section class="item abstract mb-4"><h2 class="label" style="font-size:1rem;font-weight:700;color:#555;text-transform:uppercase;">Publication Details</h2><p style="color:#333;">Journal: <strong>Acta Biomedica Atenei Parmensis</strong><br/>Article ID / e-Location: ' + escapeHtml(art.pages || art.id) + '<br/>Publisher: Mattioli 1885 srl</p></section>';
        html += '</div>';
        html += '<div class="col-md-4">';
        html += '<div class="p-3 border rounded" style="background:#fafafa;">';
        html += '<h3 style="font-size:1rem;font-weight:700;margin-bottom:0.75rem;">Full Text</h3>';
        if (art.pdfUrl) {
          html += '<a class="btn btn-primary w-100 mb-2" href="' + escapeHtml(art.pdfUrl) + '" target="_blank" rel="noopener"><i class="fas fa-file-pdf me-2"></i>Download PDF</a>';
        }
        if (art.remoteUrl) {
          html += '<a class="btn btn-outline-secondary w-100" href="' + escapeHtml(art.remoteUrl) + '" target="_blank" rel="noopener">View on Mattioli 1885</a>';
        }
        html += '</div></div></div></article>';
        $box.html(html);
      } else {
        $box.html('<p class="text-muted">Article not found in local index. <a href="../index.html">Return to Home</a>.</p>');
      }
    }

    // Universal navbar dropdown toggle fallback for all pages
    $(document).on('click', '.navbar .dropdown-toggle', function (e) {
      e.preventDefault();
      e.stopImmediatePropagation();
      var $menu = $(this).siblings('.dropdown-menu');
      var isOpen = $menu.hasClass('show');
      $('.navbar .dropdown-menu').removeClass('show');
      if (!isOpen) $menu.addClass('show');
    });
    $(document).on('click', function () {
      $('.navbar .dropdown-menu').removeClass('show');
    });
  });
})(jQuery);

