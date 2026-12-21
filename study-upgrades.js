(function initAzuStudyUpgrades() {
  if (window.__azuStudyUpgradesLoaded) return;
  window.__azuStudyUpgradesLoaded = true;

  const DAY_MS = 24 * 60 * 60 * 1000;
  let cachedDueCount = null;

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
    cachedDueCount = null;
    const decks = getDecks();
    try {
      localStorage.setItem('azu_flashcard_decks', JSON.stringify(decks));
      if (typeof saveDataToCloud === 'function' && typeof supabaseClient !== 'undefined') {
        const { data: { session } } = await supabaseClient.auth.getSession();
        const uid = session?.user?.id || (await supabaseClient.auth.getUser())?.data?.user?.id;
        if (uid) await saveDataToCloud(uid);
      }
    } catch (e) {}
    updateSidebarBadgeOnly();
  }

  function isCardDueToday(card) {
    if (!card) return false;
    if (!card.srs || typeof card.srs.dueAt !== 'number') return true;
    return card.srs.dueAt <= Date.now();
  }

  function getDueCards(deckId) {
    const decks = getDecks();
    const list = [];
    for (let i = 0; i < decks.length; i++) {
      const d = decks[i];
      if (deckId && d.id !== deckId) continue;
      const cards = d.cards || [];
      for (let j = 0; j < cards.length; j++) {
        if (isCardDueToday(cards[j])) {
          list.push({ deckId: d.id, deckName: d.name, cardIndex: j, card: cards[j] });
        }
      }
    }
    if (!deckId) cachedDueCount = list.length;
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
    const target = wordText.trim().toLowerCase();
    let changed = false;
    getDecks().forEach(d => {
      (d.cards || []).forEach(c => {
        if (c.word && c.word.trim().toLowerCase() === target) {
          c.srs = c.srs || { reps: 0, interval: 0, ease: 2.5 };
          c.srs.dueAt = Date.now() - 1000;
          changed = true;
        }
      });
    });
    if (changed) persistDecks();
  };

  function updateSidebarBadgeOnly() {
    const dueCount = cachedDueCount !== null ? cachedDueCount : getDueCards('').length;
    const sideBtns = document.querySelectorAll('aside button, nav button, aside a, nav a');
    for (let i = 0; i < sideBtns.length; i++) {
      const el = sideBtns[i];
      if (/Flashcards/i.test(el.textContent || '')) {
        let badge = document.getElementById('azuSrsSidebarBadge');
        if (!badge) {
          badge = document.createElement('span');
          badge.id = 'azuSrsSidebarBadge';
          el.appendChild(badge);
        }
        badge.textContent = dueCount > 0 ? String(dueCount) : '✓';
        badge.className = dueCount > 0
          ? 'ml-auto px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white shrink-0'
          : 'ml-auto px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 shrink-0';
        break;
      }
    }
  }

  function tryInjectFlashcardBanner() {
    if (document.getElementById('azuSrsFlashcardBanner')) return;
    const candidates = document.querySelectorAll('p, div, span');
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (el.children.length === 0 && /Chọn một bộ thẻ để học/i.test((el.textContent || '').trim())) {
        const topBarRow = el.parentElement;
        if (!topBarRow || !topBarRow.parentElement) return;
        const dueCount = cachedDueCount !== null ? cachedDueCount : getDueCards('').length;

        const banner = document.createElement('div');
        banner.id = 'azuSrsFlashcardBanner';
        banner.className = 'mb-4 p-3 rounded-2xl bg-gradient-to-r from-indigo-950/90 via-slate-900 to-rose-950/60 border border-indigo-500/30 flex flex-wrap items-center justify-between gap-2.5';
        banner.innerHTML = `
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-300 font-black text-xs shrink-0">
              ${dueCount}
            </div>
            <div>
              <div class="text-xs font-black text-white">
                Lịch Ôn Ngắt Quãng: <span class="text-rose-400">${dueCount} thẻ cần ôn hôm nay</span>
              </div>
              <div class="text-[10px] text-slate-400">Hỗ trợ vuốt trái (Quên) / phải (Nhớ) trên điện thoại & iPad</div>
            </div>
          </div>
          <button type="button" onclick="openAzuSrsReviewModal('')" class="px-3.5 py-1.5 rounded-xl ${dueCount > 0 ? 'bg-rose-600 hover:bg-rose-500 text-white shadow' : 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'} text-xs font-extrabold transition">
            ${dueCount > 0 ? 'Ôn ngay (' + dueCount + ')' : 'Đã xong hôm nay ✓'}
          </button>
        `;
        topBarRow.parentElement.insertBefore(banner, topBarRow);
        break;
      }
    }
  }

  // =========================================================================
  // HÀM GẮN CỬ CHỈ VUỐT TRÁI / PHẢI (TOUCH SWIPE) CHO THẺ FLASHCARD
  // =========================================================================
  function attachCardSwipeGestures(cardEl, options) {
    if (!cardEl || cardEl.dataset.swipeBound === '1') return;
    cardEl.dataset.swipeBound = '1';
    cardEl.style.touchAction = 'pan-y';

    let startX = 0;
    let startY = 0;
    let deltaX = 0;
    let isDragging = false;
    const THRESHOLD = 75;

    cardEl.addEventListener('touchstart', function(e) {
      if (!e.touches || e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      deltaX = 0;
      isDragging = true;
      cardEl.style.transition = 'none';
    }, { passive: true });

    cardEl.addEventListener('touchmove', function(e) {
      if (!isDragging || !e.touches || e.touches.length !== 1) return;
      const curX = e.touches[0].clientX;
      const curY = e.touches[0].clientY;
      deltaX = curX - startX;
      const deltaY = curY - startY;

      // Bỏ qua nếu người dùng đang cuộn dọc
      if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaX) < 15) return;

      const rotate = Math.max(-14, Math.min(14, deltaX * 0.06));
      cardEl.style.transform = `translateX(${deltaX}px) rotate(${rotate}deg)`;

      const leftStamp = cardEl.querySelector('[data-swipe-stamp="left"]');
      const rightStamp = cardEl.querySelector('[data-swipe-stamp="right"]');
      const ratio = Math.min(1, Math.abs(deltaX) / THRESHOLD);

      if (deltaX < -15) {
        if (leftStamp) leftStamp.style.opacity = String(ratio);
        if (rightStamp) rightStamp.style.opacity = '0';
        cardEl.style.borderColor = 'rgba(244, 63, 94, 0.8)';
      } else if (deltaX > 15) {
        if (rightStamp) rightStamp.style.opacity = String(ratio);
        if (leftStamp) leftStamp.style.opacity = '0';
        cardEl.style.borderColor = 'rgba(16, 185, 129, 0.8)';
      } else {
        if (leftStamp) leftStamp.style.opacity = '0';
        if (rightStamp) rightStamp.style.opacity = '0';
        cardEl.style.borderColor = '';
      }
    }, { passive: true });

    cardEl.addEventListener('touchend', function() {
      if (!isDragging) return;
      isDragging = false;
      cardEl.style.transition = 'transform 0.25s ease, opacity 0.25s ease, border-color 0.2s ease';

      const leftStamp = cardEl.querySelector('[data-swipe-stamp="left"]');
      const rightStamp = cardEl.querySelector('[data-swipe-stamp="right"]');

      if (deltaX <= -THRESHOLD) {
        cardEl.style.transform = 'translateX(-120%) rotate(-16deg)';
        cardEl.style.opacity = '0';
        setTimeout(() => {
          if (typeof options.onSwipeLeft === 'function') options.onSwipeLeft();
        }, 180);
      } else if (deltaX >= THRESHOLD) {
        cardEl.style.transform = 'translateX(120%) rotate(16deg)';
        cardEl.style.opacity = '0';
        setTimeout(() => {
          if (typeof options.onSwipeRight === 'function') options.onSwipeRight();
        }, 180);
      } else {
        cardEl.style.transform = '';
        cardEl.style.borderColor = '';
        if (leftStamp) leftStamp.style.opacity = '0';
        if (rightStamp) rightStamp.style.opacity = '0';
      }
      deltaX = 0;
    });
  }

  // Hỗ trợ vuốt trực tiếp cả trên giao diện lật thẻ Flashcard có sẵn của trang chính
  function bindNativeFlashcardSwipeIfPresent() {
    const nativeCard = document.querySelector('#flashcardStudyArea .perspective, #flashcardCardContainer, [onclick*="flipFlashcard"]');
    if (!nativeCard || nativeCard.dataset.swipeBound === '1') return;

    attachCardSwipeGestures(nativeCard, {
      onSwipeLeft: () => {
        nativeCard.style.transform = '';
        nativeCard.style.opacity = '1';
        nativeCard.style.borderColor = '';
        const againBtn = Array.from(document.querySelectorAll('button')).find(b => /Chưa thuộc|Quên|Học lại/i.test(b.textContent || ''));
        if (againBtn) againBtn.click();
      },
      onSwipeRight: () => {
        nativeCard.style.transform = '';
        nativeCard.style.opacity = '1';
        nativeCard.style.borderColor = '';
        const goodBtn = Array.from(document.querySelectorAll('button')).find(b => /Đã thuộc|Nhớ|Tiếp theo/i.test(b.textContent || ''));
        if (goodBtn) goodBtn.click();
      }
    });
  }

  window.openAzuSrsReviewModal = function(deckId) {
    let queue = getDueCards(deckId || '');
    if (queue.length === 0) {
      if (typeof showToast === 'function') showToast('Bạn đã ôn hết toàn bộ thẻ đến hạn hôm nay.');
      return;
    }

    let modal = document.getElementById('azuSrsReviewModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'azuSrsReviewModal';
      modal.className = 'fixed inset-0 z-[2147483645] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-hidden';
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
            <p class="text-sm text-slate-300">Bạn vừa hoàn tất <strong>${reviewedCount}</strong> thẻ ôn tập hôm nay.</p>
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
      const goodDays = curInterval <= 1 ? '3 ngày' : Math.round(curInterval * 2.5) + ' ngày';
      const easyDays = curInterval <= 1 ? '5 ngày' : Math.round(curInterval * 3.2) + ' ngày';

      modal.innerHTML = `
        <div class="w-full max-w-lg bg-slate-900 border border-slate-700 rounded-3xl overflow-hidden text-white shadow-2xl">
          <div class="flex items-center justify-between px-5 py-3.5 bg-slate-950 border-b border-slate-800">
            <div class="text-xs font-extrabold text-slate-300">
              Bộ: <span class="text-indigo-400">${item.deckName}</span> • Còn lại: <span class="text-rose-400 font-black">${queue.length}</span> thẻ
            </div>
            <button type="button" onclick="document.getElementById('azuSrsReviewModal')?.remove();" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center text-xs">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div class="p-5 sm:p-6">
            <div id="azuSrsSwipeCard" onclick="window.__flipAzuSrsCard()" class="relative select-none cursor-pointer min-h-[220px] p-6 rounded-2xl bg-slate-800/80 border-2 border-slate-700 hover:border-indigo-500/50 flex flex-col items-center justify-center text-center">
              <!-- Nhãn hiển thị khi kéo vuốt trên màn hình cảm ứng -->
              <div data-swipe-stamp="left" style="opacity:0" class="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-black tracking-wider rotate-6">
                ← QUÊN
              </div>
              <div data-swipe-stamp="right" style="opacity:0" class="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-black tracking-wider -rotate-6">
                NHỚ →
              </div>

              <div class="text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-2">
                ${flipped ? 'Mặt sau — Vuốt trái (Quên) • Vuốt phải (Nhớ)' : 'Chạm để lật thẻ • Vuốt trái/phải để đánh giá'}
              </div>
              <div class="flex items-center gap-2.5">
                <span class="text-2xl sm:text-3xl font-black text-white">${c.word}</span>
                <button type="button" onclick="event.stopPropagation(); window.__speakAzuSrsCard()" class="w-8 h-8 rounded-full bg-indigo-600/30 hover:bg-indigo-600 text-indigo-300 hover:text-white flex items-center justify-center text-xs">
                  <i class="fa-solid fa-volume-high"></i>
                </button>
              </div>
              ${c.pinyin ? '<div class="text-sm font-bold text-amber-400 mt-1">[ ' + c.pinyin + ' ]</div>' : ''}

              ${flipped ? `
                <div class="w-full border-t border-slate-700 my-4"></div>
                <div class="text-lg font-extrabold text-emerald-300">${c.meaning}</div>
                ${c.example ? '<div class="text-xs text-slate-300 italic mt-2">"' + c.example + '"</div>' : ''}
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
                  <div class="text-[10px] text-slate-400">${goodDays}</div>
                </button>
                <button type="button" onclick="window.__rateAzuSrsCard('easy')" class="p-2.5 rounded-xl bg-cyan-950/80 hover:bg-cyan-600 border border-cyan-500/40 text-center transition">
                  <div class="text-xs font-black text-cyan-300">Dễ</div>
                  <div class="text-[10px] text-slate-400">${easyDays}</div>
                </button>
              </div>
            `}
          </div>
        </div>
      `;

      // Kích hoạt vuốt trái = Quên, vuốt phải = Nhớ trên thẻ vừa vẽ
      const swipeEl = document.getElementById('azuSrsSwipeCard');
      attachCardSwipeGestures(swipeEl, {
        onSwipeLeft: () => window.__rateAzuSrsCard('again'),
        onSwipeRight: () => window.__rateAzuSrsCard('good')
      });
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

  // =========================================================================
  // PHẦN 2: NÂNG CẤP TRỰC TIẾP BÊN TRONG MODAL "TRỢ LÝ CHECK BÀI VIẾT"
  // =========================================================================
  function tryInjectWritingToolbar() {
    if (document.getElementById('azuWritingProToolbar')) return;
    const candidates = document.querySelectorAll('label, p, div, span');
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (el.children.length === 0 && /Dán đoạn văn tiếng Anh của bạn/i.test((el.textContent || '').trim())) {
        const modalCard = el.closest('div[class*="max-w-"]');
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
        el.parentElement.insertBefore(toolbar, el);
        break;
      }
    }
  }

  window.generateAzuWritingPrompt = function() {
    const mode = document.getElementById('azuWritingExamMode')?.value || 'bec_memo';
    const box = document.getElementById('azuWritingPromptBox');
    if (!box) return;

    const allCards = [];
    getDecks().forEach(d => (d.cards || []).forEach(c => allCards.push(c)));
    const sampleWords = allCards.sort(() => Math.random() - 0.5).slice(0, 4).map(c => c.word);
    const vocabHint = sampleWords.length > 0
      ? '<div class="mt-1 text-amber-300 font-bold">Từ vựng gợi ý từ kho của bạn: ' + sampleWords.join(' • ') + '</div>'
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
    const out = document.getElementById('azuWritingProResult');

    btn.disabled = true;
    btn.textContent = 'Đang phân tích...';
    out.classList.remove('hidden');
    out.innerHTML = '<div class="text-indigo-300 animate-pulse">Đang kiểm tra ngữ pháp, văn phong và trích xuất từ vựng đắt giá...</div>';

    const prompt = 'Bạn là giám khảo chấm thi ' + mode + '. Hãy phân tích bài viết sau của học viên và trả về DUY NHẤT một chuỗi JSON hợp lệ (không bọc markdown) theo đúng cấu trúc:\n' +
      '{\n' +
      '  "score": "Điểm ước lượng (VD: Band B2+/C1 hoặc 8.5/10)",\n' +
      '  "correctedText": "Toàn bộ bài viết đã được sửa hoàn chỉnh, tự nhiên và chuẩn văn phong thi",\n' +
      '  "mistakes": [ { "wrong": "cụm từ sai", "fix": "cụm từ sửa đúng", "reason": "giải thích ngắn gọn bằng tiếng Việt" } ],\n' +
      '  "upgradeVocab": [ { "word": "từ/cụm từ hay nên học", "meaning": "nghĩa tiếng Việt ngắn gọn" } ]\n' +
      '}\n\nBài viết của học viên:\n' + text;

    try {
      let rawResponse = '';
      if (typeof callGeminiAPI === 'function') {
        rawResponse = await callGeminiAPI(prompt);
      } else if (typeof generateAIResponse === 'function') {
        rawResponse = await generateAIResponse(prompt);
      } else {
        throw new Error('Không tìm thấy hàm kết nối AI trên trang.');
      }

      const jsonStr = rawResponse.replace(/```json|```/gi, '').trim();
      const data = JSON.parse(jsonStr);

      const mistakesHtml = (data.mistakes || []).length > 0
        ? data.mistakes.map(m => `
            <div class="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <div><span class="line-through text-rose-400">${m.wrong}</span> → <span class="text-emerald-400 font-bold">${m.fix}</span></div>
              <div class="text-[11px] text-slate-400 mt-0.5">${m.reason}</div>
            </div>
          `).join('')
        : '<div class="text-emerald-400 text-xs">Không phát hiện lỗi ngữ pháp nghiêm trọng nào!</div>';

      const vocabHtml = (data.upgradeVocab || []).map(v => {
        const safeW = String(v.word || '').replace(/'/g, "\\'");
        const safeM = String(v.meaning || '').replace(/'/g, "\\'");
        return `
          <div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900 border border-slate-800">
            <div>
              <span class="font-bold text-amber-300">${v.word}</span>
              <span class="text-slate-400 text-xs"> — ${v.meaning}</span>
            </div>
            <button type="button" onclick="quickSaveWritingVocab('${safeW}', '${safeM}')"
              class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-[11px] font-bold text-white shrink-0">
              + Lưu thẻ
            </button>
          </div>
        `;
      }).join('');

      out.innerHTML = `
        <div class="flex items-center justify-between border-b border-slate-800 pb-1.5">
          <span class="font-black text-emerald-400">Đánh giá: ${data.score || 'Hoàn tất'}</span>
          <button type="button" onclick="document.getElementById('azuWritingProResult')?.classList.add('hidden')" class="text-[11px] text-slate-400 hover:text-white">Thu gọn</button>
        </div>
        <div>
          <div class="text-[11px] font-extrabold uppercase text-emerald-400 mb-1">1. Bản sửa hoàn chỉnh:</div>
          <div class="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-500/30 text-slate-100 whitespace-pre-wrap select-text">${data.correctedText || ''}</div>
        </div>
        <div>
          <div class="text-[11px] font-extrabold uppercase text-rose-400 mb-1">2. Chi tiết lỗi cần khắc phục:</div>
          <div class="space-y-1">${mistakesHtml}</div>
        </div>
        ${vocabHtml ? '<div><div class="text-[11px] font-extrabold uppercase text-amber-400 mb-1">3. Cụm từ nâng cấp (Lưu vào Flashcards):</div><div class="space-y-1">' + vocabHtml + '</div></div>' : ''}
      `;
    } catch (err) {
      out.innerHTML = '<div class="text-rose-400 text-xs">Chưa thể phân tích tự động (' + err.message + ').</div>';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Chấm chuyên sâu & Lưu từ hay';
    }
  };

  window.quickSaveWritingVocab = async function(word, meaning) {
    const decks = getDecks();
    if (decks.length === 0) return;
    const targetDeckId = localStorage.getItem('azu_last_selected_deck_id') || decks[0].id;
    const deck = decks.find(d => d.id === targetDeckId) || decks[0];
    deck.cards = deck.cards || [];
    deck.cards.unshift({
      word: word,
      meaning: meaning,
      srs: { reps: 0, interval: 0, ease: 2.5, dueAt: Date.now() }
    });
    await persistDecks();
    if (typeof showToast === 'function') showToast('Đã lưu "' + word + '" vào bộ ' + deck.name + '!');
  };

  window.addEventListener('load', () => {
    setTimeout(updateSidebarBadgeOnly, 1000);
  });

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('button, a, [onclick]');
    if (!trigger) return;
    const label = trigger.textContent || '';
    if (/Flashcard/i.test(label)) {
      setTimeout(() => {
        tryInjectFlashcardBanner();
        bindNativeFlashcardSwipeIfPresent();
      }, 120);
    } else if (/Viết|Check/i.test(label)) {
      setTimeout(tryInjectWritingToolbar, 120);
    } else {
      setTimeout(bindNativeFlashcardSwipeIfPresent, 150);
    }
  });
  // =========================================================================
  // PHẦN 3: BỘ DỊCH MARKDOWN SANG HTML CHO KHUNG CHAT "TRỢ LÝ HỌC TẬP AZU"
  // =========================================================================
  function formatAzuChatMarkdown(rawText) {
    // 1. Escape ký tự HTML nguy hiểm trước
    let html = rawText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // 2. Chuyển bảng Markdown (| a | b |) thành các dòng dễ đọc trong khung chat nhỏ
    html = html
      .replace(/^\|[\s\-:|]+\|$/gm, '') // Xóa dòng kẻ |---|---|
      .replace(/^\|(.+)\|$/gm, (_, row) => {
        const cells = row.split('|').map(c => c.trim()).filter(Boolean);
        return '• ' + cells.join(' — ');
      });

    // 3. Dịch tiêu đề (###), in đậm (**...**), in nghiêng (*...*), code (`...`) và xuống dòng
    html = html
      .replace(/^###\s+(.+)$/gm, '<div class="font-black text-amber-300 mt-2 mb-1">$1</div>')
      .replace(/^##\s+(.+)$/gm, '<div class="font-black text-indigo-300 text-sm mt-2 mb-1">$1</div>')
      .replace(/\*\*(.+?)\*\*/g, '<strong class="text-white font-bold">$1</strong>')
      .replace(/\*(.+?)\*/g, '<em class="text-amber-200">$1</em>')
      .replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300 text-xs">$1</code>')
      .replace(/^[\-\*]\s+(.+)$/gm, '<div class="pl-3 relative before:content-[\'•\'] before:absolute before:left-0 before:text-indigo-400">$1</div>')
      .replace(/\n{2,}/g, '<div class="h-2"></div>')
      .replace(/\n/g, '<br>');

    return html;
  }

  function upgradeChatBubbles() {
    const chatHeader = Array.from(document.querySelectorAll('div, span, h3, h4')).find(
      el => el.children.length === 0 && /Trợ Lý Học Tập AZU/i.test((el.textContent || '').trim())
    );
    const chatBox = chatHeader?.closest('div[class*="fixed"]');
    if (!chatBox) return;

    // Tìm các bong bóng tin nhắn của AI còn chứa ký hiệu thô ** hoặc |---|
    chatBox.querySelectorAll('div, p').forEach(bubble => {
      if (bubble.dataset.mdParsed === '1') return;
      if (bubble.querySelector('input, textarea, button')) return;
      const txt = bubble.textContent || '';
      if (/\*\*.+?\*\*|\|---|\| .+ \|/.test(txt) && txt.length > 15) {
        bubble.dataset.mdParsed = '1';
        bubble.innerHTML = formatAzuChatMarkdown(txt);
      }
    });
  }

  // Kiểm tra nhẹ mỗi khi bấm nút gửi tin nhắn hoặc nhấn Enter trong khung chat
  document.addEventListener('click', (e) => {
    if (e.target.closest('button')) setTimeout(upgradeChatBubbles, 1500);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') setTimeout(upgradeChatBubbles, 1500);
  });
      // =========================================================================
  // PHẦN 6: PHÂN CẤP DANH HIỆU (THƯỜNG VS VIP), MÙA (#1,#2) & GẮN KẾ TÊN BXH
  // =========================================================================
  (function initAzuLeagueAndTitlesFix() {
    const STORAGE_KEYS = {
      ownedTitles: 'azu_owned_titles_backup',
      equippedTitle: 'azu_equipped_title_backup',
      leagueState: 'azu_league_state_v2',
      titleCounts: 'azu_champion_counts_v1'
    };

    const LEAGUE_TIERS = [
      { id: 'bronze', name: 'Hạng Đồng', minXpToPromote: 300, color: '#cd7f32' },
      { id: 'silver', name: 'Hạng Bạc', minXpToPromote: 600, color: '#cbd5e1' },
      { id: 'gold', name: 'Hạng Vàng', minXpToPromote: 1000, color: '#facc15' },
      { id: 'platinum', name: 'Bạch Kim', minXpToPromote: 1500, color: '#38bdf8' },
      { id: 'diamond', name: 'Kim Cương', minXpToPromote: 2200, color: '#a855f7' },
      { id: 'master', name: 'Cao Thủ', minXpToPromote: 3000, color: '#f43f5e' },
      { id: 'challenger', name: 'Thách Đấu AZU', minXpToPromote: 999999, color: '#f59e0b' }
    ];

    // 1. Ánh xạ các icon thành tựu cũ trên BXH -> Danh hiệu chữ bậc THƯỜNG (không màu mè)
    const ICON_TO_TITLE_MAP = {
      '🔥': { name: 'Chăm Chỉ', cls: 'azu-title-common' },
      '⭐': { name: 'Tân Binh', cls: 'azu-title-common' },
      '🌟': { name: 'Nổi Bật', cls: 'azu-title-common-blue' },
      '📚': { name: 'Mọt Sách', cls: 'azu-title-common-green' },
      '🧠': { name: 'Thông Thái', cls: 'azu-title-common-blue' },
      '⚡': { name: 'Tốc Độ', cls: 'azu-title-common' },
      '🎯': { name: 'Chuẩn Xác', cls: 'azu-title-common-green' },
      '💎': { name: 'Bền Bỉ', cls: 'azu-title-common-blue' },
      '🥉': { name: 'Top 3', cls: 'azu-title-common' },
      '🥈': { name: 'Top 2', cls: 'azu-title-common-blue' },
      '🥇': { name: 'Top 1', cls: 'azu-title-week' },
      '👑': { name: 'Vương Giả', cls: 'azu-title-royal' }
    };

    // 2. Danh sách danh hiệu phân cấp: Thường (tĩnh) vs Cao cấp (chuyển động)
    const BASE_TITLES = [
      // Bậc thường (dễ lấy — thiết kế phẳng, không hiệu ứng)
      { id: 'common_beginner', name: 'Tân Binh', tier: 'common', cssClass: 'azu-title-common', source: 'Thành tựu cơ bản' },
      { id: 'common_diligent', name: 'Chăm Chỉ', tier: 'common', cssClass: 'azu-title-common-green', source: 'Giữ chuỗi học tập' },
      { id: 'common_bookworm', name: 'Mọt Sách', tier: 'common', cssClass: 'azu-title-common-blue', source: 'Đọc sách & ôn thẻ' },
      // Bậc cao cấp / VIP (đua top BXH — có hiệu ứng chuyển động)
      { id: 'title_king', name: 'Vương Giả', tier: 'vip', cssClass: 'azu-title-royal', source: 'Top 1 BXH Tuần' },
      { id: 'title_emperor', name: 'Đế Vương', tier: 'vip', cssClass: 'azu-title-emperor', source: 'Top 1 BXH Tháng' },
      { id: 'title_mythic', name: 'Thần Thoại', tier: 'vip', cssClass: 'azu-title-mythic', source: 'Top 1 BXH Quý' },
      { id: 'title_sovereign', name: 'Chí Tôn Học Bá', tier: 'vip', cssClass: 'azu-title-sovereign', source: 'Vô địch liên tiếp nhiều mùa' }
    ];

    function injectTitleStyles() {
      if (document.getElementById('azuVipTitleStyles')) return;
      const style = document.createElement('style');
      style.id = 'azuVipTitleStyles';
      style.textContent = `
        @keyframes azuShimmerFlow {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        .azu-badge-base {
          display: inline-flex; align-items: center; gap: 3px;
          padding: 2px 8px; border-radius: 999px;
          font-weight: 800; font-size: 10.5px; line-height: 1.25;
          letter-spacing: 0.2px; vertical-align: middle; white-space: nowrap;
        }
        /* ===== BẬC THƯỜNG (Phẳng, tối giản, không hiệu ứng) ===== */
        .azu-title-common {
          background: #334155; color: #e2e8f0; border: 1px solid #475569;
        }
        .azu-title-common-blue {
          background: #1e3a5f; color: #bae6fd; border: 1px solid #0284c7;
        }
        .azu-title-common-green {
          background: #14532d; color: #bbf7d0; border: 1px solid #16a34a;
        }
        /* ===== BẬC MÙA (#1, #2...) ===== */
        .azu-title-week {
          background: linear-gradient(90deg, #0284c7, #6366f1); color: #fff;
          border: 1px solid rgba(255,255,255,0.35);
        }
        .azu-title-month {
          background: linear-gradient(90deg, #d97706, #dc2626); color: #fff;
          border: 1px solid rgba(254,240,138,0.5);
          box-shadow: 0 0 8px rgba(245,158,11,0.4);
        }
        .azu-title-quarter {
          background: linear-gradient(90deg, #9333ea, #db2777, #f59e0b);
          background-size: 200% 200%;
          animation: azuShimmerFlow 3.5s linear infinite;
          color: #fff; border: 1px solid rgba(255,255,255,0.45);
        }
        /* ===== BẬC VIP / VƯƠNG GIẢ (Có chuyển động) ===== */
        .azu-title-royal {
          background: linear-gradient(120deg, #f59e0b, #fde047, #d97706, #f59e0b);
          background-size: 250% 250%;
          animation: azuShimmerFlow 2.6s ease infinite;
          color: #1e1b4b; font-weight: 900;
          border: 1px solid rgba(254,240,138,0.85);
        }
        .azu-title-emperor {
          background: linear-gradient(120deg, #ef4444, #f97316, #facc15, #ef4444);
          background-size: 260% 260%;
          animation: azuShimmerFlow 2.4s ease infinite;
          color: #fff; font-weight: 900;
          border: 1px solid rgba(255,255,255,0.45);
          box-shadow: 0 0 10px rgba(239,68,68,0.5);
        }
        .azu-title-mythic {
          background: linear-gradient(120deg, #06b6d4, #6366f1, #d946ef, #06b6d4);
          background-size: 300% 300%;
          animation: azuShimmerFlow 2.2s linear infinite;
          color: #fff; font-weight: 900;
          border: 1px solid rgba(255,255,255,0.5);
          box-shadow: 0 0 12px rgba(139,92,246,0.55);
        }
        .azu-title-sovereign {
          background: linear-gradient(120deg, #facc15, #f43f5e, #8b5cf6, #06b6d4, #facc15);
          background-size: 320% 320%;
          animation: azuShimmerFlow 2s linear infinite;
          color: #fff; font-weight: 900;
          border: 1px solid rgba(255,255,255,0.75);
          box-shadow: 0 0 14px rgba(250,204,21,0.5);
        }
      `;
      document.head.appendChild(style);
    }

    function loadArraySafe(key) {
      try {
        const val = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(val) ? val : [];
      } catch (e) {
        return [];
      }
    }

    function getChampionCounts() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.titleCounts) || '{"week":0,"month":0,"quarter":0}');
      } catch (e) {
        return { week: 0, month: 0, quarter: 0 };
      }
    }

    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function(key, value) {
      if (key === 'azu_owned_titles' || key === 'ownedTitles') {
        try {
          const incoming = JSON.parse(value || '[]');
          if (Array.isArray(incoming)) {
            const backup = loadArraySafe(STORAGE_KEYS.ownedTitles);
            const union = Array.from(new Set([...backup, ...incoming]));
            origSetItem(STORAGE_KEYS.ownedTitles, JSON.stringify(union));
            return origSetItem(key, JSON.stringify(union));
          }
        } catch (e) {}
      }
      return origSetItem(key, value);
    };

    function mergeAndSaveTitles(newIds) {
      const merged = new Set([
        ...loadArraySafe(STORAGE_KEYS.ownedTitles),
        ...loadArraySafe('ownedTitles'),
        ...loadArraySafe('azu_owned_titles'),
        ...(newIds || [])
      ]);
      const finalList = Array.from(merged);
      origSetItem(STORAGE_KEYS.ownedTitles, JSON.stringify(finalList));
      origSetItem('azu_owned_titles', JSON.stringify(finalList));
      origSetItem('ownedTitles', JSON.stringify(finalList));
      return finalList;
    }

    function getIsoWeekKey(date = new Date()) {
      const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
      const dayNum = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() + 4 - dayNum);
      const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
      return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    }

    function getMonthKey(date = new Date()) {
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    }

    function getQuarterKey(date = new Date()) {
      return `${date.getFullYear()}-Q${Math.floor(date.getMonth() / 3) + 1}`;
    }

    function settleLeagueIfNewPeriod() {
      const now = new Date();
      const curWeek = getIsoWeekKey(now);
      const curMonth = getMonthKey(now);
      const curQuarter = getQuarterKey(now);

      let state = null;
      try {
        state = JSON.parse(localStorage.getItem(STORAGE_KEYS.leagueState) || 'null');
      } catch (e) {}

      if (!state) {
        state = {
          tierIndex: 0,
          lastWeek: curWeek,
          lastMonth: curMonth,
          lastQuarter: curQuarter,
          weeklyXpSnapshot: Number(localStorage.getItem('azu_weekly_xp') || localStorage.getItem('weeklyXP') || 0),
          isTop1LastWeek: false,
          isTop1LastMonth: false,
          isTop1LastQuarter: false
        };
        origSetItem(STORAGE_KEYS.leagueState, JSON.stringify(state));
        return state;
      }

      const counts = getChampionCounts();
      const earnedTitles = [];
      let promoted = false;

      if (state.lastWeek !== curWeek) {
        const tier = LEAGUE_TIERS[state.tierIndex] || LEAGUE_TIERS[0];
        const lastWeekXp = Math.max(state.weeklyXpSnapshot || 0, Number(localStorage.getItem('azu_weekly_xp') || 0));
        if (lastWeekXp >= tier.minXpToPromote && state.tierIndex < LEAGUE_TIERS.length - 1) {
          state.tierIndex += 1;
          promoted = true;
        }
        if (state.isTop1LastWeek) {
          counts.week += 1;
          earnedTitles.push(`week_${counts.week}`, 'title_king');
        }
        state.lastWeek = curWeek;
        state.weeklyXpSnapshot = 0;
        origSetItem('azu_weekly_xp', '0');
      }

      if (state.lastMonth !== curMonth) {
        if (state.isTop1LastMonth) {
          counts.month += 1;
          earnedTitles.push(`month_${counts.month}`, 'title_emperor');
        }
        state.lastMonth = curMonth;
      }

      if (state.lastQuarter !== curQuarter) {
        if (state.isTop1LastQuarter) {
          counts.quarter += 1;
          earnedTitles.push(`quarter_${counts.quarter}`, 'title_mythic');
        }
        state.lastQuarter = curQuarter;
      }

      origSetItem(STORAGE_KEYS.titleCounts, JSON.stringify(counts));
      origSetItem(STORAGE_KEYS.leagueState, JSON.stringify(state));
      if (earnedTitles.length > 0) mergeAndSaveTitles(earnedTitles);

      if (promoted && typeof showToast === 'function') {
        showToast(`Chúc mừng! Bạn đã thăng lên ${LEAGUE_TIERS[state.tierIndex].name} tuần mới!`);
      }
      return state;
    }

    function getAllDisplayTitles() {
      const counts = getChampionCounts();
      const seasonal = [];
      for (let i = 1; i <= counts.week; i++) {
        seasonal.push({ id: `week_${i}`, name: `Vô Địch Tuần #${i}`, tier: 'vip', cssClass: 'azu-title-week', source: `Top 1 BXH Tuần thứ ${i}` });
      }
      for (let i = 1; i <= counts.month; i++) {
        seasonal.push({ id: `month_${i}`, name: `Vô Địch Tháng #${i}`, tier: 'vip', cssClass: 'azu-title-month', source: `Top 1 BXH Tháng thứ ${i}` });
      }
      for (let i = 1; i <= counts.quarter; i++) {
        seasonal.push({ id: `quarter_${i}`, name: `Vô Địch Quý #${i}`, tier: 'vip', cssClass: 'azu-title-quarter', source: `Top 1 BXH Quý thứ ${i}` });
      }
      return [...seasonal, ...BASE_TITLES];
    }

    function renderEquippedTitleBadge() {
      const equippedId = localStorage.getItem(STORAGE_KEYS.equippedTitle);
      if (!equippedId) return;
      const meta = getAllDisplayTitles().find(t => t.id === equippedId);
      if (!meta) return;

      const nameEl = Array.from(document.querySelectorAll('div, span, h3')).find(
        el => el.children.length === 0 && /Hạng Đồng|Hạng Bạc|Hạng Vàng|Bạch Kim|Kim Cương|Cao Thủ|Thách Đấu/i.test((el.textContent || '').trim())
      );
      if (!nameEl || !nameEl.parentElement) return;

      let badge = document.getElementById('azuActiveSpecialTitle');
      if (!badge) {
        badge = document.createElement('div');
        badge.id = 'azuActiveSpecialTitle';
        badge.className = 'mt-1.5 flex justify-center';
        nameEl.parentElement.insertBefore(badge, nameEl.nextSibling);
      }
      badge.innerHTML = `<span class="azu-badge-base ${meta.cssClass}">${meta.name}</span>`;
    }

        // 3. Đổi icon thành tựu trên BXH -> Bảng chữ phân cấp & gắn danh hiệu kế bên tên
    function upgradeLeaderboardTitles() {
      injectTitleStyles();
      const equippedId = localStorage.getItem(STORAGE_KEYS.equippedTitle) || 'title_king';
      const equippedMeta = getAllDisplayTitles().find(t => t.id === equippedId);

      // SỬA LỖI: khớp cả "0 XP tuần", "290 XP tuần", "180 XP"...
      const xpCells = Array.from(document.querySelectorAll('div, span')).filter(el => {
        if (el.children.length > 0) return false;
        const txt = (el.textContent || '').trim();
        return /^\d[\d,\.]*\s*XP(\s+tuần|\s+tháng|\s+quý)?$/i.test(txt);
      });

      // Bổ sung thêm icon thấy trong ảnh mới (cây, nấm, cờ, tia chớp...)
      const EXTENDED_ICONS = {
        ...ICON_TO_TITLE_MAP,
        '🌲': { name: 'Bền Bỉ', cls: 'azu-title-common-green' },
        '🎄': { name: 'Bền Bỉ', cls: 'azu-title-common-green' },
        '🍄': { name: 'Mọt Sách', cls: 'azu-title-common' },
        '🍀': { name: 'May Mắn', cls: 'azu-title-common-green' },
        '🗡': { name: 'Chiến Binh', cls: 'azu-title-common-blue' },
        '⚔': { name: 'Chiến Binh', cls: 'azu-title-common-blue' }
      };

      xpCells.forEach(xpEl => {
        const row = xpEl.closest('div[class*="flex"]');
        if (!row || row.dataset.azuLbUpgraded === '1') return;
        row.dataset.azuLbUpgraded = '1';

        const textNodes = Array.from(row.querySelectorAll('span, div')).filter(
          el => el.children.length === 0 && el !== xpEl
        );

        let nameEl = null;
        for (const node of textNodes) {
          const raw = (node.textContent || '').trim();
          if (!raw || raw.startsWith('#') || /Học viên AZU/i.test(raw)) continue;

          // Tìm tên người chơi (chứa chữ cái, không phải chỉ là số hoặc icon)
          if (!nameEl && /[a-zA-ZÀ-ỹ]/.test(raw) && !/XP/i.test(raw)) {
            nameEl = node;
            // Nếu icon nằm chung chuỗi với tên (vd: "Thanh Trúc ⚡" hoặc "cmar08590 (Bạn) 🌲")
            let replaced = false;
            let newHtml = raw;
            for (const [iconKey, info] of Object.entries(EXTENDED_ICONS)) {
              if (newHtml.includes(iconKey)) {
                newHtml = newHtml.replaceAll(
                  iconKey,
                  `<span class="azu-badge-base ${info.cls} ml-1">${info.name}</span>`
                );
                replaced = true;
              }
            }
            if (replaced) node.innerHTML = newHtml;
            continue;
          }

          // Nếu icon nằm ở một thẻ riêng đứng cạnh tên
          for (const [iconKey, info] of Object.entries(EXTENDED_ICONS)) {
            if (raw === iconKey || (raw.includes(iconKey) && raw.length <= 4)) {
              node.innerHTML = `<span class="azu-badge-base ${info.cls} ml-1">${info.name}</span>`;
              break;
            }
          }
        }

        // Gắn danh hiệu đang đeo kế bên tên người chơi (dòng có chữ "(Bạn)")
        if (nameEl && equippedMeta && !nameEl.querySelector('.azu-title-royal, .azu-title-emperor, .azu-title-mythic, .azu-title-sovereign, .azu-title-week, .azu-title-month, .azu-title-quarter')) {
          if (/\(Bạn\)|Mochi Ham Học/i.test(row.textContent || '')) {
            const tag = document.createElement('span');
            tag.className = `azu-badge-base ${equippedMeta.cssClass} ml-1.5`;
            tag.textContent = equippedMeta.name;
            nameEl.appendChild(tag);
          }
        }
      });
    }

    window.openAzuSpecialTitlesModal = function() {
      injectTitleStyles();
      const owned = mergeAndSaveTitles(['common_beginner', 'common_diligent', 'common_bookworm']);
      const equipped = localStorage.getItem(STORAGE_KEYS.equippedTitle) || '';
      const allTitles = getAllDisplayTitles();

      let modal = document.getElementById('azuSpecialTitlesModal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'azuSpecialTitlesModal';
        modal.className = 'fixed inset-0 z-[2147483645] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4';
        document.body.appendChild(modal);
      }

      const cardsHtml = allTitles.map(t => {
        const isOwned = owned.includes(t.id) || t.id === 'title_king';
        const isEquipped = equipped === t.id;
        return `
          <div class="p-3 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-between gap-3">
            <div>
              <span class="azu-badge-base ${t.cssClass}">${t.name}</span>
              <div class="text-[11px] text-slate-400 mt-1">${t.tier === 'common' ? '[Bậc Thường] ' : '[Bậc Hiếm / VIP] '}${t.source}</div>
            </div>
            <button type="button" ${isOwned ? `onclick="window.equipAzuSpecialTitle('${t.id}')"` : 'disabled'}
              class="px-3 py-1.5 rounded-xl text-xs font-extrabold ${isEquipped ? 'bg-emerald-600 text-white' : isOwned ? 'bg-indigo-600 hover:bg-indigo-500 text-white' : 'bg-slate-700 text-slate-400 cursor-not-allowed'}">
              ${isEquipped ? 'Đang đeo' : isOwned ? 'Trang bị' : 'Chưa đạt'}
            </button>
          </div>
        `;
      }).join('');

      modal.innerHTML = `
        <div class="w-full max-w-md max-h-[80vh] flex flex-col bg-slate-900 border border-slate-700 rounded-3xl p-5 text-white shadow-2xl">
          <div class="flex items-center justify-between border-b border-slate-800 pb-3 mb-3">
            <div class="text-sm font-black text-amber-300">Kho Danh Hiệu (Thường & Vương Giả)</div>
            <button type="button" onclick="document.getElementById('azuSpecialTitlesModal')?.remove()" class="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-600 text-xs">✕</button>
          </div>
          <div class="space-y-2.5 overflow-y-auto pr-1">${cardsHtml}</div>
        </div>
      `;
    };

    window.equipAzuSpecialTitle = function(titleId) {
      origSetItem(STORAGE_KEYS.equippedTitle, titleId);
      renderEquippedTitleBadge();
      // Xóa cờ để BXH vẽ lại danh hiệu mới ngay lập tức
      document.querySelectorAll('[data-azu-lb-upgraded]').forEach(el => delete el.dataset.azuLbUpgraded);
      upgradeLeaderboardTitles();
      window.openAzuSpecialTitlesModal();
    };

        // Tạo nút "Danh Hiệu" cố định ngay cạnh nút "Đấu Trường" trên thanh trên cùng
    function injectHeaderTitlesButton() {
      if (document.getElementById('azuHeaderTitlesBtn')) return;
      const arenaBtn = Array.from(document.querySelectorAll('button, a')).find(
        el => /Đấu Trường/i.test((el.textContent || '').trim())
      );
      if (!arenaBtn || !arenaBtn.parentElement) return;

      const btn = document.createElement('button');
      btn.id = 'azuHeaderTitlesBtn';
      btn.type = 'button';
      btn.className = 'px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-300 text-xs font-extrabold flex items-center gap-1.5 transition shrink-0';
      btn.innerHTML = '👑 Danh Hiệu';
      btn.onclick = () => window.openAzuSpecialTitlesModal();
      arenaBtn.parentElement.insertBefore(btn, arenaBtn.nextSibling);
    }

    // Tự động làm mới danh hiệu trên BXH khi bấm vào Đấu Trường / BXH
    document.addEventListener('click', (e) => {
      const txt = (e.target.textContent || '').trim();
      if (/Đấu Trường|BXH|Xếp hạng|Giải đấu|Bảng/i.test(txt)) {
        setTimeout(upgradeLeaderboardTitles, 300);
      }
    });

    // Gọi tạo nút ngay khi tải trang
    setTimeout(injectHeaderTitlesButton, 600);

    window.addEventListener('load', () => {
      injectTitleStyles();
      settleLeagueIfNewPeriod();
      setTimeout(() => {
        renderEquippedTitleBadge();
        upgradeLeaderboardTitles();
      }, 900);
    });
  })();
})();
