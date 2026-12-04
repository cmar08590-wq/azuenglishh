(function initAzuStudyUpgrades() {
  if (window.__azuStudyUpgradesLoaded) return;
  window.__azuStudyUpgradesLoaded = true;

  // =========================================================================
  // PHẦN 1: HỆ THỐNG LỊCH ÔN TẬP NGẮT QUÃNG (SRS - SM2) TRONG FLASHCARDS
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

  // Tìm đúng khung nội dung chính bên phải (loại trừ sidebar/nav bên trái)
  function findMainContentArea() {
    return document.querySelector('main') || document.getElementById('mainContent') || document.body;
  }

  function refreshDueBadges() {
    const dueCount = getDueCards().length;

    // 1. Huy hiệu gọn gàng trên nút "Flashcards Từ Vựng" ở thanh menu bên trái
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

    // 2. Chỉ gắn thanh SRS khi thực sự đang mở màn hình chức năng Flashcards (không gắn vào thẻ ngoài Sảnh)
    injectSrsBannerInFlashcards(dueCount);
  }

  function injectSrsBannerInFlashcards(dueCount) {
    const mainArea = findMainContentArea();
    // Dấu hiệu nhận biết đang mở màn hình Flashcards: có tiêu đề trang Flashcards (h1/h2) hoặc nút tạo bộ thẻ, và KHÔNG nằm trong lưới thẻ Sảnh
    const fcHeader = Array.from(mainArea.querySelectorAll('h1, h2')).find(el => {
      if (el.closest('aside, nav, button, a')) return false;
      const txt = (el.textContent || '').trim();
      return /Flashcards|Bộ Thẻ Từ Vựng/i.test(txt) && !/Sảnh Học Tập/i.test(txt);
    });

    const existingBanner = document.getElementById('azuSrsFlashcardBanner');
    if (!fcHeader) {
      // Nếu không ở tab Flashcards thì ẩn đi để không dính sang tab khác
      if (existingBanner) existingBanner.remove();
      return;
    }

    // Chèn ngay phía dưới thanh tiêu đề của trang Flashcards
    const headerWrapper = fcHeader.closest('div.flex') || fcHeader.parentElement;
    if (!headerWrapper || !headerWrapper.parentElement) return;

    let banner = existingBanner;
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'azuSrsFlashcardBanner';
      banner.className = 'my-4 p-3.5 rounded-2xl bg-gradient-to-r from-indigo-950/90 via-slate-900 to-rose-950/60 border border-indigo-500/30 flex flex-wrap items-center justify-between gap-3';
      headerWrapper.parentElement.insertBefore(banner, headerWrapper.nextSibling);
    }

    banner.innerHTML = `
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-300 font-black text-sm shrink-0">
          ${dueCount}
        </div>
        <div>
          <div class="text-xs sm:text-sm font-black text-white">
            Lịch Ôn Tập Ngắt Quãng (SRS): <span class="text-rose-400">${dueCount} thẻ cần ôn hôm nay</span>
          </div>
          <div class="text-[11px] text-slate-400">
            Tự động tính ngày lặp lại theo 4 mức độ ghi nhớ (Quên / Khó / Nhớ / Dễ)
          </div>
        </div>
      </div>
      <button type="button" onclick="openAzuSrsReviewModal()" class="px-4 py-2 rounded-xl ${dueCount > 0 ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg' : 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'} text-xs font-extrabold transition">
        ${dueCount > 0 ? `Ôn ngay ${dueCount} thẻ đến hạn` : 'Đã hoàn thành hôm nay ✓'}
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
      modal.className = 'fixed inset-0 z-[2147483642] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-5';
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
            <div class="text-4xl font-black text-emerald-400">HOÀN THÀNH!</div>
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
            <div onclick="window.__flipAzuSrsCard()" class="cursor-pointer min-h-[220px] p-6 rounded-2xl bg-slate-800/80 border border-slate-700 hover:border-indigo-500/50 flex flex-col items-center justify-center text-center transition">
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
                <div class="text-lg font-extrabold text-emerald-300">${c.meaning}</div>
                ${c.example ? `<div class="text-xs text-slate-300 italic mt-2">"${c.example}"</div>` : ''}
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
  // PHẦN 2: NÂNG CẤP MỤC LUYỆN VIẾT & CHECK BÀI (CHỈ HIỆN TRONG TAB LUYỆN VIẾT)
  // =========================================================================
  function injectWritingProStudio() {
    const mainArea = findMainContentArea();
    // Chỉ tìm tiêu đề h1/h2 của trang Luyện Viết bên trong vùng nội dung chính (không đụng Sảnh hay Sidebar)
    const writingHeader = Array.from(mainArea.querySelectorAll('h1, h2')).find(el => {
      if (el.closest('aside, nav, button, a')) return false;
      const txt = (el.textContent || '').trim();
      return /Luyện Viết|Check Bài Viết/i.test(txt) && !/Sảnh Học Tập/i.test(txt);
    });

    const existingPanel = document.getElementById('azuWritingProPanel');
    if (!writingHeader) {
      if (existingPanel) existingPanel.remove();
      return;
    }

    if (existingPanel) return;

    const headerWrapper = writingHeader.closest('div.flex') || writingHeader.parentElement;
    if (!headerWrapper || !headerWrapper.parentElement) return;

    const panel = document.createElement('div');
    panel.id = 'azuWritingProPanel';
    panel.className = 'my-4 p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-700/80 text-white space-y-4 shadow-xl';
    panel.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h3 class="text-sm sm:text-base font-black text-indigo-300">Phòng Luyện Viết & Sửa Lỗi Chuyên Sâu</h3>
          <p class="text-xs text-slate-400">Chấm chi tiết theo chuẩn C1 / BEC Vantage & HSK 3, trích xuất cụm từ hay vào Flashcard</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <select id="azuWritingExamMode" class="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white outline-none">
            <option value="bec_memo">English — BEC Vantage (Memo / Email)</option>
            <option value="bec_proposal">English — BEC Vantage (Proposal / Report)</option>
            <option value="c1_essay">English — C1 Academic / TOEFL Essay</option>
            <option value="hsk3_writing">Tiếng Trung — HSK 3 (Đặt câu & Đoạn văn)</option>
          </select>
          <button type="button" onclick="generateAzuWritingPrompt()" class="px-3 py-1.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600 border border-indigo-500/40 text-xs font-bold text-indigo-200 hover:text-white transition">
            Gợi ý đề từ Flashcard
          </button>
        </div>
      </div>

      <div id="azuWritingPromptBox" class="hidden p-3 rounded-xl bg-indigo-950/50 border border-indigo-500/30 text-xs text-indigo-200 leading-relaxed"></div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div class="space-y-2">
          <div class="flex items-center justify-between text-xs font-bold text-slate-300">
            <span>Bài viết của bạn</span>
            <span id="azuWritingWordCount" class="text-slate-400">0 từ / 0 ký tự</span>
          </div>
          <textarea id="azuWritingInput" rows="9" oninput="updateAzuWritingCounter()"
            placeholder="Nhập bài viết tiếng Anh (Email, Memo, Proposal, Essay) hoặc đoạn văn tiếng Trung HSK 3 của bạn vào đây..."
            class="w-full p-3.5 rounded-2xl bg-slate-950 border border-slate-700 focus:border-indigo-500 text-sm text-slate-100 leading-relaxed outline-none resize-y"></textarea>
          <div class="flex justify-end">
            <button type="button" id="azuRunWritingCheckBtn" onclick="runAzuProWritingCheck()"
              class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-extrabold text-white shadow-lg transition">
              Phân tích & Sửa lỗi chi tiết
            </button>
          </div>
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-between text-xs font-bold text-emerald-300">
            <span>Bản sửa lỗi & Nâng cấp từ vựng</span>
            <span id="azuWritingScoreBadge" class="px-2 py-0.5 rounded-md bg-slate-800 text-slate-400 text-[11px]">Chưa chấm</span>
          </div>
          <div id="azuWritingResultBox" class="min-h-[218px] max-h-[380px] overflow-y-auto p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 text-xs sm:text-sm text-slate-300 leading-relaxed space-y-3">
            <div class="text-slate-500 italic">Kết quả phân tích lỗi ngữ pháp, gợi ý diễn đạt tự nhiên và danh sách từ vựng nâng cao sẽ hiển thị song song tại đây.</div>
          </div>
        </div>
      </div>
    `;

    headerWrapper.parentElement.insertBefore(panel, headerWrapper.nextSibling);
  }

  window.updateAzuWritingCounter = function() {
    const val = document.getElementById('azuWritingInput')?.value || '';
    const words = val.trim() ? val.trim().split(/\s+/).length : 0;
    const chars = val.length;
    const el = document.getElementById('azuWritingWordCount');
    if (el) el.textContent = `${words} từ / ${chars} ký tự`;
  };

  window.generateAzuWritingPrompt = function() {
    const mode = document.getElementById('azuWritingExamMode')?.value || 'bec_memo';
    const box = document.getElementById('azuWritingPromptBox');
    if (!box) return;

    const allCards = [];
    getDecks().forEach(d => (d.cards || []).forEach(c => allCards.push(c)));
    const sampleWords = allCards.sort(() => Math.random() - 0.5).slice(0, 4).map(c => c.word);
    const vocabHint = sampleWords.length > 0
      ? `<div class="mt-1.5 text-amber-300 font-bold">Từ vựng gợi ý từ kho của bạn: ${sampleWords.join(' • ')}</div>`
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
    const text = (document.getElementById('azuWritingInput')?.value || '').trim();
    if (!text) {
      if (typeof showToast === 'function') showToast('Bạn hãy nhập nội dung bài viết trước nhé!', 'error');
      return;
    }

    const mode = document.getElementById('azuWritingExamMode')?.value || 'bec_memo';
    const btn = document.getElementById('azuRunWritingCheckBtn');
    const out = document.getElementById('azuWritingResultBox');
    const badge = document.getElementById('azuWritingScoreBadge');

    btn.disabled = true;
    btn.textContent = 'Đang phân tích bài viết...';
    out.innerHTML = '<div class="text-indigo-300 animate-pulse">Đang kiểm tra ngữ pháp, văn phong và trích xuất từ vựng đắt giá...</div>';

    const prompt = `Bạn là giám khảo chấm thi ${mode}. Hãy phân tích bài viết sau của học viên và trả về DUY NHẤT một chuỗi JSON hợp lệ (không bọc markdown \`\`\`) theo đúng cấu trúc:
{
  "score": "Điểm ước lượng (VD: Band B2+/C1 hoặc 8.5/10)",
  "correctedText": "Toàn bộ bài viết đã được sửa hoàn chỉnh, tự nhiên và chuẩn văn phong thi",
  "mistakes": [
    { "wrong": "cụm từ sai trong bài", "fix": "cụm từ sửa đúng", "reason": "giải thích ngắn gọn bằng tiếng Việt" }
  ],
  "upgradeVocab": [
    { "word": "từ/cụm từ hay nên học", "meaning": "nghĩa tiếng Việt ngắn gọn" }
  ]
}

Bài viết của học viên:
"""${text}"""`;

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

      if (badge) {
        badge.textContent = data.score || 'Đã chấm';
        badge.className = 'px-2.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 font-extrabold text-[11px]';
      }

      const mistakesHtml = (data.mistakes || []).length > 0
        ? data.mistakes.map(m => `
            <div class="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
              <div><span class="line-through text-rose-400">${m.wrong}</span> → <span class="text-emerald-400 font-bold">${m.fix}</span></div>
              <div class="text-[11px] text-slate-400">${m.reason}</div>
            </div>
          `).join('')
        : '<div class="text-emerald-400 text-xs">Không phát hiện lỗi ngữ pháp nghiêm trọng nào!</div>';

      const vocabHtml = (data.upgradeVocab || []).map(v => `
        <div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-900 border border-slate-800">
          <div>
            <span class="font-bold text-amber-300">${v.word}</span>
            <span class="text-slate-400 text-xs"> — ${v.meaning}</span>
          </div>
          <button type="button" onclick="quickSaveWritingVocab('${v.word.replace(/'/g, "\\'")}', '${v.meaning.replace(/'/g, "\\'")}')"
            class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-[11px] font-bold text-white shrink-0">
            + Lưu thẻ
          </button>
        </div>
      `).join('');

      out.innerHTML = `
        <div class="space-y-3">
          <div>
            <div class="text-[11px] font-extrabold uppercase text-emerald-400 mb-1">1. Bản sửa hoàn chỉnh:</div>
            <div class="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-slate-100 whitespace-pre-wrap select-text">${data.correctedText || ''}</div>
          </div>
          <div>
            <div class="text-[11px] font-extrabold uppercase text-rose-400 mb-1">2. Chi tiết lỗi cần khắc phục:</div>
            <div class="space-y-1.5">${mistakesHtml}</div>
          </div>
          ${vocabHtml ? `
            <div>
              <div class="text-[11px] font-extrabold uppercase text-amber-400 mb-1">3. Cụm từ nâng cấp (Lưu vào Flashcards):</div>
              <div class="space-y-1.5">${vocabHtml}</div>
            </div>
          ` : ''}
        </div>
      `;
    } catch (err) {
      out.innerHTML = `<div class="text-rose-400 text-xs">Chưa thể phân tích tự động (${err.message}).</div>`;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Phân tích & Sửa lỗi chi tiết';
    }
  };

  window.quickSaveWritingVocab = async function(word, meaning) {
    const decks = getDecks();
    if (decks.length === 0) return;
    const targetDeckId = localStorage.getItem('azu_last_selected_deck_id') || decks[0].id;
    const deck = decks.find(d => d.id === targetDeckId) || decks[0];
    deck.cards = deck.cards || [];
    deck.cards.unshift({
      word,
      meaning,
      srs: { reps: 0, interval: 0, ease: 2.5, dueAt: Date.now() }
    });
    await persistDecks();
    if (typeof showToast === 'function') showToast(`Đã lưu "${word}" vào bộ ${deck.name}!`);
  };

  // =========================================================================
  // KHỞI TẠO & THEO DÕI CHUYỂN TAB ĐỂ GẮN ĐÚNG VỊ TRÍ
  // =========================================================================
  function syncUpgrades() {
    refreshDueBadges();
    injectWritingProStudio();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncUpgrades);
  } else {
    syncUpgrades();
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('aside button, nav button, main button, a')) {
      setTimeout(syncUpgrades, 150);
    }
  });
})();
