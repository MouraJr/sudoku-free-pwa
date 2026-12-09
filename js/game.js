'use strict';

(() => {
  const DIFFICULTIES = {
    'very-easy': { label: 'Very Easy', clues: 50 },
    easy: { label: 'Easy', clues: 40 },
    medium: { label: 'Medium', clues: 32 },
    hard: { label: 'Hard', clues: 27 },
    expert: { label: 'Expert', clues: 24 },
  };
  const ORDER = ['very-easy', 'easy', 'medium', 'hard', 'expert'];

  const STATE_KEY = 'sudoku-free-pwa.state.v1';
  const BEST_KEY = 'sudoku-free-pwa.best.v1';

  const PEERS = (() => {
    const peers = Array.from({ length: 81 }, () => new Set());
    for (let i = 0; i < 81; i += 1) {
      const r = (i / 9) | 0;
      const c = i % 9;
      const br = r - (r % 3);
      const bc = c - (c % 3);
      for (let k = 0; k < 9; k += 1) {
        peers[i].add(r * 9 + k);
        peers[i].add(k * 9 + c);
        peers[i].add((br + ((k / 3) | 0)) * 9 + bc + (k % 3));
      }
      peers[i].delete(i);
    }
    return peers.map((s) => [...s]);
  })();

  const els = {
    board: document.getElementById('board'),
    timer: document.getElementById('timer'),
    mistakes: document.getElementById('mistakes'),
    difficultyBar: document.getElementById('difficulty'),
    btnNew: document.getElementById('btn-new'),
    btnPause: document.getElementById('btn-pause'),
    btnInstall: document.getElementById('btn-install'),
    btnUndo: document.getElementById('btn-undo'),
    btnErase: document.getElementById('btn-erase'),
    btnNotes: document.getElementById('btn-notes'),
    btnHint: document.getElementById('btn-hint'),
    overlayPause: document.getElementById('overlay-pause'),
    overlayWin: document.getElementById('overlay-win'),
    modalConfirm: document.getElementById('modal-confirm'),
    confirmText: document.getElementById('confirm-text'),
    btnConfirmYes: document.getElementById('btn-confirm-yes'),
    btnConfirmNo: document.getElementById('btn-confirm-no'),
    btnResume: document.getElementById('btn-resume'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    winTitle: document.getElementById('win-title'),
    winTime: document.getElementById('win-time'),
    winMistakes: document.getElementById('win-mistakes'),
    winHints: document.getElementById('win-hints'),
    winBest: document.getElementById('win-best'),
  };

  const cells = [];
  let state = null;
  let selected = -1;
  let notesMode = false;
  let timerId = null;
  let pendingDifficulty = null;

  function formatTime(totalSeconds) {
    const h = (totalSeconds / 3600) | 0;
    const m = ((totalSeconds % 3600) / 60) | 0;
    const s = totalSeconds % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function loadBest() {
    try {
      const raw = localStorage.getItem(BEST_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (err) {
      return {};
    }
  }

  function saveBest(best) {
    try {
      localStorage.setItem(BEST_KEY, JSON.stringify(best));
    } catch (err) {
      /* storage unavailable */
    }
  }

  function save() {
    if (!state) return;
    try {
      localStorage.setItem(
        STATE_KEY,
        JSON.stringify({
          difficulty: state.difficulty,
          puzzle: state.puzzle,
          solution: state.solution,
          values: state.values,
          notes: state.notes,
          given: state.given,
          undo: [],
          seconds: state.seconds,
          mistakes: state.mistakes,
          hints: state.hints,
          finished: state.finished,
          savedAt: Date.now(),
        })
      );
    } catch (err) {
      /* storage unavailable */
    }
  }

  function loadSaved() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !DIFFICULTIES[data.difficulty]) return null;
      if (!Array.isArray(data.values) || data.values.length !== 81) return null;
      if (!Array.isArray(data.solution) || data.solution.length !== 81) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function newGame(difficultyId) {
    const target = DIFFICULTIES[difficultyId].clues;
    const rng = SudokuLib.createRng((Math.random() * 0xffffffff) >>> 0);
    const { puzzle, solution } = SudokuLib.generatePuzzle(target, rng);
    state = {
      difficulty: difficultyId,
      puzzle: puzzle.slice(),
      solution: solution.slice(),
      values: puzzle.slice(),
      notes: Array.from({ length: 81 }, () => []),
      given: puzzle.map((v) => v !== 0),
      undo: [],
      seconds: 0,
      mistakes: 0,
      hints: 0,
      finished: false,
      paused: false,
    };
    selected = -1;
    notesMode = false;
    els.btnNotes.classList.remove('active');
    hide(els.overlayWin);
    hide(els.overlayPause);
    renderDifficulty();
    updateAll();
    resumeTimer();
    save();
  }

  function resumeTimer() {
    if (!state || state.finished) return;
    state.paused = false;
    clearInterval(timerId);
    timerId = setInterval(() => {
      state.seconds += 1;
      els.timer.textContent = formatTime(state.seconds);
      if (state.seconds % 15 === 0) save();
    }, 1000);
  }

  function pauseGame(showOverlay) {
    if (!state || state.finished) return;
    state.paused = true;
    clearInterval(timerId);
    if (showOverlay) show(els.overlayPause);
    save();
  }

  function show(el) {
    el.hidden = false;
  }

  function hide(el) {
    el.hidden = true;
  }

  function buildBoard() {
    for (let i = 0; i < 81; i += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cell';
      const r = (i / 9) | 0;
      const c = i % 9;
      if (c % 3 === 2 && c !== 8) btn.classList.add('box-right');
      if (r % 3 === 2 && r !== 8) btn.classList.add('box-bottom');
      btn.addEventListener('click', () => selectCell(i));
      els.board.appendChild(btn);
      cells.push(btn);
    }
  }

  function buildDifficultyBar() {
    for (const id of ORDER) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'diff-btn';
      btn.dataset.diff = id;
      btn.textContent = DIFFICULTIES[id].label;
      btn.addEventListener('click', () => requestDifficulty(id));
      els.difficultyBar.appendChild(btn);
    }
  }

  function renderDifficulty() {
    for (const btn of els.difficultyBar.children) {
      btn.classList.toggle('active', btn.dataset.diff === state.difficulty);
    }
  }

  function selectCell(i) {
    if (!state || state.finished || state.paused) return;
    selected = i;
    updateBoard();
  }

  function pushUndo(idx) {
    state.undo.push({
      idx,
      value: state.values[idx],
      notes: state.notes[idx].slice(),
    });
    if (state.undo.length > 300) state.undo.shift();
  }

  function clearPeerNotes(idx, n) {
    for (const p of PEERS[idx]) {
      const list = state.notes[p];
      const pos = list.indexOf(n);
      if (pos >= 0) list.splice(pos, 1);
    }
  }

  function applyNumber(n) {
    if (!state || state.finished || state.paused) return;
    if (selected < 0 || state.given[selected]) return;
    if (notesMode) {
      if (state.values[selected]) return;
      pushUndo(selected);
      const list = state.notes[selected];
      const pos = list.indexOf(n);
      if (pos >= 0) list.splice(pos, 1);
      else {
        list.push(n);
        list.sort((a, b) => a - b);
      }
    } else {
      pushUndo(selected);
      if (state.values[selected] === n) {
        state.values[selected] = 0;
      } else {
        state.values[selected] = n;
        if (n !== state.solution[selected]) {
          state.mistakes += 1;
        } else {
          state.notes[selected] = [];
          clearPeerNotes(selected, n);
        }
      }
    }
    updateAll();
    save();
    checkWin();
  }

  function eraseCell() {
    if (!state || state.finished || state.paused) return;
    if (selected < 0 || state.given[selected]) return;
    if (!state.values[selected] && !state.notes[selected].length) return;
    pushUndo(selected);
    state.values[selected] = 0;
    state.notes[selected] = [];
    updateAll();
    save();
  }

  function undoMove() {
    if (!state || state.finished || state.paused) return;
    const last = state.undo.pop();
    if (!last) return;
    state.values[last.idx] = last.value;
    state.notes[last.idx] = last.notes;
    updateAll();
    save();
  }

  function useHint() {
    if (!state || state.finished || state.paused) return;
    let idx = selected;
    if (idx < 0 || state.given[idx] || state.values[idx] === state.solution[idx]) {
      const empties = [];
      for (let i = 0; i < 81; i += 1) {
        if (state.values[i] !== state.solution[i]) empties.push(i);
      }
      if (!empties.length) return;
      idx = empties[(Math.random() * empties.length) | 0];
    }
    pushUndo(idx);
    state.values[idx] = state.solution[idx];
    state.notes[idx] = [];
    clearPeerNotes(idx, state.solution[idx]);
    state.hints += 1;
    selected = idx;
    updateAll();
    save();
    checkWin();
  }

  function toggleNotes() {
    notesMode = !notesMode;
    els.btnNotes.classList.toggle('active', notesMode);
  }

  function hasProgress() {
    if (!state || state.finished) return false;
    for (let i = 0; i < 81; i += 1) {
      if (!state.given[i] && state.values[i]) return true;
    }
    return false;
  }

  function requestDifficulty(id) {
    if (state && id === state.difficulty) {
      requestNewGame();
      return;
    }
    if (hasProgress()) {
      pendingDifficulty = id;
      els.confirmText.textContent = `Start a new ${DIFFICULTIES[id].label} game? Your current progress will be lost.`;
      show(els.modalConfirm);
    } else {
      newGame(id);
    }
  }

  function requestNewGame() {
    if (hasProgress()) {
      pendingDifficulty = state.difficulty;
      els.confirmText.textContent = `Start a new ${DIFFICULTIES[state.difficulty].label} game? Your current progress will be lost.`;
      show(els.modalConfirm);
    } else {
      newGame(state.difficulty);
    }
  }

  function checkWin() {
    for (let i = 0; i < 81; i += 1) {
      if (state.values[i] !== state.solution[i]) return;
    }
    state.finished = true;
    clearInterval(timerId);
    const best = loadBest();
    const previous = best[state.difficulty];
    const isRecord = previous == null || state.seconds < previous;
    if (isRecord) {
      best[state.difficulty] = state.seconds;
      saveBest(best);
    }
    els.winTitle.textContent = isRecord ? 'New record!' : 'Puzzle solved!';
    els.winTime.textContent = formatTime(state.seconds);
    els.winMistakes.textContent = String(state.mistakes);
    els.winHints.textContent = String(state.hints);
    els.winBest.textContent = formatTime(best[state.difficulty]);
    save();
    show(els.overlayWin);
  }

  function renderCell(btn, i) {
    const v = state.values[i];
    if (v) {
      btn.textContent = String(v);
      return;
    }
    const notes = state.notes[i];
    if (!notes.length) {
      btn.textContent = '';
      return;
    }
    const slots = new Array(9).fill('');
    for (const n of notes) slots[n - 1] = String(n);
    btn.innerHTML = `<span class="notes">${slots
      .map((s) => `<span>${s}</span>`)
      .join('')}</span>`;
  }

  function updateBoard() {
    const selValue = selected >= 0 ? state.values[selected] : 0;
    const peerSet = selected >= 0 ? PEERS[selected] : null;
    for (let i = 0; i < 81; i += 1) {
      const btn = cells[i];
      renderCell(btn, i);
      btn.classList.toggle('given', state.given[i]);
      btn.classList.toggle('selected', i === selected);
      btn.classList.toggle('peer', peerSet !== null && peerSet.includes(i));
      btn.classList.toggle('same', selValue > 0 && state.values[i] === selValue && i !== selected);
      btn.classList.toggle('error', state.values[i] > 0 && state.values[i] !== state.solution[i]);
    }
  }

  function updatePad() {
    const counts = new Array(10).fill(0);
    for (const v of state.values) counts[v] += 1;
    for (const btn of document.querySelectorAll('.num-btn')) {
      const n = Number(btn.dataset.num);
      btn.classList.toggle('done', counts[n] >= 9);
    }
  }

  function updateStats() {
    els.timer.textContent = formatTime(state.seconds);
    els.mistakes.textContent = `Mistakes: ${state.mistakes}`;
  }

  function updateAll() {
    updateBoard();
    updatePad();
    updateStats();
  }

  function bindEvents() {
    for (let n = 1; n <= 9; n += 1) {
      const btn = document.querySelector(`.num-btn[data-num="${n}"]`);
      btn.addEventListener('click', () => applyNumber(n));
    }
    els.btnUndo.addEventListener('click', undoMove);
    els.btnErase.addEventListener('click', eraseCell);
    els.btnNotes.addEventListener('click', toggleNotes);
    els.btnHint.addEventListener('click', useHint);
    els.btnNew.addEventListener('click', requestNewGame);
    els.btnPause.addEventListener('click', () => pauseGame(true));
    els.btnResume.addEventListener('click', () => {
      hide(els.overlayPause);
      resumeTimer();
    });
    els.btnPlayAgain.addEventListener('click', () => {
      hide(els.overlayWin);
      newGame(state.difficulty);
    });
    els.btnConfirmYes.addEventListener('click', () => {
      hide(els.modalConfirm);
      if (pendingDifficulty) newGame(pendingDifficulty);
      pendingDifficulty = null;
    });
    els.btnConfirmNo.addEventListener('click', () => {
      hide(els.modalConfirm);
      pendingDifficulty = null;
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && state && !state.finished && !state.paused) {
        pauseGame(true);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (!state || els.modalConfirm && !els.modalConfirm.hidden) return;
      if (e.key >= '1' && e.key <= '9') {
        applyNumber(Number(e.key));
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        eraseCell();
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        toggleNotes();
        return;
      }
      if (e.key === 'u' || e.key === 'U') {
        undoMove();
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        useHint();
        return;
      }
      const moves = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };
      if (e.key in moves) {
        e.preventDefault();
        if (selected < 0) {
          selectCell(40);
          return;
        }
        if ((e.key === 'ArrowLeft' && selected % 9 === 0) || (e.key === 'ArrowRight' && selected % 9 === 8)) return;
        const target = selected + moves[e.key];
        if (target >= 0 && target < 81) selectCell(target);
      }
    });
  }

  function init() {
    buildBoard();
    buildDifficultyBar();
    bindEvents();
    const saved = loadSaved();
    if (saved && !saved.finished) {
      state = {
        ...saved,
        undo: [],
        paused: true,
      };
      selected = -1;
      renderDifficulty();
      updateAll();
      show(els.overlayPause);
    } else {
      newGame('easy');
    }
  }

  init();
})();
