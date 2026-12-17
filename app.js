(() => {
  'use strict';

  const STORAGE_KEY = 'operal_progress_v1';

  const state = {
    lessonsData: null,
    quizData: null,
    view: 'home', // 'home' | 'toc' | 'lesson' | 'quiz' | 'quiz-summary'
    activeSectionId: 'pengertian',
    soundEnabled: true,
    openedSections: {},
    // Tap-to-inspect state
    inspectModelId: 'expr-2x-3y-6',
    inspectFilterRole: null, // 'suku' | 'koefisien' | 'variabel' | 'konstanta' | null
    inspectSelectedTokenIndex: null,
    // Step-by-step reveal count per section
    revealedSteps: {},
    // Quiz state
    quizQueue: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    quizQueuePos: 0,
    quizAnswers: {}, // { [questionId]: { selected: 'A', isCorrect: true } }
    quizShowExplanation: {}, // { [questionId]: boolean }
    quizRetryMode: false
  };

  // ==================== WEB AUDIO CLICK & FEEDBACK ====================
  let audioCtx = null;

  function ensureAudioCtx() {
    if (!state.soundEnabled) return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration = 0.07, type = 'triangle', gainVal = 0.08, delay = 0) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  function playSfx(kind = 'click') {
    if (!state.soundEnabled) return;
    if (kind === 'click') {
      playTone(540, 0.06, 'triangle', 0.07);
    } else if (kind === 'step') {
      playTone(620, 0.07, 'sine', 0.07);
      playTone(780, 0.08, 'sine', 0.06, 0.05);
    } else if (kind === 'correct') {
      playTone(523.25, 0.09, 'triangle', 0.09, 0);
      playTone(659.25, 0.09, 'triangle', 0.09, 0.07);
      playTone(783.99, 0.14, 'triangle', 0.1, 0.14);
    } else if (kind === 'wrong') {
      playTone(260, 0.12, 'sawtooth', 0.06, 0);
      playTone(210, 0.16, 'sawtooth', 0.06, 0.1);
    }
  }

  // ==================== BACKSOUND MP3 ====================
  let bgmAudio = null;
  let bgmPlayPromise = null;
  let bgmInitialized = false;

  function getBgmAudio() {
    if (!bgmAudio) {
      bgmAudio = document.getElementById('operal-backsound');
      if (bgmAudio) {
        bgmAudio.loop = true;
      }
    }
    return bgmAudio;
  }

  function syncBgmPlayback(fromUserGesture = false) {
    const audio = getBgmAudio();
    if (!audio) return;

    if (!state.soundEnabled || document.hidden) {
      if (bgmPlayPromise) {
        bgmPlayPromise
          .then(() => {
            if (!state.soundEnabled || document.hidden) {
              audio.pause();
            }
          })
          .catch(() => {});
      } else {
        audio.pause();
      }
      return;
    }

    if (audio.paused) {
      bgmPlayPromise = audio.play();
      if (bgmPlayPromise && typeof bgmPlayPromise.catch === 'function') {
        bgmPlayPromise
          .catch(() => {
            if (!fromUserGesture) return;
          })
          .finally(() => {
            bgmPlayPromise = null;
          });
      }
    }
  }

  function setSoundEnabled(enabled) {
    state.soundEnabled = Boolean(enabled);
    saveProgress();
    updateTopbar();
    syncBgmPlayback(true);
  }

  function initBgmListeners() {
    if (bgmInitialized) return;
    bgmInitialized = true;

    const unlockOnce = () => {
      if (state.soundEnabled) {
        syncBgmPlayback(true);
      }
    };

    document.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
    document.addEventListener('touchstart', unlockOnce, { once: true, passive: true });
    document.addEventListener('keydown', unlockOnce, { once: true });

    document.addEventListener('visibilitychange', () => {
      syncBgmPlayback(false);
    });
  }

  // ==================== STORAGE ====================
  function loadSavedProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.soundEnabled === 'boolean') state.soundEnabled = parsed.soundEnabled;
      if (parsed.openedSections && typeof parsed.openedSections === 'object') {
        state.openedSections = parsed.openedSections;
      }
      if (parsed.quizAnswers && typeof parsed.quizAnswers === 'object') {
        state.quizAnswers = parsed.quizAnswers;
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          soundEnabled: state.soundEnabled,
          openedSections: state.openedSections,
          quizAnswers: state.quizAnswers
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  // ==================== HELPERS ====================
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderSlideNote(note) {
    if (!note) return '';
    return `<details class="slide-note-details"><summary>ℹ Catatan Slide Asli (Untuk Guru/Review)</summary><p>${esc(note)}</p></details>`;
  }

  function getSectionById(id) {
    return state.lessonsData.sections.find((s) => s.id === id) || state.lessonsData.sections[0];
  }

  function getInspectModel(id) {
    return (
      state.lessonsData.tapToInspectExamples.find((m) => m.id === id) ||
      state.lessonsData.tapToInspectExamples[0]
    );
  }

  function markSectionOpened(id) {
    state.openedSections[id] = true;
    saveProgress();
  }

  function getQuizStats() {
    const total = state.quizData.questions.length;
    let answered = 0;
    let correct = 0;
    const wrongIds = [];
    for (const q of state.quizData.questions) {
      const ans = state.quizAnswers[q.id];
      if (ans) {
        answered += 1;
        if (ans.isCorrect) correct += 1;
        else wrongIds.push(q.id);
      }
    }
    return { total, answered, correct, wrongIds };
  }

  // ==================== NAVIGATION & TOPBAR ====================
  function navigate(view, opts = {}) {
    state.view = view;
    if (view === 'lesson' && opts.sectionId) {
      state.activeSectionId = opts.sectionId;
      markSectionOpened(opts.sectionId);
      const sec = getSectionById(opts.sectionId);
      if (sec.inspectModelIds && sec.inspectModelIds.length > 0) {
        state.inspectModelId = sec.inspectModelIds[0];
        state.inspectFilterRole = null;
        state.inspectSelectedTokenIndex = null;
      }
    }
    if (view === 'quiz') {
      if (opts.queue) {
        state.quizQueue = opts.queue;
        state.quizQueuePos = 0;
        state.quizRetryMode = Boolean(opts.retryMode);
      } else if (typeof opts.questionNumber === 'number') {
        state.quizQueue = state.quizData.questions.map((q) => q.id);
        const idx = state.quizQueue.indexOf(opts.questionNumber);
        state.quizQueuePos = idx >= 0 ? idx : 0;
        state.quizRetryMode = false;
      }
    }
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateTopbar() {
    const topbar = document.getElementById('topbar');
    const titleEl = document.getElementById('topbar-title');
    const soundBtn = document.getElementById('btn-sound-top');

    if (state.view === 'home') {
      topbar.classList.add('hidden');
    } else {
      topbar.classList.remove('hidden');
    }

    if (state.view === 'toc') {
      titleEl.textContent = 'Daftar Isi — OPERAL';
    } else if (state.view === 'lesson') {
      const sec = getSectionById(state.activeSectionId);
      titleEl.textContent = `${sec.order}. ${sec.title}`;
    } else if (state.view === 'quiz') {
      const qId = state.quizQueue[state.quizQueuePos];
      titleEl.textContent = state.quizRetryMode
        ? `Ulangi Salah — Soal ${qId}`
        : `Latihan Soal ${qId} dari ${state.quizData.questions.length}`;
    } else if (state.view === 'quiz-summary') {
      titleEl.textContent = 'Rekap Skor Latihan';
    }

    soundBtn.classList.toggle('muted', !state.soundEnabled);
    soundBtn.querySelector('.sound-icon').textContent = state.soundEnabled ? '🔊' : '🔇';
    soundBtn.setAttribute(
      'aria-label',
      state.soundEnabled ? 'Matikan suara efek klik' : 'Aktifkan suara efek klik'
    );
  }

  // ==================== RENDERERS ====================
  function renderHome() {
    const { sections, app } = state.lessonsData;
    const openedCount = sections.filter((s) => state.openedSections[s.id]).length;
    const quizStats = getQuizStats();
    const firstUnopened = sections.find((s) => !state.openedSections[s.id]);
    const learnLabel =
      openedCount > 0 && openedCount < sections.length
        ? `Lanjutkan Belajar (${openedCount}/${sections.length})`
        : 'Mulai Belajar';

    return `
      <section class="home-grid">
        <div class="card home-hero-card">
          <div class="home-top-row">
            <img class="home-sun" src="./assets/illustrations/sun.gif" alt="Ilustrasi matahari" />
            <button id="btn-sound-home" class="sound-pill-btn ${state.soundEnabled ? '' : 'muted'}" type="button">
              <span>${state.soundEnabled ? '🔊 Suara Klik: Aktif' : '🔇 Suara Klik: Bisu'}</span>
            </button>
          </div>

          <span class="badge badge-green">Multimedia Interaktif • Potret &amp; Lanskap</span>
          <h1 class="home-title">OPERAL</h1>
          <p class="home-subtitle">(Operasi Aljabar Kelas VII SMP)</p>

          <div class="op-strip" aria-label="Ikon operasi hitung aljabar">
            ${app.operationIcons
              .map(
                (op) =>
                  `<img src="${esc(op.src)}" alt="${esc(op.name)} (${esc(op.symbol)})" title="${esc(op.name)}" />`
              )
              .join('')}
          </div>

          <div class="home-cta-group">
            <button id="home-start-learn" class="btn btn-primary" type="button">
              <span>📖</span>
              <span>${esc(learnLabel)}</span>
            </button>
            <button id="home-start-quiz" class="btn btn-green" type="button">
              <span>📝</span>
              <span>Latihan Soal (1–9)</span>
            </button>
            <button id="home-open-toc" class="btn btn-wood" type="button">
              <span>🗺️</span>
              <span>Daftar Isi &amp; Progres</span>
            </button>
          </div>
        </div>

        <div class="card home-stage-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
            <strong style="font-size:0.96rem;">Jelajahi Dunia Aljabar</strong>
            <span class="badge badge-yellow">7 Materi + 9 Latihan</span>
          </div>

          <div class="critter-showcase">
            <div class="critter-item">
              <img src="./assets/illustrations/bee.gif" alt="Lebah" />
              <span>Lebah</span>
            </div>
            <div class="critter-item">
              <img src="./assets/illustrations/butterfly.gif" alt="Kupu-kupu" />
              <span>Kupu-kupu</span>
            </div>
            <div class="critter-item">
              <img src="./assets/illustrations/deer.gif" alt="Rusa" />
              <span>Rusa</span>
            </div>
            <div class="critter-item">
              <img src="./assets/illustrations/frog.gif" alt="Katak" />
              <span>Katak</span>
            </div>
          </div>

          <div class="home-progress-strip">
            <span>📚 Materi dibuka: <strong>${openedCount}/${sections.length}</strong></span>
            <span>🏆 Latihan terjawab: <strong>${quizStats.answered}/${quizStats.total}</strong></span>
          </div>
          ${
            firstUnopened
              ? `<p style="margin:10px 0 0;font-size:0.84rem;color:var(--ink-muted);text-align:center;">Berikutnya disarankan: <strong>${esc(firstUnopened.title)}</strong></p>`
              : `<p style="margin:10px 0 0;font-size:0.84rem;color:#15803d;font-weight:700;text-align:center;">Semua bagian materi sudah pernah dibuka! Yuk uji di Latihan Soal.</p>`
          }
        </div>
      </section>
    `;
  }

  function renderToc() {
    const { sections } = state.lessonsData;
    const openedCount = sections.filter((s) => state.openedSections[s.id]).length;
    const quizStats = getQuizStats();
    const totalParts = sections.length + 1; // 7 lessons + 1 quiz bank
    const doneParts = openedCount + (quizStats.answered === quizStats.total ? 1 : 0);
    const pct = Math.round((doneParts / totalParts) * 100);

    return `
      <section class="card toc-header-card">
        <div class="toc-wood-title">
          <span>🌲</span>
          <span>Daftar Isi OPERAL</span>
        </div>
        <div class="progress-bar-wrap">
          <div class="progress-label-row">
            <span>Progres Belajar (${openedCount}/${sections.length} materi, ${quizStats.answered}/${quizStats.total} soal)</span>
            <span>${pct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
        <button id="btn-reset-progress" class="chip-btn" type="button" title="Reset status progres">
          <span>↺ Reset Progres</span>
        </button>
      </section>

      <section class="toc-grid">
        ${sections
          .map((sec) => {
            const isOpened = Boolean(state.openedSections[sec.id]);
            const thumb = (sec.illustrations && sec.illustrations[0]) || './assets/illustrations/sun.gif';
            return `
              <button class="toc-item-card ${isOpened ? 'opened' : ''}" data-action="open-section" data-id="${esc(sec.id)}" type="button">
                <div class="toc-thumb">
                  <img src="${esc(thumb)}" alt="${esc(sec.title)}" />
                </div>
                <div class="toc-meta">
                  <div class="toc-cat">${esc(sec.order)}. ${esc(sec.category)}</div>
                  <div class="toc-name">${esc(sec.title)}</div>
                  <div class="toc-sub">${esc(sec.subtitle)}</div>
                </div>
                <span class="toc-status ${isOpened ? 'done' : ''}">
                  ${isOpened ? '✓ Sudah Dibuka' : 'Belum Dibuka'}
                </span>
              </button>
            `;
          })
          .join('')}
      </section>

      <section class="card toc-quiz-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <span class="badge badge-yellow">Evaluasi Interaktif</span>
            <h2 style="margin:6px 0 2px;font-size:1.12rem;">Latihan Soal (1–9)</h2>
            <p style="margin:0;font-size:0.88rem;color:var(--ink-muted);">
              Satu soal per layar, cek jawaban instan, pembahasan langkah demi langkah, dan rekap skor.
            </p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button id="toc-open-quiz" class="btn btn-primary" type="button">Mulai Latihan 1–9</button>
            ${
              quizStats.answered > 0
                ? `<button id="toc-open-summary" class="btn btn-white" type="button">Rekap (${quizStats.correct}/${quizStats.total})</button>`
                : ''
            }
          </div>
        </div>
        <div class="quiz-quick-pills" aria-label="Pilih nomor soal">
          ${state.quizData.questions
            .map((q) => {
              const ans = state.quizAnswers[q.id];
              const cls = ans ? (ans.isCorrect ? 'correct' : 'wrong') : '';
              return `<button class="quiz-mini-pill ${cls}" data-action="open-quiz-num" data-num="${q.id}" type="button" title="Buka Latihan ${q.id}">${q.id}</button>`;
            })
            .join('')}
        </div>
      </section>
    `;
  }

  function renderTapToInspectWidget(modelIds) {
    const activeModel = getInspectModel(
      modelIds.includes(state.inspectModelId) ? state.inspectModelId : modelIds[0]
    );
    const activeToken =
      state.inspectSelectedTokenIndex !== null
        ? activeModel.tokens[state.inspectSelectedTokenIndex]
        : null;

    let detailHtml = '';
    if (state.inspectFilterRole === 'suku') {
      detailHtml = `
        <h3>Unsur: Suku</h3>
        <p><strong>Definisi:</strong> Variabel beserta koefisiennya atau bentuk konstantanya yang dipisahkan oleh operasi penjumlahan dan pengurangan.</p>
        <p><strong>Pada ${esc(activeModel.expression)}:</strong> ${esc(activeModel.summary.suku)}</p>
        <div class="terms-breakdown">
          ${activeModel.terms
            .map((t) => `<span class="term-chip"><strong>${esc(t.label)}</strong> — ${esc(t.detail)}</span>`)
            .join('')}
        </div>
      `;
    } else if (state.inspectFilterRole === 'koefisien') {
      detailHtml = `
        <h3>Unsur: Koefisien</h3>
        <p><strong>Definisi:</strong> Angka yang mengiringi variabel dan menunjukkan banyaknya variabel pada bentuk aljabar.</p>
        <p><strong>Nilai pada ${esc(activeModel.expression)}:</strong> ${esc(activeModel.summary.koefisien)}</p>
      `;
    } else if (state.inspectFilterRole === 'variabel') {
      detailHtml = `
        <h3>Unsur: Variabel</h3>
        <p><strong>Definisi:</strong> Lambang (huruf) yang mewakili bilangan yang belum diketahui nilainya.</p>
        <p><strong>Nilai pada ${esc(activeModel.expression)}:</strong> ${esc(activeModel.summary.variabel)}</p>
      `;
    } else if (state.inspectFilterRole === 'konstanta') {
      detailHtml = `
        <h3>Unsur: Konstanta</h3>
        <p><strong>Definisi:</strong> Bilangan yang berdiri sendiri dalam sebuah bentuk aljabar/persamaan tanpa ada variabel yang mengikutinya.</p>
        <p><strong>Nilai pada ${esc(activeModel.expression)}:</strong> ${esc(activeModel.summary.konstanta)}</p>
      `;
    } else if (activeToken) {
      detailHtml = `
        <h3>${esc(activeToken.title)}</h3>
        <p><strong>Definisi:</strong> ${esc(activeToken.definition)}</p>
        <p><strong>Penjelasan:</strong> ${esc(activeToken.detail)}</p>
        ${
          activeToken.term
            ? `<p><strong>Bagian dari suku:</strong> <code>${esc(activeToken.term)}</code></p>`
            : ''
        }
      `;
    } else {
      detailHtml = `
        <h3>Ketuk Unsur atau Token Aljabar!</h3>
        <p>Pilih tombol <strong>Suku / Koefisien / Variabel / Konstanta</strong> di atas atau ketuk langsung angka/huruf pada bentuk <strong>${esc(activeModel.expression)}</strong> untuk melihat arti &amp; nilainya.</p>
      `;
    }

    return `
      <section class="card inspect-card">
        <div class="inspect-head">
          <h2>🔍 Tap-to-Inspect Unsur Aljabar</h2>
          <span class="badge badge-blue">Interaktif</span>
        </div>

        <div class="expr-switcher" role="tablist" aria-label="Pilih contoh bentuk aljabar">
          ${state.lessonsData.tapToInspectExamples
            .map(
              (m) => `
              <button
                class="expr-switch-btn ${m.id === activeModel.id ? 'active' : ''}"
                data-action="switch-inspect-model"
                data-model-id="${esc(m.id)}"
                type="button"
              >${esc(m.expression)}</button>`
            )
            .join('')}
        </div>

        <div class="role-filter-row" aria-label="Filter unsur aljabar">
          ${['suku', 'koefisien', 'variabel', 'konstanta']
            .map((role) => {
              const labels = {
                suku: '1. Suku',
                koefisien: '2. Koefisien',
                variabel: '3. Variabel',
                konstanta: '4. Konstanta'
              };
              return `
                <button
                  class="role-pill ${state.inspectFilterRole === role ? 'active' : ''}"
                  data-action="filter-inspect-role"
                  data-role="${role}"
                  type="button"
                >${labels[role]}</button>
              `;
            })
            .join('')}
        </div>

        <div class="token-stage" aria-label="Token bentuk aljabar yang dapat diketuk">
          ${activeModel.tokens
            .map((tok, idx) => {
              const isSelected = state.inspectSelectedTokenIndex === idx;
              const isRoleHighlight =
                state.inspectFilterRole &&
                state.inspectFilterRole !== 'suku' &&
                tok.role === state.inspectFilterRole;
              const isTermHighlight =
                state.inspectFilterRole === 'suku' && Boolean(tok.term);
              return `
                <button
                  class="algebra-token ${isSelected ? 'selected' : ''} ${isRoleHighlight ? 'highlighted' : ''} ${isTermHighlight ? 'term-group-active' : ''}"
                  data-action="tap-token"
                  data-token-idx="${idx}"
                  data-role="${esc(tok.role)}"
                  type="button"
                >${esc(tok.text)}</button>
              `;
            })
            .join('')}
        </div>

        <div class="inspect-detail-box">
          ${detailHtml}
        </div>

        ${renderSlideNote(activeModel.slideNote)}
      </section>
    `;
  }

  function renderVisualEquation(items) {
    if (!items || !items.length) return '';
    return `
      <div class="visual-eq-strip">
        ${items
          .map((item) => {
            if (item.type === 'item') {
              return `
                <div class="visual-eq-node">
                  <img src="${esc(item.img)}" alt="${esc(item.caption)}" />
                  <span class="visual-eq-caption">${esc(item.caption)}</span>
                </div>
              `;
            }
            if (item.type === 'op') {
              return `
                <div class="visual-eq-node" style="min-width:34px;">
                  <img class="eq-op-img" src="${esc(item.img)}" alt="${esc(item.symbol)}" />
                </div>
              `;
            }
            return `
              <div class="visual-eq-node">
                <div class="visual-eq-value">${esc(item.text)}</div>
                <span class="visual-eq-caption">${esc(item.caption)}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderLesson() {
    const sections = state.lessonsData.sections;
    const sec = getSectionById(state.activeSectionId);
    const secIndex = sections.findIndex((s) => s.id === sec.id);
    const prevSec = secIndex > 0 ? sections[secIndex - 1] : null;
    const nextSec = secIndex < sections.length - 1 ? sections[secIndex + 1] : null;

    const hasInspect = Boolean(sec.inspectModelIds && sec.inspectModelIds.length);
    const hasExample = Boolean(sec.example);
    const twoCol = hasInspect || hasExample;

    // Step-by-step state
    const totalSteps = hasExample ? sec.example.steps.length : 0;
    const revealed = state.revealedSteps[sec.id] || 0;

    return `
      <section class="card lesson-banner">
        <div class="lesson-heading">
          <span class="badge badge-blue">${esc(sec.category)} • Bagian ${sec.order}/${sections.length}</span>
          <h1>${esc(sec.title)}</h1>
          <p>${esc(sec.subtitle)}</p>
        </div>
        <div class="lesson-illustrations-row">
          ${(sec.illustrations || [])
            .map((src) => `<img src="${esc(src)}" alt="Ilustrasi ${esc(sec.title)}" />`)
            .join('')}
        </div>
      </section>

      <div class="lesson-layout ${twoCol ? 'two-col' : ''}">
        <section class="card">
          <div class="concept-box">
            <h2>${esc(sec.conceptTitle)}</h2>
            <p>${esc(sec.conceptText)}</p>
            ${
              sec.ruleExamples
                ? `<div class="rule-chips">${sec.ruleExamples
                    .map((ex) => `<span class="rule-chip">${esc(ex)}</span>`)
                    .join('')}</div>`
                : ''
            }
          </div>

          ${
            sec.highlights
              ? `<ul style="margin:8px 0 0;padding-left:20px;line-height:1.6;">
                  ${sec.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}
                </ul>`
              : ''
          }

          ${sec.visualEquation ? renderVisualEquation(sec.visualEquation) : ''}

          ${
            sec.elements
              ? `
                <div class="elements-grid">
                  ${sec.elements
                    .map(
                      (el) => `
                      <button
                        class="element-def-card ${state.inspectFilterRole === el.key ? 'active' : ''}"
                        data-action="filter-inspect-role"
                        data-role="${esc(el.key)}"
                        type="button"
                      >
                        <div class="element-def-head">
                          <span class="element-num">${el.number}</span>
                          <span>${esc(el.name)}</span>
                        </div>
                        <p>${esc(el.definition)}</p>
                      </button>
                    `
                    )
                    .join('')}
                </div>
              `
              : ''
          }

          ${renderSlideNote(sec.slideNote)}
        </section>

        ${hasInspect ? renderTapToInspectWidget(sec.inspectModelIds) : ''}

        ${
          hasExample
            ? `
              <section class="card story-card">
                <span class="badge badge-wood">Contoh Soal Cerita</span>
                <h2 style="margin:8px 0 4px;font-size:1.12rem;">${esc(sec.example.title)}</h2>
                <p class="story-text">${esc(sec.example.story)}</p>

                ${sec.example.visualSummary ? renderVisualEquation(sec.example.visualSummary) : ''}

                <div class="steps-container">
                  ${
                    revealed === 0
                      ? `<div class="steps-empty">Langkah penyelesaian disembunyikan (${totalSteps} langkah). Tekan <strong>Langkah Berikutnya</strong> untuk membuka bertahap.</div>`
                      : sec.example.steps
                          .slice(0, revealed)
                          .map(
                            (st) => `
                            <div class="step-item">
                              <div class="step-label">${esc(st.label)}</div>
                              <div class="step-math">${esc(st.math)}</div>
                              <p class="step-note">${esc(st.note)}</p>
                            </div>
                          `
                          )
                          .join('')
                  }
                </div>

                <div class="step-controls">
                  <button
                    id="btn-next-step"
                    class="btn btn-green"
                    type="button"
                    ${revealed >= totalSteps ? 'disabled' : ''}
                  >
                    <span>${revealed === 0 ? '▶ Mulai Langkah Penyelesaian' : revealed >= totalSteps ? '✓ Semua Langkah Terbuka' : `▶ Langkah Berikutnya (${revealed}/${totalSteps})`}</span>
                  </button>
                  ${
                    revealed > 0
                      ? `<button id="btn-reset-steps" class="btn btn-white" type="button">↺ Sembunyikan</button>`
                      : `<button id="btn-all-steps" class="btn btn-white" type="button">👁 Tampilkan Semua</button>`
                  }
                </div>

                ${renderSlideNote(sec.example.slideNote)}
              </section>
            `
            : ''
        }
      </div>

      <nav class="lesson-footer-nav" aria-label="Navigasi antar materi">
        ${
          prevSec
            ? `<button class="btn btn-white" data-action="open-section" data-id="${esc(prevSec.id)}" type="button">← ${esc(prevSec.title)}</button>`
            : `<button class="btn btn-white" id="footer-toc-btn" type="button">📚 Daftar Isi</button>`
        }
        ${
          nextSec
            ? `<button class="btn btn-primary" data-action="open-section" data-id="${esc(nextSec.id)}" type="button">Lanjut: ${esc(nextSec.title)} →</button>`
            : `<button class="btn btn-green" id="footer-quiz-btn" type="button">Mulai Latihan Soal (1–9) →</button>`
        }
      </nav>
    `;
  }

  function renderQuiz() {
    const qId = state.quizQueue[state.quizQueuePos];
    const q = state.quizData.questions.find((item) => item.id === qId);
    const answerState = state.quizAnswers[q.id];
    const showExpl = Boolean(state.quizShowExplanation[q.id]);
    const stats = getQuizStats();
    const isLastInQueue = state.quizQueuePos >= state.quizQueue.length - 1;

    return `
      <section class="card quiz-map-bar">
        <div>
          <span class="badge ${state.quizRetryMode ? 'badge-wood' : 'badge-yellow'}">
            ${state.quizRetryMode ? 'Mode Ulangi Soal Salah' : `Latihan ${q.number} dari ${state.quizData.questions.length}`}
          </span>
          <span style="margin-left:8px;font-weight:800;font-size:0.86rem;color:var(--ink-muted);">${esc(q.topic)}</span>
        </div>
        <div class="quiz-dots" aria-label="Peta nomor soal">
          ${state.quizQueue
            .map((id, idx) => {
              const ans = state.quizAnswers[id];
              const cls = [
                'quiz-dot',
                idx === state.quizQueuePos ? 'current' : '',
                ans ? (ans.isCorrect ? 'correct' : 'wrong') : ''
              ]
                .filter(Boolean)
                .join(' ');
              return `<button class="${cls}" data-action="jump-quiz-pos" data-pos="${idx}" type="button">${id}</button>`;
            })
            .join('')}
        </div>
      </section>

      <div class="quiz-grid">
        <section class="card">
          <img class="quiz-question-img" src="${esc(q.illustration)}" alt="Ilustrasi Latihan ${q.number}" />
          <h2 style="margin:0 0 8px;font-size:1.15rem;">Latihan ${q.number}</h2>
          <p class="story-text" style="margin-top:0;">${esc(q.questionText)}</p>
          ${q.expression ? `<div class="quiz-expression-box">${esc(q.expression)}</div>` : ''}
          ${renderSlideNote(q.slideNote)}
        </section>

        <section class="card">
          <h3 style="margin:0 0 10px;font-size:1rem;">Pilih Jawaban yang Tepat:</h3>
          <div class="options-list">
            ${q.options
              .map((opt) => {
                let extraCls = '';
                if (answerState) {
                  if (answerState.selected === opt.id && answerState.isCorrect) {
                    extraCls = 'selected-correct';
                  } else if (answerState.selected === opt.id && !answerState.isCorrect) {
                    extraCls = 'selected-wrong';
                  } else if (opt.id === q.correctOption) {
                    extraCls = 'reveal-correct';
                  }
                }
                return `
                  <button
                    class="option-btn ${extraCls}"
                    data-action="pick-option"
                    data-opt="${esc(opt.id)}"
                    type="button"
                  >
                    <span class="option-letter">${esc(opt.id)}</span>
                    <span>${esc(opt.text)}</span>
                  </button>
                `;
              })
              .join('')}
          </div>

          ${
            answerState
              ? `
                <div class="feedback-banner ${answerState.isCorrect ? 'correct' : 'wrong'}">
                  <span>
                    ${
                      answerState.isCorrect
                        ? `🎉 Tepat! Jawaban benar adalah ${q.correctOption}.`
                        : `💡 Belum tepat (kamu pilih ${answerState.selected}). Jawaban benar adalah ${q.correctOption}.`
                    }
                  </span>
                  <button id="btn-toggle-explanation" class="chip-btn" type="button">
                    ${showExpl ? 'Sembunyikan Pembahasan' : '📖 Lihat Pembahasan'}
                  </button>
                </div>
              `
              : `
                <div style="margin-top:12px;">
                  <button id="btn-toggle-explanation" class="chip-btn" type="button">
                    ${showExpl ? 'Sembunyikan Pembahasan' : '📖 Lihat Pembahasan'}
                  </button>
                </div>
              `
          }

          ${
            showExpl
              ? `
                <div class="explanation-panel">
                  <h3>Pembahasan Latihan ${q.number}</h3>
                  <ol>
                    ${q.explanationSteps.map((st) => `<li>${esc(st)}</li>`).join('')}
                  </ol>
                </div>
              `
              : ''
          }
        </section>
      </div>

      <nav class="lesson-footer-nav" aria-label="Navigasi soal">
        <button id="btn-quiz-prev" class="btn btn-white" type="button" ${state.quizQueuePos === 0 ? 'disabled' : ''}>
          ← Soal Sebelumnya
        </button>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${
            stats.answered === stats.total && !isLastInQueue
              ? `<button id="btn-quiz-summary" class="btn btn-wood" type="button">📊 Rekap Skor</button>`
              : ''
          }
          ${
            isLastInQueue
              ? `<button id="btn-quiz-summary" class="btn btn-primary" type="button">🏆 Lihat Rekap Skor →</button>`
              : `<button id="btn-quiz-next" class="btn btn-primary" type="button">Soal Berikutnya →</button>`
          }
        </div>
      </nav>
    `;
  }

  function renderQuizSummary() {
    const stats = getQuizStats();
    const pct = Math.round((stats.correct / stats.total) * 100);
    const wrongCount = stats.wrongIds.length;
    const unansweredCount = stats.total - stats.answered;

    return `
      <section class="card summary-card">
        <span class="badge badge-yellow">Rekap Hasil Latihan Soal (1–9)</span>
        <div class="summary-score-ring">
          <div class="summary-score-big">${pct}%</div>
          <div class="summary-score-sub">${stats.correct} / ${stats.total} Benar</div>
        </div>
        <h2 style="margin:0 0 6px;">
          ${
            pct >= 80
              ? 'Hebat! Pemahaman Aljabarmu Sangat Baik!'
              : pct >= 60
                ? 'Bagus! Tinggal Sedikit Lagi Sempurna!'
                : 'Terus Semangat! Yuk Ulangi Soal yang Belum Tepat.'
          }
        </h2>
        <p style="margin:0;color:var(--ink-muted);font-weight:600;">
          Benar: <strong>${stats.correct}</strong> • Salah: <strong>${wrongCount}</strong> • Belum dijawab: <strong>${unansweredCount}</strong>
        </p>

        <div class="summary-review-grid">
          ${state.quizData.questions
            .map((q) => {
              const ans = state.quizAnswers[q.id];
              const cls = ans ? (ans.isCorrect ? 'ok' : 'no') : '';
              const label = ans
                ? ans.isCorrect
                  ? `✓ Benar (${ans.selected})`
                  : `✗ Salah (${ans.selected} → ${q.correctOption})`
                : '• Belum dijawab';
              return `
                <button class="summary-review-item ${cls}" data-action="open-quiz-num" data-num="${q.id}" type="button">
                  <div>Latihan ${q.number}</div>
                  <div style="font-size:0.78rem;margin-top:2px;">${label}</div>
                </button>
              `;
            })
            .join('')}
        </div>

        <div class="summary-actions">
          ${
            wrongCount > 0
              ? `<button id="btn-retry-wrong" class="btn btn-primary" type="button">🔁 Ulangi Soal yang Salah (${wrongCount})</button>`
              : ''
          }
          <button id="btn-retry-all" class="btn btn-green" type="button">↺ Ulangi Semua Soal (1–9)</button>
          <button id="btn-summary-toc" class="btn btn-white" type="button">📚 Kembali ke Daftar Isi</button>
        </div>
      </section>
    `;
  }

  // ==================== MAIN RENDER & EVENT BINDING ====================
  function render() {
    updateTopbar();
    const root = document.getElementById('view-root');
    if (state.view === 'home') {
      root.innerHTML = renderHome();
    } else if (state.view === 'toc') {
      root.innerHTML = renderToc();
    } else if (state.view === 'lesson') {
      root.innerHTML = renderLesson();
    } else if (state.view === 'quiz') {
      root.innerHTML = renderQuiz();
    } else if (state.view === 'quiz-summary') {
      root.innerHTML = renderQuizSummary();
    }
    bindViewEvents();
  }

  function bindViewEvents() {
    const root = document.getElementById('view-root');

    // Home actions
    root.querySelector('#btn-sound-home')?.addEventListener('click', () => {
      setSoundEnabled(!state.soundEnabled);
      if (state.soundEnabled) playSfx('click');
      render();
    });

    root.querySelector('#home-start-learn')?.addEventListener('click', () => {
      playSfx('click');
      const firstUnopened = state.lessonsData.sections.find((s) => !state.openedSections[s.id]);
      navigate('lesson', {
        sectionId: (firstUnopened || state.lessonsData.sections[0]).id
      });
    });

    root.querySelector('#home-start-quiz')?.addEventListener('click', () => {
      playSfx('click');
      navigate('quiz', { questionNumber: 1 });
    });

    root.querySelector('#home-open-toc')?.addEventListener('click', () => {
      playSfx('click');
      navigate('toc');
    });

    // TOC actions
    root.querySelector('#btn-reset-progress')?.addEventListener('click', () => {
      playSfx('click');
      state.openedSections = {};
      state.quizAnswers = {};
      state.quizShowExplanation = {};
      state.revealedSteps = {};
      saveProgress();
      render();
    });

    root.querySelector('#toc-open-quiz')?.addEventListener('click', () => {
      playSfx('click');
      navigate('quiz', { questionNumber: 1 });
    });

    root.querySelector('#toc-open-summary')?.addEventListener('click', () => {
      playSfx('click');
      navigate('quiz-summary');
    });

    root.querySelectorAll('[data-action="open-section"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playSfx('click');
        navigate('lesson', { sectionId: btn.dataset.id });
      });
    });

    root.querySelectorAll('[data-action="open-quiz-num"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playSfx('click');
        navigate('quiz', { questionNumber: Number(btn.dataset.num) });
      });
    });

    // Tap-to-Inspect actions
    root.querySelectorAll('[data-action="switch-inspect-model"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playSfx('click');
        state.inspectModelId = btn.dataset.modelId;
        state.inspectSelectedTokenIndex = null;
        render();
      });
    });

    root.querySelectorAll('[data-action="filter-inspect-role"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playSfx('click');
        const role = btn.dataset.role;
        state.inspectFilterRole = state.inspectFilterRole === role ? null : role;
        state.inspectSelectedTokenIndex = null;
        render();
      });
    });

    root.querySelectorAll('[data-action="tap-token"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playSfx('step');
        state.inspectFilterRole = null;
        state.inspectSelectedTokenIndex = Number(btn.dataset.tokenIdx);
        render();
      });
    });

    // Step-by-Step Reveal actions
    root.querySelector('#btn-next-step')?.addEventListener('click', () => {
      playSfx('step');
      const cur = state.revealedSteps[state.activeSectionId] || 0;
      const max = getSectionById(state.activeSectionId).example.steps.length;
      state.revealedSteps[state.activeSectionId] = Math.min(max, cur + 1);
      render();
    });

    root.querySelector('#btn-reset-steps')?.addEventListener('click', () => {
      playSfx('click');
      state.revealedSteps[state.activeSectionId] = 0;
      render();
    });

    root.querySelector('#btn-all-steps')?.addEventListener('click', () => {
      playSfx('step');
      const max = getSectionById(state.activeSectionId).example.steps.length;
      state.revealedSteps[state.activeSectionId] = max;
      render();
    });

    root.querySelector('#footer-toc-btn')?.addEventListener('click', () => {
      playSfx('click');
      navigate('toc');
    });

    root.querySelector('#footer-quiz-btn')?.addEventListener('click', () => {
      playSfx('click');
      navigate('quiz', { questionNumber: 1 });
    });

    // Quiz actions
    root.querySelectorAll('[data-action="jump-quiz-pos"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playSfx('click');
        state.quizQueuePos = Number(btn.dataset.pos);
        render();
      });
    });

    root.querySelectorAll('[data-action="pick-option"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qId = state.quizQueue[state.quizQueuePos];
        const q = state.quizData.questions.find((item) => item.id === qId);
        const selected = btn.dataset.opt;
        const isCorrect = selected === q.correctOption;
        state.quizAnswers[qId] = { selected, isCorrect };
        saveProgress();
        playSfx(isCorrect ? 'correct' : 'wrong');
        render();
      });
    });

    root.querySelector('#btn-toggle-explanation')?.addEventListener('click', () => {
      playSfx('click');
      const qId = state.quizQueue[state.quizQueuePos];
      state.quizShowExplanation[qId] = !state.quizShowExplanation[qId];
      render();
    });

    root.querySelector('#btn-quiz-prev')?.addEventListener('click', () => {
      if (state.quizQueuePos > 0) {
        playSfx('click');
        state.quizQueuePos -= 1;
        render();
      }
    });

    root.querySelector('#btn-quiz-next')?.addEventListener('click', () => {
      if (state.quizQueuePos < state.quizQueue.length - 1) {
        playSfx('click');
        state.quizQueuePos += 1;
        render();
      }
    });

    root.querySelector('#btn-quiz-summary')?.addEventListener('click', () => {
      playSfx('click');
      navigate('quiz-summary');
    });

    // Summary actions
    root.querySelector('#btn-retry-wrong')?.addEventListener('click', () => {
      playSfx('click');
      const { wrongIds } = getQuizStats();
      if (wrongIds.length === 0) return;
      for (const id of wrongIds) {
        delete state.quizAnswers[id];
        delete state.quizShowExplanation[id];
      }
      saveProgress();
      navigate('quiz', { queue: wrongIds, retryMode: true });
    });

    root.querySelector('#btn-retry-all')?.addEventListener('click', () => {
      playSfx('click');
      state.quizAnswers = {};
      state.quizShowExplanation = {};
      saveProgress();
      navigate('quiz', {
        queue: state.quizData.questions.map((q) => q.id),
        retryMode: false
      });
    });

    root.querySelector('#btn-summary-toc')?.addEventListener('click', () => {
      playSfx('click');
      navigate('toc');
    });
  }

  // ==================== BOOTSTRAP ====================
  async function loadJsonWithFallback(url, fallbackValue) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch {
      if (fallbackValue) return fallbackValue;
      throw new Error(`Gagal memuat ${url}`);
    }
  }

  async function init() {
    loadSavedProgress();
    initBgmListeners();

    document.getElementById('btn-home').addEventListener('click', () => {
      playSfx('click');
      navigate('home');
    });

    document.getElementById('btn-toc').addEventListener('click', () => {
      playSfx('click');
      navigate('toc');
    });

    document.getElementById('btn-sound-top').addEventListener('click', () => {
      setSoundEnabled(!state.soundEnabled);
      if (state.soundEnabled) playSfx('click');
      render();
    });

    try {
      const [lessons, quiz] = await Promise.all([
        loadJsonWithFallback('./data/lessons.json', window.__OPERAL_FALLBACK_LESSONS__),
        loadJsonWithFallback('./data/quiz-1-to-9.json', window.__OPERAL_FALLBACK_QUIZ__)
      ]);
      state.lessonsData = lessons;
      state.quizData = quiz;
      render();
    } catch (err) {
      document.getElementById('view-root').innerHTML = `
        <div class="card">
          <h2>Gagal Memuat Data</h2>
          <p>${esc(err.message)}</p>
        </div>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
