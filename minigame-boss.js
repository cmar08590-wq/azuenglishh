(function initAzuMinigameArena() {
  if (window.__azuMinigameLoaded) return;
  window.__azuMinigameLoaded = true;

  // 1. CSS hiệu ứng chiến đấu sinh động cho Boss & Mochi Săn Chữ
  const style = document.createElement('style');
  style.textContent = `
    @keyframes azuBossIdle {
      0%, 100% { transform: translateY(0px) scale(1); }
      50% { transform: translateY(-7px) scale(1.02); }
    }
    @keyframes azuBossHit {
      0% { transform: translateX(0) rotate(0deg); filter: brightness(1); }
      20% { transform: translateX(18px) rotate(6deg); filter: brightness(2.2) sepia(1) hue-rotate(-50deg) saturate(5); }
      45% { transform: translateX(-14px) rotate(-5deg); filter: brightness(1.6); }
      70% { transform: translateX(8px) rotate(3deg); }
      100% { transform: translateX(0) rotate(0deg); filter: brightness(1); }
    }
    @keyframes azuBossAttack {
      0% { transform: scale(1) translateY(0); }
      35% { transform: scale(1.32) translateY(18px); filter: drop-shadow(0 0 24px rgba(239,68,68,0.9)); }
      100% { transform: scale(1) translateY(0); }
    }
    @keyframes azuScreenShake {
      0%, 100% { transform: translate(0, 0); }
      20% { transform: translate(-8px, 5px); }
      40% { transform: translate(8px, -5px); }
      60% { transform: translate(-6px, -4px); }
      80% { transform: translate(6px, 4px); }
    }
    @keyframes azuFloatDmg {
      0% { opacity: 1; transform: translate(-50%, 0) scale(0.8); }
      30% { opacity: 1; transform: translate(-50%, -22px) scale(1.25); }
      100% { opacity: 0; transform: translate(-50%, -55px) scale(1); }
    }
    .azu-boss-idle { animation: azuBossIdle 2.4s ease-in-out infinite; }
    .azu-boss-hit { animation: azuBossHit 0.45s ease-out !important; }
    .azu-boss-attack { animation: azuBossAttack 0.45s cubic-bezier(.22,1.2,.36,1) !important; }
    .azu-arena-shake { animation: azuScreenShake 0.35s ease-in-out; }
    .azu-dmg-popup {
      position: absolute; left: 50%; top: 15%;
      font-weight: 900; pointer-events: none; z-index: 30;
      text-shadow: 0 3px 10px rgba(0,0,0,0.9);
      animation: azuFloatDmg 0.85s ease-out forwards;
    }
  `;
  document.head.appendChild(style);

  // 2. Danh sách 5 Boss mặc định trỏ tới thư mục ./bosses/ trên GitHub
  const DEFAULT_BOSSES = [
    {
      id: 'boss_1_tung_sahur',
      name: 'Tung Tung Tung Sahur',
      title: 'Trùm Gác Đêm HSK',
      img: './bosses/boss1.png',
      fallbackEmoji: '🪵🏏',
      hp: 100,
      deckId: '',
      tauntStart: 'TUNG TUNG TUNG! Thức dậy ôn từ vựng ngay nếu không muốn ăn gậy!',
      tauntHit: 'Ái da! Nhớ mặt chữ cũng khá đấy!',
      tauntAttack: 'TUNG! Sai bét rồi, gõ đầu cho tỉnh ngủ!'
    },
    {
      id: 'boss_2_tralalero',
      name: 'Tralalero Tralala',
      title: 'Cá Mập Giày Nike C1',
      img: './bosses/boss2.png',
      fallbackEmoji: '🦈👟',
      hp: 120,
      deckId: '',
      tauntStart: 'Tralalero Tralala! Lướt sóng qua nổi ải từ vựng này không?',
      tauntHit: 'Ối! Đòn chí mạng xuyên vây cá mập!',
      tauntAttack: 'Chậm quá! Cá mập cắn mất 1 tim rồi!'
    },
    {
      id: 'boss_3_bombardiro',
      name: 'Bombardiro Crocodilo',
      title: 'Pháo Đài Cá Sấu Bay',
      img: './bosses/boss3.png',
      fallbackEmoji: '🐊✈️',
      hp: 140,
      deckId: '',
      tauntStart: 'Bombardiro Crocodilo! Dội bom từ vựng liên thanh đây!',
      tauntHit: 'Trúng động cơ rồi! Khói bốc nghi ngút!',
      tauntAttack: 'BÙM! Trả lời trật lất, ăn nguyên quả ngư lôi!'
    },
    {
      id: 'boss_4_chimpanzini',
      name: 'Chimpanzini Bananini',
      title: 'Tinh Tinh Chuối Chiến',
      img: './bosses/boss4.png',
      fallbackEmoji: '🐵🍌',
      hp: 160,
      deckId: '',
      tauntStart: 'Chimpanzini Bananini! Nhanh tay như khỉ mới đỡ nổi chiêu này!',
      tauntHit: 'Ui da! Rơi mất nải chuối rồi!',
      tauntAttack: 'Trượt vỏ chuối rồi nhé! Mất 1 tim!'
    },
    {
      id: 'boss_5_lirili',
      name: 'Lirilì Larilà',
      title: 'Voi Xương Rồng Sa Mạc',
      img: './bosses/boss5.png',
      fallbackEmoji: '🐘🌵',
      hp: 200,
      deckId: '',
      tauntStart: 'Lirilì Larilà! Thử thách trùm cuối 200 HP giữa sa mạc từ vựng!',
      tauntHit: 'Gai xương rồng cũng không cản nổi đòn này!',
      tauntAttack: 'Dẫm phải gai rồi! Học kỹ lại nghĩa đi nào!'
    }
  ];

  function loadBossList() {
    try {
      const saved = JSON.parse(localStorage.getItem('azu_custom_bosses_v2') || 'null');
      if (Array.isArray(saved) && saved.length > 0) return saved;
    } catch (e) {}
    return DEFAULT_BOSSES.map(b => ({ ...b }));
  }

  function saveBossList(list) {
    localStorage.setItem('azu_custom_bosses_v2', JSON.stringify(list));
  }

  function getDecksSafe() {
    if (typeof flashcardDecks !== 'undefined' && Array.isArray(flashcardDecks) && flashcardDecks.length > 0) {
      return flashcardDecks;
    }
    try {
      const ls = JSON.parse(localStorage.getItem('azu_flashcard_decks') || '[]');
      if (Array.isArray(ls) && ls.length > 0) return ls;
    } catch (e) {}
    return [];
  }

  function collectCardsFromDeck(deckId) {
    const decks = getDecksSafe();
    let cards = [];
    if (deckId) {
      const found = decks.find(d => d.id === deckId);
      if (found && Array.isArray(found.cards)) cards = [...found.cards];
    }
    if (cards.length < 4) {
      decks.forEach(d => {
        if (Array.isArray(d.cards)) cards.push(...d.cards);
      });
    }
    const seen = new Set();
    return cards.filter(c => {
      if (!c || !c.word || !c.meaning || seen.has(c.word)) return false;
      seen.add(c.word);
      return true;
    });
  }

  function speakWord(text) {
    try {
      if (!('speechSynthesis' in window) || !text) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = /[\u4e00-\u9fa5]/.test(text) ? 'zh-CN' : 'en-US';
      u.rate = 0.95;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  async function rewardPlayer(xpGain, gemsGain) {
    try {
      if (typeof userData !== 'undefined') {
        userData.xp = (userData.xp || 0) + xpGain;
        userData.gems = (userData.gems || 0) + gemsGain;
        localStorage.setItem('azu_public_user_profile', JSON.stringify(userData));
        if (typeof updateGamificationUI === 'function') updateGamificationUI();
      }
      if (typeof saveDataToCloud === 'function' && typeof supabaseClient !== 'undefined') {
        const { data: { session } } = await supabaseClient.auth.getSession();
        const uid = session?.user?.id;
        if (uid) await saveDataToCloud(uid);
      }
    } catch (e) {}
  }

  // 3. Nút nổi mở nhanh Khu Vực Minigame (góc dưới bên trái)
  function injectFloatingLauncher() {
    if (document.getElementById('azuMinigameFloatBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'azuMinigameFloatBtn';
    btn.type = 'button';
    btn.onclick = () => window.openAzuMinigameHub();
    btn.className = 'fixed bottom-20 sm:bottom-6 left-4 z-[9990] flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-gradient-to-r from-rose-600 via-amber-600 to-orange-500 text-white font-extrabold text-xs shadow-lg shadow-rose-900/50 border border-amber-300/40 hover:scale-105 active:scale-95 transition-all';
    btn.innerHTML = '<span class="text-base">⚔️</span> <span>Đấu Boss & Săn Chữ</span>';
    document.body.appendChild(btn);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectFloatingLauncher);
  } else {
    injectFloatingLauncher();
  }

  // 4. Tạo Modal chính
  function ensureHubModal() {
    let modal = document.getElementById('azuMinigameHubModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'azuMinigameHubModal';
    modal.className = 'hidden fixed inset-0 z-[2147483640] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto';
    modal.innerHTML = `
      <div id="azuMinigameContainer" class="w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden text-white my-auto">
        <div class="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border-b border-slate-800">
          <div class="flex items-center gap-2.5">
            <span class="text-xl">🎮</span>
            <div>
              <h2 class="text-sm sm:text-base font-black text-amber-300 tracking-wide">ĐẤU TRƯỜNG TỪ VỰNG AZU</h2>
              <p class="text-[11px] text-slate-400">Hạ gục 5 Boss Meme & Săn chữ nhận XP + Gems</p>
            </div>
          </div>
          <button type="button" onclick="closeAzuMinigameHub()" class="w-8 h-8 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center transition">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div id="azuMinigameBody" class="p-4 sm:p-6"></div>
      </div>
    `;
    document.body.appendChild(modal);
    return modal;
  }

  let activeTimers = [];
  function clearAllGameTimers() {
    activeTimers.forEach(t => clearInterval(t));
    activeTimers = [];
  }

  window.closeAzuMinigameHub = function() {
    clearAllGameTimers();
    document.getElementById('azuMinigameHubModal')?.classList.add('hidden');
  };

  // 5. Màn hình Sảnh chọn Game & Hiển thị đủ 5 Boss
  window.openAzuMinigameHub = function(preselectDeckId) {
    clearAllGameTimers();
    const modal = ensureHubModal();
    const body = document.getElementById('azuMinigameBody');
    const decks = getDecksSafe();
    const bosses = loadBossList();
    const selectedDeck = preselectDeckId || localStorage.getItem('azu_last_selected_deck_id') || (decks[0]?.id || '');

    body.innerHTML = `
      <div class="space-y-4">
        <!-- Chọn bộ thẻ ôn tập -->
        <div class="p-3 rounded-2xl bg-slate-800/70 border border-slate-700/70">
          <label class="block text-[11px] font-bold text-emerald-400 uppercase mb-1">
            📚 Chọn bộ thẻ Flashcard để chiến đấu:
          </label>
          <select id="azuGameDeckSelect" class="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white outline-none focus:border-emerald-500">
            ${decks.map(d => `<option value="${d.id}" ${d.id === selectedDeck ? 'selected' : ''}>${d.icon || '📁'} ${d.name} (${d.cards?.length || 0} thẻ)</option>`).join('')}
            <option value="">🌐 Trộn tất cả bộ thẻ hiện có</option>
          </select>
        </div>

        <!-- Hai chế độ chơi chính -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button type="button" onclick="startMochiMatchSprint()" class="group text-left p-3.5 rounded-2xl bg-gradient-to-br from-emerald-900/60 to-teal-950/80 border border-emerald-500/40 hover:border-emerald-400 transition-all hover:-translate-y-0.5">
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-2xl">🐱⚡</span>
              <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold">45 GIÂY</span>
            </div>
            <h3 class="text-sm font-black text-white group-hover:text-emerald-300">Mochi Săn Chữ</h3>
            <p class="text-xs text-slate-300 mt-0.5">Nối siêu tốc cặp Từ vựng – Nghĩa Việt tích Combo x3 XP.</p>
          </button>

          <button type="button" onclick="openBossFormModal()" class="group text-left p-3.5 rounded-2xl bg-gradient-to-br from-amber-900/50 to-rose-950/70 border border-amber-500/40 hover:border-amber-400 transition-all hover:-translate-y-0.5">
            <div class="flex items-center justify-between mb-1.5">
              <span class="text-2xl">👾➕</span>
              <span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-extrabold">TÙY CHỈNH</span>
            </div>
            <h3 class="text-sm font-black text-white group-hover:text-amber-300">+ Thêm Boss Mới</h3>
            <p class="text-xs text-slate-300 mt-0.5">Tạo thêm Boss thứ 6, 7... hoặc tải ảnh trực tiếp từ máy.</p>
          </button>
        </div>

        <!-- Danh sách 5 Boss để khiêu chiến -->
        <div>
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-rose-400">⚔️ Danh Sách Boss (${bosses.length} Boss)</h3>
            <button type="button" onclick="resetDefaultBosses()" class="text-[11px] text-slate-400 hover:text-amber-300 underline">Khôi phục mặc định</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
            ${bosses.map((b, idx) => `
              <div class="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-slate-800/90 border border-slate-700 hover:border-rose-500/60 transition">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-12 h-12 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center overflow-hidden shrink-0 text-2xl">
                    ${b.img ? `<img src="${b.img}" alt="${b.name}" class="w-full h-full object-cover" onerror="this.outerHTML='<span>${b.fallbackEmoji || '👹'}</span>'">` : `<span>${b.fallbackEmoji || '👹'}</span>`}
                  </div>
                  <div class="min-w-0">
                    <div class="text-xs font-black text-white truncate">${b.name}</div>
                    <div class="text-[10px] text-amber-400 truncate">${b.title || 'Trùm Từ Vựng'} • ❤️ ${b.hp} HP</div>
                  </div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" onclick="startBossBattle('${b.id}')" class="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white shadow">
                    Đánh
                  </button>
                  <button type="button" onclick="openBossFormModal('${b.id}')" title="Sửa tên/ảnh Boss" class="w-7 h-7 rounded-xl bg-slate-700 hover:bg-amber-600 text-slate-200 hover:text-white text-xs flex items-center justify-center">
                    <i class="fa-solid fa-pen"></i>
                  </button>
                  ${idx >= 5 ? `<button type="button" onclick="deleteCustomBoss('${b.id}')" title="Xóa Boss" class="w-7 h-7 rounded-xl bg-slate-700 hover:bg-rose-700 text-slate-300 text-xs flex items-center justify-center"><i class="fa-solid fa-trash"></i></button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    modal.classList.remove('hidden');
  };

  window.resetDefaultBosses = function() {
    localStorage.removeItem('azu_custom_bosses_v2');
    openAzuMinigameHub();
  };

  window.deleteCustomBoss = function(bossId) {
    const list = loadBossList().filter(b => b.id !== bossId);
    saveBossList(list);
    openAzuMinigameHub();
  };

  // 6. Form Thêm mới hoặc Chỉnh sửa Boss (đổi tên, đổi đuôi .jpg/.png, chọn ảnh từ máy)
  window.openBossFormModal = function(editBossId) {
    const body = document.getElementById('azuMinigameBody');
    const decks = getDecksSafe();
    const existing = editBossId ? loadBossList().find(b => b.id === editBossId) : null;

    body.innerHTML = `
      <div class="space-y-3.5">
        <div class="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <h3 class="text-sm font-black text-amber-400">${existing ? `✏️ Chỉnh Sửa Boss: ${existing.name}` : '👾 Triệu Hồi Boss Mới'}</h3>
          <button type="button" onclick="openAzuMinigameHub()" class="text-xs font-bold text-slate-400 hover:text-white">← Quay lại</button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-slate-400 uppercase mb-1">Tên Boss *</label>
            <input id="newBossName" type="text" value="${existing ? existing.name.replace(/"/g, '&quot;') : ''}" placeholder="VD: Tung Tung Tung Sahur" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm font-bold text-white outline-none focus:border-amber-400" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-400 uppercase mb-1">Danh hiệu / Biệt danh</label>
            <input id="newBossTitle" type="text" value="${existing ? (existing.title || '').replace(/"/g, '&quot;') : ''}" placeholder="VD: Trùm Gác Đêm HSK 3" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white outline-none focus:border-amber-400" />
          </div>
        </div>

        <div class="p-3 rounded-2xl bg-slate-800/70 border border-slate-700 space-y-2.5">
          <label class="block text-[11px] font-bold text-emerald-400 uppercase">Đường dẫn ảnh GitHub (./bosses/...) hoặc tải ảnh từ máy</label>
          <input id="newBossImgUrl" type="text" value="${existing ? (existing.img || '').replace(/"/g, '&quot;') : ''}" placeholder="./bosses/boss1.png hoặc https://..." class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-emerald-400" />
          <div class="flex items-center gap-3">
            <input id="newBossImgFile" type="file" accept="image/*" onchange="handleBossImageUpload(this)" class="text-xs text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-amber-600 file:text-white hover:file:bg-amber-500" />
            <img id="newBossPreview" src="${existing?.img || ''}" class="${existing?.img ? '' : 'hidden'} w-12 h-12 rounded-xl object-cover border border-amber-400" onerror="this.classList.add('hidden')" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-slate-400 uppercase mb-1">Lượng máu Boss (HP)</label>
            <select id="newBossHp" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm font-bold text-white outline-none">
              <option value="80" ${existing?.hp === 80 ? 'selected' : ''}>80 HP (Dễ — ~6 câu)</option>
              <option value="100" ${existing?.hp === 100 ? 'selected' : ''}>100 HP (Chuẩn — ~7 câu)</option>
              <option value="120" ${!existing || existing?.hp === 120 ? 'selected' : ''}>120 HP (Vừa — ~8 câu)</option>
              <option value="160" ${existing?.hp === 160 ? 'selected' : ''}>160 HP (Khó — ~11 câu)</option>
              <option value="200" ${existing?.hp === 200 ? 'selected' : ''}>200 HP (Trùm Cuối — ~14 câu)</option>
            </select>
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-400 uppercase mb-1">Bộ thẻ canh giữ</label>
            <select id="newBossDeckId" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white outline-none">
              <option value="">Dùng bộ thẻ người chơi đang chọn</option>
              ${decks.map(d => `<option value="${d.id}" ${existing?.deckId === d.id ? 'selected' : ''}>${d.name}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[11px] font-bold text-slate-400 uppercase mb-1">Câu thoại xuất hiện</label>
            <input id="newBossTauntStart" type="text" value="${existing ? (existing.tauntStart || '').replace(/"/g, '&quot;') : 'TUNG TUNG TUNG! Mau trả lời đúng từ vựng!'}" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white outline-none" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-slate-400 uppercase mb-1">Câu thoại khi bạn chọn sai</label>
            <input id="newBossTauntAttack" type="text" value="${existing ? (existing.tauntAttack || '').replace(/"/g, '&quot;') : 'Sai rồi! Ăn một gậy cho nhớ mặt chữ!'}" class="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white outline-none" />
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button type="button" onclick="openAzuMinigameHub()" class="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-300">Hủy</button>
          <button type="button" onclick="saveBossForm('${existing ? existing.id : ''}')" class="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 text-xs font-black text-white shadow-lg">
            ${existing ? 'Lưu Thay Đổi' : 'Lưu & Triệu Hồi Boss'}
          </button>
        </div>
      </div>
    `;
  };

  window.handleBossImageUpload = function(input) {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
      const img = new Image();
      img.onload = function() {
        const canvas = document.createElement('canvas');
        const maxSide = 240;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.8);
        document.getElementById('newBossImgUrl').value = compressed;
        const prev = document.getElementById('newBossPreview');
        if (prev) {
          prev.src = compressed;
          prev.classList.remove('hidden');
        }
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  window.saveBossForm = function(editId) {
    const name = (document.getElementById('newBossName')?.value || '').trim();
    if (!name) {
      if (typeof showToast === 'function') showToast('Vui lòng nhập tên Boss!', 'error');
      return;
    }
    const list = loadBossList();
    const payload = {
      id: editId || ('boss_' + Date.now()),
      name,
      title: (document.getElementById('newBossTitle')?.value || 'Trùm Từ Vựng').trim(),
      img: (document.getElementById('newBossImgUrl')?.value || '').trim(),
      fallbackEmoji: '👹🏏',
      hp: parseInt(document.getElementById('newBossHp')?.value || '120', 10),
      deckId: document.getElementById('newBossDeckId')?.value || '',
      tauntStart: (document.getElementById('newBossTauntStart')?.value || 'Chuẩn bị chiến đấu!').trim(),
      tauntHit: 'Ái! Đòn này đau đấy!',
      tauntAttack: (document.getElementById('newBossTauntAttack')?.value || 'Sai rồi, học lại ngay!').trim()
    };

    if (editId) {
      const idx = list.findIndex(b => b.id === editId);
      if (idx !== -1) {
        payload.fallbackEmoji = list[idx].fallbackEmoji || '👹';
        list[idx] = payload;
      }
    } else {
      list.push(payload);
    }

    saveBossList(list);
    if (typeof showToast === 'function') showToast(editId ? `Đã cập nhật Boss "${name}"!` : `Đã triệu hồi Boss "${name}"!`);
    openAzuMinigameHub();
  };

  // =========================================================================
  // 7. CHẾ ĐỘ 1: ĐẤU TRƯỜNG BOSS (BOSS BATTLE VỚI HIỆU ỨNG SINH ĐỘNG)
  // =========================================================================
  window.startBossBattle = function(bossId) {
    clearAllGameTimers();
    const bosses = loadBossList();
    const boss = bosses.find(b => b.id === bossId) || bosses[0];
    const selectedDeckId = boss.deckId || document.getElementById('azuGameDeckSelect')?.value || '';
    const cards = collectCardsFromDeck(selectedDeckId);

    if (cards.length < 4) {
      if (typeof showToast === 'function') showToast('Cần ít nhất 4 thẻ từ vựng để đấu Boss!', 'error');
      return;
    }

    let bossMaxHp = boss.hp || 100;
    let bossHp = bossMaxHp;
    let playerHearts = 3;
    let combo = 0;
    let turnTimer = 8;
    let currentCard = null;
    let locked = false;

    const body = document.getElementById('azuMinigameBody');
    body.innerHTML = `
      <div id="azuBattleArena" class="space-y-4">
        <div class="flex items-center justify-between gap-2 text-xs font-extrabold">
          <div class="flex items-center gap-1.5 bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-700">
            <span>🐱 Mochi:</span>
            <span id="azuPlayerHearts" class="text-rose-400 tracking-widest">❤️❤️❤️</span>
          </div>
          <div id="azuComboBadge" class="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300">
            Combo x0
          </div>
          <div class="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-cyan-300">
            ⏱️ <span id="azuTurnClock">8</span>s
          </div>
        </div>

        <div class="relative p-4 rounded-2xl bg-gradient-to-b from-rose-950/60 via-slate-900 to-slate-950 border border-rose-500/30 flex flex-col items-center text-center overflow-hidden">
          <div class="w-full max-w-md mb-3">
            <div class="flex justify-between text-xs font-black mb-1">
              <span class="text-rose-300">${boss.name} <span class="text-[10px] text-slate-400 font-normal">(${boss.title || ''})</span></span>
              <span id="azuBossHpText" class="text-amber-300">${bossHp} / ${bossMaxHp} HP</span>
            </div>
            <div class="w-full h-3 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
              <div id="azuBossHpBar" class="h-full bg-gradient-to-r from-rose-600 to-amber-500 transition-all duration-300" style="width: 100%"></div>
            </div>
          </div>

          <div id="azuBossStage" class="relative my-1">
            <div id="azuBossAvatar" class="azu-boss-idle w-28 h-28 sm:w-36 sm:h-36 rounded-2xl bg-slate-800 border-2 border-rose-500/60 shadow-2xl flex items-center justify-center overflow-hidden text-5xl">
              ${boss.img ? `<img src="${boss.img}" class="w-full h-full object-cover" onerror="this.outerHTML='<span>${boss.fallbackEmoji || '👹'}</span>'">` : `<span>${boss.fallbackEmoji || '👹'}</span>`}
            </div>
          </div>

          <div id="azuBossSpeech" class="mt-2 px-3.5 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700 text-xs font-semibold text-amber-200 max-w-md">
            "${boss.tauntStart}"
          </div>
        </div>

        <div class="p-4 rounded-2xl bg-slate-800/80 border border-slate-700 text-center">
          <div class="text-[11px] uppercase tracking-wider text-slate-400 font-bold">Chọn nghĩa đúng để tấn công!</div>
          <div class="flex items-center justify-center gap-2 mt-1">
            <span id="azuBattleWord" class="text-xl sm:text-2xl font-black text-white">...</span>
            <button type="button" id="azuBattleSpeakBtn" class="w-8 h-8 rounded-full bg-indigo-600/30 hover:bg-indigo-600 text-indigo-300 hover:text-white flex items-center justify-center text-xs">
              <i class="fa-solid fa-volume-high"></i>
            </button>
          </div>
          <div id="azuBattlePinyin" class="text-xs font-bold text-amber-400 mt-0.5"></div>
        </div>

        <div id="azuBattleOptions" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5"></div>
      </div>
    `;

    function spawnDamageText(text, colorClass) {
      const stage = document.getElementById('azuBossStage');
      if (!stage) return;
      const el = document.createElement('div');
      el.className = `azu-dmg-popup text-xl sm:text-2xl ${colorClass}`;
      el.textContent = text;
      stage.appendChild(el);
      setTimeout(() => el.remove(), 850);
    }

    function triggerBossReaction(type) {
      const avatar = document.getElementById('azuBossAvatar');
      const arena = document.getElementById('azuBattleArena');
      if (!avatar) return;
      avatar.classList.remove('azu-boss-idle', 'azu-boss-hit', 'azu-boss-attack');
      void avatar.offsetWidth;
      if (type === 'hit') {
        avatar.classList.add('azu-boss-hit');
      } else {
        avatar.classList.add('azu-boss-attack');
        arena?.classList.remove('azu-arena-shake');
        void arena?.offsetWidth;
        arena?.classList.add('azu-arena-shake');
      }
      setTimeout(() => {
        avatar.classList.remove('azu-boss-hit', 'azu-boss-attack');
        avatar.classList.add('azu-boss-idle');
      }, 480);
    }

    function endBattle(victory) {
      clearAllGameTimers();
      const xpReward = victory ? Math.round(bossMaxHp / 4) + combo * 3 : 10;
      const gemReward = victory ? 15 : 2;
      rewardPlayer(xpReward, gemReward);

      body.innerHTML = `
        <div class="text-center py-6 space-y-4">
          <div class="text-5xl">${victory ? '🏆🎉' : '💥😵'}</div>
          <h3 class="text-xl font-black ${victory ? 'text-emerald-400' : 'text-rose-400'}">
            ${victory ? `CHIẾN THẮNG! ĐÃ HẠ GỤC ${boss.name.toUpperCase()}!` : `BẠN ĐÃ BỊ ${boss.name.toUpperCase()} ĐÁNH BẠI!`}
          </h3>
          <p class="text-sm text-slate-300">
            Phần thưởng nhận được: <strong class="text-amber-300">+${xpReward} XP</strong> và <strong class="text-cyan-300">+${gemReward} Gems</strong>
          </p>
          <div class="flex justify-center gap-3 pt-2">
            <button type="button" onclick="startBossBattle('${boss.id}')" class="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white">
              Đánh lại trận này
            </button>
            <button type="button" onclick="openAzuMinigameHub()" class="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200">
              Về Sảnh Đấu Trường
            </button>
          </div>
        </div>
      `;
    }

    function nextTurn() {
      if (bossHp <= 0) return endBattle(true);
      if (playerHearts <= 0) return endBattle(false);

      locked = false;
      turnTimer = 8;
      document.getElementById('azuTurnClock').textContent = turnTimer;

      currentCard = cards[Math.floor(Math.random() * cards.length)];
      document.getElementById('azuBattleWord').textContent = currentCard.word;
      document.getElementById('azuBattlePinyin').textContent = currentCard.pinyin ? `[ ${currentCard.pinyin} ]` : '';
      document.getElementById('azuBattleSpeakBtn').onclick = () => speakWord(currentCard.word);
      speakWord(currentCard.word);

      const distractors = cards
        .filter(c => c.meaning !== currentCard.meaning)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3)
        .map(c => c.meaning);
      const options = [...distractors, currentCard.meaning].sort(() => Math.random() - 0.5);

      const optContainer = document.getElementById('azuBattleOptions');
      optContainer.innerHTML = options.map(opt => `
        <button type="button" class="azu-opt-btn p-3 rounded-xl bg-slate-800 hover:bg-indigo-600/40 border border-slate-700 hover:border-indigo-400 text-xs sm:text-sm font-bold text-left transition">
          ${opt}
        </button>
      `).join('');

      optContainer.querySelectorAll('.azu-opt-btn').forEach(btn => {
        btn.onclick = () => handleAnswer(btn.textContent.trim(), btn);
      });
    }

    function handleAnswer(chosenMeaning, btnEl) {
      if (locked) return;
      locked = true;

      if (chosenMeaning === currentCard.meaning) {
        combo++;
        const isCrit = combo >= 3;
        const dmg = isCrit ? 25 : 15;
        bossHp = Math.max(0, bossHp - dmg);

        if (btnEl) btnEl.classList.add('!bg-emerald-600', '!border-emerald-400');
        triggerBossReaction('hit');
        spawnDamageText(isCrit ? `CRIT -${dmg} HP!` : `-${dmg} HP`, isCrit ? 'text-amber-300' : 'text-rose-400');

        document.getElementById('azuBossHpText').textContent = `${bossHp} / ${bossMaxHp} HP`;
        document.getElementById('azuBossHpBar').style.width = `${(bossHp / bossMaxHp) * 100}%`;
        document.getElementById('azuComboBadge').textContent = `Combo x${combo}`;
        document.getElementById('azuBossSpeech').textContent = `"${boss.tauntHit || 'Ái da!'}"`;

        setTimeout(nextTurn, 650);
      } else {
        combo = 0;
        playerHearts = Math.max(0, playerHearts - 1);
        if (btnEl) btnEl.classList.add('!bg-rose-700', '!border-rose-400');
        triggerBossReaction('attack');
        spawnDamageText('MISS!', 'text-slate-300');

        document.getElementById('azuPlayerHearts').textContent = '❤️'.repeat(playerHearts) + '🖤'.repeat(3 - playerHearts);
        document.getElementById('azuComboBadge').textContent = 'Combo x0';
        document.getElementById('azuBossSpeech').textContent = `"${boss.tauntAttack}" (Đáp án: ${currentCard.meaning})`;

        setTimeout(nextTurn, 1100);
      }
    }

    const interval = setInterval(() => {
      if (locked) return;
      turnTimer--;
      const clock = document.getElementById('azuTurnClock');
      if (clock) clock.textContent = Math.max(0, turnTimer);
      if (turnTimer <= 0) {
        handleAnswer('__TIMEOUT__', null);
      }
    }, 1000);
    activeTimers.push(interval);

    nextTurn();
  };

  // =========================================================================
  // 8. CHẾ ĐỘ 2: MOCHI SĂN CHỮ (MATCH SPRINT 45 GIÂY)
  // =========================================================================
  window.startMochiMatchSprint = function() {
    clearAllGameTimers();
    const selectedDeckId = document.getElementById('azuGameDeckSelect')?.value || '';
    const cards = collectCardsFromDeck(selectedDeckId);

    if (cards.length < 4) {
      if (typeof showToast === 'function') showToast('Cần ít nhất 4 thẻ từ vựng để chơi Mochi Săn Chữ!', 'error');
      return;
    }

    let timeLeft = 45;
    let score = 0;
    let combo = 0;
    let selectedTile = null;
    let remainingPairs = 0;

    const body = document.getElementById('azuMinigameBody');
    body.innerHTML = `
      <div class="space-y-4">
        <div class="flex items-center justify-between text-xs font-extrabold">
          <div class="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
            🐱 Điểm: <span id="azuSprintScore">0</span>
          </div>
          <div id="azuSprintCombo" class="px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-300">
            Combo x0
          </div>
          <div class="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-rose-300">
            ⏱️ <span id="azuSprintTime">45</span>s
          </div>
        </div>

        <p class="text-center text-xs text-slate-400">Bấm chọn 1 thẻ <strong>Từ vựng</strong> và 1 thẻ <strong>Nghĩa tiếng Việt</strong> tương ứng để ăn điểm!</p>

        <div id="azuSprintGrid" class="grid grid-cols-2 sm:grid-cols-3 gap-2.5"></div>
      </div>
    `;

    function loadBoard() {
      const roundCards = [...cards].sort(() => Math.random() - 0.5).slice(0, 6);
      remainingPairs = roundCards.length;
      selectedTile = null;

      const tiles = [];
      roundCards.forEach((c, idx) => {
        tiles.push({ pairId: idx, type: 'word', text: c.word, sub: c.pinyin || '' });
        tiles.push({ pairId: idx, type: 'meaning', text: c.meaning, sub: '' });
      });
      tiles.sort(() => Math.random() - 0.5);

      const grid = document.getElementById('azuSprintGrid');
      grid.innerHTML = tiles.map((t, i) => `
        <button type="button" data-idx="${i}" data-pair="${t.pairId}" data-type="${t.type}" data-word="${t.type === 'word' ? t.text : ''}"
          class="azu-tile min-h-[68px] p-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border-2 border-slate-700 flex flex-col items-center justify-center text-center transition-all">
          <span class="text-xs sm:text-sm font-black ${t.type === 'word' ? 'text-white' : 'text-emerald-300'}">${t.text}</span>
          ${t.sub ? `<span class="text-[10px] text-amber-400 mt-0.5">${t.sub}</span>` : ''}
        </button>
      `).join('');

      grid.querySelectorAll('.azu-tile').forEach(btn => {
        btn.onclick = () => {
          if (btn.classList.contains('opacity-0')) return;
          if (btn.dataset.word) speakWord(btn.dataset.word);

          if (!selectedTile) {
            selectedTile = btn;
            btn.classList.add('!border-amber-400', '!bg-amber-500/20', 'scale-105');
            return;
          }

          if (selectedTile === btn) {
            btn.classList.remove('!border-amber-400', '!bg-amber-500/20', 'scale-105');
            selectedTile = null;
            return;
          }

          if (selectedTile.dataset.pair === btn.dataset.pair && selectedTile.dataset.type !== btn.dataset.type) {
            combo++;
            score += 10 + combo * 2;
            document.getElementById('azuSprintScore').textContent = score;
            document.getElementById('azuSprintCombo').textContent = `Combo x${combo}`;

            const first = selectedTile;
            selectedTile = null;
            first.classList.add('!bg-emerald-600', '!border-emerald-300');
            btn.classList.add('!bg-emerald-600', '!border-emerald-300');
            setTimeout(() => {
              first.classList.add('opacity-0', 'pointer-events-none');
              btn.classList.add('opacity-0', 'pointer-events-none');
              remainingPairs--;
              if (remainingPairs <= 0) loadBoard();
            }, 220);
          } else {
            combo = 0;
            document.getElementById('azuSprintCombo').textContent = 'Combo x0';
            const first = selectedTile;
            selectedTile = null;
            first.classList.remove('!border-amber-400', '!bg-amber-500/20', 'scale-105');
            first.classList.add('!border-rose-500', '!bg-rose-900/40');
            btn.classList.add('!border-rose-500', '!bg-rose-900/40');
            setTimeout(() => {
              first.classList.remove('!border-rose-500', '!bg-rose-900/40');
              btn.classList.remove('!border-rose-500', '!bg-rose-900/40');
            }, 350);
          }
        };
      });
    }

    const timer = setInterval(() => {
      timeLeft--;
      const el = document.getElementById('azuSprintTime');
      if (el) el.textContent = Math.max(0, timeLeft);
      if (timeLeft <= 0) {
        clearAllGameTimers();
        const xpReward = Math.max(15, Math.round(score / 3));
        const gemReward = Math.max(3, Math.floor(score / 30));
        rewardPlayer(xpReward, gemReward);

        body.innerHTML = `
          <div class="text-center py-6 space-y-4">
            <div class="text-5xl">🐱🏆</div>
            <h3 class="text-xl font-black text-emerald-400">HẾT GIỜ! TỔNG ĐIỂM: ${score}</h3>
            <p class="text-sm text-slate-300">Mochi nhận được <strong class="text-amber-300">+${xpReward} XP</strong> và <strong class="text-cyan-300">+${gemReward} Gems</strong>!</p>
            <div class="flex justify-center gap-3 pt-2">
              <button type="button" onclick="startMochiMatchSprint()" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white">Chơi tiếp</button>
              <button type="button" onclick="openAzuMinigameHub()" class="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200">Về Sảnh Đấu Trường</button>
            </div>
          </div>
        `;
      }
    }, 1000);
    activeTimers.push(timer);

    loadBoard();
  };
})();
