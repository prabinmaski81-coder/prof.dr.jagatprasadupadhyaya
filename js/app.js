(async () => {
  const data = window.PUSTAKALAYA_DATA;
  const store = window.PustakalayaStore;
  const i18n = window.PustakalayaI18n;
  if (!data || !store || !i18n) return;

  await store.ready;

  const t = (k, fb) => i18n.t(k, fb);

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el && typeof value === "string") el.textContent = value;
  };

  const escapeHtml = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const escapeAttr = escapeHtml;
  const pageType = document.body.dataset.page || "home";
  const isBiographyPage = pageType === "biography" || pageType === "biography-en";
  if (isBiographyPage) {
    i18n.setLang(pageType === "biography" ? "ne" : "en");
  }
  const getLiveBooks = () => store.getBooks();
  const getLiveAchievements = () => store.getAchievements();
  const getFeaturedBook = () => {
    const books = getLiveBooks();
    return books.find((b) => b.featured) || books[0] || null;
  };

  /* ---------- Language Switcher Widget (EN | ने) ---------- */
  function createLangSwitcher() {
    const wrap = document.createElement("div");
    wrap.className = "lang-switch";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "Language selection");

    const current = i18n.getLang();
    wrap.innerHTML = `
      <button type="button" class="lang-btn ${current === "en" ? "is-active" : ""}" data-set-lang="en" aria-pressed="${current === "en"}">EN</button>
      <button type="button" class="lang-btn ${current === "ne" ? "is-active" : ""}" data-set-lang="ne" aria-pressed="${current === "ne"}">नेपाली</button>
    `;

    wrap.querySelectorAll("[data-set-lang]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const language = btn.dataset.setLang;
        i18n.setLang(language);
        if (isBiographyPage) {
          const destination = language === "ne" ? "biography.html" : "biography-en.html";
          if (window.location.pathname.split("/").pop() !== destination) {
            window.location.href = destination;
          }
        }
      });
    });
    return wrap;
  }

  function mountLangSwitchers() {
    const nav = document.querySelector(".site-nav");
    if (nav && !nav.querySelector(".lang-switch")) {
      const authSlot = nav.querySelector("#nav-auth-slot");
      if (authSlot) {
        nav.insertBefore(createLangSwitcher(), authSlot);
      } else {
        nav.appendChild(createLangSwitcher());
      }
    }

    const mobileMenu = document.getElementById("mobile-menu");
    if (mobileMenu && !mobileMenu.querySelector(".lang-switch")) {
      const mobileAuth = mobileMenu.querySelector("#mobile-auth-slot");
      const switcher = createLangSwitcher();
      switcher.classList.add("is-mobile");
      if (mobileAuth) {
        mobileMenu.insertBefore(switcher, mobileAuth);
      } else {
        mobileMenu.appendChild(switcher);
      }
    }
  }

  function syncLangButtons() {
    const current = i18n.getLang();
    document.querySelectorAll("[data-set-lang]").forEach((btn) => {
      const active = btn.dataset.setLang === current;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  /* ---------- Translate Shared Chrome (Header, Nav, Footer) ---------- */
  function translateSharedChrome() {
    const view = i18n.getAuthorView(data);

    const titleMap = {
      home: `${view.brand} — ${view.author.name}`,
      books: `${t("title.books")} — ${view.brand}`,
      achievements: `${t("title.achievements")} — ${view.brand}`,
      biography: `${t("nav.bio")} — ${view.brand}`,
      "biography-en": `${t("nav.bio")} — ${view.brand}`,
      login: `${t("title.login")} — ${view.brand}`,
      signup: `${t("title.signup")} — ${view.brand}`,
      logout: `${t("title.logout")} — ${view.brand}`,
      recover: `${t("title.recover")} — ${view.brand}`,
    };
    document.title = titleMap[pageType] || view.brand;
    const biographyHref = i18n.getLang() === "ne" ? "biography.html" : "biography-en.html";
    document
      .querySelectorAll('a[href="biography.html"], a[href="biography-en.html"]')
      .forEach((link) => link.setAttribute("href", biographyHref));

    setText("brand-monogram", view.author.monogram);
    setText("brand-title", view.brand);
    setText("brand-subtitle", view.subtitle);

    // Nav links by href
    document.querySelectorAll(".site-nav a, .mobile-menu a").forEach((link) => {
      if (link.closest("#nav-auth-slot") || link.closest("#mobile-auth-slot")) return;
      const href = link.getAttribute("href") || "";
      if (href === "index.html" && /home|गृहपृष्ठ/i.test(link.textContent.trim())) {
        link.textContent = t("nav.home");
      } else if (href.includes("biography")) {
        link.textContent = t("nav.bio");
      } else if (href.includes("achievements")) {
        link.textContent = t("nav.achievements");
      } else if (href === "books.html" && !link.classList.contains("btn")) {
        link.textContent = t("nav.books");
      }
    });

    const featuredDesktop = document.getElementById("open-featured-btn");
    if (featuredDesktop) featuredDesktop.textContent = t("nav.featured");
    const featuredMobile = document.getElementById("mobile-featured-btn");
    if (featuredMobile) featuredMobile.textContent = t("nav.readFeaturedBook");

    // Skip link
    const skip = document.querySelector(".skip-link");
    if (skip) {
      if (skip.getAttribute("href") === "#books-list") skip.textContent = t("nav.skipBooks");
      if (skip.getAttribute("href") === "#biography") skip.textContent = t("nav.skipBio");
      if (skip.getAttribute("href") === "#achievements-list") {
        skip.textContent = t("nav.skipAchievements");
      }
    }

    // Footer
    setText("footer-brand", view.brand);
    setText("footer-note", view.footerNote);
    setText("footer-author", view.author.name);
    setText("footer-year", String(new Date().getFullYear()));

    const footerLinks = document.getElementById("footer-links");
    if (footerLinks && Array.isArray(data.author.social)) {
      const navExtras =
        pageType === "books"
          ? [{ label: t("nav.home"), href: "index.html" }]
          : [{ label: t("nav.books"), href: "books.html" }];
      const socialTranslated = data.author.social.map((s) => ({
        ...s,
        label: t(`social.${s.label}`, s.label),
      }));
      footerLinks.innerHTML = [...navExtras, ...socialTranslated]
        .map((l) => `<a href="${escapeAttr(l.href)}">${escapeHtml(l.label)}</a>`)
        .join("");
    }

    // Footer bottom rights & link text
    const footerRights = document.querySelector(".footer-bottom span");
    if (footerRights) {
      footerRights.innerHTML = `© <span id="footer-year">${new Date().getFullYear()}</span> <span id="footer-author">${escapeHtml(view.author.name)}</span>. ${escapeHtml(t("footer.rights"))}`;
    }
    document.querySelectorAll(".back-to-top").forEach((el) => {
      const href = el.getAttribute("href") || "";
      if (href === "#top") el.textContent = t("footer.backTop");
      else if (href.includes("books")) el.textContent = t("footer.browseBooks");
      else if (href.includes("login")) el.textContent = t("footer.backLogin");
    });

    // Apply any explicit data-i18n attributes
    i18n.applyStaticAttributes();
    syncLangButtons();
  }

  /* ---------- Reader Auth Navigation ---------- */
  function renderAuthNav() {
    const session = store.getSession();
    const desktopSlot = document.getElementById("nav-auth-slot");
    const mobileSlot = document.getElementById("mobile-auth-slot");

    if (!session) {
      if (desktopSlot) {
        desktopSlot.innerHTML = `<a href="login.html" class="nav-cta">${escapeHtml(t("nav.login"))}</a>`;
      }
      if (mobileSlot) {
        mobileSlot.innerHTML = `
          <a href="login.html" class="nav-cta mobile-cta">${escapeHtml(t("nav.login"))}</a>
          <a href="signup.html" class="nav-cta nav-cta-subtle mobile-cta">${escapeHtml(t("nav.signup"))}</a>
        `;
      }
      return;
    }

    const firstName = String(session.name || t("nav.reader")).split(" ")[0];

    if (desktopSlot) {
      desktopSlot.innerHTML = `
        <span class="nav-user-pill" title="${escapeAttr(session.email)}">
          <span class="role-dot" aria-hidden="true"></span>
          <span>${escapeHtml(firstName)}</span>
          <span class="nav-role-tag">${escapeHtml(t("nav.reader"))}</span>
        </span>
        <button type="button" class="nav-logout-btn" data-logout-btn>${escapeHtml(t("nav.logout"))}</button>
      `;
    }

    if (mobileSlot) {
      mobileSlot.innerHTML = `
        <div class="mobile-user-info">
          <span>${escapeHtml(t("nav.signedInAs"))} <strong>${escapeHtml(session.name)}</strong></span>
        </div>
        <button type="button" class="nav-logout-btn mobile-logout-btn" data-logout-btn>${escapeHtml(t("nav.logout"))}</button>
      `;
    }

    document.querySelectorAll("[data-logout-btn]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await store.logout();
        window.location.href = "logout.html";
      });
    });
  }

  /* ---------- Password Show / Hide ("Seen") Toggle ---------- */
  function initPasswordToggles() {
    const EYE_OPEN_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
    const EYE_OFF_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.16 3.19"/><path d="M6.61 6.61A17.7 17.7 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 5.39-1.61"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`;

    document.querySelectorAll('input[type="password"]').forEach((input) => {
      if (input.dataset.pwToggleInit === "true") return;
      input.dataset.pwToggleInit = "true";

      const wrapper = document.createElement("div");
      wrapper.className = "password-field-wrap";
      input.parentNode.insertBefore(wrapper, input);
      wrapper.appendChild(input);

      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "password-toggle-btn";
      toggleBtn.setAttribute("aria-label", t("pw.show"));
      toggleBtn.setAttribute("aria-pressed", "false");
      toggleBtn.innerHTML = EYE_OPEN_SVG;

      toggleBtn.addEventListener("click", () => {
        const isHidden = input.type === "password";
        input.type = isHidden ? "text" : "password";
        toggleBtn.setAttribute("aria-label", isHidden ? t("pw.hide") : t("pw.show"));
        toggleBtn.setAttribute("aria-pressed", String(isHidden));
        toggleBtn.classList.toggle("is-visible", isHidden);
        toggleBtn.innerHTML = isHidden ? EYE_OFF_SVG : EYE_OPEN_SVG;
        input.focus({ preventScroll: true });
      });

      wrapper.appendChild(toggleBtn);
    });
  }

  mountLangSwitchers();
  translateSharedChrome();
  renderAuthNav();
  initPasswordToggles();

  /* ---------- Mobile Menu ---------- */
  const menuToggle = document.getElementById("menu-toggle");
  const mobileMenu = document.getElementById("mobile-menu");

  menuToggle?.addEventListener("click", () => {
    const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isExpanded));
    if (mobileMenu) mobileMenu.hidden = isExpanded;
  });

  mobileMenu?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      mobileMenu.hidden = true;
      menuToggle?.setAttribute("aria-expanded", "false");
    });
  });

  /* ---------- Page Renderers (Re-run on Language Change) ---------- */
  const pageRenderers = [];

  /* ---------- HOME PAGE (index.html) ---------- */
  if (pageType === "home") {
    function renderHome() {
      const view = i18n.getAuthorView(data);
      setText("author-location", view.author.location);
      setText("author-name", view.author.name);
      setText("author-tagline", view.author.tagline);
      setText("author-hero-lead", view.author.heroLead);
      setText("portrait-caption-name", view.author.name);

      const portrait = document.getElementById("author-portrait");
      if (portrait) {
        portrait.src = view.author.portrait;
        portrait.alt = view.author.portraitAlt || view.author.name;
      }

      const portraitEdition = document.querySelector(".portrait-caption span:last-child");
      if (portraitEdition) portraitEdition.textContent = t("hero.archivalEdition");

      const heroPrimary = document.querySelector(".hero-actions .btn-primary");
      if (heroPrimary) heroPrimary.textContent = t("hero.exploreBooks");
      const heroGhost = document.querySelector(".hero-actions .btn-ghost");
      if (heroGhost) heroGhost.textContent = t("hero.readBio");

      const statsContainer = document.getElementById("hero-stats");
      if (statsContainer && Array.isArray(view.author.stats)) {
        const liveBookCount = String(getLiveBooks().length);
        statsContainer.innerHTML = view.author.stats
          .map((stat, idx) => {
            const val = idx === 0 ? liveBookCount : stat.value;
            return `
              <div class="hero-stat">
                <dd>${escapeHtml(val)}</dd>
                <dt>${escapeHtml(stat.label)}</dt>
              </div>`;
          })
          .join("");
      }

      setText("bio-heading", t("bio.kicker"));
      setText("author-short-bio", view.author.shortBio);

      const bioContainer = document.getElementById("author-extended-bio");
      if (bioContainer && Array.isArray(view.author.extendedBio)) {
        bioContainer.innerHTML = view.author.extendedBio
          .map((para) => `<p>${escapeHtml(para)}</p>`)
          .join("");
      }

      if (view.author.quote) {
        setText("author-quote-text", `“${view.author.quote.text}”`);
        setText("author-quote-source", view.author.quote.source);
      }

      setText("library-cta-heading", t("cta.heading"));
      const ctaText = document.querySelector(".library-cta-text");
      if (ctaText) ctaText.textContent = t("cta.text");
      const ctaBtn = document.querySelector(".library-cta-btn");
      if (ctaBtn) ctaBtn.textContent = t("cta.btn");
    }

    renderHome();
    pageRenderers.push(renderHome);
  }

  /* ---------- ACHIEVEMENTS PAGE (achievements.html) ---------- */
  if (pageType === "achievements") {
    const achievementsList = document.getElementById("all-achievements-list");
    const filterBar = document.getElementById("achievements-filters");
    let activeCategory = "All";

    function renderAchievementsPage() {
      const view = i18n.getAuthorView(data);
      const achievements = getLiveAchievements();
      const categories = [
        "All",
        ...Array.from(new Set(achievements.map((item) => item.category).filter(Boolean))),
      ];
      if (!categories.includes(activeCategory)) activeCategory = "All";

      setText("achievements-author-label", view.author.name);
      setText("achievements-page-heading", t("achievements.heading"));
      setText("achievements-page-lead", t("achievements.pageLead"));
      filterBar?.setAttribute("aria-label", t("achievements.filterLabel"));
      document
        .getElementById("achievements-list")
        ?.setAttribute("aria-label", t("achievements.catalogueLabel"));

      if (filterBar) {
        filterBar.innerHTML = categories
          .map((category) => {
            const label =
              category === "All" ? t("achievements.filterAll") : i18n.translateCategory(category);
            return `
              <button
                type="button"
                role="tab"
                aria-selected="${category === activeCategory}"
                class="filter-btn ${category === activeCategory ? "is-active" : ""}"
                data-achievement-category="${escapeAttr(category)}"
              >
                ${escapeHtml(label)}
              </button>`;
          })
          .join("");

        filterBar.querySelectorAll("[data-achievement-category]").forEach((button) => {
          button.addEventListener("click", () => {
            activeCategory = button.dataset.achievementCategory;
            renderAchievementsPage();
          });
        });
      }

      if (!achievementsList) return;
      const filtered =
        activeCategory === "All"
          ? achievements
          : achievements.filter((item) => item.category === activeCategory);
      if (filtered.length === 0) {
        achievementsList.innerHTML = `
          <li class="empty-library-card">
            <h3>${escapeHtml(t("achievements.emptyTitle"))}</h3>
            <p>${escapeHtml(t("achievements.emptyText"))}</p>
          </li>`;
        return;
      }

      achievementsList.innerHTML = filtered
        .map(
          (item) => `
            <li class="achievement-item reveal is-visible">
              <span class="achievement-year">${escapeHtml(item.year)}</span>
              <span class="achievement-badge">${escapeHtml(item.category)}</span>
              <div class="achievement-content">
                ${item.image ? `<img class="achievement-photo" src="${escapeAttr(item.image.startsWith("uploads/") ? `/${item.image}` : item.image)}" alt="${escapeAttr(item.title)} photo" loading="lazy" />` : ""}
                <h2 class="achievement-title">${escapeHtml(item.title)}</h2>
                ${item.organization ? `<p class="achievement-org">${escapeHtml(item.organization)}</p>` : ""}
                ${item.description ? `<p class="achievement-desc">${escapeHtml(item.description)}</p>` : ""}
              </div>
            </li>`
        )
        .join("");
    }

    renderAchievementsPage();
    pageRenderers.push(renderAchievementsPage);
  }

  /* ---------- BOOKS PAGE (books.html) ---------- */
  if (pageType === "books") {
    const booksGrid = document.getElementById("books-grid");
    const filterBar = document.getElementById("book-filters");
    let activeCategory = "All";

    const modal = document.getElementById("reader-modal");
    const backdrop = document.getElementById("reader-backdrop");
    const closeBtn = document.getElementById("reader-close");
    const frame = document.getElementById("reader-frame");
    const openTab = document.getElementById("reader-open-tab");
    const downloadBtn = document.getElementById("reader-download");
    const fallbackLink = document.getElementById("reader-fallback-link");
    let lastFocused = null;
    let activeBookId = null;

    function openReader(rawBook) {
      if (!modal || !frame || !rawBook) return;
      const book = i18n.localizeBook(rawBook);
      activeBookId = rawBook.id;
      lastFocused = document.activeElement;
      setText("reader-category", i18n.translateCategory(rawBook.category));
      setText("reader-title", book.title);
      setText(
        "reader-sub",
        `${rawBook.year} · ${rawBook.displayPages} · ${i18n.translateLanguage(rawBook.language)}${rawBook.isbn ? ` · ISBN ${rawBook.isbn}` : ""}`
      );
      frame.src = `${rawBook.pdf}#view=FitH`;
      frame.title = `PDF reader for ${book.title}`;
      if (openTab) {
        openTab.href = rawBook.pdf;
        openTab.textContent = t("reader.openTab");
      }
      if (downloadBtn) {
        downloadBtn.href = rawBook.pdf;
        downloadBtn.setAttribute("download", `${rawBook.id}.pdf`);
        downloadBtn.textContent = t("reader.download");
      }
      if (fallbackLink) fallbackLink.href = rawBook.pdf;

      modal.hidden = false;
      document.body.classList.add("modal-open");
      closeBtn?.focus();
    }

    function closeReader() {
      if (!modal || modal.hidden) return;
      activeBookId = null;
      modal.hidden = true;
      document.body.classList.remove("modal-open");
      if (frame) frame.src = "about:blank";

      const url = new URL(window.location.href);
      if (url.searchParams.has("read")) {
        url.searchParams.delete("read");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      }
      if (lastFocused && typeof lastFocused.focus === "function") {
        lastFocused.focus();
      }
    }

    backdrop?.addEventListener("click", closeReader);
    closeBtn?.addEventListener("click", closeReader);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && modal && !modal.hidden) closeReader();
    });

    function renderBooksStaticText() {
      const view = i18n.getAuthorView(data);
      const backLink = document.querySelector(".books-page-hero .back-link");
      if (backLink) backLink.textContent = t("books.back");
      setText("books-author-label", `${view.author.name} · ${t("books.libraryLabel")}`);
      setText("books-heading", t("books.heading"));
      const lead = document.querySelector(".books-page-lead");
      if (lead) lead.textContent = t("books.lead");

      if (openTab) openTab.textContent = t("reader.openTab");
      if (downloadBtn) downloadBtn.textContent = t("reader.download");

      const fallback = document.getElementById("reader-fallback");
      if (fallback) {
        const href = fallbackLink ? fallbackLink.getAttribute("href") || "#" : "#";
        fallback.innerHTML = `
          <span>${escapeHtml(t("reader.trouble"))}</span>
          <a id="reader-fallback-link" href="${escapeAttr(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t("reader.openDirect"))}</a>
          <span>${escapeHtml(t("reader.orDownload"))}</span>
        `;
      }
    }

    function renderFilters() {
      if (!filterBar) return;
      const categories = ["All", ...Array.from(new Set(getLiveBooks().map((b) => b.category)))];
      filterBar.innerHTML = categories
        .map((category) => {
          const label = category === "All" ? t("books.filterAll") : i18n.translateCategory(category);
          return `
            <button
              type="button"
              role="tab"
              aria-selected="${category === activeCategory}"
              class="filter-btn ${category === activeCategory ? "is-active" : ""}"
              data-category="${escapeAttr(category)}"
            >
              ${escapeHtml(label)}
            </button>`;
        })
        .join("");

      filterBar.querySelectorAll(".filter-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeCategory = btn.dataset.category;
          renderFilters();
          renderBooks();
        });
      });
    }

    function renderBooks() {
      if (!booksGrid) return;
      const liveBooks = getLiveBooks();
      const filtered =
        activeCategory === "All"
          ? liveBooks
          : liveBooks.filter((b) => b.category === activeCategory);

      if (filtered.length === 0) {
        booksGrid.innerHTML = `
          <div class="empty-library-card">
            <h3>${escapeHtml(t("books.emptyTitle"))}</h3>
            <p>${escapeHtml(t("books.emptyText"))}</p>
          </div>`;
        return;
      }

      booksGrid.innerHTML = filtered
        .map((rawBook) => {
          const book = i18n.localizeBook(rawBook);
          return `
            <article class="book-card reveal is-visible">
              <button
                type="button"
                class="book-cover-btn"
                data-open-book="${escapeAttr(rawBook.id)}"
                aria-label="Open PDF for ${escapeAttr(book.title)}"
              >
                <img
                  src="${escapeAttr(rawBook.cover)}"
                  alt="${escapeAttr(book.title)}"
                  loading="lazy"
                />
                <span class="book-cover-overlay">${escapeHtml(t("books.readOverlay"))}</span>
              </button>

              <div class="book-body">
                <div class="book-meta-top">
                  <span>${escapeHtml(i18n.translateCategory(rawBook.category))}</span>
                  <span class="book-meta-sep" aria-hidden="true">·</span>
                  <span>${escapeHtml(rawBook.year)}</span>
                </div>

                <button
                  type="button"
                  class="book-title-btn"
                  data-open-book="${escapeAttr(rawBook.id)}"
                >
                  ${escapeHtml(book.title)}
                </button>
                <p class="book-subtitle">${escapeHtml(book.subtitle)}</p>
                <p class="book-summary">${escapeHtml(book.summary)}</p>

                <div class="book-specs">
                  <span>${escapeHtml(rawBook.displayPages)}</span>
                  <span>${escapeHtml(i18n.translateLanguage(rawBook.language))}</span>
                  <span>${escapeHtml(t("books.pdfEdition"))}</span>
                </div>

                <div class="book-actions">
                  <button
                    type="button"
                    class="read-pdf-btn"
                    data-open-book="${escapeAttr(rawBook.id)}"
                  >
                    ${escapeHtml(t("books.readBtn"))}
                  </button>
                  <a class="download-inline-link" href="${escapeAttr(rawBook.pdf)}" download>
                    ${escapeHtml(t("books.download"))}
                  </a>
                </div>
              </div>
            </article>`;
        })
        .join("");

      booksGrid.querySelectorAll("[data-open-book]").forEach((trigger) => {
        trigger.addEventListener("click", () => {
          const book = getLiveBooks().find((b) => b.id === trigger.dataset.openBook);
          if (book) openReader(book);
        });
      });
    }

    function renderBooksPage() {
      renderBooksStaticText();
      renderFilters();
      renderBooks();
      if (activeBookId && !modal.hidden) {
        const b = getLiveBooks().find((x) => x.id === activeBookId);
        if (b) {
          const loc = i18n.localizeBook(b);
          setText("reader-category", i18n.translateCategory(b.category));
          setText("reader-title", loc.title);
          setText(
            "reader-sub",
            `${b.year} · ${b.displayPages} · ${i18n.translateLanguage(b.language)}${b.isbn ? ` · ISBN ${b.isbn}` : ""}`
          );
        }
      }
    }

    renderBooksPage();
    pageRenderers.push(renderBooksPage);

    ["open-featured-btn", "mobile-featured-btn"].forEach((id) => {
      const btn = document.getElementById(id);
      btn?.addEventListener("click", () => {
        if (mobileMenu) mobileMenu.hidden = true;
        if (menuToggle) menuToggle.setAttribute("aria-expanded", "false");
        const featured = getFeaturedBook();
        if (featured) openReader(featured);
      });
    });

    const readParam = new URLSearchParams(window.location.search).get("read");
    if (readParam) {
      const requested = getLiveBooks().find((b) => b.id === readParam);
      if (requested) openReader(requested);
    }
  }

  /* ---------- LOGIN PAGE (login.html) ---------- */
  if (pageType === "login") {
    const alertBox = document.getElementById("auth-alert");
    const signinForm = document.getElementById("signin-form");

    function renderLoginText() {
      const eyebrow = document.querySelector(".auth-center-header .eyebrow span:last-child");
      if (eyebrow) eyebrow.textContent = t("login.eyebrow");
      const title = document.querySelector(".auth-center-title");
      if (title) title.textContent = t("login.title");
      const sub = document.querySelector(".auth-center-subtitle");
      if (sub) sub.textContent = t("login.subtitle");

      const emailLbl = document.querySelector('label[for="signin-email"]');
      if (emailLbl) emailLbl.textContent = t("login.email");
      const pwLbl = document.querySelector('label[for="signin-password"]');
      if (pwLbl) pwLbl.textContent = t("login.password");
      const emailEl = document.getElementById("signin-email");
      if (emailEl) emailEl.placeholder = t("login.emailPlaceholder");
      const pwEl = document.getElementById("signin-password");
      if (pwEl) pwEl.placeholder = t("login.passwordPlaceholder");

      const resetLink = document.querySelector('a[href="recover.html?mode=change"]');
      if (resetLink) resetLink.textContent = t("login.resetLink");
      const forgotLink = document.querySelector('a[href="recover.html"]');
      if (forgotLink) forgotLink.textContent = t("login.forgotLink");

      const submitBtn = document.querySelector('#signin-form button[type="submit"]');
      if (submitBtn) submitBtn.textContent = t("login.submit");

      const hint = document.querySelector(".auth-switch-hint");
      if (hint) {
        hint.innerHTML = `${escapeHtml(t("login.newReader"))} <a href="signup.html" class="text-link-btn">${escapeHtml(t("login.createLink"))}</a>`;
      }
      const back = document.querySelector(".auth-links-row .back-link");
      if (back) back.textContent = t("login.backProfile");
    }

    function showAlert(message, type = "error") {
      if (!alertBox) return;
      alertBox.textContent = message;
      alertBox.className = `auth-alert is-${type}`;
      alertBox.hidden = false;
    }

    const existing = store.getSession();
    if (existing) {
      showAlert(`${t("login.alreadyIn")} ${existing.name}.`, "success");
    }

    signinForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (alertBox) alertBox.hidden = true;
      const email = document.getElementById("signin-email")?.value || "";
      const password = document.getElementById("signin-password")?.value || "";

      const res = await store.login({ email, password });
      if (!res.ok) {
        showAlert(res.error, "error");
        return;
      }
      showAlert(`${t("login.welcomeBack")}, ${res.session.name}! ${t("login.redirecting")}`, "success");
      setTimeout(() => {
        window.location.href = "books.html";
      }, 450);
    });

    renderLoginText();
    pageRenderers.push(renderLoginText);
  }

  /* ---------- SIGN UP PAGE (signup.html) ---------- */
  if (pageType === "signup") {
    const alertBox = document.getElementById("signup-alert");
    const signupForm = document.getElementById("signup-form");

    function renderSignupText() {
      const eyebrow = document.querySelector(".auth-center-header .eyebrow span:last-child");
      if (eyebrow) eyebrow.textContent = t("signup.eyebrow");
      const title = document.querySelector(".auth-center-title");
      if (title) title.textContent = t("signup.title");
      const sub = document.querySelector(".auth-center-subtitle");
      if (sub) sub.textContent = t("signup.subtitle");

      const mapLbl = [
        ["signup-name", "signup.name", "signup.namePlaceholder"],
        ["signup-email", "signup.email", "login.emailPlaceholder"],
        ["signup-password", "signup.password", "signup.passwordPlaceholder"],
        ["signup-confirm", "signup.confirm", "signup.confirmPlaceholder"],
      ];
      mapLbl.forEach(([id, lblKey, phKey]) => {
        const lbl = document.querySelector(`label[for="${id}"]`);
        if (lbl) lbl.textContent = t(lblKey);
        const inp = document.getElementById(id);
        if (inp) inp.placeholder = t(phKey);
      });

      const submitBtn = document.querySelector('#signup-form button[type="submit"]');
      if (submitBtn) submitBtn.textContent = t("signup.submit");

      const hint = document.querySelector(".auth-switch-hint");
      if (hint) {
        hint.innerHTML = `${escapeHtml(t("signup.alreadyHave"))} <a href="login.html" class="text-link-btn">${escapeHtml(t("signup.signInLink"))}</a>`;
      }
      const back = document.querySelector(".auth-links-row .back-link");
      if (back) back.textContent = t("login.backProfile");
    }

    function showAlert(message, type = "error") {
      if (!alertBox) return;
      alertBox.textContent = message;
      alertBox.className = `auth-alert is-${type}`;
      alertBox.hidden = false;
    }

    signupForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (alertBox) alertBox.hidden = true;
      const name = document.getElementById("signup-name")?.value || "";
      const email = document.getElementById("signup-email")?.value || "";
      const password = document.getElementById("signup-password")?.value || "";
      const confirm = document.getElementById("signup-confirm")?.value || "";

      if (password !== confirm) {
        showAlert(t("signup.mismatch"), "error");
        return;
      }

      const res = await store.registerUser({ name, email, password });
      if (!res.ok) {
        showAlert(res.error, "error");
        return;
      }
      showAlert(`${t("signup.created")} ${res.session.name}. ${t("login.redirecting")}`, "success");
      setTimeout(() => {
        window.location.href = "books.html";
      }, 500);
    });

    renderSignupText();
    pageRenderers.push(renderSignupText);
  }

  /* ---------- LOGOUT PAGE (logout.html) ---------- */
  if (pageType === "logout") {
    const confirmView = document.getElementById("logout-confirm-view");
    const doneView = document.getElementById("logout-done-view");
    const summaryEl = document.getElementById("logout-user-summary");

    function renderLogoutText() {
      const cEye = confirmView?.querySelector(".eyebrow span:last-child");
      if (cEye) cEye.textContent = t("logout.eyebrow");
      const cTitle = confirmView?.querySelector(".auth-center-title");
      if (cTitle) cTitle.textContent = t("logout.confirmTitle");
      const cBtn = document.getElementById("confirm-logout-btn");
      if (cBtn) cBtn.textContent = t("logout.confirmBtn");
      const stayBtn = confirmView?.querySelector('a[href="books.html"]');
      if (stayBtn) stayBtn.textContent = t("logout.stayBtn");

      const dEye = doneView?.querySelector(".eyebrow span:last-child");
      if (dEye) dEye.textContent = t("logout.doneEyebrow");
      const dTitle = doneView?.querySelector(".auth-center-title");
      if (dTitle) dTitle.textContent = t("logout.doneTitle");
      const dSub = doneView?.querySelector(".auth-center-subtitle");
      if (dSub) dSub.textContent = t("logout.doneText");
      const againBtn = doneView?.querySelector('a[href="login.html"]');
      if (againBtn) againBtn.textContent = t("logout.signInAgain");
      const homeBtn = doneView?.querySelector('a[href="index.html"]');
      if (homeBtn) homeBtn.textContent = t("logout.returnHome");

      const sess = store.getSession();
      if (sess && summaryEl) {
        summaryEl.textContent = `${t("nav.signedInAs")} ${sess.name} (${sess.email}).`;
      } else if (summaryEl) {
        summaryEl.textContent = t("logout.confirmText");
      }
    }

    const session = store.getSession();
    if (session) {
      if (confirmView) confirmView.hidden = false;
      if (doneView) doneView.hidden = true;
      document.getElementById("confirm-logout-btn")?.addEventListener("click", async () => {
        await store.logout();
        renderAuthNav();
        if (confirmView) confirmView.hidden = true;
        if (doneView) doneView.hidden = false;
      });
    } else {
      if (confirmView) confirmView.hidden = true;
      if (doneView) doneView.hidden = false;
    }

    renderLogoutText();
    pageRenderers.push(renderLogoutText);
  }

  /* ---------- ACCOUNT RECOVERY PAGE (recover.html) ---------- */
  if (pageType === "recover") {
    const params = new URLSearchParams(window.location.search);
    const alertBox = document.getElementById("recover-alert");
    const forgotFlow = document.getElementById("user-forgot-flow");
    const step1Form = document.getElementById("user-forgot-step1");
    const step2Form = document.getElementById("user-forgot-step2");
    const doneBox = document.getElementById("user-forgot-done");
    const changeForm = document.getElementById("user-change-form");
    const emailInput = document.getElementById("forgot-email");
    const emailDisplay = document.getElementById("user-registered-email-display");
    const codeBanner = document.getElementById("user-reset-code-banner");
    const stepsList = document.getElementById("recovery-steps");
    const sessionEmailBox = document.getElementById("user-session-email-box");
    const sessionEmailDisplay = document.getElementById("user-session-email-display");

    let resetMode = params.get("mode") === "change" ? "change" : "forgot";
    let pendingEmail = "";

    function renderRecoverText() {
      const eyebrow = document.querySelector(".auth-center-header .eyebrow span:last-child");
      if (eyebrow) eyebrow.textContent = t("recover.eyebrow");
      const title = document.querySelector(".auth-center-title");
      if (title) title.textContent = t("recover.title");
      const sub = document.querySelector(".auth-center-subtitle");
      if (sub) sub.textContent = t("recover.subtitle");

      const s1 = stepsList?.querySelector('[data-step="1"] strong');
      if (s1) s1.textContent = t("recover.step1");
      const s2 = stepsList?.querySelector('[data-step="2"] strong');
      if (s2) s2.textContent = t("recover.step2");
      const s3 = stepsList?.querySelector('[data-step="3"] strong');
      if (s3) s3.textContent = t("recover.step3");

      const tForgot = document.querySelector('[data-reset-mode="forgot"]');
      if (tForgot) tForgot.textContent = t("recover.tabForgot");
      const tChange = document.querySelector('[data-reset-mode="change"]');
      if (tChange) tChange.textContent = t("recover.tabChange");

      const fEmailLbl = document.querySelector('label[for="forgot-email"]');
      if (fEmailLbl) fEmailLbl.textContent = t("recover.regEmail");
      if (emailInput) emailInput.placeholder = t("recover.regEmailPlaceholder");
      const sendBtn = document.getElementById("send-user-reset-code-btn");
      if (sendBtn) sendBtn.textContent = t("recover.sendCode");

      document.querySelectorAll(".registered-email-label").forEach((el) => {
        el.textContent = t("recover.regEmailShort");
      });
      const chgEmailBtn = document.getElementById("user-change-email-btn");
      if (chgEmailBtn) chgEmailBtn.textContent = t("recover.changeBtn");

      const codeLbl = document.querySelector('label[for="forgot-code"]');
      if (codeLbl) codeLbl.textContent = t("recover.codeLabel");
      const codeEl = document.getElementById("forgot-code");
      if (codeEl) codeEl.placeholder = t("recover.codePlaceholder");

      const fNewLbl = document.querySelector('label[for="forgot-new-password"]');
      if (fNewLbl) fNewLbl.textContent = t("recover.newPw");
      const fConfLbl = document.querySelector('label[for="forgot-confirm-password"]');
      if (fConfLbl) fConfLbl.textContent = t("recover.confirmNewPw");
      const fNewEl = document.getElementById("forgot-new-password");
      if (fNewEl) fNewEl.placeholder = t("signup.passwordPlaceholder");
      const fConfEl = document.getElementById("forgot-confirm-password");
      if (fConfEl) fConfEl.placeholder = t("recover.reenterNewPw");

      const step2Submit = step2Form?.querySelector('button[type="submit"]');
      if (step2Submit) step2Submit.textContent = t("recover.resetSubmit");

      const resendHint = step2Form?.querySelector(".auth-switch-hint");
      if (resendHint) {
        resendHint.innerHTML = `${escapeHtml(t("recover.didntReceive"))} <button type="button" class="text-link-btn" id="user-resend-code-btn">${escapeHtml(t("recover.resend"))}</button>`;
        document.getElementById("user-resend-code-btn")?.addEventListener("click", async () => {
          if (pendingEmail) await sendUserCode(pendingEmail);
        });
      }

      const dBadge = doneBox?.querySelector(".recovery-done-badge");
      if (dBadge) dBadge.textContent = t("recover.doneBadge");
      const dTitle = doneBox?.querySelector(".recovery-done-title");
      if (dTitle) dTitle.textContent = t("recover.doneTitle");
      const dText = doneBox?.querySelector(".recovery-done-text");
      if (dText) dText.textContent = t("recover.doneText");
      const dBtn = doneBox?.querySelector("a.btn");
      if (dBtn) dBtn.textContent = t("recover.returnLogin");

      const cCurLbl = document.querySelector('label[for="change-current-password"]');
      if (cCurLbl) cCurLbl.textContent = t("recover.currentPw");
      const cCurEl = document.getElementById("change-current-password");
      if (cCurEl) cCurEl.placeholder = t("recover.currentPwPlaceholder");
      const cNewLbl = document.querySelector('label[for="change-new-password"]');
      if (cNewLbl) cNewLbl.textContent = t("recover.newPw");
      const cNewEl = document.getElementById("change-new-password");
      if (cNewEl) cNewEl.placeholder = t("signup.passwordPlaceholder");
      const cConfLbl = document.querySelector('label[for="change-confirm-password"]');
      if (cConfLbl) cConfLbl.textContent = t("recover.confirmNewPw");
      const cConfEl = document.getElementById("change-confirm-password");
      if (cConfEl) cConfEl.placeholder = t("recover.reenterNewPw");
      const cSubmit = changeForm?.querySelector('button[type="submit"]');
      if (cSubmit) cSubmit.textContent = t("recover.updateSubmit");

      const back = document.querySelector(".auth-links-row .back-link");
      if (back) back.textContent = t("recover.backLogin");
    }

    function showAlert(message, type = "error") {
      if (!alertBox) return;
      alertBox.textContent = message;
      alertBox.className = `auth-alert is-${type}`;
      alertBox.hidden = false;
    }

    function clearAlert() {
      if (!alertBox) return;
      alertBox.hidden = true;
      alertBox.textContent = "";
    }

    function setActiveStep(stepNum) {
      if (!stepsList) return;
      stepsList.querySelectorAll("[data-step]").forEach((li) => {
        const n = Number(li.dataset.step);
        li.classList.toggle("is-active", n === stepNum);
        li.classList.toggle("is-done", n < stepNum);
      });
    }

    function syncResetMode() {
      document.querySelectorAll("[data-reset-mode]").forEach((btn) => {
        const active = btn.dataset.resetMode === resetMode;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      if (forgotFlow) forgotFlow.hidden = resetMode !== "forgot";
      if (changeForm) changeForm.hidden = resetMode !== "change";
      clearAlert();

      if (resetMode === "change") {
        const session = store.getSession();
        if (session && sessionEmailBox && sessionEmailDisplay) {
          sessionEmailDisplay.textContent = session.email;
          sessionEmailBox.hidden = false;
        } else {
          if (sessionEmailBox) sessionEmailBox.hidden = true;
          showAlert(t("recover.signInFirst"), "error");
        }
      }
    }

    async function sendUserCode(email) {
      clearAlert();
      const res = await store.requestPasswordReset(email);
      if (!res.ok) {
        showAlert(res.error, "error");
        return false;
      }
      pendingEmail = email.trim().toLowerCase();
      if (emailDisplay) emailDisplay.textContent = pendingEmail;
      if (codeBanner) {
        codeBanner.textContent = res.message || "A 6-digit verification code has been sent.";
        codeBanner.hidden = false;
      }
      if (step1Form) step1Form.hidden = true;
      if (step2Form) step2Form.hidden = false;
      if (doneBox) doneBox.hidden = true;
      setActiveStep(2);
      return true;
    }

    document.querySelectorAll("[data-reset-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        resetMode = btn.dataset.resetMode;
        syncResetMode();
      });
    });

    step1Form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      await sendUserCode(emailInput?.value || "");
    });

    document.getElementById("user-change-email-btn")?.addEventListener("click", () => {
      clearAlert();
      if (step1Form) step1Form.hidden = false;
      if (step2Form) step2Form.hidden = true;
      if (codeBanner) codeBanner.hidden = true;
      setActiveStep(1);
    });

    step2Form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearAlert();
      const code = document.getElementById("forgot-code")?.value || "";
      const newPassword = document.getElementById("forgot-new-password")?.value || "";
      const confirmPassword = document.getElementById("forgot-confirm-password")?.value || "";

      if (newPassword !== confirmPassword) {
        showAlert(t("signup.mismatch"), "error");
        return;
      }

      const res = await store.completePasswordReset({
        email: pendingEmail,
        code,
        newPassword,
      });
      if (!res.ok) {
        showAlert(res.error, "error");
        return;
      }

      step2Form.hidden = true;
      if (doneBox) doneBox.hidden = false;
      setActiveStep(3);
    });

    changeForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearAlert();
      const currentPassword = document.getElementById("change-current-password")?.value || "";
      const newPassword = document.getElementById("change-new-password")?.value || "";
      const confirmPassword = document.getElementById("change-confirm-password")?.value || "";

      if (newPassword !== confirmPassword) {
        showAlert(t("signup.mismatch"), "error");
        return;
      }

      const res = await store.changePassword({ currentPassword, newPassword });
      if (!res.ok) {
        showAlert(res.error, "error");
        return;
      }
      changeForm.reset();
      showAlert(t("recover.updated"), "success");
    });

    renderRecoverText();
    syncResetMode();
    pageRenderers.push(renderRecoverText);
  }

  /* ---------- Re-render everything instantaneously on EN / नेपाली switch ---------- */
  i18n.onChange(() => {
    translateSharedChrome();
    renderAuthNav();
    pageRenderers.forEach((fn) => fn());
  });

  let refreshingPublicData = false;
  async function refreshPublicData() {
    if (document.hidden || refreshingPublicData) return;
    refreshingPublicData = true;
    try {
      await store.refresh();
      renderAuthNav();
      pageRenderers.forEach((fn) => fn());
    } catch (error) {
      console.error("Could not refresh public library data.", error);
    } finally {
      refreshingPublicData = false;
    }
  }

  window.addEventListener("focus", refreshPublicData);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshPublicData();
  });

  /* ---------- Scroll-to-Top ("Back to top ↑" footer link) ---------- */
  document.querySelectorAll('.back-to-top, a[href="#top"]').forEach((link) => {
    const isTopLink =
      link.getAttribute("href") === "#top" ||
      (link.classList.contains("back-to-top") && /top/i.test(link.textContent || ""));
    if (!isTopLink) return;
    link.addEventListener("click", (event) => {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      if (window.location.hash === "#top") {
        window.history.replaceState({}, "", window.location.pathname + window.location.search);
      }
    });
  });

  /* ---------- Scroll Reveal ---------- */
  const revealTargets = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && revealTargets.length > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    revealTargets.forEach((el) => observer.observe(el));
  } else {
    revealTargets.forEach((el) => el.classList.add("is-visible"));
  }
})();
