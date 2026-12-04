(function initAzuStudyUpgrades() {
  if (window.__azuStudyUpgradesLoaded) return;
  window.__azuStudyUpgradesLoaded = true;

  // =========================================================================
  // PHẦN 1: HỆ THỐNG LỊCH ÔN TẬP NGẮT QUÃNG (SRS - SM2) TRONG MODAL FLASHCARDS
  // =========================================================================
  const DAY_MS = 24 * 60 * 60 * 1000;

  function getDecks() {
    if (typeof flashcardDecks !== 'undefined' && Array.isArray(flashcardDecks)) {
      return flashcardDecks;
    }
    try {
      return JSON.parse(localStorage.getItem('azu_flashcard_decks') || '[]');
    } catch (e) {
      return [];
    }
  }

  async function persistDecks() {
    const decks = getDecks();
    try {
      localStorage.setItem('azu_flashcard_decks', JSON.stringify(decks));
      if (typeof saveDataToCloud === 'function' && typeof supabaseClient !== 'undefined') {
        const { data: { session } } = await supabaseClient.auth.getSession();
        const uid = session?.user?.id || (await supabaseClient.auth.getUser())?.data?.user?.id;
        if (uid) await saveDataToCloud(uid);
      }
    } catch (e) {}
    refreshDueBadges();
  }

  function isCardDueToday(card) {
    if (!card) return false;
    if (!card.srs || typeof card.srs.dueAt !== 'number') return true;
    return card.srs.dueAt <= Date.now();
  }

  function getDueCards(deckId = '') {
    const decks = getDecks();
    const list = [];
    decks.forEach(d => {
      if (deckId && d.id !== deckId) return;
      (d.cards || []).forEach((c, idx) => {
        if (isCardDueToday(c)) {
          list.push({ deckId: d.id, deckName: d.name, cardIndex: idx, card: c });
        }
      });
    });
    return list;
  }

  function applySrsRating(card, rating) {
    const now = Date.now();
    const srs = card.srs || { reps: 0, interval: 0, ease: 2.5, dueAt: now };

    if (rating === 'again') {
      srs.reps = 0;
      srs.interval = 0;
      srs.ease = Math.max(1.3, srs.ease - 0.2);
      srs.dueAt = now + 10 * 60 * 1000;
    } else if (rating === 'hard') {
      srs.reps = Math.max(1, srs.reps);
      srs.interval = Math.max(1, Math.round((srs.interval || 1) * 1.2));
      srs.ease = Math.max(1.3, srs.ease - 0.15);
      srs.dueAt = now + srs.interval * DAY_MS;
    } else if (rating === 'good') {
      srs.reps += 1;
      if (srs.reps === 1) srs.interval = 1;
      else if (srs.reps === 2) srs.interval = 3;
      else srs.interval = Math.round(srs.interval * srs.ease);
      srs.dueAt = now + srs.interval * DAY_MS;
    } else if (rating === 'easy') {
      srs.reps += 1;
      if (srs.reps === 1) srs.interval = 4;
      else srs.interval = Math.round(srs.interval * srs.ease * 1.3);
      srs.ease += 0.15;
      srs.dueAt = now + srs.interval * DAY_MS;
    }

    srs.lastReviewed = now;
    card.srs = srs;
  }

  window.azuMarkWordForSrsReview = function(wordText) {
    if (!wordText) return;
    let changed = false;
    getDecks().forEach(d => {
      (d.cards || []).forEach(c => {
        if (c.word && c.word.trim().toLowerCase() === wordText.trim().toLowerCase()) {
          c.srs = c.srs || { reps: 0, interval: 0, ease: 2.5 };
          c.srs.dueAt = Date.now() - 1000;
          changed = true;
        }
      });
    });
    if (changed) persistDecks();
  };

  function refreshDueBadges() {
    const dueCount = getDueCards().length;

    // 1. Huy hiệu trên nút "Flashcards Từ Vựng" ở thanh menu bên trái
    const sideBtns = Array.from(document.querySelectorAll('aside button, nav button, aside a, nav a'));
    const fcSideBtn = sideBtns.find(el => /Flashcards/i.test(el.textContent || ''));
    if (fcSideBtn) {
      let badge = document.getElementById('azuSrsSidebarBadge');
      if (!badge) {
        badge = document.createElement('span');
        badge.id = 'azuSrsSidebarBadge';
        fcSideBtn.appendChild(badge);
      }
      badge.textContent = dueCount > 0 ? `${dueCount}` : '✓';
      badge.className = dueCount > 0
        ? 'ml-auto px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white shrink-0'
        : 'ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 shrink-0';
    }

    // 2. Chèn thẳng vào bên trong Modal "Flashcards" đang mở
    injectSrsBannerInFlashcardModal(dueCount);
  }

  function injectSrsBannerInFlashcardModal(dueCount) {
    // Tìm phần tử chữ "Chọn một bộ thẻ để học:" nằm bên trong hộp thoại Flashcards
    const promptEl = Array.from(document.querySelectorAll('p, div, span, label')).find(el => {
      if (el.children.length > 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && /Chọn một bộ thẻ để học/i.test((el.textContent || '').trim());
    });

    if (!promptEl) return;

    // Khung hàng ngang chứa chữ "Chọn một bộ thẻ để học:" và nút "+ Tạo bộ mới"
    const topBarRow = promptEl.parentElement;
    if (!topBarRow || !topBarRow.parentElement) return;

    let banner = document.getElementById('azuSrsFlashcardBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'azuSrsFlashcardBanner';
      banner.className = 'mb-4 p-3 rounded-2xl bg-gradient-to-r from-indigo-950/90 via-slate-900 to-rose-950/60 border border-indigo-500/30 flex flex-wrap items-center justify-between gap-2.5';
      topBarRow.parentElement.insertBefore(banner, topBarRow);
    }

    banner.innerHTML = `
      <div class="flex items-center gap-2.5">
        <div class="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-300 font-black text-xs shrink-0">
          ${dueCount}
        </div>
        <div>
          <div class="text-xs font-black text-white">
            Lịch Ôn Ngắt Quãng: <span class="text-rose-400">${dueCount} thẻ cần ôn hôm nay</span>
          </div>
          <div class="text-[10px] text-slate-400">
            Tự tính lịch lặp lại theo mức độ nhớ
          </div>
        </div>
      </div>
      <button type="button" onclick="openAzuSrsReviewModal()" class="px-3.5 py-1.5 rounded-xl ${dueCount > 0 ? 'bg-rose-600 hover:bg-rose-500 text-white shadow' : 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'} text-xs font-extrabold transition">
        ${dueCount > 0 ? `Ôn ngay (${dueCount})` : 'Đã xong hôm nay ✓'}
      </button>
    `;
  }

  window.openAzuSrsReviewModal = function(deckId = '') {
    let queue = getDueCards(deckId);
    if (queue.length === 0) {
      if (typeof showToast === 'function') showToast('Tuyệt vời! Bạn đã ôn hết toàn bộ thẻ đến hạn hôm nay.');
      return;
    }

    let modal = document.getElementById('azuSrsReviewModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'azuSrsReviewModal';
      modal.className = 'fixed inset-0 z-[2147483645] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5';
      document.body.appendChild(modal);
    }

    let flipped = false;
    let reviewedCount = 0;

    function speak(text) {
      try {
        if (!('speechSynthesis' in window) || !text) return;
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = /[\u4e00-\u9fa5]/.test(text) ? 'zh-CN' : 'en-US';
        u.rate = 0.95;
        window.speechSynthesis.speak(u);
      } catch (e) {}
    }

    function renderCurrent() {
      if (queue.length === 0) {
        persistDecks();
        modal.innerHTML = `
          <div class="w-full max-w-md bg-slate-900 border border-emerald-500/40 rounded-3xl p-6 text-center text-white space-y-4 shadow-2xl">
            <div class="text-3xl font-black text-emerald-400">HOÀN THÀNH!</div>
            <p class="text-sm text-slate-300">Bạn vừa hoàn tất <strong>${reviewedCount}</strong> thẻ ôn tập theo lịch SRS hôm nay.</p>
            <button type="button" onclick="document.getElementById('azuSrsReviewModal')?.remove()" class="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white">
              Quay lại Flashcards
            </button>
          </div>
        `;
        return;
      }

      const item = queue[0];
      const c = item.card;
      const curInterval = c.srs?.interval || 0;

      modal.innerHTML = `
        <div class="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-3xl overflow-hidden text-white shadow-2xl">
          <div class="flex items-center justify-between px-5 py-3.5 bg-slate-950 border-b border-slate-800">
            <div class="text-xs font-extrabold text-slate-300">
              Bộ: <span class="text-indigo-400">${item.deckName}</span> • Còn lại: <span class="text-rose-400 font-black">${queue.length}</span> thẻ
            </div>
            <button type="button" onclick="document.getElementById('azuSrsReviewModal')?.remove(); refreshAzuSrs();" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center text-xs">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div class="p-6">
            <div onclick="window.__flipAzuSrsCard()" class="cursor-pointer min-h-[210px] p-6 rounded-2xl bg-slate-800/80 border border-slate-700 hover:border-indigo-500/50 flex flex-col items-center justify-center text-center transition">
              <div class="text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-2">
                ${flipped ? 'Mặt sau — Đánh giá mức độ ghi nhớ' : 'Mặt trước — Bấm vào thẻ để lật xem nghĩa'}
              </div>
              <div class="flex items-center gap-2.5">
                <span class="text-2xl sm:text-3xl font-black text-white">${c.word}</span>
                <button type="button" onclick="event.stopPropagation(); window.__speakAzuSrsCard()" class="w-8 h-8 rounded-full bg-indigo-600/30 hover:bg-indigo-600 text-indigo-300 hover:text-white flex items-center justify-center text-xs">
                  <i class="fa-solid fa-volume-high"></i>
                </button>
              </div>
              ${c.pinyin ? `<div class="text-sm font-bold text-amber-400 mt-1">[ ${c.pinyin} ]</div>` : ''}

              ${flipped ? `
                <div class="w-full border-t border-slate-700 my-4"></div>
                <div class="text-lg font-extrabold text-emerald-300">${c.meaning}</div>${c.example ? `<div class="text-xs text-slate-300 italic mt-2">"${c.example}"</div>` : ''}
              ` : ''}
            </div>

            ${!flipped ? `
              <button type="button" onclick="window.__flipAzuSrsCard()" class="w-full mt-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-extrabold text-white">
                Hiển thị đáp án
              </button>
            ` : `
              <div class="grid grid-cols-4 gap-2 mt-4">
                <button type="button" onclick="window.__rateAzuSrsCard('again')" class="p-2.5 rounded-xl bg-rose-950/80 hover:bg-rose-600 border border-rose-500/40 text-center transition">
                  <div class="text-xs font-black text-rose-300">Quên</div>
                  <div class="text-[10px] text-slate-400">10 phút</div>
                </button>
                <button type="button" onclick="window.__rateAzuSrsCard('hard')" class="p-2.5 rounded-xl bg-amber-950/80 hover:bg-amber-600 border border-amber-500/40 text-center transition">
                  <div class="text-xs font-black text-amber-300">Khó</div>
                  <div class="text-[10px] text-slate-400">1 ngày</div>
                </button>
                <button type="button" onclick="window.__rateAzuSrsCard('good')" class="p-2.5 rounded-xl bg-emerald-950/80 hover:bg-emerald-600 border border-emerald-500/40 text-center transition">
                  <div class="text-xs font-black text-emerald-300">Nhớ</div>
                  <div class="text-[10px] text-slate-400">${curInterval <= 1 ? '3 ngày' : Math.round(curInterval * 2.5) + ' ngày'}</div>
                </button>
                <button type="button" onclick="window.__rateAzuSrsCard('easy')" class="p-2.5 rounded-xl bg-cyan-950/80 hover:bg-cyan-600 border border-cyan-500/40 text-center transition">
                  <div class="text-xs font-black text-cyan-300">Dễ</div>
                  <div class="text-[10px] text-slate-400">${curInterval <= 1 ? '5 ngày' : Math.round(curInterval * 3.2) + ' ngày'}</div>
                </button>
              </div>
            `}
          </div>
        </div>
      `;
    }

    window.__speakAzuSrsCard = () => speak(queue[0]?.card?.word);
    window.__flipAzuSrsCard = () => {
      flipped = !flipped;
      renderCurrent();
    };
    window.__rateAzuSrsCard = (rating) => {
      const current = queue.shift();
      applySrsRating(current.card, rating);
      if (rating === 'again') {
        queue.push(current);
      } else {
        reviewedCount++;
      }
      flipped = false;
      persistDecks();
      renderCurrent();
    };

    speak(queue[0]?.card?.word);
    renderCurrent();
  };

  window.refreshAzuSrs = refreshDueBadges;

  // =========================================================================
  // PHẦN 2: NÂNG CẤP TRỰC TIẾP BÊN TRONG MODAL "TRỢ LÝ CHECK BÀI VIẾT"
  // =========================================================================
  function injectWritingProStudio() {
    // Tìm nhãn "Dán đoạn văn tiếng Anh của bạn:" đang hiển thị trong Modal Trợ Lý Check Bài Viết
    const labelEl = Array.from(document.querySelectorAll('label, p, div, span')).find(el => {
      if (el.children.length > 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && /Dán đoạn văn tiếng Anh của bạn/i.test((el.textContent || '').trim());
    });

    if (!labelEl || document.getElementById('azuWritingProToolbar')) return;

    // Mở rộng chiều ngang của hộp thoại Modal Check Bài Viết cho thoáng đẹp
    const modalCard = labelEl.closest('div[class*="max-w-"]');
    if (modalCard) {
      modalCard.classList.remove('max-w-lg', 'max-w-xl', 'max-w-2xl');
      modalCard.classList.add('max-w-4xl');
    }

    const toolbar = document.createElement('div');
    toolbar.id = 'azuWritingProToolbar';
    toolbar.className = 'mb-3 p-3 rounded-2xl bg-slate-900/90 border border-indigo-500/30 space-y-2.5';
    toolbar.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-extrabold uppercase tracking-wider text-indigo-300">Chế độ chấm chuẩn thi:</span>
          <select id="azuWritingExamMode" class="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white outline-none">
            <option value="bec_memo">English — BEC Vantage (Memo / Email)</option>
            <option value="bec_proposal">English — BEC Vantage (Proposal / Report)</option>
            <option value="c1_essay">English — C1 Academic / TOEFL Essay</option>
            <option value="hsk3_writing">Tiếng Trung — HSK 3 (Đặt câu & Đoạn văn)</option>
          </select>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" onclick="generateAzuWritingPrompt()" class="px-3 py-1.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600 border border-indigo-500/40 text-xs font-bold text-indigo-200 hover:text-white transition">
            + Lấy đề từ Flashcards
          </button>
          <button type="button" id="azuProCheckBtn" onclick="runAzuProWritingCheck()" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white shadow transition">
            Chấm chuyên sâu & Lưu từ hay
          </button>
        </div>
      </div>
      <div id="azuWritingPromptBox" class="hidden p-2.5 rounded-xl bg-indigo-950/60 border border-indigo-500/30 text-xs text-indigo-200 leading-relaxed"></div>
      <div id="azuWritingProResult" class="hidden max-h-60 overflow-y-auto p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs sm:text-sm text-slate-200 space-y-2.5"></div>
    `;

    labelEl.parentElement.insertBefore(toolbar, labelEl);
  }

  window.generateAzuWritingPrompt = function() {
    const mode = document.getElementById('azuWritingExamMode')?.value || 'bec_memo';
    const box = document.getElementById('azuWritingPromptBox');
    if (!box) return;

    const allCards = [];
    getDecks().forEach(d => (d.cards || []).forEach(c => allCards.push(c)));
    const sampleWords = allCards.sort(() => Math.random() - 0.5).slice(0, 4).map(c => c.word);
    const vocabHint = sampleWords.length > 0
      ? `<div class="mt-1 text-amber-300 font-bold">Từ vựng gợi ý từ kho của bạn: ${sampleWords.join(' • ')}</div>`
      : '';

    const prompts = {
      bec_memo: '<strong>Đề BEC Vantage (40–50 từ):</strong> Bạn là trưởng nhóm dự án. Hãy viết một bản Memo ngắn gửi toàn bộ nhân viên thông báo dời lịch họp sang sáng thứ Sáu và yêu cầu gửi báo cáo tiến độ trước 17:00 thứ Năm.',
      bec_proposal: '<strong>Đề BEC Vantage (120–140 từ):</strong> Công ty bạn đang cân nhắc nâng cấp hệ thống chăm sóc khách hàng. Hãy viết một Proposal ngắn đề xuất giải pháp, nêu rõ lợi ích chi phí và kế hoạch triển khai.',
      c1_essay: '<strong>Đề C1 / TOEFL (150–200 từ):</strong> Do you agree or disagree that remote work improves long-term productivity for international companies? Support your opinion with specific reasons.',
      hsk3_writing: '<strong>Đề HSK 3 (80–100 chữ Hán):</strong> Hãy viết một đoạn văn ngắn kể về kế hoạch học tập và rèn luyện sức khỏe cuối tuần của bạn, sử dụng ít nhất 2 cấu trúc liên từ (như 虽然...但是..., 因为...所以..., 不但...而且...).'
    };

    box.innerHTML = (prompts[mode] || prompts.bec_memo) + vocabHint;
    box.classList.remove('hidden');
  };

  window.runAzuProWritingCheck = async function() {
    const toolbar = document.getElementById('azuWritingProToolbar');
    const modalRoot = toolbar?.closest('div[class*="max-w-"]') || document;
    const textarea = modalRoot.querySelector('textarea');
    const text = (textarea?.value || '').trim();

    if (!text) {
      if (typeof showToast === 'function') showToast('Bạn hãy nhập bài viết vào ô bên dưới trước nhé!', 'error');
      return;
    }

    const mode = document.getElementById('azuWritingExamMode')?.value || 'bec_memo';
    const btn = document.getElementById('azuProCheckBtn');
    const out = document.getElement
