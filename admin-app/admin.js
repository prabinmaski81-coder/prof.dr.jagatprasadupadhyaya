(async () => {
  const page = document.body.dataset.adminPage || "login";

  const escapeHtml = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const escapeAttr = escapeHtml;

  const assetUrl = (p) => {
    const val = String(p || "").trim();
    if (!val) return "";
    if (/^(https?:|data:|\/)/i.test(val)) return val;
    return `/${val}`;
  };

  function showMsg(el, message, type = "error") {
    if (!el) return;
    el.textContent = message;
    el.className = `auth-alert is-${type}`;
    el.hidden = false;
  }

  function clearMsg(el) {
    if (!el) return;
    el.hidden = true;
    el.textContent = "";
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok && json.ok !== false, data: json };
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Could not read file."));
      reader.readAsDataURL(file);
    });
  }

  /* ---------- Password Show/Hide ("Seen") Toggle ---------- */
  function initPasswordToggles() {
    const EYE_OPEN = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
    const EYE_OFF = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.16 3.19"/><path d="M6.61 6.61A17.7 17.7 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 5.39-1.61"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`;

    document.querySelectorAll('input[type="password"]').forEach((input) => {
      if (input.dataset.pwToggleInit === "true") return;
      input.dataset.pwToggleInit = "true";
      const wrap = document.createElement("div");
      wrap.className = "password-field-wrap";
      input.parentNode.insertBefore(wrap, input);
      wrap.appendChild(input);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "password-toggle-btn";
      btn.setAttribute("aria-label", "Show password");
      btn.setAttribute("aria-pressed", "false");
      btn.innerHTML = EYE_OPEN;
      btn.addEventListener("click", () => {
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
        btn.setAttribute("aria-pressed", String(show));
        btn.classList.toggle("is-visible", show);
        btn.innerHTML = show ? EYE_OFF : EYE_OPEN;
        input.focus({ preventScroll: true });
      });
      wrap.appendChild(btn);
    });
  }

  initPasswordToggles();

  /* ---------- ADMIN LOGIN PAGE ---------- */
  if (page === "login") {
    const me = await api("/api/admin/me");
    if (me.ok && me.data.session) {
      window.location.href = "/admin/dashboard";
      return;
    }

    const alertEl = document.getElementById("admin-login-alert");
    const form = document.getElementById("admin-login-form");

    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearMsg(alertEl);
      const email = document.getElementById("admin-email")?.value || "";
      const password = document.getElementById("admin-password")?.value || "";

      const res = await api("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        showMsg(alertEl, res.data.error || "Sign in failed.", "error");
        return;
      }
      showMsg(alertEl, "Authenticated. Opening Admin Dashboard…", "success");
      setTimeout(() => {
        window.location.href = "/admin/dashboard";
      }, 300);
    });
  }

  /* ---------- ADMIN RECOVERY PAGE ---------- */
  if (page === "recover") {
    const params = new URLSearchParams(window.location.search);
    const alertEl = document.getElementById("owner-recover-alert");
    const forgotFlow = document.getElementById("owner-forgot-flow");
    const step1 = document.getElementById("owner-forgot-step1");
    const step2 = document.getElementById("owner-forgot-step2");
    const done = document.getElementById("owner-forgot-done");
    const changeForm = document.getElementById("owner-change-form");
    const emailDisplay = document.getElementById("owner-registered-email-display");
    const codeBanner = document.getElementById("owner-reset-code-banner");
    const stepsEl = document.getElementById("owner-recovery-steps");

    let mode = params.get("mode") === "change" ? "change" : "forgot";
    let pendingEmail = "";

    function setStep(num) {
      stepsEl?.querySelectorAll("[data-step]").forEach((li) => {
        const n = Number(li.dataset.step);
        li.classList.toggle("is-active", n === num);
        li.classList.toggle("is-done", n < num);
      });
    }

    function syncMode() {
      document.querySelectorAll("[data-reset-mode]").forEach((btn) => {
        const active = btn.dataset.resetMode === mode;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      if (forgotFlow) forgotFlow.hidden = mode !== "forgot";
      if (changeForm) changeForm.hidden = mode !== "change";
      clearMsg(alertEl);
    }

    document.querySelectorAll("[data-reset-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mode = btn.dataset.resetMode;
        syncMode();
      });
    });

    async function sendCode(email) {
      clearMsg(alertEl);
      const res = await api("/api/admin/request-reset", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        showMsg(alertEl, res.data.error || "Could not send recovery code.", "error");
        return;
      }
      pendingEmail = email.trim().toLowerCase();
      if (emailDisplay) emailDisplay.textContent = pendingEmail;
      if (codeBanner) {
        codeBanner.textContent = res.data.message || "Recovery code sent.";
        codeBanner.hidden = false;
      }
      if (step1) step1.hidden = true;
      if (step2) step2.hidden = false;
      if (done) done.hidden = true;
      setStep(2);
    }

    step1?.addEventListener("submit", async (e) => {
      e.preventDefault();
      await sendCode(document.getElementById("owner-forgot-email")?.value || "");
    });

    document.getElementById("owner-resend-code-btn")?.addEventListener("click", async () => {
      if (pendingEmail) await sendCode(pendingEmail);
    });

    document.getElementById("owner-change-email-btn")?.addEventListener("click", () => {
      clearMsg(alertEl);
      if (step1) step1.hidden = false;
      if (step2) step2.hidden = true;
      if (codeBanner) codeBanner.hidden = true;
      setStep(1);
    });

    step2?.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearMsg(alertEl);
      const code = document.getElementById("owner-forgot-code")?.value || "";
      const newPassword = document.getElementById("owner-forgot-new")?.value || "";
      const confirmPassword = document.getElementById("owner-forgot-confirm")?.value || "";
      if (newPassword !== confirmPassword) {
        showMsg(alertEl, "New passwords do not match.", "error");
        return;
      }
      const res = await api("/api/admin/verify-and-reset", {
        method: "POST",
        body: JSON.stringify({ email: pendingEmail, code, newPassword }),
      });
      if (!res.ok) {
        showMsg(alertEl, res.data.error || "Reset failed.", "error");
        return;
      }
      step2.hidden = true;
      if (done) done.hidden = false;
      setStep(3);
    });

    changeForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearMsg(alertEl);
      const email = document.getElementById("owner-change-email")?.value || "";
      const currentPassword = document.getElementById("owner-change-current")?.value || "";
      const newPassword = document.getElementById("owner-change-new")?.value || "";
      const confirmPassword = document.getElementById("owner-change-confirm")?.value || "";
      if (newPassword !== confirmPassword) {
        showMsg(alertEl, "New passwords do not match.", "error");
        return;
      }
      const res = await api("/api/admin/change-password", {
        method: "POST",
        body: JSON.stringify({ email, currentPassword, newPassword }),
      });
      if (!res.ok) {
        showMsg(alertEl, res.data.error || "Password update failed.", "error");
        return;
      }
      changeForm.reset();
      showMsg(alertEl, "Admin password updated! You can now sign in.", "success");
    });

    syncMode();
  }

  /* ---------- ADMIN DASHBOARD PAGE ---------- */
  if (page === "dashboard") {
    const me = await api("/api/admin/me");
    if (!me.ok || !me.data.session) {
      window.location.href = "/admin";
      return;
    }
    const storageMode = await api("/api/admin/storage-mode");
    const blobUploadsEnabled = storageMode.ok && storageMode.data.mode === "blob";

    const workspace = document.getElementById("admin-workspace");
    if (workspace) workspace.hidden = false;
    const navName = document.getElementById("admin-nav-name");
    if (navName) navName.textContent = me.data.session.name || "Admin";

    document.getElementById("admin-logout-btn")?.addEventListener("click", async () => {
      await api("/api/admin/logout", { method: "POST" });
      window.location.href = "/admin/logout";
    });

    // PDF preview modal
    const modal = document.getElementById("reader-modal");
    const frame = document.getElementById("reader-frame");
    const closeBtn = document.getElementById("reader-close");
    const openTab = document.getElementById("reader-open-tab");
    const downloadBtn = document.getElementById("reader-download");

    function openPreview(book) {
      const pdfUrl = assetUrl(book.pdf);
      document.getElementById("reader-category").textContent = book.category;
      document.getElementById("reader-title").textContent = book.title;
      document.getElementById("reader-sub").textContent = `${book.year} · ${book.displayPages} · ${book.language}`;
      frame.src = `${pdfUrl}#view=FitH`;
      openTab.href = pdfUrl;
      downloadBtn.href = pdfUrl;
      downloadBtn.setAttribute("download", `${book.id}.pdf`);
      modal.hidden = false;
      document.body.classList.add("modal-open");
      closeBtn?.focus();
    }

    function closePreview() {
      modal.hidden = true;
      document.body.classList.remove("modal-open");
      frame.src = "about:blank";
    }

    document.getElementById("reader-backdrop")?.addEventListener("click", closePreview);
    closeBtn?.addEventListener("click", closePreview);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) closePreview();
    });

    // Form elements
    const form = document.getElementById("admin-book-form");
    const toast = document.getElementById("admin-toast");
    const formTitle = document.getElementById("book-form-title");
    const submitBtn = document.getElementById("book-submit-btn");
    const cancelEditBtn = document.getElementById("cancel-edit-btn");
    const editingIdEl = document.getElementById("editing-book-id");

    const titleEl = document.getElementById("book-title");
    const subtitleEl = document.getElementById("book-subtitle");
    const yearEl = document.getElementById("book-year");
    const categoryEl = document.getElementById("book-category");
    const pagesEl = document.getElementById("book-pages");
    const languageEl = document.getElementById("book-language");
    const isbnEl = document.getElementById("book-isbn");
    const summaryEl = document.getElementById("book-summary");
    const coverFileEl = document.getElementById("book-cover-file");
    const coverUrlEl = document.getElementById("book-cover-url");
    const coverPreviewImg = document.getElementById("cover-preview-img");
    const coverPreviewEmpty = document.getElementById("cover-preview-empty");
    const pdfFileEl = document.getElementById("book-pdf-file");
    const pdfUrlEl = document.getElementById("book-pdf-url");
    const pdfNote = document.getElementById("pdf-selected-note");
    const featuredEl = document.getElementById("book-featured");
    const listEl = document.getElementById("admin-books-list");

    let coverDataUrl = "";
    let pdfDataUrl = "";
    let coverPreviewObjectUrl = "";
    let confirmDeleteId = null;
    let cachedBooks = [];

    function setPreviewImg(src) {
      if (src) {
        if (coverPreviewObjectUrl && src !== coverPreviewObjectUrl) {
          URL.revokeObjectURL(coverPreviewObjectUrl);
          coverPreviewObjectUrl = "";
        }
        coverPreviewImg.src = src.startsWith("blob:") ? src : assetUrl(src);
        coverPreviewImg.hidden = false;
        coverPreviewEmpty.hidden = true;
      } else {
        if (coverPreviewObjectUrl) URL.revokeObjectURL(coverPreviewObjectUrl);
        coverPreviewObjectUrl = "";
        coverPreviewImg.hidden = true;
        coverPreviewEmpty.hidden = false;
      }
    }

    coverFileEl?.addEventListener("change", async () => {
      const file = coverFileEl.files && coverFileEl.files[0];
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) {
        showMsg(toast, "Cover image must be under 4 MB.", "error");
        coverFileEl.value = "";
        return;
      }
      if (blobUploadsEnabled) {
        coverDataUrl = "";
        if (coverPreviewObjectUrl) URL.revokeObjectURL(coverPreviewObjectUrl);
        coverPreviewObjectUrl = URL.createObjectURL(file);
      } else {
        coverDataUrl = await readFileAsDataUrl(file);
      }
      coverUrlEl.value = "";
      setPreviewImg(blobUploadsEnabled ? coverPreviewObjectUrl : coverDataUrl);
    });

    coverUrlEl?.addEventListener("input", () => {
      const v = coverUrlEl.value.trim();
      if (v) {
        coverDataUrl = "";
        coverFileEl.value = "";
        setPreviewImg(v);
      } else if (!coverDataUrl) {
        setPreviewImg("");
      }
    });

    pdfFileEl?.addEventListener("change", async () => {
      const file = pdfFileEl.files && pdfFileEl.files[0];
      if (!file) {
        pdfDataUrl = "";
        pdfNote.textContent = "No PDF uploaded yet.";
        return;
      }
      if (file.size > 24 * 1024 * 1024) {
        showMsg(toast, "PDF file must be under 24 MB.", "error");
        pdfFileEl.value = "";
        return;
      }
      pdfDataUrl = blobUploadsEnabled ? "" : await readFileAsDataUrl(file);
      pdfUrlEl.value = "";
      pdfNote.textContent = `Ready to upload: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`;
    });

    function resetForm() {
      form.reset();
      editingIdEl.value = "";
      languageEl.value = "English";
      coverDataUrl = "";
      pdfDataUrl = "";
      setPreviewImg("");
      pdfNote.textContent = "No PDF uploaded yet.";
      formTitle.textContent = "Add New Book";
      submitBtn.textContent = "+ Add Book to Shared Library";
      cancelEditBtn.hidden = true;
    }

    cancelEditBtn?.addEventListener("click", () => {
      resetForm();
      clearMsg(toast);
    });

    function startEdit(book) {
      clearMsg(toast);
      editingIdEl.value = book.id;
      titleEl.value = book.title || "";
      subtitleEl.value = book.subtitle || "";
      yearEl.value = book.year || "";
      categoryEl.value = book.category || "";
      pagesEl.value = book.displayPages || "";
      languageEl.value = book.language || "English";
      isbnEl.value = book.isbn || "";
      summaryEl.value = book.summary || "";
      featuredEl.checked = Boolean(book.featured);
      coverDataUrl = "";
      pdfDataUrl = "";
      coverFileEl.value = "";
      pdfFileEl.value = "";
      coverUrlEl.value = book.cover && !book.cover.startsWith("data:") ? book.cover : "";
      pdfUrlEl.value = book.pdf || "";
      setPreviewImg(book.cover || "");
      pdfNote.textContent = book.pdf && book.pdf.startsWith("uploads/")
        ? "Using uploaded PDF on disk (choose a new file to replace)."
        : "Using PDF path below (or upload a new PDF file).";
      formTitle.textContent = `Edit Book: ${book.title}`;
      submitBtn.textContent = "Save Changes";
      cancelEditBtn.hidden = false;
      formTitle.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    async function refreshLibrary() {
      const [booksRes, statsRes] = await Promise.all([
        api("/api/admin/books"),
        api("/api/admin/stats"),
      ]);
      if (booksRes.status === 401 || statsRes.status === 401) {
        window.location.href = "/admin";
        return;
      }

      cachedBooks = booksRes.data.books || [];
      const st = statsRes.data.stats || {};
      document.getElementById("stat-total-books").textContent = String(st.totalBooks ?? cachedBooks.length);
      document.getElementById("stat-categories").textContent = String(st.categories ?? 0);
      document.getElementById("stat-uploaded-pdfs").textContent = String(st.uploadedPdfs ?? 0);
      document.getElementById("stat-users").textContent = String(st.accounts ?? 0);
      document.getElementById("admin-list-count").textContent = `${cachedBooks.length} ${cachedBooks.length === 1 ? "book" : "books"}`;

      if (cachedBooks.length === 0) {
        listEl.innerHTML = `<div class="empty-library-card"><h3>Library is empty</h3><p>Use the form to add your first book.</p></div>`;
        return;
      }

      listEl.innerHTML = cachedBooks
        .map((book) => {
          const isUploaded = String(book.pdf || "").startsWith("uploads/");
          const confirming = confirmDeleteId === book.id;
          return `
            <article class="admin-book-row">
              <img src="${escapeAttr(assetUrl(book.cover))}" alt="${escapeAttr(book.title)} cover" class="admin-book-thumb" />
              <div class="admin-book-info">
                <div class="admin-book-meta">
                  <span>${escapeHtml(book.category)}</span>
                  <span>·</span>
                  <span>${escapeHtml(book.year)}</span>
                  ${book.featured ? `<span class="mini-tag mini-tag-gold">Featured</span>` : ""}
                  <span class="mini-tag">${isUploaded ? "Uploaded PDF" : "PDF File"}</span>
                </div>
                <h3 class="admin-book-title">${escapeHtml(book.title)}</h3>
                <p class="admin-book-sub">${escapeHtml(book.subtitle)}</p>
                <div class="admin-book-actions">
                  <button type="button" class="admin-chip-btn" data-preview="${escapeAttr(book.id)}">Preview PDF</button>
                  <button type="button" class="admin-chip-btn" data-edit="${escapeAttr(book.id)}">Edit</button>
                  ${
                    confirming
                      ? `<button type="button" class="admin-chip-btn is-danger-solid" data-confirm-del="${escapeAttr(book.id)}">Confirm Remove</button>
                         <button type="button" class="admin-chip-btn" data-cancel-del>Cancel</button>`
                      : `<button type="button" class="admin-chip-btn is-danger" data-del="${escapeAttr(book.id)}">Remove</button>`
                  }
                </div>
              </div>
            </article>`;
        })
        .join("");

      listEl.querySelectorAll("[data-preview]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const b = cachedBooks.find((x) => x.id === btn.dataset.preview);
          if (b) openPreview(b);
        })
      );
      listEl.querySelectorAll("[data-edit]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const b = cachedBooks.find((x) => x.id === btn.dataset.edit);
          if (b) startEdit(b);
        })
      );
      listEl.querySelectorAll("[data-del]").forEach((btn) =>
        btn.addEventListener("click", () => {
          confirmDeleteId = btn.dataset.del;
          refreshLibrary();
        })
      );
      listEl.querySelectorAll("[data-cancel-del]").forEach((btn) =>
        btn.addEventListener("click", () => {
          confirmDeleteId = null;
          refreshLibrary();
        })
      );
      listEl.querySelectorAll("[data-confirm-del]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          const res = await api(`/api/admin/books/${encodeURIComponent(btn.dataset.confirmDel)}`, {
            method: "DELETE",
          });
          if (!res.ok) {
            showMsg(toast, res.data.error || "Delete failed.", "error");
            return;
          }
          if (editingIdEl.value === btn.dataset.confirmDel) resetForm();
          confirmDeleteId = null;
          await refreshLibrary();
          showMsg(toast, "Book removed from shared library.", "success");
        })
      );
    }

    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearMsg(toast);
      const editingId = editingIdEl.value;
      const payload = {
        title: titleEl.value.trim(),
        subtitle: subtitleEl.value.trim(),
        year: yearEl.value.trim(),
        category: categoryEl.value.trim(),
        displayPages: pagesEl.value.trim(),
        language: languageEl.value.trim(),
        isbn: isbnEl.value.trim(),
        summary: summaryEl.value.trim(),
        featured: featuredEl.checked,
        cover: coverUrlEl.value.trim() || undefined,
        pdf: pdfUrlEl.value.trim() || undefined,
        coverDataUrl: blobUploadsEnabled ? undefined : coverDataUrl || undefined,
        pdfDataUrl: blobUploadsEnabled ? undefined : pdfDataUrl || undefined,
      };

      if (blobUploadsEnabled) {
        try {
          const coverFile = coverFileEl.files && coverFileEl.files[0];
          const pdfFile = pdfFileEl.files && pdfFileEl.files[0];
          if (coverFile) {
            payload.coverBlobPath = await window.pustakalayaBlobUpload(coverFile, "cover");
          }
          if (pdfFile) {
            payload.pdfBlobPath = await window.pustakalayaBlobUpload(pdfFile, "pdf");
          }
        } catch (error) {
          showMsg(toast, error.message || "Could not upload the selected file.", "error");
          return;
        }
      }

      const res = editingId
        ? await api(`/api/admin/books/${encodeURIComponent(editingId)}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await api("/api/admin/books", {
            method: "POST",
            body: JSON.stringify(payload),
          });

      if (!res.ok) {
        showMsg(toast, res.data.error || "Failed to save book.", "error");
        return;
      }

      showMsg(
        toast,
        editingId
          ? `Updated "${payload.title}" — live on localhost:3000/books.`
          : `Added "${payload.title}" — live on localhost:3000/books.`,
        "success"
      );
      resetForm();
      await refreshLibrary();
    });

    document.getElementById("reset-library-btn")?.addEventListener("click", async () => {
      const res = await api("/api/admin/books/reset", { method: "POST" });
      if (!res.ok) {
        showMsg(toast, res.data.error || "Reset failed.", "error");
        return;
      }
      confirmDeleteId = null;
      resetForm();
      await refreshLibrary();
      showMsg(toast, "Shared library reset to the 4 default sample books.", "success");
    });

    // Change password inside dashboard
    const pwForm = document.getElementById("admin-change-pw-form");
    const pwAlert = document.getElementById("admin-pw-alert");
    pwForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearMsg(pwAlert);
      const currentPassword = document.getElementById("dash-current-pw")?.value || "";
      const newPassword = document.getElementById("dash-new-pw")?.value || "";
      const confirmPassword = document.getElementById("dash-confirm-pw")?.value || "";
      if (newPassword !== confirmPassword) {
        showMsg(pwAlert, "New passwords do not match.", "error");
        return;
      }
      const res = await api("/api/admin/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!res.ok) {
        showMsg(pwAlert, res.data.error || "Password update failed.", "error");
        return;
      }
      pwForm.reset();
      showMsg(pwAlert, "Admin password updated successfully.", "success");
    });

    // Achievement management
    const achievementForm = document.getElementById("admin-achievement-form");
    const achievementAlert = document.getElementById("admin-achievement-alert");
    const achievementFormTitle = document.getElementById("achievement-form-title");
    const achievementSubmitBtn = document.getElementById("achievement-submit-btn");
    const achievementCancelEditBtn = document.getElementById("achievement-cancel-edit-btn");
    const achievementEditingId = document.getElementById("editing-achievement-id");
    const achievementYear = document.getElementById("achievement-year");
    const achievementCategory = document.getElementById("achievement-category");
    const achievementTitle = document.getElementById("achievement-title");
    const achievementOrganization = document.getElementById("achievement-organization");
    const achievementDescription = document.getElementById("achievement-description");
    const achievementPhotoFile = document.getElementById("achievement-photo-file");
    const achievementPhotoPreview = document.getElementById("achievement-photo-preview");
    const achievementPhotoPreviewEmpty = document.getElementById("achievement-photo-preview-empty");
    const achievementRemovePhotoWrap = document.getElementById("achievement-remove-photo-wrap");
    const achievementRemovePhoto = document.getElementById("achievement-remove-photo");
    const achievementList = document.getElementById("admin-achievements-list");
    let cachedAchievements = [];
    let confirmingAchievementId = null;
    let achievementPhotoDataUrl = "";
    let achievementPhotoPreviewObjectUrl = "";

    function setAchievementPhotoPreview(src) {
      if (src) {
        if (achievementPhotoPreviewObjectUrl && src !== achievementPhotoPreviewObjectUrl) {
          URL.revokeObjectURL(achievementPhotoPreviewObjectUrl);
          achievementPhotoPreviewObjectUrl = "";
        }
        achievementPhotoPreview.src = src.startsWith("blob:") ? src : assetUrl(src);
        achievementPhotoPreview.hidden = false;
        achievementPhotoPreviewEmpty.hidden = true;
      } else {
        if (achievementPhotoPreviewObjectUrl) URL.revokeObjectURL(achievementPhotoPreviewObjectUrl);
        achievementPhotoPreviewObjectUrl = "";
        achievementPhotoPreview.removeAttribute("src");
        achievementPhotoPreview.hidden = true;
        achievementPhotoPreviewEmpty.hidden = false;
      }
    }

    function resetAchievementForm() {
      achievementForm?.reset();
      if (achievementEditingId) achievementEditingId.value = "";
      if (achievementPhotoFile) achievementPhotoFile.value = "";
      if (achievementRemovePhotoWrap) achievementRemovePhotoWrap.hidden = true;
      achievementPhotoDataUrl = "";
      setAchievementPhotoPreview("");
      if (achievementFormTitle) achievementFormTitle.textContent = "Add Achievement";
      if (achievementSubmitBtn) achievementSubmitBtn.textContent = "+ Add Achievement";
      if (achievementCancelEditBtn) achievementCancelEditBtn.hidden = true;
    }

    async function refreshAchievements() {
      const res = await api("/api/admin/achievements");
      if (res.status === 401) {
        window.location.href = "/admin";
        return;
      }
      cachedAchievements = res.data.achievements || [];
      document.getElementById("achievement-list-count").textContent =
        `${cachedAchievements.length} ${cachedAchievements.length === 1 ? "entry" : "entries"}`;

      if (!cachedAchievements.length) {
        achievementList.innerHTML = `<div class="empty-library-card"><h3>No achievements yet</h3><p>Use the form above to add one.</p></div>`;
        return;
      }

      achievementList.innerHTML = cachedAchievements
        .map((item) => {
          const confirming = confirmingAchievementId === item.id;
          return `
            <article class="admin-achievement-row">
              <div class="admin-achievement-meta">
                <span class="mini-tag mini-tag-gold">${escapeHtml(item.category)}</span>
                ${item.year ? `<span>${escapeHtml(item.year)}</span>` : ""}
              </div>
              ${item.image ? `<img class="admin-achievement-photo" src="${escapeAttr(assetUrl(item.image))}" alt="${escapeAttr(item.title)} photo" />` : ""}
              <h4>${escapeHtml(item.title)}</h4>
              ${item.organization ? `<p class="admin-achievement-org">${escapeHtml(item.organization)}</p>` : ""}
              ${item.description ? `<p class="admin-achievement-desc">${escapeHtml(item.description)}</p>` : ""}
              <div class="admin-book-actions">
                <button type="button" class="admin-chip-btn" data-achievement-edit="${escapeAttr(item.id)}">Edit</button>
                ${confirming
                  ? `<button type="button" class="admin-chip-btn is-danger-solid" data-achievement-confirm="${escapeAttr(item.id)}">Confirm Remove</button>
                     <button type="button" class="admin-chip-btn" data-achievement-cancel>Cancel</button>`
                  : `<button type="button" class="admin-chip-btn is-danger" data-achievement-delete="${escapeAttr(item.id)}">Remove</button>`}
              </div>
            </article>`;
        })
        .join("");

      achievementList.querySelectorAll("[data-achievement-edit]").forEach((btn) =>
        btn.addEventListener("click", () => {
          const item = cachedAchievements.find((x) => x.id === btn.dataset.achievementEdit);
          if (!item) return;
          clearMsg(achievementAlert);
          achievementEditingId.value = item.id;
          achievementYear.value = item.year || "";
          achievementCategory.value = item.category || "";
          achievementTitle.value = item.title || "";
          achievementOrganization.value = item.organization || "";
          achievementDescription.value = item.description || "";
          achievementPhotoFile.value = "";
          achievementPhotoDataUrl = "";
          achievementRemovePhoto.checked = false;
          achievementRemovePhotoWrap.hidden = !item.image;
          setAchievementPhotoPreview(item.image || "");
          achievementFormTitle.textContent = `Edit: ${item.title}`;
          achievementSubmitBtn.textContent = "Save Changes";
          achievementCancelEditBtn.hidden = false;
          achievementForm.scrollIntoView({ behavior: "smooth", block: "center" });
        })
      );
      achievementList.querySelectorAll("[data-achievement-delete]").forEach((btn) =>
        btn.addEventListener("click", () => {
          confirmingAchievementId = btn.dataset.achievementDelete;
          refreshAchievements();
        })
      );
      achievementList.querySelectorAll("[data-achievement-cancel]").forEach((btn) =>
        btn.addEventListener("click", () => {
          confirmingAchievementId = null;
          refreshAchievements();
        })
      );
      achievementList.querySelectorAll("[data-achievement-confirm]").forEach((btn) =>
        btn.addEventListener("click", async () => {
          const res = await api(`/api/admin/achievements/${encodeURIComponent(btn.dataset.achievementConfirm)}`, {
            method: "DELETE",
          });
          if (!res.ok) {
            showMsg(achievementAlert, res.data.error || "Failed to remove achievement.", "error");
            return;
          }
          if (achievementEditingId.value === btn.dataset.achievementConfirm) resetAchievementForm();
          confirmingAchievementId = null;
          await refreshAchievements();
          showMsg(achievementAlert, "Achievement removed.", "success");
        })
      );
    }

    achievementCancelEditBtn?.addEventListener("click", () => {
      resetAchievementForm();
      clearMsg(achievementAlert);
    });

    achievementPhotoFile?.addEventListener("change", async () => {
      const file = achievementPhotoFile.files && achievementPhotoFile.files[0];
      if (!file) {
        achievementPhotoDataUrl = "";
        const current = cachedAchievements.find((item) => item.id === achievementEditingId.value);
        setAchievementPhotoPreview(current && !achievementRemovePhoto.checked ? current.image : "");
        return;
      }
      if (file.size > 4 * 1024 * 1024) {
        showMsg(achievementAlert, "Achievement photo must be under 4 MB.", "error");
        achievementPhotoFile.value = "";
        return;
      }
      try {
        if (blobUploadsEnabled) {
          achievementPhotoDataUrl = "";
          if (achievementPhotoPreviewObjectUrl) URL.revokeObjectURL(achievementPhotoPreviewObjectUrl);
          achievementPhotoPreviewObjectUrl = URL.createObjectURL(file);
        } else {
          achievementPhotoDataUrl = await readFileAsDataUrl(file);
        }
        if (achievementRemovePhoto) achievementRemovePhoto.checked = false;
        setAchievementPhotoPreview(
          blobUploadsEnabled ? achievementPhotoPreviewObjectUrl : achievementPhotoDataUrl
        );
      } catch (error) {
        showMsg(achievementAlert, error.message || "Could not read the selected photo.", "error");
      }
    });

    achievementRemovePhoto?.addEventListener("change", () => {
      if (achievementRemovePhoto.checked) {
        achievementPhotoDataUrl = "";
        if (achievementPhotoFile) achievementPhotoFile.value = "";
        setAchievementPhotoPreview("");
      } else {
        const current = cachedAchievements.find((item) => item.id === achievementEditingId.value);
        setAchievementPhotoPreview(achievementPhotoDataUrl || (current && current.image) || "");
      }
    });

    achievementForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearMsg(achievementAlert);
      const payload = {
        year: achievementYear.value.trim(),
        category: achievementCategory.value.trim(),
        title: achievementTitle.value.trim(),
        organization: achievementOrganization.value.trim(),
        description: achievementDescription.value.trim(),
        imageDataUrl: blobUploadsEnabled ? undefined : achievementPhotoDataUrl || undefined,
        removeImage: achievementRemovePhoto.checked,
      };
      if (blobUploadsEnabled && !achievementRemovePhoto.checked) {
        const imageFile = achievementPhotoFile.files && achievementPhotoFile.files[0];
        if (imageFile) {
          try {
            payload.imageBlobPath = await window.pustakalayaBlobUpload(imageFile, "achievement");
          } catch (error) {
            showMsg(achievementAlert, error.message || "Could not upload the selected photo.", "error");
            return;
          }
        }
      }
      const editingId = achievementEditingId.value;
      const res = editingId
        ? await api(`/api/admin/achievements/${encodeURIComponent(editingId)}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await api("/api/admin/achievements", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      if (!res.ok) {
        showMsg(achievementAlert, res.data.error || "Failed to save achievement.", "error");
        return;
      }
      showMsg(
        achievementAlert,
        editingId ? "Achievement updated live on the public site." : "Achievement added live on the public site.",
        "success"
      );
      resetAchievementForm();
      await refreshAchievements();
    });

    await refreshLibrary();
    await refreshAchievements();
  }
})();
