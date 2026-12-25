// Game Modal Management
const gameModals = {
    tictactoe: { title: '❌⭕ Tic-Tac-Toe', subtitle: 'Get three in a row!' },
    rps: { title: '✊✋✌️ Rock Paper Scissors', subtitle: 'Beat the computer!' },
    memory: { title: '🧠 Memory Match', subtitle: 'Find all pairs!' },
    guess: { title: '🎯 Guess the Number', subtitle: 'Guess between 1-100' },
    snake: { title: '🐍 Snake Game', subtitle: 'Eat and grow!' },
    simon: { title: '🎵 Simon Says', subtitle: 'Remember the sequence!' },
    whack: { title: '🔨 Whack-a-Mole', subtitle: 'Click the moles!' },
    '2048': { title: '🔢 2048', subtitle: 'Reach 2048!' },
    scramble: { title: '🔤 Word Scramble', subtitle: 'Unscramble the letters!' },
    stickfight: { title: '🥋 Stick Man Fighter', subtitle: 'Solo vs CPU or battle a friend!' },
    mathchallenge: { title: '➕ Math Challenge', subtitle: 'Answer as many as you can!' },
    hangman: { title: '🪢 Hangman', subtitle: 'Guess the word!' },
    kpopemoji: { title: '🎤 K-POP Emoji Quiz', subtitle: 'Guess the group from the emojis!' },
    kpopidol: { title: '🌟 K-POP Idol Quiz', subtitle: 'Guess the idol from the emojis!' },
    chengyu: { title: '🀄 成语游戏', subtitle: '猜猜成语的意思！' }
};

function playGameSfx(name, arg) {
    if (window.GameSfx) window.GameSfx.play(name, arg);
}

function learningRewardHtml(score, total) {
    if (!window.GameLearning) return '';
    const requested = window.GameLearning.pointsForScore(score, Math.max(total, 1));
    const result = window.GameLearning.awardGamePoints(Math.min(requested, 10));
    return `<p class="reward-note">${window.GameLearning.rewardSummary(result)}</p>`;
}

function reviewMissedButton(game, starter) {
    return window.GameLearning ? window.GameLearning.reviewButton(game, starter) : '';
}

function shuffleCopy(list, random = Math.random) {
    const arr = Array.isArray(list) ? list.slice() : [...list];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}

function openGame(gameId) {
    const modal = document.getElementById(`modal-${gameId}`);
    if (!modal) {
        createGameModal(gameId);
    }
    document.getElementById(`modal-${gameId}`).classList.add('active');
    initGame(gameId);
}

function closeGame(gameId) {
    document.getElementById(`modal-${gameId}`).classList.remove('active');
    cleanupGame(gameId);
}

function createGameModal(gameId) {
    const container = document.getElementById('game-modals');
    const gameInfo = gameModals[gameId];
    
    const modal = document.createElement('div');
    modal.id = `modal-${gameId}`;
    modal.className = 'game-modal';
    modal.innerHTML = `
        <div class="modal-content">
            <button class="close-btn" onclick="closeGame('${gameId}')">×</button>
            <button class="sound-toggle modal-sound" type="button" data-sound-toggle>Sound</button>
            <h2 class="game-title">${gameInfo.title}</h2>
            <p class="game-subtitle">${gameInfo.subtitle}</p>
            <div id="game-${gameId}"></div>
        </div>
    `;
    container.appendChild(modal);
    if (window.GameSfx) window.GameSfx.mountToggles();
    
    // Close on outside click
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeGame(gameId);
    });
}

// Game Initialization
function initGame(gameId) {
    switch(gameId) {
        case 'tictactoe': initTicTacToe(); break;
        case 'rps': initRPS(); break;
        case 'memory': initMemory(); break;
        case 'guess': initGuess(); break;
        case 'snake': initSnake(); break;
        case 'simon': initSimon(); break;
        case 'whack': initWhack(); break;
        case '2048': init2048(); break;
        case 'scramble': initScramble(); break;
        case 'stickfight': initStickFight(); break;
        case 'mathchallenge': initMathChallenge(); break;
        case 'hangman': initHangman(); break;
        case 'kpopemoji': initKpopEmoji(); break;
        case 'kpopidol': initKpopIdol(); break;
        case 'chengyu': initChengyu(); break;
    }
}

function cleanupGame(gameId) {
    if (gameId === 'snake') {
        if (window.snakeInterval) clearInterval(window.snakeInterval);
        document.removeEventListener('keydown', snakeKey);
        if (snakeCanvas && snakeCanvas._swipeCleanup) snakeCanvas._swipeCleanup();
        snakeRunning = false;
    }
    if (gameId === 'whack' && window.whackInterval) {
        clearInterval(window.whackInterval);
    }
    if (gameId === 'mathchallenge' && window.mathTimer) {
        clearInterval(window.mathTimer);
    }
    if (gameId === '2048') {
        document.removeEventListener('keydown', move2048);
        const board = document.getElementById('grid2048');
        if (board && board._swipeCleanup) board._swipeCleanup();
    }
    if (gameId === 'simon') {
        simonPlaying = false;
        simonLocked = true;
    }
    if (gameId === 'hangman') {
        document.removeEventListener('keydown', hangmanKeyHandler);
    }
    if (gameId === 'stickfight') {
        stopStickFight();
    }
}

// ============= TIC-TAC-TOE =============
let tttBoard, tttPlayer, tttActive, tttVsCpu = true, tttCpuThinking = false;
let tttCpuLevel = localStorage.getItem('ttt-cpu-level') || 'normal';

function initTicTacToe() {
    tttBoard = Array(9).fill(null);
    tttPlayer = 'X';
    tttActive = true;
    tttCpuThinking = false;
    tttVsCpu = localStorage.getItem('ttt-vs-cpu') !== '0';
    
    const container = document.getElementById('game-tictactoe');
    container.innerHTML = `
        <div style="text-align:center; margin-bottom:12px;">
            <label style="margin-right:14px; cursor:pointer;"><input type="radio" name="ttt-mode" value="cpu" ${tttVsCpu ? 'checked' : ''} onchange="setTttMode(true)"> vs Computer</label>
            <label style="cursor:pointer;"><input type="radio" name="ttt-mode" value="hotseat" ${!tttVsCpu ? 'checked' : ''} onchange="setTttMode(false)"> 2 Players</label>
        </div>
        <div style="text-align:center; margin-bottom:12px;">
            <label>CPU
                <select id="ttt-cpu-level" onchange="setTttCpuLevel(this.value)">
                    <option value="easy" ${tttCpuLevel === 'easy' ? 'selected' : ''}>Easy</option>
                    <option value="normal" ${tttCpuLevel === 'normal' ? 'selected' : ''}>Normal</option>
                    <option value="hard" ${tttCpuLevel === 'hard' ? 'selected' : ''}>Hard</option>
                </select>
            </label>
        </div>
        <div class="status-text" id="ttt-status">${tttVsCpu ? 'Your turn (X)' : "Player X's turn"}</div>
        <div class="ttt-board" id="ttt-board"></div>
        <div style="text-align: center; margin-top: 20px;">
            <button class="btn" onclick="resetTicTacToe()">New Game</button>
        </div>
        <div class="score-display">
            You/X: <span id="ttt-x">0</span> | Draw: <span id="ttt-draw">0</span> | CPU/O: <span id="ttt-o">0</span>
        </div>
    `;
    
    const board = document.getElementById('ttt-board');
    for (let i = 0; i < 9; i++) {
        const cell = document.createElement('button');
        cell.className = 'ttt-cell';
        cell.onclick = () => tttMove(i);
        board.appendChild(cell);
    }
    
    updateTTTScores();
}

function setTttMode(vsCpu) {
    tttVsCpu = !!vsCpu;
    localStorage.setItem('ttt-vs-cpu', tttVsCpu ? '1' : '0');
    resetTicTacToe();
}

function setTttCpuLevel(level) {
    tttCpuLevel = ['easy', 'normal', 'hard'].includes(level) ? level : 'normal';
    localStorage.setItem('ttt-cpu-level', tttCpuLevel);
}

function tttApplyMove(index, player) {
    tttBoard[index] = player;
    const cells = document.querySelectorAll('#ttt-board .ttt-cell');
    cells[index].textContent = player;
    cells[index].classList.add(player.toLowerCase());
    cells[index].disabled = true;
    playGameSfx('move');
}

function tttFinishIfNeeded(player) {
    const cells = document.querySelectorAll('#ttt-board .ttt-cell');
    const winPattern = checkTTTWin();
    if (winPattern) {
        tttActive = false;
        const label = tttVsCpu
            ? (player === 'X' ? '🎉 You win!' : '💻 Computer wins!')
            : `🎉 Player ${player} wins!`;
        document.getElementById('ttt-status').textContent = label;
        playGameSfx(tttVsCpu && player !== 'X' ? 'lose' : 'win');
        winPattern.forEach(i => cells[i].classList.add('winner'));
        const key = `ttt-${player.toLowerCase()}`;
        const score = parseInt(localStorage.getItem(key) || '0') + 1;
        localStorage.setItem(key, score);
        updateTTTScores();
        return true;
    }
    if (tttBoard.every(cell => cell)) {
        tttActive = false;
        document.getElementById('ttt-status').textContent = "🤝 It's a draw!";
        playGameSfx('tap');
        const score = parseInt(localStorage.getItem('ttt-draw') || '0') + 1;
        localStorage.setItem('ttt-draw', score);
        updateTTTScores();
        return true;
    }
    return false;
}

function tttBestCpuMove() {
    const empties = tttBoard.map((v, i) => (v ? null : i)).filter(v => v !== null);
    if (tttCpuLevel === 'easy') return empties[Math.floor(Math.random() * empties.length)];
    if (tttCpuLevel === 'normal' && Math.random() < 0.45) return empties[Math.floor(Math.random() * empties.length)];
    for (const i of empties) {
        tttBoard[i] = 'O';
        if (checkTTTWin()) { tttBoard[i] = null; return i; }
        tttBoard[i] = null;
    }
    for (const i of empties) {
        tttBoard[i] = 'X';
        if (checkTTTWin()) { tttBoard[i] = null; return i; }
        tttBoard[i] = null;
    }
    if (tttBoard[4] === null) return 4;
    const corners = [0, 2, 6, 8].filter(i => tttBoard[i] === null);
    if (corners.length) return corners[Math.floor(Math.random() * corners.length)];
    return empties[Math.floor(Math.random() * empties.length)];
}

function tttCpuTurn() {
    if (!tttActive || !tttVsCpu) return;
    tttCpuThinking = true;
    document.getElementById('ttt-status').textContent = 'Computer is thinking…';
    setTimeout(() => {
        if (!tttActive) { tttCpuThinking = false; return; }
        const move = tttBestCpuMove();
        if (move == null) { tttCpuThinking = false; return; }
        tttApplyMove(move, 'O');
        if (!tttFinishIfNeeded('O')) {
            tttPlayer = 'X';
            document.getElementById('ttt-status').textContent = 'Your turn (X)';
        }
        tttCpuThinking = false;
    }, 380);
}

function tttMove(index) {
    if (!tttActive || tttBoard[index] || tttCpuThinking) return;
    if (tttVsCpu && tttPlayer !== 'X') return;
    
    tttApplyMove(index, tttPlayer);
    if (tttFinishIfNeeded(tttPlayer)) return;

    if (tttVsCpu) {
        tttPlayer = 'O';
        tttCpuTurn();
    } else {
        tttPlayer = tttPlayer === 'X' ? 'O' : 'X';
        document.getElementById('ttt-status').textContent = `Player ${tttPlayer}'s turn`;
    }
}

function checkTTTWin() {
    const patterns = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    for (const pattern of patterns) {
        const [a,b,c] = pattern;
        if (tttBoard[a] && tttBoard[a] === tttBoard[b] && tttBoard[a] === tttBoard[c]) {
            return pattern;
        }
    }
    return null;
}

function resetTicTacToe() {
    tttBoard = Array(9).fill(null);
    tttPlayer = 'X';
    tttActive = true;
    tttCpuThinking = false;
    document.getElementById('ttt-status').textContent = tttVsCpu ? 'Your turn (X)' : "Player X's turn";
    const cells = document.querySelectorAll('#ttt-board .ttt-cell');
    cells.forEach(cell => {
        cell.textContent = '';
        cell.disabled = false;
        cell.classList.remove('x', 'o', 'winner');
    });
}

function updateTTTScores() {
    document.getElementById('ttt-x').textContent = localStorage.getItem('ttt-x') || '0';
    document.getElementById('ttt-o').textContent = localStorage.getItem('ttt-o') || '0';
    document.getElementById('ttt-draw').textContent = localStorage.getItem('ttt-draw') || '0';
}

// ============= ROCK PAPER SCISSORS =============
function initRPS() {
    const container = document.getElementById('game-rps');
    container.innerHTML = `
        <div class="rps-choices">
            <button class="rps-btn" onclick="playRPS('rock')">✊</button>
            <button class="rps-btn" onclick="playRPS('paper')">✋</button>
            <button class="rps-btn" onclick="playRPS('scissors')">✌️</button>
        </div>
        <div class="rps-result" id="rps-result">
            <h3>Choose your move!</h3>
        </div>
        <div class="score-display">
            You: <span id="rps-player">0</span> | Computer: <span id="rps-comp">0</span> | Ties: <span id="rps-tie">0</span>
        </div>
    `;
    updateRPSScores();
}

function playRPS(player) {
    const choices = ['rock', 'paper', 'scissors'];
    const emojis = {rock: '✊', paper: '✋', scissors: '✌️'};
    const buttons = document.querySelectorAll('.rps-btn');
    buttons.forEach(btn => { btn.disabled = true; });

    const resultEl = document.getElementById('rps-result');
    resultEl.innerHTML = '<h3>3…</h3>';
    setTimeout(() => { resultEl.innerHTML = '<h3>2…</h3>'; }, 280);
    setTimeout(() => { resultEl.innerHTML = '<h3>1…</h3>'; }, 560);
    setTimeout(() => {
        const comp = choices[Math.floor(Math.random() * 3)];
        let result, key;
        if (player === comp) {
            result = "It's a tie!";
            key = 'rps-tie';
            playGameSfx('tap');
        } else if ((player === 'rock' && comp === 'scissors') ||
                   (player === 'paper' && comp === 'rock') ||
                   (player === 'scissors' && comp === 'paper')) {
            result = '🎉 You win!';
            key = 'rps-player';
            playGameSfx('win');
        } else {
            result = 'Computer wins!';
            key = 'rps-comp';
            playGameSfx('lose');
        }

        resultEl.innerHTML = `
            <h3>${result}</h3>
            <p>You: ${emojis[player]} vs Computer: ${emojis[comp]}</p>
        `;

        const score = parseInt(localStorage.getItem(key) || '0') + 1;
        localStorage.setItem(key, score);
        updateRPSScores();
        buttons.forEach(btn => { btn.disabled = false; });
    }, 840);
}

function updateRPSScores() {
    document.getElementById('rps-player').textContent = localStorage.getItem('rps-player') || '0';
    document.getElementById('rps-comp').textContent = localStorage.getItem('rps-comp') || '0';
    document.getElementById('rps-tie').textContent = localStorage.getItem('rps-tie') || '0';
}

// ============= MEMORY MATCH =============
let memoryCards, memoryFlipped, memoryMatched, memoryMoves, memoryLocked;

function shuffleMemoryDeck(items) {
    const deck = items.slice();
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
}

let memoryPairCount = parseInt(localStorage.getItem('memory-pairs') || '8', 10);

function setMemoryPairs(count) {
    memoryPairCount = [4, 6, 8].includes(count) ? count : 8;
    localStorage.setItem('memory-pairs', String(memoryPairCount));
    initMemory();
}

function initMemory() {
    const emojis = ['🎮', '🎯', '🎲', '🎪', '🎨', '🎭', '🎺', '🎸'].slice(0, memoryPairCount);
    memoryCards = shuffleMemoryDeck([...emojis, ...emojis]);
    memoryFlipped = [];
    memoryMatched = 0;
    memoryMoves = 0;
    memoryLocked = false;
    
    const container = document.getElementById('game-memory');
    container.innerHTML = `
        <div style="text-align:center; margin-bottom:10px;">
            <button class="btn" onclick="setMemoryPairs(4)">Easy 4</button>
            <button class="btn" onclick="setMemoryPairs(6)">Medium 6</button>
            <button class="btn" onclick="setMemoryPairs(8)">Hard 8</button>
        </div>
        <div class="status-text" id="memory-status">Moves: 0 | Pairs: 0/${memoryPairCount}</div>
        <div class="memory-grid" id="memory-grid"></div>
        <div style="text-align: center; margin-top: 20px;">
            <button class="btn" onclick="initMemory()">New Game</button>
        </div>
        <div class="score-display">Best: <span id="memory-best">${localStorage.getItem('memory-best') || '—'}</span> moves</div>
    `;
    
    const grid = document.getElementById('memory-grid');
    memoryCards.forEach((emoji, i) => {
        const card = document.createElement('button');
        card.className = 'memory-card';
        card.dataset.index = i;
        card.dataset.emoji = emoji;
        card.textContent = emoji;
        card.onclick = () => flipMemory(i);
        grid.appendChild(card);
    });
}

function flipMemory(index) {
    if (memoryLocked || memoryFlipped.includes(index)) return;
    
    const cards = document.querySelectorAll('#memory-grid .memory-card');
    const card = cards[index];
    if (card.classList.contains('matched') || card.classList.contains('flipped')) return;
    
    card.classList.add('flipped');
    memoryFlipped.push(index);
    playGameSfx('tap');
    
    if (memoryFlipped.length === 2) {
        memoryMoves++;
        memoryLocked = true;
        
        const [first, second] = memoryFlipped;
        setTimeout(() => {
            if (cards[first].dataset.emoji === cards[second].dataset.emoji) {
                cards[first].classList.add('matched');
                cards[second].classList.add('matched');
                memoryMatched++;
                playGameSfx(memoryMatched === memoryPairCount ? 'win' : 'correct');
                if (memoryMatched === memoryPairCount) {
                    const best = parseInt(localStorage.getItem('memory-best') || '9999', 10);
                    if (memoryMoves < best) {
                        localStorage.setItem('memory-best', String(memoryMoves));
                        const bestEl = document.getElementById('memory-best');
                        if (bestEl) bestEl.textContent = String(memoryMoves);
                    }
                    document.getElementById('memory-status').textContent = `🎉 Won in ${memoryMoves} moves!`;
                } else {
                    document.getElementById('memory-status').textContent = `Moves: ${memoryMoves} | Pairs: ${memoryMatched}/${memoryPairCount}`;
                }
            } else {
                cards[first].classList.remove('flipped');
                cards[second].classList.remove('flipped');
                playGameSfx('wrong');
                document.getElementById('memory-status').textContent = `Moves: ${memoryMoves} | Pairs: ${memoryMatched}/${memoryPairCount}`;
            }
            memoryFlipped = [];
            memoryLocked = false;
        }, 520);
    }
}

// ============= GUESS THE NUMBER =============
let guessTarget, guessAttempts, guessActive;

function initGuess() {
    guessTarget = Math.floor(Math.random() * 100) + 1;
    guessAttempts = 0;
    guessActive = true;
    
    const container = document.getElementById('game-guess');
    container.innerHTML = `
        <div class="status-text" id="guess-status">Make your first guess!</div>
        <input type="number" class="guess-input" id="guess-input" placeholder="1-100" min="1" max="100">
        <div style="text-align: center;">
            <button class="btn" onclick="makeGuess()">Guess</button>
            <button class="btn" onclick="initGuess()" style="margin-left: 10px;">New Game</button>
        </div>
        <div class="guess-hint" id="guess-hint">🎲 I'm thinking of a number...</div>
        <div class="score-display">
            Attempts: <span id="guess-att">0</span> | Best: <span id="guess-best">${localStorage.getItem('guess-best') || '-'}</span>
        </div>
    `;
    
    document.getElementById('guess-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') makeGuess();
    });
}

function makeGuess() {
    if (!guessActive) return;
    
    const input = document.getElementById('guess-input');
    const guess = parseInt(input.value);
    
    if (!guess || guess < 1 || guess > 100) {
        document.getElementById('guess-hint').textContent = '⚠️ Enter a number 1-100';
        return;
    }
    
    guessAttempts++;
    document.getElementById('guess-att').textContent = guessAttempts;
    
    if (guess === guessTarget) {
        guessActive = false;
        playGameSfx('win');
        document.getElementById('guess-status').textContent = `🎉 Correct in ${guessAttempts} attempts!`;
        document.getElementById('guess-hint').textContent = `The number was ${guessTarget}!`;
        input.disabled = true;
        
        const best = localStorage.getItem('guess-best');
        if (!best || guessAttempts < parseInt(best)) {
            localStorage.setItem('guess-best', guessAttempts);
            document.getElementById('guess-best').textContent = guessAttempts;
            document.getElementById('guess-hint').textContent += ' 🏆 New record!';
        }
    } else if (guess < guessTarget) {
        playGameSfx('wrong');
        document.getElementById('guess-status').textContent = `Attempt ${guessAttempts}`;
        document.getElementById('guess-hint').textContent = '📈 Too low! Try higher.';
    } else {
        playGameSfx('wrong');
        document.getElementById('guess-status').textContent = `Attempt ${guessAttempts}`;
        document.getElementById('guess-hint').textContent = '📉 Too high! Try lower.';
    }
    
    input.value = '';
}

// ============= SNAKE GAME =============
let snakeCanvas, snakeCtx, snake, snakeFood, snakeDirection, snakeNextDirection, snakeScore, snakeRunning;
let snakeCell = 20, snakeSize = 360, snakeTickMs = 130;

function isTouchGameUi() {
    return typeof window !== 'undefined' && (
        window.matchMedia?.('(pointer: coarse)').matches ||
        window.matchMedia?.('(hover: none)').matches
    );
}

function snakeMoveHint() {
    return isTouchGameUi()
        ? 'Swipe the board or use the arrows to move'
        : 'Use Arrow Keys or buttons below to move';
}

function snakeStartPrompt() {
    return isTouchGameUi()
        ? 'Score: 0 — swipe or tap an arrow to start!'
        : 'Score: 0 — press an arrow key to start!';
}

function initSnake() {
    const container = document.getElementById('game-snake');
    const maxSide = Math.min(360, Math.max(240, Math.floor((container.clientWidth || 360) - 24)));
    snakeSize = Math.floor(maxSide / 20) * 20;
    snakeCell = 20;
    container.innerHTML = `
        <div class="snake-info">${snakeMoveHint()}</div>
        <div class="status-text" id="snake-status">Press Start to play!</div>
        <canvas id="snake-canvas" class="snake-canvas" width="${snakeSize}" height="${snakeSize}" style="max-width:100%; height:auto;"></canvas>
        <div class="snake-controls">
            <button class="btn" onclick="startSnake()">Start Game</button>
        </div>
        <div class="snake-dpad">
            <div></div>
            <button class="dpad-btn" onclick="snakeBtnDir('up')">▲</button>
            <div></div>
            <button class="dpad-btn" onclick="snakeBtnDir('left')">◀</button>
            <div></div>
            <button class="dpad-btn" onclick="snakeBtnDir('right')">▶</button>
            <div></div>
            <button class="dpad-btn" onclick="snakeBtnDir('down')">▼</button>
            <div></div>
        </div>
        <div class="score-display">High Score: <span id="snake-best">${localStorage.getItem('snake-best') || '0'}</span></div>
    `;
    
    snakeCanvas = document.getElementById('snake-canvas');
    snakeCtx = snakeCanvas.getContext('2d');
    setupSnakeSwipe(snakeCanvas);
}

function setupSnakeSwipe(canvas) {
    if (!canvas) return;
    if (canvas._swipeCleanup) canvas._swipeCleanup();
    let startX = 0, startY = 0, tracking = false;
    const onStart = (e) => {
        tracking = true;
        startX = e.clientX;
        startY = e.clientY;
    };
    const onEnd = (e) => {
        if (!tracking) return;
        tracking = false;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.hypot(dx, dy) < 24) return;
        if (Math.abs(dx) > Math.abs(dy)) snakeBtnDir(dx > 0 ? 'right' : 'left');
        else snakeBtnDir(dy > 0 ? 'down' : 'up');
    };
    const onCancel = () => { tracking = false; };
    canvas.addEventListener('pointerdown', onStart);
    canvas.addEventListener('pointerup', onEnd);
    canvas.addEventListener('pointercancel', onCancel);
    canvas._swipeCleanup = () => {
        canvas.removeEventListener('pointerdown', onStart);
        canvas.removeEventListener('pointerup', onEnd);
        canvas.removeEventListener('pointercancel', onCancel);
    };
}

function snakeRefreshTick() {
    if (window.snakeInterval) clearInterval(window.snakeInterval);
    snakeTickMs = Math.max(70, 130 - Math.floor(snakeScore / 3) * 6);
    window.snakeInterval = setInterval(updateSnake, snakeTickMs);
}

function startSnake() {
    const mid = Math.floor((snakeSize / snakeCell) / 2) * snakeCell;
    snake = [{x: mid, y: mid}];
    snakeFood = {x: 0, y: 0};
    snakeDirection = {x: 0, y: 0};
    snakeNextDirection = {x: 0, y: 0};
    snakeScore = 0;
    snakeRunning = true;
    
    placeSnakeFood();
    document.getElementById('snake-status').textContent = snakeStartPrompt();
    
    document.removeEventListener('keydown', snakeKey);
    document.addEventListener('keydown', snakeKey);
    
    snakeRefreshTick();
    drawSnake();
}

function snakeKey(e) {
    const key = e.key;
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(key)) e.preventDefault();
    if (key === 'ArrowUp' && snakeDirection.y === 0) snakeNextDirection = {x: 0, y: -snakeCell};
    else if (key === 'ArrowDown' && snakeDirection.y === 0) snakeNextDirection = {x: 0, y: snakeCell};
    else if (key === 'ArrowLeft' && snakeDirection.x === 0) snakeNextDirection = {x: -snakeCell, y: 0};
    else if (key === 'ArrowRight' && snakeDirection.x === 0) snakeNextDirection = {x: snakeCell, y: 0};
}

function snakeBtnDir(dir) {
    if (!snakeRunning) return;
    if (dir === 'up' && snakeDirection.y === 0) snakeNextDirection = {x: 0, y: -snakeCell};
    else if (dir === 'down' && snakeDirection.y === 0) snakeNextDirection = {x: 0, y: snakeCell};
    else if (dir === 'left' && snakeDirection.x === 0) snakeNextDirection = {x: -snakeCell, y: 0};
    else if (dir === 'right' && snakeDirection.x === 0) snakeNextDirection = {x: snakeCell, y: 0};
}

function updateSnake() {
    // Wait for first key press before moving
    if (snakeNextDirection.x === 0 && snakeNextDirection.y === 0) return;
    snakeDirection = snakeNextDirection;

    const head = {x: snake[0].x + snakeDirection.x, y: snake[0].y + snakeDirection.y};
    
    // Check collision
    if (head.x < 0 || head.x >= snakeSize || head.y < 0 || head.y >= snakeSize ||
        snake.some(seg => seg.x === head.x && seg.y === head.y)) {
        snakeRunning = false;
        clearInterval(window.snakeInterval);
        document.removeEventListener('keydown', snakeKey);
        const best = parseInt(localStorage.getItem('snake-best') || '0');
        if (snakeScore > best) {
            localStorage.setItem('snake-best', snakeScore);
            document.getElementById('snake-best').textContent = snakeScore;
        }
        document.getElementById('snake-status').textContent = `💀 Game Over! Score: ${snakeScore} — press Start to retry`;
        playGameSfx('lose');
        return;
    }
    
    snake.unshift(head);
    
    // Check food
    if (head.x === snakeFood.x && head.y === snakeFood.y) {
        snakeScore++;
        playGameSfx('score');
        document.getElementById('snake-status').textContent = `Score: ${snakeScore}`;
        placeSnakeFood();
        snakeRefreshTick();
    } else {
        snake.pop();
    }
    
    drawSnake();
}

function placeSnakeFood() {
    const cells = snakeSize / snakeCell;
    let attempts = 0;
    do {
        snakeFood.x = Math.floor(Math.random() * cells) * snakeCell;
        snakeFood.y = Math.floor(Math.random() * cells) * snakeCell;
        attempts++;
    } while (snake.some(seg => seg.x === snakeFood.x && seg.y === snakeFood.y) && attempts < 200);
}

function drawSnake() {
    snakeCtx.fillStyle = '#f8f9fa';
    snakeCtx.fillRect(0, 0, snakeSize, snakeSize);
    
    snake.forEach((seg, i) => {
        snakeCtx.fillStyle = i === 0 ? '#0f766e' : '#14b8a6';
        snakeCtx.fillRect(seg.x, seg.y, snakeCell - 2, snakeCell - 2);
    });
    
    snakeCtx.fillStyle = '#ef4444';
    snakeCtx.beginPath();
    snakeCtx.arc(snakeFood.x + snakeCell / 2, snakeFood.y + snakeCell / 2, snakeCell / 2 - 2, 0, Math.PI * 2);
    snakeCtx.fill();
}

// ============= SIMON SAYS =============
let simonSequence, simonPlayerSeq, simonLevel, simonPlaying, simonLocked = true;
let simonAudio = null;

function ensureSimonAudio() {
    if (simonAudio) return simonAudio;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    simonAudio = new Ctx();
    return simonAudio;
}

function playSimonTone(index) {
    if (window.GameSfx) {
        window.GameSfx.play('simon', index);
        return;
    }
    const ctx = ensureSimonAudio();
    if (!ctx) return;
    const freqs = [329.63, 261.63, 220, 164.81];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freqs[index] || 220;
    gain.gain.value = 0.08;
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.28);
}

function initSimon() {
    simonSequence = [];
    simonPlayerSeq = [];
    simonLevel = 0;
    simonPlaying = false;
    simonLocked = true;
    
    const container = document.getElementById('game-simon');
    container.innerHTML = `
        <div class="status-text" id="simon-status">Click Start to Play</div>
        <div class="simon-board">
            <button class="simon-btn red" onclick="simonClick(0)"></button>
            <button class="simon-btn blue" onclick="simonClick(1)"></button>
            <button class="simon-btn green" onclick="simonClick(2)"></button>
            <button class="simon-btn yellow" onclick="simonClick(3)"></button>
        </div>
        <div style="text-align: center;">
            <button class="btn" onclick="startSimon()">Start Game</button>
        </div>
        <div class="score-display">Best Level: <span id="simon-best">${localStorage.getItem('simon-best') || '0'}</span></div>
    `;
}

function startSimon() {
    ensureSimonAudio()?.resume?.();
    simonSequence = [];
    simonPlayerSeq = [];
    simonLevel = 0;
    simonPlaying = true;
    simonLocked = true;
    nextSimonRound();
}

function nextSimonRound() {
    simonLevel++;
    simonPlayerSeq = [];
    simonLocked = true;
    simonSequence.push(Math.floor(Math.random() * 4));
    document.getElementById('simon-status').textContent = `Level ${simonLevel} — watch…`;
    playSimonSequence();
}

function playSimonSequence() {
    const buttons = document.querySelectorAll('.simon-btn');
    buttons.forEach(btn => { btn.disabled = true; });
    simonSequence.forEach((color, i) => {
        setTimeout(() => {
            buttons[color].classList.add('active');
            playSimonTone(color);
            setTimeout(() => buttons[color].classList.remove('active'), 300);
        }, i * 600);
    });
    setTimeout(() => {
        buttons.forEach(btn => { btn.disabled = false; });
        simonLocked = false;
        if (simonPlaying) {
            document.getElementById('simon-status').textContent = `Level ${simonLevel} — your turn`;
        }
    }, simonSequence.length * 600 + 250);
}

function simonClick(index) {
    if (!simonPlaying || simonLocked) return;
    
    const buttons = document.querySelectorAll('.simon-btn');
    buttons[index].classList.add('active');
    playSimonTone(index);
    setTimeout(() => buttons[index].classList.remove('active'), 200);
    
    simonPlayerSeq.push(index);
    
    const currentIndex = simonPlayerSeq.length - 1;
    if (simonPlayerSeq[currentIndex] !== simonSequence[currentIndex]) {
        simonPlaying = false;
        simonLocked = true;
        playGameSfx('lose');
        document.getElementById('simon-status').textContent = `Game Over! Reached level ${simonLevel}`;
        const best = parseInt(localStorage.getItem('simon-best') || '0');
        if (simonLevel > best) {
            localStorage.setItem('simon-best', simonLevel);
            document.getElementById('simon-best').textContent = simonLevel;
        }
        return;
    }
    
    if (simonPlayerSeq.length === simonSequence.length) {
        simonLocked = true;
        playGameSfx('correct');
        document.getElementById('simon-status').textContent = `Nice! Get ready…`;
        setTimeout(nextSimonRound, 700);
    }
}

// ============= WHACK-A-MOLE =============
let whackScore, whackTime, whackActive, whackCombo = 0;

function initWhack() {
    whackScore = 0;
    whackTime = 30;
    whackActive = false;
    whackCombo = 0;
    
    const container = document.getElementById('game-whack');
    container.innerHTML = `
        <div class="status-text" id="whack-status">Click Start to Play</div>
        <div class="mole-grid" id="mole-grid">
            ${Array(9).fill('<div class="mole-hole"><div class="mole">🦫</div></div>').join('')}
        </div>
        <div style="text-align: center;">
            <button class="btn" onclick="startWhack()">Start Game</button>
        </div>
        <div class="score-display">Best Score: <span id="whack-best">${localStorage.getItem('whack-best') || '0'}</span></div>
    `;
}

function whackStatusText() {
    const comboText = whackCombo > 1 ? ` · Combo x${whackCombo}` : '';
    return `Score: ${whackScore} | Time: ${whackTime}s${comboText}`;
}

function startWhack() {
    whackScore = 0;
    whackTime = 30;
    whackActive = true;
    whackCombo = 0;
    document.getElementById('whack-status').textContent = whackStatusText();
    
    const holes = document.querySelectorAll('.mole-hole');
    holes.forEach((hole) => {
        hole.onclick = () => {
            if (!whackActive) return;
            if (hole.classList.contains('active')) {
                whackCombo++;
                whackScore += whackCombo;
                hole.classList.remove('active');
                playGameSfx('score');
                document.getElementById('whack-status').textContent = whackStatusText();
            } else {
                playGameSfx('tap');
                whackCombo = 0;
                document.getElementById('whack-status').textContent = whackStatusText();
            }
        };
    });
    
    if (window.whackInterval) clearInterval(window.whackInterval);
    window.whackInterval = setInterval(whackUpdate, 1000);
    popMole();
}

function whackUpdate() {
    whackTime--;
    document.getElementById('whack-status').textContent = whackStatusText();
    
    if (whackTime <= 0) {
        whackActive = false;
        clearInterval(window.whackInterval);
        document.querySelectorAll('.mole-hole').forEach(h => h.classList.remove('active'));
        playGameSfx('win');
        document.getElementById('whack-status').textContent = `Game Over! Score: ${whackScore}`;
        const best = parseInt(localStorage.getItem('whack-best') || '0');
        if (whackScore > best) {
            localStorage.setItem('whack-best', whackScore);
            document.getElementById('whack-best').textContent = whackScore;
        }
    }
}

function popMole() {
    if (!whackActive) return;
    
    const holes = [...document.querySelectorAll('.mole-hole')];
    const count = Math.random() < 0.35 ? 2 : 1;
    const chosen = [];
    while (chosen.length < count) {
        const hole = holes[Math.floor(Math.random() * holes.length)];
        if (!chosen.includes(hole)) chosen.push(hole);
    }
    chosen.forEach(hole => hole.classList.add('active'));
    
    const upMs = 650 + Math.random() * 350;
    setTimeout(() => {
        let missed = false;
        chosen.forEach(hole => {
            if (hole.classList.contains('active')) {
                missed = true;
                hole.classList.remove('active');
            }
        });
        if (missed) whackCombo = 0;
        if (whackActive) {
            document.getElementById('whack-status').textContent = whackStatusText();
            setTimeout(popMole, 220 + Math.random() * 280);
        }
    }, upMs);
}

// ============= 2048 GAME =============
let grid2048, score2048, won2048 = false, over2048 = false;

function init2048() {
    document.removeEventListener('keydown', move2048);
    grid2048 = Array(4).fill().map(() => Array(4).fill(0));
    score2048 = 0;
    won2048 = false;
    over2048 = false;
    
    const container = document.getElementById('game-2048');
    container.innerHTML = `
        <div class="status-text" id="game2048-status">Score: 0</div>
        <div id="grid2048" style="display: grid; grid-template-columns: repeat(4, minmax(58px, 80px)); gap: 10px; margin: 20px auto; justify-content: center; touch-action: none; max-width: 370px;"></div>
        <div style="text-align: center;">
            <button class="btn" onclick="init2048()">New Game</button>
        </div>
        <div class="score-display">Best: <span id="best2048">${localStorage.getItem('2048-best') || '0'}</span> · Arrows or swipe</div>
    `;
    
    addTile2048();
    addTile2048();
    render2048();
    
    document.addEventListener('keydown', move2048);
    setup2048Swipe(document.getElementById('grid2048'));
}

function setup2048Swipe(board) {
    if (!board) return;
    let startX = 0, startY = 0, tracking = false;
    const onStart = (e) => {
        const t = e.changedTouches ? e.changedTouches[0] : e;
        tracking = true;
        startX = t.clientX;
        startY = t.clientY;
    };
    const onEnd = (e) => {
        if (!tracking) return;
        tracking = false;
        const t = e.changedTouches ? e.changedTouches[0] : e;
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        if (Math.hypot(dx, dy) < 28) return;
        if (Math.abs(dx) > Math.abs(dy)) apply2048Move(dx > 0 ? 'right' : 'left');
        else apply2048Move(dy > 0 ? 'down' : 'up');
    };
    board.addEventListener('touchstart', onStart, { passive: true });
    board.addEventListener('touchend', onEnd, { passive: true });
    board._swipeCleanup = () => {
        board.removeEventListener('touchstart', onStart);
        board.removeEventListener('touchend', onEnd);
    };
}

function addTile2048() {
    const empty = [];
    for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
            if (grid2048[r][c] === 0) empty.push({r, c});
        }
    }
    if (empty.length > 0) {
        const {r, c} = empty[Math.floor(Math.random() * empty.length)];
        grid2048[r][c] = Math.random() < 0.9 ? 2 : 4;
    }
}

function canMove2048() {
    for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
            if (grid2048[r][c] === 0) return true;
            if (c < 3 && grid2048[r][c] === grid2048[r][c + 1]) return true;
            if (r < 3 && grid2048[r][c] === grid2048[r + 1][c]) return true;
        }
    }
    return false;
}

function render2048() {
    const container = document.getElementById('grid2048');
    if (!container) return;
    container.replaceChildren();
    
    for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
            const tile = document.createElement('div');
            tile.style.cssText = 'aspect-ratio:1; background: #eee; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: clamp(1.1em, 4vw, 1.5em); font-weight: bold;';
            const val = grid2048[r][c];
            if (val > 0) {
                tile.textContent = val;
                tile.style.background = `hsl(${Math.log2(val) * 15}, 70%, 60%)`;
                tile.style.color = val > 4 ? 'white' : '#333';
            }
            container.appendChild(tile);
        }
    }

    const best = Math.max(score2048, parseInt(localStorage.getItem('2048-best') || '0', 10));
    if (score2048 > parseInt(localStorage.getItem('2048-best') || '0', 10)) {
        localStorage.setItem('2048-best', String(score2048));
    }
    const bestEl = document.getElementById('best2048');
    if (bestEl) bestEl.textContent = String(best);
    
    let status = `Score: ${score2048}`;
    if (won2048 && !over2048) status += ' · 🎉 2048 reached! Keep going';
    if (over2048) status = `Game over · Score: ${score2048}`;
    document.getElementById('game2048-status').textContent = status;
}

function apply2048Move(direction) {
    if (over2048) return;
    const oldGrid = JSON.stringify(grid2048);
    const moved = slide2048(direction);
    if (moved && JSON.stringify(grid2048) !== oldGrid) {
        addTile2048();
        const justWon = !won2048 && grid2048.some(row => row.some(v => v >= 2048));
        if (justWon) won2048 = true;
        if (!canMove2048()) over2048 = true;
        playGameSfx(over2048 ? 'lose' : justWon ? 'win' : 'move');
        render2048();
    }
}

function move2048(e) {
    const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    if (!map[e.key]) return;
    e.preventDefault();
    apply2048Move(map[e.key]);
}

function slide2048(direction) {
    let moved = false;
    
    if (direction === 'left') {
        for (let r = 0; r < 4; r++) {
            const row = grid2048[r].filter(v => v !== 0);
            for (let i = 0; i < row.length - 1; i++) {
                if (row[i] === row[i + 1]) {
                    row[i] *= 2;
                    score2048 += row[i];
                    row.splice(i + 1, 1);
                }
            }
            while (row.length < 4) row.push(0);
            if (JSON.stringify(grid2048[r]) !== JSON.stringify(row)) moved = true;
            grid2048[r] = row;
        }
    } else if (direction === 'right') {
        for (let r = 0; r < 4; r++) {
            const row = grid2048[r].filter(v => v !== 0);
            for (let i = row.length - 1; i > 0; i--) {
                if (row[i] === row[i - 1]) {
                    row[i] *= 2;
                    score2048 += row[i];
                    row.splice(i - 1, 1);
                }
            }
            while (row.length < 4) row.unshift(0);
            if (JSON.stringify(grid2048[r]) !== JSON.stringify(row)) moved = true;
            grid2048[r] = row;
        }
    } else if (direction === 'up') {
        for (let c = 0; c < 4; c++) {
            const col = [];
            for (let r = 0; r < 4; r++) if (grid2048[r][c]) col.push(grid2048[r][c]);
            for (let i = 0; i < col.length - 1; i++) {
                if (col[i] === col[i + 1]) {
                    col[i] *= 2;
                    score2048 += col[i];
                    col.splice(i + 1, 1);
                }
            }
            while (col.length < 4) col.push(0);
            for (let r = 0; r < 4; r++) {
                if (grid2048[r][c] !== col[r]) moved = true;
                grid2048[r][c] = col[r];
            }
        }
    } else if (direction === 'down') {
        for (let c = 0; c < 4; c++) {
            const col = [];
            for (let r = 0; r < 4; r++) if (grid2048[r][c]) col.push(grid2048[r][c]);
            for (let i = col.length - 1; i > 0; i--) {
                if (col[i] === col[i - 1]) {
                    col[i] *= 2;
                    score2048 += col[i];
                    col.splice(i - 1, 1);
                }
            }
            while (col.length < 4) col.unshift(0);
            for (let r = 0; r < 4; r++) {
                if (grid2048[r][c] !== col[r]) moved = true;
                grid2048[r][c] = col[r];
            }
        }
    }
    
    return moved;
}

// ============= WORD SCRAMBLE =============
const scrambleWords = [
    { word: 'apple', hint: 'A red or green fruit' },
    { word: 'planet', hint: 'Earth is one of these' },
    { word: 'school', hint: 'Where you go to learn' },
    { word: 'jungle', hint: 'A dense tropical forest' },
    { word: 'bridge', hint: 'Connects two sides across water' },
    { word: 'castle', hint: 'A large medieval stone building' },
    { word: 'dragon', hint: 'A mythical fire-breathing creature' },
    { word: 'flower', hint: 'A blooming plant' },
    { word: 'winter', hint: 'The coldest season' },
    { word: 'bottle', hint: 'A container for liquids' },
    { word: 'candle', hint: 'Gives light when lit' },
    { word: 'spider', hint: 'An eight-legged creature' },
    { word: 'button', hint: 'You press it or sew it on' },
    { word: 'garden', hint: 'A place where plants grow' },
    { word: 'rocket', hint: 'Flies to outer space' },
    { word: 'pencil', hint: 'You write with it' },
    { word: 'mirror', hint: 'You see your reflection in it' },
    { word: 'camera', hint: 'Takes photographs' },
    { word: 'pillow', hint: 'You rest your head on it' },
    { word: 'stream', hint: 'A small flowing body of water' }
];

const SCRAMBLE_QUIZ_SIZE = 20;
let scrambleCurrentWord, scrambleScore, scrambleTotal, scrambleIndex, scrambleLocked;
let scrambleLibraryCache = null;

function normalizeScrambleEntry(entry) {
    if (!entry || typeof entry.word !== 'string') return null;
    const word = entry.word.trim().toLowerCase();
    if (!word || word.length < 4 || word.length > 12 || !/^[a-z]+$/.test(word)) return null;
    return {
        word,
        hint: entry.hint && typeof entry.hint === 'string' ? entry.hint.trim() : 'A common English word'
    };
}

async function loadScrambleLibrary() {
    if (scrambleLibraryCache) return scrambleLibraryCache;

    const fallback = scrambleWords.map(normalizeScrambleEntry).filter(Boolean);
    try {
        const res = await fetch('data/word-scramble-library.json');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = await res.json();
        const parsed = Array.isArray(raw) ? raw.map(normalizeScrambleEntry).filter(Boolean) : [];
        scrambleLibraryCache = parsed.length ? parsed : fallback;
    } catch (error) {
        console.warn('Failed to load word scramble library, using fallback list.', error);
        scrambleLibraryCache = fallback;
    }

    return scrambleLibraryCache;
}

function scrambleWord(word) {
    const arr = word.split('');
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    // Re-shuffle if result happens to equal the original
    const shuffled = arr.join('');
    return shuffled === word ? scrambleWord(word) : shuffled;
}

let scrambleReviewMode = false;
let scrambleBuilt = '';
let scrambleTileOrder = [];

async function initScramble(review = false) {
    const library = await loadScrambleLibrary();
    scrambleReviewMode = !!review;
    const missed = window.GameLearning ? window.GameLearning.missedItems('scramble') : [];
    const queue = scrambleReviewMode && missed.length
        ? missed.map((item) => ({ word: item.word, hint: item.hint || 'A common English word' }))
        : shuffleCopy(library).slice(0, Math.min(SCRAMBLE_QUIZ_SIZE, library.length));
    window._scrambleQueue = queue;

    scrambleIndex = 0;
    scrambleLocked = false;
    scrambleScore = 0;
    scrambleTotal = 0;

    const container = document.getElementById('game-scramble');
    if (!container) return;

    if (!queue.length) {
        container.innerHTML = '<p style="text-align:center; color:#ef4444; font-weight:600;">No scramble words available right now.</p>';
        return;
    }

    container.innerHTML = `
        <div class="score-display" id="scramble-score">Score: 0 / 0</div>
        <div class="status-text" id="scramble-progress">Question 1 of ${queue.length}</div>
        <div class="scramble-word" id="scramble-display"></div>
        <p class="scramble-hint" id="scramble-hint" style="min-height:1.4em;"></p>
        <input class="scramble-input" id="scramble-input" type="text" maxlength="20" placeholder="Type your answer…" autocomplete="off">
        <div class="letter-answer" id="scramble-answer" hidden></div>
        <div class="letter-tiles" id="scramble-tiles" hidden></div>
        <div style="text-align:center; margin-top: 12px; display: flex; gap: 10px; justify-content: center; flex-wrap:wrap;">
            <button class="btn" onclick="checkScramble()">Submit</button>
            <button class="btn" style="background: linear-gradient(135deg,#0ea5e9,#0284c7);" onclick="revealScrambleHint()" id="scramble-hint-btn">Show Hint</button>
            <button class="btn" style="background: linear-gradient(135deg,#f59e0b,#d97706);" onclick="skipScramble()">Skip</button>
            <button class="btn" style="background: linear-gradient(135deg,#334155,#0f172a);" onclick="initScramble()">New 20</button>
        </div>
        <div class="status-text" id="scramble-status" style="margin-top:15px;"></div>
    `;
    document.getElementById('scramble-input').addEventListener('keydown', e => {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        checkScramble();
    });
    nextScramble();
}

function revealScrambleHint() {
    const queue = window._scrambleQueue || [];
    const entry = queue[scrambleIndex];
    const hintEl = document.getElementById('scramble-hint');
    const hintBtn = document.getElementById('scramble-hint-btn');
    if (!entry || !hintEl) return;
    hintEl.textContent = '💡 Hint: ' + entry.hint;
    if (hintBtn) hintBtn.disabled = true;
}

function nextScramble() {
    const queue = window._scrambleQueue || [];
    const entry = queue[scrambleIndex];
    if (!entry) {
        endScramble();
        return;
    }

    scrambleCurrentWord = entry.word;
    scrambleLocked = false;
    scrambleBuilt = '';
    document.getElementById('scramble-progress').textContent = `Question ${scrambleIndex + 1} of ${queue.length}`;
    const scrambled = scrambleWord(entry.word);
    document.getElementById('scramble-display').textContent = scrambled.toUpperCase();
    document.getElementById('scramble-hint').textContent = '';
    const hintBtn = document.getElementById('scramble-hint-btn');
    if (hintBtn) hintBtn.disabled = false;
    const input = document.getElementById('scramble-input');
    const tiles = document.getElementById('scramble-tiles');
    const answer = document.getElementById('scramble-answer');
    if (isTouchGameUi() && tiles && answer) {
        if (input) input.hidden = true;
        tiles.hidden = false;
        answer.hidden = false;
        scrambleTileOrder = scrambled.split('');
        renderScrambleTiles();
    } else if (input) {
        input.hidden = false;
        if (tiles) tiles.hidden = true;
        if (answer) answer.hidden = true;
        input.value = '';
        input.focus();
    }
    document.getElementById('scramble-status').textContent = '';
}

function renderScrambleTiles() {
    const tiles = document.getElementById('scramble-tiles');
    const answer = document.getElementById('scramble-answer');
    if (!tiles || !answer) return;
    answer.textContent = scrambleBuilt.toUpperCase() || 'Tap letters';
    tiles.replaceChildren();
    scrambleTileOrder.forEach((letter, index) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'letter-tile';
        btn.textContent = letter.toUpperCase();
        btn.disabled = letter === '';
        btn.onclick = () => {
            if (scrambleLocked || !scrambleTileOrder[index]) return;
            scrambleBuilt += scrambleTileOrder[index];
            scrambleTileOrder[index] = '';
            renderScrambleTiles();
        };
        tiles.appendChild(btn);
    });
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'letter-tile';
    undo.textContent = '⌫';
    undo.onclick = () => {
        if (!scrambleBuilt || scrambleLocked) return;
        const last = scrambleBuilt.slice(-1);
        scrambleBuilt = scrambleBuilt.slice(0, -1);
        const empty = scrambleTileOrder.findIndex((letter) => letter === '');
        if (empty >= 0) scrambleTileOrder[empty] = last;
        renderScrambleTiles();
    };
    tiles.appendChild(undo);
}

function checkScramble() {
    if (scrambleLocked) return;
    const input = document.getElementById('scramble-input');
    if (!input && !isTouchGameUi()) return;
    scrambleLocked = true;
    const answer = (isTouchGameUi() ? scrambleBuilt : (input ? input.value : '')).trim().toLowerCase();
    scrambleTotal++;
    const statusEl = document.getElementById('scramble-status');
    const entry = (window._scrambleQueue || [])[scrambleIndex];
    if (answer === scrambleCurrentWord) {
        scrambleScore++;
        playGameSfx('correct');
        if (window.GameLearning) window.GameLearning.clearMiss('scramble', scrambleCurrentWord);
        statusEl.textContent = '✅ Correct!';
        statusEl.style.color = '#10b981';
    } else {
        playGameSfx('wrong');
        if (window.GameLearning) window.GameLearning.rememberMiss('scramble', { id: scrambleCurrentWord, word: scrambleCurrentWord, hint: entry && entry.hint });
        statusEl.textContent = `❌ The word was: ${scrambleCurrentWord.toUpperCase()}`;
        statusEl.style.color = '#ef4444';
    }
    document.getElementById('scramble-score').textContent = `Score: ${scrambleScore} / ${scrambleTotal}`;
    setTimeout(advanceScramble, 1200);
}

function skipScramble() {
    if (scrambleLocked) return;
    scrambleLocked = true;
    scrambleTotal++;
    const statusEl = document.getElementById('scramble-status');
    statusEl.textContent = `⏭️ Skipped! The word was: ${scrambleCurrentWord.toUpperCase()}`;
    statusEl.style.color = '#f59e0b';
    document.getElementById('scramble-score').textContent = `Score: ${scrambleScore} / ${scrambleTotal}`;
    setTimeout(advanceScramble, 1200);
}

function advanceScramble() {
    scrambleIndex++;
    nextScramble();
}

function endScramble() {
    const container = document.getElementById('game-scramble');
    if (!container) return;
    const pct = scrambleTotal ? Math.round((scrambleScore / scrambleTotal) * 100) : 0;
    const badge = pct >= 90 ? '🏅' : pct >= 70 ? '🎯' : '🧩';
    container.innerHTML = `
        <div style="text-align:center; padding: 25px;">
            <div style="font-size:4em; margin-bottom:12px;">${badge}</div>
            <h3 style="font-size:1.8em; color:#2c3e50; margin-bottom:10px;">Word Scramble Complete!</h3>
            <p style="font-size:1.2em; color:#7f8c8d; margin-bottom:20px;">You scored <strong style="color:#667eea;">${scrambleScore}</strong> out of <strong>${scrambleTotal}</strong>.</p>
            ${learningRewardHtml(scrambleScore, scrambleTotal)}
            <button class="btn" onclick="initScramble()">Play New 20 🔁</button>
            ${reviewMissedButton('scramble', 'initScramble(true)')}
        </div>
    `;
}

// ============= MATH CHALLENGE =============
let mathScore, mathQuestionCount, mathTimeLeft, mathCorrectAnswer;
let mathLevel = localStorage.getItem('math-level') || 'P4';
let mathStreak = 0;
let mathBestStreak = 0;
let mathMissedTypes = {};
let mathReviewMode = false;
let mathCurrentQuestion = null;

function generateMathQuestion(levelName) {
    const level = { P3: 3, P4: 4, P5: 5, P6: 6 }[levelName] || 4;
    const ops = level <= 3 ? ['+', '-', '*'] : ['+', '-', '*', '/'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    let a, b, answer;
    if (op === '+') {
        const max = level <= 3 ? 20 : level === 4 ? 100 : level === 5 ? 500 : 1000;
        a = Math.floor(Math.random() * max) + 1;
        b = Math.floor(Math.random() * max) + 1;
        answer = a + b;
    } else if (op === '-') {
        const max = level <= 3 ? 20 : level === 4 ? 100 : level === 5 ? 500 : 1000;
        a = Math.floor(Math.random() * max) + 1;
        b = Math.floor(Math.random() * a) + 1;
        answer = a - b;
    } else if (op === '*') {
        const max = level <= 3 ? 5 : level === 4 ? 10 : 12;
        a = Math.floor(Math.random() * max) + 1;
        b = Math.floor(Math.random() * max) + 1;
        answer = a * b;
    } else {
        b = Math.floor(Math.random() * (level === 4 ? 5 : 11)) + 2;
        answer = Math.floor(Math.random() * (level === 4 ? 5 : 12)) + 1;
        a = b * answer;
    }
    const names = { '+': 'Addition', '-': 'Subtraction', '*': 'Multiplication', '/': 'Division' };
    return { question: `${a} ${op} ${b}`, answer, type: names[op], id: `${a}${op}${b}` };
}

function chooseMathLevel(level) {
    mathLevel = level;
    localStorage.setItem('math-level', level);
    startMathRound(false);
}

function initMathChallenge() {
    const container = document.getElementById('game-mathchallenge');
    if (!container) return;
    if (window.mathTimer) clearInterval(window.mathTimer);
    container.innerHTML = `
        <p class="status-text">Choose a level for Singapore primary school.</p>
        <div class="level-picker">
            ${['P3', 'P4', 'P5', 'P6'].map((level) => `<button class="btn" type="button" onclick="chooseMathLevel('${level}')">${level}${mathLevel === level ? ' ✓' : ''}</button>`).join('')}
        </div>
        ${reviewMissedButton('math', 'startMathRound(true)')}
    `;
}

function startMathRound(review = false) {
    mathScore = 0;
    mathQuestionCount = 0;
    mathTimeLeft = review ? 90 : 60;
    mathStreak = 0;
    mathBestStreak = 0;
    mathMissedTypes = {};
    mathReviewMode = !!review;
    if (window.mathTimer) clearInterval(window.mathTimer);

    const container = document.getElementById('game-mathchallenge');
    container.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <div class="score-display" id="math-score" style="margin:0; border:none; padding:0;">Score: 0</div>
            <div class="math-timer" id="math-timer">Get ready…</div>
        </div>
        <div class="math-problem" id="math-problem">3</div>
        <div class="math-options" id="math-options"></div>
        <div class="status-text" id="math-status" style="min-height:28px;">${mathLevel} · Best: ${localStorage.getItem('math-best') || '0'}</div>
        <div class="status-text" id="math-streak">Streak: 0</div>
    `;

    let countdown = 3;
    const problemEl = document.getElementById('math-problem');
    const tick = () => {
        if (countdown > 0) {
            problemEl.textContent = String(countdown);
            document.getElementById('math-timer').textContent = 'Starting…';
            countdown--;
            setTimeout(tick, 700);
            return;
        }
        nextMathQuestion();
        window.mathTimer = setInterval(() => {
            mathTimeLeft--;
            const timerEl = document.getElementById('math-timer');
            if (timerEl) {
                timerEl.textContent = `⏱ ${mathTimeLeft}s`;
                timerEl.className = 'math-timer' + (mathTimeLeft <= 10 ? ' urgent' : '');
            }
            if (mathTimeLeft <= 0) {
                clearInterval(window.mathTimer);
                endMathChallenge();
            }
        }, 1000);
    };
    tick();
}

function nextMathQuestion() {
    mathQuestionCount++;
    const missed = window.GameLearning ? window.GameLearning.missedItems('math') : [];
    mathCurrentQuestion = mathReviewMode && missed.length
        ? missed[(mathQuestionCount - 1) % missed.length]
        : generateMathQuestion(mathLevel);
    const { question, answer } = mathCurrentQuestion;
    mathCorrectAnswer = answer;

    const problemEl = document.getElementById('math-problem');
    const optionsEl = document.getElementById('math-options');
    const statusEl = document.getElementById('math-status');
    if (!problemEl) return;

    problemEl.textContent = question + ' = ?';
    statusEl.textContent = '';
    document.getElementById('math-timer').textContent = `⏱ ${mathTimeLeft}s`;

    // Generate 3 wrong answers with guaranteed distractors
    const wrongSet = new Set();
    const offsets = [-12, -8, -5, -3, -2, -1, 1, 2, 3, 5, 8, 12, 15, 20];
    for (const offset of shuffleCopy(offsets)) {
        const w = answer + offset;
        if (w > 0 && w !== answer) wrongSet.add(w);
        if (wrongSet.size >= 3) break;
    }
    let guard = 1;
    while (wrongSet.size < 3) {
        wrongSet.add(Math.max(1, answer + guard));
        guard++;
    }
    const choices = shuffleCopy([answer, ...wrongSet]);

    optionsEl.replaceChildren();
    choices.forEach(choice => {
        const btn = document.createElement('button');
        btn.className = 'math-option-btn';
        btn.textContent = choice;
        btn.onclick = () => answerMath(choice, btn);
        optionsEl.appendChild(btn);
    });
}

function answerMath(choice, btn) {
    const optionsEl = document.getElementById('math-options');
    // Disable all buttons
    optionsEl.querySelectorAll('.math-option-btn').forEach(b => { b.disabled = true; });

    const statusEl = document.getElementById('math-status');
    if (choice === mathCorrectAnswer) {
        btn.classList.add('correct');
        mathScore++;
        mathStreak++;
        mathBestStreak = Math.max(mathBestStreak, mathStreak);
        if (mathStreak > 0 && mathStreak % 3 === 0) {
            mathScore++;
            statusEl.textContent = `✅ Correct! Streak bonus +1`;
        } else {
            statusEl.textContent = '✅ Correct!';
        }
        playGameSfx('correct');
        if (window.GameLearning && mathCurrentQuestion) window.GameLearning.clearMiss('math', mathCurrentQuestion.id);
        document.getElementById('math-score').textContent = `Score: ${mathScore}`;
        const streakEl = document.getElementById('math-streak');
        if (streakEl) streakEl.textContent = `Streak: ${mathStreak}`;
        statusEl.style.color = '#10b981';
        setTimeout(nextMathQuestion, 700);
    } else {
        btn.classList.add('wrong');
        mathStreak = 0;
        const streakEl = document.getElementById('math-streak');
        if (streakEl) streakEl.textContent = 'Streak: 0';
        if (mathCurrentQuestion) {
            mathMissedTypes[mathCurrentQuestion.type] = (mathMissedTypes[mathCurrentQuestion.type] || 0) + 1;
            if (window.GameLearning) window.GameLearning.rememberMiss('math', mathCurrentQuestion);
        }
        playGameSfx('wrong');
        // Highlight correct answer
        optionsEl.querySelectorAll('.math-option-btn').forEach(b => {
            if (parseInt(b.textContent) === mathCorrectAnswer) b.classList.add('correct');
        });
        statusEl.textContent = `❌ The answer was ${mathCorrectAnswer}`;
        statusEl.style.color = '#ef4444';
        setTimeout(nextMathQuestion, 1200);
    }
}

function endMathChallenge() {
    const container = document.getElementById('game-mathchallenge');
    if (!container) return;
    const best = parseInt(localStorage.getItem('math-best') || '0', 10);
    const isRecord = mathScore > best;
    if (isRecord) localStorage.setItem('math-best', String(mathScore));
    playGameSfx(isRecord || mathScore > 0 ? 'win' : 'lose');
    container.innerHTML = `
        <div style="text-align:center; padding: 30px;">
            <div style="font-size:4em; margin-bottom:15px;">${isRecord ? '🏅' : '🏆'}</div>
            <h3 style="font-size:1.8em; color:#2c3e50; margin-bottom:10px;">Time's Up!</h3>
            <p style="font-size:1.3em; color:#7f8c8d; margin-bottom:12px;">You scored <strong style="color:#0f766e;">${mathScore}</strong> out of <strong>${Math.max(0, mathQuestionCount - 1)}</strong> questions.</p>
            <p style="color:#7f8c8d; margin-bottom:12px;">${isRecord ? 'New best score!' : `Best: ${Math.max(best, mathScore)}`} · Best streak ${mathBestStreak}</p>
            <p style="color:#7f8c8d; margin-bottom:12px;">Missed types: ${Object.keys(mathMissedTypes).length ? Object.entries(mathMissedTypes).map(([type, count]) => `${type} (${count})`).join(', ') : 'None'}</p>
            ${learningRewardHtml(mathScore, Math.max(1, mathQuestionCount - 1))}
            <button class="btn" onclick="initMathChallenge()">Play Again</button>
            ${reviewMissedButton('math', 'startMathRound(true)')}
        </div>
    `;
}

// ============= STICK MAN FIGHTER =============
const stickFightConfig = {
    width: 720,
    height: 320,
    groundY: 270,
    gravity: 0.7,
    moveSpeed: 4.6,
    cpuMoveSpeedMultiplier: 0.55,
    cpuActionCooldownMultiplier: 2.1,
    jumpVelocity: -15.2,
    flightCeiling: 72,
    flightLift: 0.48,
    flightMaxRiseSpeed: -3.8,
    flightHoverSpeed: -1.8,
    flightActivationFrames: 6,
    maxHealth: 100,
    maxEnergy: 100,
    shieldDamageMultiplier: 0.25,
    shieldKnockbackMultiplier: 0.35,
    roundTime: 180
};

const stickFightDifficultyConfig = {
    easy: {
        label: 'Easy',
        cpuHealthMultiplier: 0.88,
        cpuDamageMultiplier: 0.78,
        moveThreshold: 76,
        specialDistance: 245,
        specialChance: 0.14,
        finisherChance: 0.22,
        meleeRange: 60,
        meleeChance: 0.72,
        kickChance: 0.2,
        uppercutChance: 0.28,
        dashRange: 110,
        dashChance: 0.08,
        jumpChance: 0.006,
        actionCooldowns: { special: 42, melee: 28, dash: 34, jump: 20 }
    },
    intermediate: {
        label: 'Intermediate',
        cpuHealthMultiplier: 1,
        cpuDamageMultiplier: 1,
        moveThreshold: 56,
        specialDistance: 210,
        specialChance: 0.3,
        finisherChance: 0.45,
        meleeRange: 70,
        meleeChance: 1,
        kickChance: 0.35,
        uppercutChance: 0.5,
        dashRange: 130,
        dashChance: 0.18,
        jumpChance: 0.014,
        actionCooldowns: { special: 28, melee: 18, dash: 24, jump: 14 }
    },
    advanced: {
        label: 'Advanced',
        cpuHealthMultiplier: 1.12,
        cpuDamageMultiplier: 1.14,
        moveThreshold: 42,
        specialDistance: 170,
        specialChance: 0.4,
        finisherChance: 0.62,
        meleeRange: 82,
        meleeChance: 1,
        kickChance: 0.46,
        uppercutChance: 0.62,
        dashRange: 150,
        dashChance: 0.28,
        jumpChance: 0.024,
        actionCooldowns: { special: 18, melee: 12, dash: 16, jump: 10 }
    }
};

const stickFightCharacters = {
    goku: {
        name: 'Ren Kai',
        subtitle: 'Dawn Wave • Gathered Star',
        color: '#2563eb',
        accent: '#f59e0b',
        aura: 'rgba(96, 165, 250, 0.35)',
        glow: 'rgba(191, 219, 254, 0.9)',
        attacks: { skill1: 'kamehameha', skill2: 'spiritbomb' },
        labels: { skill1: 'Dawn Wave', skill2: 'Gathered Star' }
    },
    vegeta: {
        name: 'Kael Voss',
        subtitle: 'Pride Lance • Burst Star',
        color: '#7c3aed',
        accent: '#f472b6',
        aura: 'rgba(192, 132, 252, 0.34)',
        glow: 'rgba(233, 213, 255, 0.9)',
        attacks: { skill1: 'galickgun', skill2: 'bigbang' },
        labels: { skill1: 'Pride Lance', skill2: 'Burst Star' }
    },
    gohan: {
        name: 'Soren Vale',
        subtitle: 'Scholar Beam • Dawn Surge',
        color: '#15803d',
        accent: '#f8fafc',
        aura: 'rgba(74, 222, 128, 0.34)',
        glow: 'rgba(220, 252, 231, 0.9)',
        attacks: { skill1: 'masenko', skill2: 'superkamehameha' },
        labels: { skill1: 'Scholar Beam', skill2: 'Dawn Surge' }
    },
    piccolo: {
        name: 'Orin Quill',
        subtitle: 'Spiral Lance • Orbit Mines',
        color: '#166534',
        accent: '#facc15',
        aura: 'rgba(132, 204, 22, 0.34)',
        glow: 'rgba(236, 252, 203, 0.9)',
        attacks: { skill1: 'specialbeamcannon', skill2: 'hellzonegrenade' },
        labels: { skill1: 'Spiral Lance', skill2: 'Orbit Mines' }
    },
    trunks: {
        name: 'Lior Ash',
        subtitle: 'Ember Point • White Flare',
        color: '#0f766e',
        accent: '#c4b5fd',
        aura: 'rgba(45, 212, 191, 0.34)',
        glow: 'rgba(204, 251, 241, 0.9)',
        attacks: { skill1: 'burningattack', skill2: 'finalflash' },
        labels: { skill1: 'Ember Point', skill2: 'White Flare' }
    },
    frieza: {
        name: 'Vesper Lane',
        subtitle: 'Needle Ray • Pale Sphere',
        color: '#9333ea',
        accent: '#f5d0fe',
        aura: 'rgba(217, 70, 239, 0.3)',
        glow: 'rgba(250, 232, 255, 0.9)',
        attacks: { skill1: 'deathbeam', skill2: 'deathball' },
        labels: { skill1: 'Needle Ray', skill2: 'Pale Sphere' }
    },
    broly: {
        name: 'Bram Holt',
        subtitle: 'Wild Cannon • Titan Meteor',
        color: '#15803d',
        accent: '#fde047',
        aura: 'rgba(34, 197, 94, 0.4)',
        glow: 'rgba(254, 249, 195, 0.95)',
        attacks: { skill1: 'erasercannon', skill2: 'giganticmeteor' },
        labels: { skill1: 'Wild Cannon', skill2: 'Titan Meteor' }
    },
    android18: {
        name: 'Mira Sol',
        subtitle: 'Razor Disc • Energy Barrage',
        color: '#be185d',
        accent: '#f8fafc',
        aura: 'rgba(244, 114, 182, 0.34)',
        glow: 'rgba(251, 207, 232, 0.95)',
        attacks: { skill1: 'kamehameha', skill2: 'spiritbomb' },
        labels: { skill1: 'Razor Disc', skill2: 'Energy Barrage' }
    },
    android17: {
        name: 'Niko Sol',
        subtitle: 'Energy Wave • Barrier Burst',
        color: '#1d4ed8',
        accent: '#f97316',
        aura: 'rgba(96, 165, 250, 0.34)',
        glow: 'rgba(191, 219, 254, 0.95)',
        attacks: { skill1: 'galickgun', skill2: 'bigbang' },
        labels: { skill1: 'Energy Wave', skill2: 'Barrier Burst' }
    },
    krillin: {
        name: 'Pim Reed',
        subtitle: 'Razor Disc • Flash Burst',
        color: '#b45309',
        accent: '#fef3c7',
        aura: 'rgba(251, 191, 36, 0.3)',
        glow: 'rgba(254, 243, 199, 0.95)',
        attacks: { skill1: 'kamehameha', skill2: 'masenko' },
        labels: { skill1: 'Razor Disc', skill2: 'Flash Burst' }
    },
    cell: {
        name: 'Cinder Holt',
        subtitle: 'Spiral Lance • Dawn Surge',
        color: '#166534',
        accent: '#84cc16',
        aura: 'rgba(132, 204, 22, 0.34)',
        glow: 'rgba(217, 249, 157, 0.95)',
        attacks: { skill1: 'specialbeamcannon', skill2: 'superkamehameha' },
        labels: { skill1: 'Spiral Lance', skill2: 'Dawn Surge' }
    },
    majinbuu: {
        name: 'Puff Marsh',
        subtitle: 'Sugar Ray • Rose Burst',
        color: '#be185d',
        accent: '#f9a8d4',
        aura: 'rgba(244, 114, 182, 0.38)',
        glow: 'rgba(251, 207, 232, 0.95)',
        attacks: { skill1: 'deathbeam', skill2: 'spiritbomb' },
        labels: { skill1: 'Sugar Ray', skill2: 'Rose Burst' }
    },
    android16: {
        name: 'Holt Frame',
        subtitle: 'Twin Flash • Shoulder Burst',
        color: '#15803d',
        accent: '#fb923c',
        aura: 'rgba(74, 222, 128, 0.34)',
        glow: 'rgba(187, 247, 208, 0.95)',
        attacks: { skill1: 'galickgun', skill2: 'bigbang' },
        labels: { skill1: 'Twin Flash', skill2: 'Shoulder Burst' }
    }
};

const stickFightCast = {
    goku: 'ren_kai',
    vegeta: 'kael_voss',
    piccolo: 'orin_quill',
    frieza: 'vesper_lane',
    android18: 'mira_sol'
};

function stickFightPortraitUrl(characterKey) {
    const castId = stickFightCast[characterKey];
    return castId ? `assets/arena/${castId}.webp` : '';
}

function getStickFightCharacterOptions(selectedKey) {
    return Object.entries(stickFightCharacters)
        .map(([key, character]) => `<option value="${key}"${key === selectedKey ? ' selected' : ''}>${character.name}</option>`)
        .join('');
}

function stickFightWants3D(mode) {
    if (mode === 'stick') return false;
    if (mode === '3d') return true;
    const memory = navigator.deviceMemory;
    const cores = navigator.hardwareConcurrency;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (memory && memory <= 2) return false;
    if (cores && cores <= 2 && coarse) return false;
    try {
        const probe = document.createElement('canvas');
        return !!(probe.getContext('webgl') || probe.getContext('experimental-webgl'));
    } catch {
        return false;
    }
}

function stickFight3DSnapshot() {
    return {
        roundActive: stickFightState.roundActive,
        winnerId: stickFightState.winnerId,
        loserId: stickFightState.loserId,
        groundY: stickFightConfig.groundY,
        fighters: stickFightState.fighters.map(fighter => {
            const attack = getStickFightAttackDefinition(fighter.attackType);
            return {
                id: fighter.id,
                characterKey: fighter.characterKey,
                x: fighter.x,
                y: fighter.y,
                vx: fighter.vx,
                facing: fighter.facing,
                attackType: fighter.attackType,
                attackTimer: fighter.attackTimer,
                attackDuration: attack?.timer || 0,
                projectile: !!attack?.projectile,
                hitFlash: fighter.hitFlash,
                shielding: fighter.shielding
            };
        })
    };
}

async function ensureStickFight3D() {
    if (!stickFightState) return null;
    if (stickFightState.view3d) return stickFightState.view3d;
    if (stickFightState.view3dLoading) return stickFightState.view3dLoading;
    stickFightState.view3dLoading = import('./stickfight-3d.js?v=1').then(async mod => {
        if (!stickFightState) return null;
        if (!mod.canUseWebGL()) throw new Error('WebGL unavailable');
        const view = mod.createStickFight3D(stickFightState.arena, stickFightState.canvas);
        stickFightState.view3d = view;
        await view.syncSelections(stickFightState.characterSelections);
        if (stickFightState) {
            stickFightState.use3d = true;
            resizeStickFightCanvas();
        }
        return view;
    }).catch(error => {
        console.warn('Stick Man Fighter 3D mode unavailable; using stick figures.', error);
        if (stickFightState) {
            stickFightState.use3d = false;
            stickFightState.renderMode = 'stick';
            stickFightState.view3dLoading = null;
            setStickFightStatus('3D fighters could not load, so stick figures are on.');
            syncStickFightUi();
            drawStickFight();
        }
        return null;
    });
    return stickFightState.view3dLoading;
}

function disposeStickFight3D() {
    if (!stickFightState?.view3d) return;
    stickFightState.view3d.dispose();
    stickFightState.view3d = null;
    stickFightState.view3dLoading = null;
    stickFightState.use3d = false;
}

function setStickFightRenderMode(mode) {
    if (!stickFightState || !['auto', 'stick', '3d'].includes(mode)) return;
    stickFightState.renderMode = mode;
    localStorage.setItem('stickfight-render', mode);
    const wants3d = stickFightWants3D(mode);
    if (!wants3d) {
        disposeStickFight3D();
        syncStickFightUi();
        drawStickFight();
        return;
    }
    syncStickFightUi();
    setStickFightStatus('Loading 3D fighters…');
    ensureStickFight3D().then(view => {
        if (!stickFightState || !view) return;
        setStickFightStatus(stickFightState.roundActive ? stickFightState.statusText || 'Fight!' : 'Pick a mode and start the match.');
        drawStickFight();
    });
}

const stickFightAttackConfig = {
    punch: { timer: 12, cooldown: 20, activeWindow: [3, 8], reach: 58, verticalReach: 70, damage: 8, energyGain: 8, knockbackX: 14, knockbackY: -2, moveScale: 0.55, drawOffset: 12, armY: -24, legY: 16, trailWidth: 7, effectColor: 'rgba(239, 68, 68, 0.45)' },
    kick: { timer: 18, cooldown: 30, activeWindow: [6, 13], reach: 74, verticalReach: 70, damage: 12, energyGain: 12, knockbackX: 22, knockbackY: -4, moveScale: 0.55, drawOffset: 18, armY: -18, legY: 6, trailWidth: 9, effectColor: 'rgba(249, 115, 22, 0.45)' },
    uppercut: { timer: 20, cooldown: 36, activeWindow: [7, 13], reach: 62, verticalReach: 88, damage: 16, energyGain: 16, knockbackX: 16, knockbackY: -11, moveScale: 0.35, drawOffset: 10, armY: -48, legY: 10, trailWidth: 8, effectColor: 'rgba(168, 85, 247, 0.45)' },
    dash: { timer: 24, cooldown: 42, activeWindow: [9, 17], reach: 98, verticalReach: 76, damage: 18, energyGain: 18, knockbackX: 28, knockbackY: -6, moveScale: 0.25, drawOffset: 24, armY: -26, legY: 2, trailWidth: 10, effectColor: 'rgba(14, 165, 233, 0.42)', lungeSpeed: 6.4 },
    kamehameha: { timer: 32, cooldown: 96, projectile: true, energyCost: 35, projectileSpeed: 10.2, radius: 15, damage: 20, knockbackX: 24, knockbackY: -7, effectColor: 'rgba(56, 189, 248, 0.95)', glowColor: 'rgba(186, 230, 253, 0.98)', trailWidth: 12, spawnOffset: 36, originY: 42, sprite: 'beam', burstCount: 16 },
    spiritbomb: { timer: 42, cooldown: 156, projectile: true, energyCost: 55, projectileSpeed: 5.7, radius: 24, damage: 30, knockbackX: 28, knockbackY: -10, effectColor: 'rgba(74, 222, 128, 0.96)', glowColor: 'rgba(220, 252, 231, 0.98)', trailWidth: 16, spawnOffset: 12, originY: 84, sprite: 'orb', burstCount: 22 },
    galickgun: { timer: 30, cooldown: 94, projectile: true, energyCost: 35, projectileSpeed: 10.8, radius: 15, damage: 19, knockbackX: 22, knockbackY: -6, effectColor: 'rgba(168, 85, 247, 0.96)', glowColor: 'rgba(233, 213, 255, 0.98)', trailWidth: 12, spawnOffset: 34, originY: 40, sprite: 'beam', burstCount: 15 },
    bigbang: { timer: 38, cooldown: 148, projectile: true, energyCost: 55, projectileSpeed: 6.6, radius: 22, damage: 28, knockbackX: 26, knockbackY: -9, effectColor: 'rgba(251, 191, 36, 0.98)', glowColor: 'rgba(254, 240, 138, 0.98)', trailWidth: 15, spawnOffset: 20, originY: 58, sprite: 'orb', burstCount: 20 }
};

Object.assign(stickFightAttackConfig, {
    masenko: { ...stickFightAttackConfig.kamehameha, damage: 22, effectColor: 'rgba(250, 204, 21, 0.96)', glowColor: 'rgba(254, 249, 195, 0.98)' },
    superkamehameha: { ...stickFightAttackConfig.spiritbomb, damage: 32, effectColor: 'rgba(96, 165, 250, 0.98)', glowColor: 'rgba(219, 234, 254, 0.98)' },
    specialbeamcannon: { ...stickFightAttackConfig.galickgun, damage: 23, effectColor: 'rgba(132, 204, 22, 0.96)', glowColor: 'rgba(236, 252, 203, 0.98)' },
    hellzonegrenade: { ...stickFightAttackConfig.bigbang, damage: 30, effectColor: 'rgba(190, 242, 100, 0.98)', glowColor: 'rgba(247, 254, 231, 0.98)' },
    burningattack: { ...stickFightAttackConfig.galickgun, damage: 21, effectColor: 'rgba(45, 212, 191, 0.96)', glowColor: 'rgba(204, 251, 241, 0.98)' },
    finalflash: { ...stickFightAttackConfig.bigbang, damage: 34, effectColor: 'rgba(250, 204, 21, 0.98)', glowColor: 'rgba(254, 249, 195, 0.98)' },
    deathbeam: { ...stickFightAttackConfig.galickgun, damage: 22, effectColor: 'rgba(217, 70, 239, 0.98)', glowColor: 'rgba(250, 232, 255, 0.98)' },
    deathball: { ...stickFightAttackConfig.spiritbomb, damage: 34, effectColor: 'rgba(126, 34, 206, 0.98)', glowColor: 'rgba(245, 208, 254, 0.98)' },
    erasercannon: { ...stickFightAttackConfig.kamehameha, damage: 24, effectColor: 'rgba(34, 197, 94, 0.98)', glowColor: 'rgba(220, 252, 231, 0.98)' },
    giganticmeteor: { ...stickFightAttackConfig.spiritbomb, damage: 36, effectColor: 'rgba(234, 179, 8, 0.98)', glowColor: 'rgba(254, 249, 195, 0.98)' }
});

let stickFightState = null;
const stickFightAudio = {
    context: null,
    master: null,
    musicGain: null,
    musicTimer: null,
    musicStep: 0,
    musicEnabled: localStorage.getItem('stickfight-music') !== 'off',
    sfxEnabled: localStorage.getItem('stickfight-sfx') !== 'off'
};

function ensureStickFightAudio() {
    if (!stickFightAudio.context) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return false;
        stickFightAudio.context = new AudioContextClass();
        stickFightAudio.master = stickFightAudio.context.createGain();
        stickFightAudio.master.gain.value = 0.18;
        stickFightAudio.master.connect(stickFightAudio.context.destination);
        stickFightAudio.musicGain = stickFightAudio.context.createGain();
        stickFightAudio.musicGain.gain.value = 0.22;
        stickFightAudio.musicGain.connect(stickFightAudio.master);
    }
    if (stickFightAudio.context.state === 'suspended') stickFightAudio.context.resume();
    return true;
}

function playStickFightTone(frequency, duration, type = 'square', volume = 0.12, delay = 0, endFrequency = frequency) {
    if (!stickFightAudio.sfxEnabled || (window.GameSfx && window.GameSfx.isMuted()) || !ensureStickFightAudio()) return;
    const context = stickFightAudio.context;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain);
    gain.connect(stickFightAudio.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
}

function playStickFightNoise(duration = 0.08, volume = 0.14, filterFrequency = 900) {
    if (!stickFightAudio.sfxEnabled || (window.GameSfx && window.GameSfx.isMuted()) || !ensureStickFightAudio()) return;
    const context = stickFightAudio.context;
    const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    filter.type = 'bandpass';
    filter.frequency.value = filterFrequency;
    filter.Q.value = 1.2;
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    source.buffer = buffer;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(stickFightAudio.master);
    source.start();
}

function playStickFightSfx(type) {
    if (type === 'punch') {
        playStickFightTone(180, 0.12, 'sine', 0.2, 0, 62);
        playStickFightNoise(0.06, 0.11, 1500);
    }
    if (type === 'kick') {
        playStickFightTone(125, 0.18, 'sine', 0.22, 0, 42);
        playStickFightNoise(0.1, 0.14, 700);
    }
    if (type === 'uppercut') {
        playStickFightTone(150, 0.24, 'sawtooth', 0.16, 0, 620);
        playStickFightNoise(0.08, 0.08, 1800);
    }
    if (type === 'dash') {
        playStickFightNoise(0.22, 0.09, 500);
        playStickFightTone(70, 0.2, 'sine', 0.12, 0, 180);
    }
    if (type === 'special') {
        playStickFightTone(180, 0.38, 'sine', 0.12, 0, 520);
        playStickFightTone(270, 0.3, 'triangle', 0.08, 0.08, 760);
        playStickFightNoise(0.18, 0.06, 2400);
    }
    if (type === 'hit') {
        playStickFightTone(230, 0.14, 'sine', 0.18, 0, 70);
        playStickFightNoise(0.08, 0.13, 1200);
    }
    if (type === 'projectile-hit') {
        playStickFightTone(130, 0.4, 'sine', 0.2, 0, 35);
        playStickFightTone(360, 0.22, 'triangle', 0.1, 0.04, 90);
        playStickFightNoise(0.2, 0.12, 1000);
    }
    if (type === 'shield') {
        playStickFightTone(420, 0.16, 'triangle', 0.14, 0, 680);
        playStickFightNoise(0.06, 0.08, 2800);
    }
    if (type === 'ko') {
        playStickFightTone(280, 0.22, 'sawtooth', 0.14, 0, 90);
        playStickFightTone(150, 0.52, 'sine', 0.2, 0.12, 38);
        playStickFightNoise(0.28, 0.14, 650);
    }
}

function playStickFightMusicVoice(frequency, duration, type, volume, delay = 0) {
    const context = stickFightAudio.context;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain);
    gain.connect(stickFightAudio.musicGain);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
}

function scheduleStickFightMusic() {
    if (!stickFightAudio.musicEnabled || (window.GameSfx && window.GameSfx.isMuted()) || !ensureStickFightAudio() || stickFightAudio.musicTimer) return;
    const bassNotes = [73.42, 73.42, 87.31, 65.41, 73.42, 73.42, 98, 65.41];
    const melody = [293.66, 349.23, 440, 523.25, 440, 349.23, 293.66, 261.63];
    const playNote = () => {
        if (!stickFightAudio.musicEnabled || (window.GameSfx && window.GameSfx.isMuted())) return;
        const step = stickFightAudio.musicStep % bassNotes.length;
        playStickFightMusicVoice(bassNotes[step], 0.42, 'sawtooth', 0.11);
        playStickFightMusicVoice(melody[step], 0.22, 'square', 0.045);
        if (step % 2 === 0) {
            playStickFightMusicVoice(melody[step] / 2, 0.16, 'triangle', 0.06, 0.12);
            playStickFightNoise(0.035, 0.025, 4200);
        }
        stickFightAudio.musicStep++;
    };
    playNote();
    stickFightAudio.musicTimer = setInterval(playNote, 250);
}

function stopStickFightMusic() {
    if (stickFightAudio.musicTimer) clearInterval(stickFightAudio.musicTimer);
    stickFightAudio.musicTimer = null;
}

function toggleStickFightAudio(kind) {
    ensureStickFightAudio();
    if (kind === 'music') {
        stickFightAudio.musicEnabled = !stickFightAudio.musicEnabled;
        localStorage.setItem('stickfight-music', stickFightAudio.musicEnabled ? 'on' : 'off');
        if (stickFightAudio.musicEnabled) scheduleStickFightMusic();
        else stopStickFightMusic();
    } else {
        stickFightAudio.sfxEnabled = !stickFightAudio.sfxEnabled;
        localStorage.setItem('stickfight-sfx', stickFightAudio.sfxEnabled ? 'on' : 'off');
    }
    syncStickFightUi();
}

function initStickFight() {
    stopStickFight();

    const container = document.getElementById('game-stickfight');
    if (!container) return;

    container.innerHTML = `
        <div class="stickfight-shell" id="stickfight-shell">
            <div class="stickfight-toolbar">
                <div class="stickfight-mode-group">
                    <span class="stickfight-difficulty-label">Player 1</span>
                    <button class="btn mode-btn active" id="stickfight-p1-human" onclick="setStickFightControl('p1', 'human')">Human</button>
                    <button class="btn mode-btn" id="stickfight-p1-cpu" onclick="setStickFightControl('p1', 'cpu')">CPU</button>
                    <span class="stickfight-difficulty-label">Player 2</span>
                    <button class="btn mode-btn" id="stickfight-p2-human" onclick="setStickFightControl('p2', 'human')">Human</button>
                    <button class="btn mode-btn active" id="stickfight-p2-cpu" onclick="setStickFightControl('p2', 'cpu')">CPU</button>
                </div>
                <div class="stickfight-character-group">
                    <img class="stickfight-portrait" id="stickfight-p1-portrait" alt="" width="44" height="44" hidden>
                    <label for="stickfight-p1-character">P1 Fighter</label>
                    <select id="stickfight-p1-character" onchange="setStickFightCharacter('p1', this.value)">${getStickFightCharacterOptions('goku')}</select>
                    <img class="stickfight-portrait" id="stickfight-p2-portrait" alt="" width="44" height="44" hidden>
                    <label for="stickfight-p2-character">P2 Fighter</label>
                    <select id="stickfight-p2-character" onchange="setStickFightCharacter('p2', this.value)">${getStickFightCharacterOptions('vegeta')}</select>
                </div>
                <div class="stickfight-mode-group" id="stickfight-render-group">
                    <span class="stickfight-difficulty-label">Fighters</span>
                    <button class="btn mode-btn" id="stickfight-render-auto" onclick="setStickFightRenderMode('auto')">Auto</button>
                    <button class="btn mode-btn" id="stickfight-render-3d" onclick="setStickFightRenderMode('3d')">3D fighters</button>
                    <button class="btn mode-btn" id="stickfight-render-stick" onclick="setStickFightRenderMode('stick')">Stick figures</button>
                </div>
                <div class="stickfight-difficulty-group" id="stickfight-difficulty-group">
                    <span class="stickfight-difficulty-label">CPU Level</span>
                    <button class="btn mode-btn" id="stickfight-difficulty-easy" onclick="setStickFightDifficulty('easy')">Easy</button>
                    <button class="btn mode-btn active" id="stickfight-difficulty-intermediate" onclick="setStickFightDifficulty('intermediate')">Intermediate</button>
                    <button class="btn mode-btn" id="stickfight-difficulty-advanced" onclick="setStickFightDifficulty('advanced')">Advanced</button>
                </div>
                <button class="btn" id="stickfight-mobile-toggle" onclick="toggleStickFightMobileMode()">📱 Mobile Mode</button>
                <button class="btn" id="stickfight-fullscreen-toggle" onclick="toggleStickFightFullscreen()">⛶ Full Screen</button>
                <button class="btn audio-toggle" id="stickfight-music-toggle" onclick="toggleStickFightAudio('music')" aria-label="Toggle background music"></button>
                <button class="btn audio-toggle" id="stickfight-sfx-toggle" onclick="toggleStickFightAudio('sfx')" aria-label="Toggle fighting sound effects"></button>
                <button class="btn" onclick="startStickFightRound()">Start Match</button>
            </div>
            <div class="stickfight-health">
                <div class="fighter-panel">
                    <div class="fighter-name" id="stickfight-p1-name">Ren Kai</div>
                    <div class="fighter-subtitle" id="stickfight-p1-subtitle">Dawn Wave • Gathered Star</div>
                    <div class="bar-label"><span>Blood</span><span id="stickfight-p1-health-value">100 / 100</span></div>
                    <div class="health-bar"><div class="health-fill" id="stickfight-p1-health" style="width: 100%"></div></div>
                    <div class="bar-label"><span>Energy</span><span id="stickfight-p1-energy-value">100 / 100</span></div>
                    <div class="energy-bar"><div class="energy-fill" id="stickfight-p1-energy" style="width: 100%"></div></div>
                    <div class="fighter-guard" id="stickfight-p1-guard">Guard ready</div>
                </div>
                <div class="fighter-panel right">
                    <div class="fighter-name" id="stickfight-p2-name">Kael Voss CPU</div>
                    <div class="fighter-subtitle" id="stickfight-p2-subtitle">Pride Lance • Burst Star</div>
                    <div class="bar-label"><span>Blood</span><span id="stickfight-p2-health-value">100 / 100</span></div>
                    <div class="health-bar"><div class="health-fill" id="stickfight-p2-health" style="width: 100%"></div></div>
                    <div class="bar-label"><span>Energy</span><span id="stickfight-p2-energy-value">100 / 100</span></div>
                    <div class="energy-bar"><div class="energy-fill" id="stickfight-p2-energy" style="width: 100%"></div></div>
                    <div class="fighter-guard" id="stickfight-p2-guard">Guard ready</div>
                </div>
            </div>
            <div class="stickfight-status" id="stickfight-status">Pick a mode and start the match.</div>
            <div class="stickfight-arena">
                <canvas id="stickfight-canvas" class="stickfight-canvas" width="720" height="320"></canvas>
            </div>
            <div class="score-display">
                Player 1 Wins: <span id="stickfight-score-p1">0</span> | Opponent Wins: <span id="stickfight-score-p2">0</span> | Draws: <span id="stickfight-score-draw">0</span>
            </div>
            <div class="stickfight-controls">
                <div class="stickfight-control-card">
                    <strong>Player 1</strong>
                    <span id="stickfight-p1-controls">Move: A / D<br>Hold W: Fly<br>Hold S: Shield<br>Punch: F<br>Kick: G<br>Uppercut: R<br>Dash Strike: T<br>Dawn Wave: Y<br>Gathered Star: U</span>
                </div>
                <div class="stickfight-control-card">
                    <strong id="stickfight-opponent-title">Kael Voss CPU</strong>
                    <span id="stickfight-opponent-controls">Kael now counters with punches, kicks, uppercuts, dash strikes, Pride Lance, Burst Star, and shields.</span>
                </div>
            </div>
            <div class="stickfight-mobile-panel" id="stickfight-mobile-panel">
                <div class="stickfight-mobile-hint" id="stickfight-mobile-hint">Touch the buttons to move and attack. Swipe left or right in the arena to dash, swipe up to jump, and double tap for an uppercut.</div>
                <div class="stickfight-mobile-layout">
                    <div class="stickfight-mobile-pad">
                        <button class="stickfight-touch-btn" data-stickfight-input="left">←</button>
                        <button class="stickfight-touch-btn" data-stickfight-input="jump">↑</button>
                        <button class="stickfight-touch-btn" data-stickfight-input="right">→</button>
                    </div>
                    <div class="stickfight-mobile-actions">
                        <button class="stickfight-touch-btn attack" data-stickfight-attack="punch">Punch</button>
                        <button class="stickfight-touch-btn attack" data-stickfight-attack="kick">Kick</button>
                        <button class="stickfight-touch-btn attack special" data-stickfight-attack="uppercut">Uppercut</button>
                        <button class="stickfight-touch-btn attack special" data-stickfight-attack="dash">Dash Strike</button>
                        <button class="stickfight-touch-btn attack special" id="stickfight-mobile-skill1" data-stickfight-attack="kamehameha">Dawn Wave</button>
                        <button class="stickfight-touch-btn attack special" id="stickfight-mobile-skill2" data-stickfight-attack="spiritbomb">Gathered Star</button>
                        <button class="stickfight-touch-btn shield" data-stickfight-input="shield">Hold Shield</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    const canvas = document.getElementById('stickfight-canvas');
    const shell = document.getElementById('stickfight-shell');
    const arena = shell?.querySelector('.stickfight-arena') || null;
    stickFightState = {
        mode: 'single',
        controlModes: { p1: 'human', p2: 'cpu' },
        characterSelections: { p1: 'goku', p2: 'vegeta' },
        shell,
        arena,
        canvas,
        ctx: canvas.getContext('2d'),
        inputs: {
            p1: { left: false, right: false, jump: false, shield: false },
            p2: { left: false, right: false, jump: false, shield: false }
        },
        roundActive: false,
        timeLeft: stickFightConfig.roundTime,
        aiActionCooldown: 0,
        difficulty: 'intermediate',
        fighters: [],
        projectiles: [],
        effects: [],
        loop: null,
        victoryLoop: null,
        matchResult: null,
        winnerId: null,
        loserId: null,
        endingFall: false,
        victoryFrame: 0,
        keydown: null,
        keyup: null,
        mobileMode: shouldEnableStickFightMobileMode(),
        cleanup: [],
        tapTimeout: null,
        gestureMoveTimeout: null,
        touchGesture: null,
        pseudoFullscreen: false,
        renderScale: { x: 1, y: 1 },
        renderMode: localStorage.getItem('stickfight-render') || 'auto',
        use3d: false,
        view3d: null,
        view3dLoading: null,
        statusText: ''
    };

    stickFightState.keydown = handleStickFightKeyDown;
    stickFightState.keyup = handleStickFightKeyUp;
    document.addEventListener('keydown', stickFightState.keydown);
    document.addEventListener('keyup', stickFightState.keyup);
    bindStickFightMobileControls();
    bindStickFightViewport();

    updateStickFightScoreboard();
    syncStickFightUi();
    setStickFightMode('single');
    resizeStickFightCanvas();
    if (stickFightWants3D(stickFightState.renderMode)) {
        setStickFightRenderMode(stickFightState.renderMode);
    }
}

function shouldEnableStickFightMobileMode() {
    return typeof window !== 'undefined' && (
        window.matchMedia?.('(max-width: 768px)').matches ||
        window.matchMedia?.('(pointer: coarse)').matches ||
        'ontouchstart' in window
    );
}

function shouldUseStickFightPhoneMatchLayout() {
    return typeof window !== 'undefined'
        && !!stickFightState?.roundActive
        && !!window.matchMedia?.('(max-width: 900px), (max-height: 500px)').matches;
}

function syncStickFightMatchLayout() {
    const modal = document.getElementById('modal-stickfight');
    const active = shouldUseStickFightPhoneMatchLayout();
    if (modal) modal.classList.toggle('stickfight-match-active', active);
    if (stickFightState?.shell) stickFightState.shell.classList.toggle('stickfight-phone-match', active);
    document.body.classList.toggle('stickfight-phone-match', active);
    if (!active && modal) {
        modal.scrollTop = 0;
        const content = modal.querySelector('.modal-content');
        if (content) content.scrollTop = 0;
    }
    resizeStickFightCanvas();
}

function setStickFightMode(mode) {
    if (!stickFightState) return;
    stickFightState.controlModes = mode === 'duo'
        ? { p1: 'human', p2: 'human' }
        : { p1: 'human', p2: 'cpu' };
    stickFightState.mode = mode;

    syncStickFightUi();
    prepareStickFightRound();
}

function setStickFightControl(playerId, controlMode) {
    if (!stickFightState || !['p1', 'p2'].includes(playerId) || !['human', 'cpu'].includes(controlMode)) return;
    stickFightState.controlModes[playerId] = controlMode;
    stickFightState.mode = stickFightState.controlModes.p2 === 'cpu' && stickFightState.controlModes.p1 === 'human'
        ? 'single'
        : 'custom';
    syncStickFightUi();
    prepareStickFightRound();
}

function setStickFightCharacter(playerId, characterKey) {
    if (!stickFightState || !['p1', 'p2'].includes(playerId) || !stickFightCharacters[characterKey]) return;
    stickFightState.characterSelections[playerId] = characterKey;
    syncStickFightUi();
    prepareStickFightRound();
    if (stickFightState.view3d) {
        stickFightState.view3d.syncSelections(stickFightState.characterSelections).then(() => drawStickFight());
    }
}

function isStickFightCpu(playerId) {
    return stickFightState?.controlModes?.[playerId] === 'cpu';
}

function setStickFightDifficulty(level) {
    if (!stickFightState || !stickFightDifficultyConfig[level]) return;
    stickFightState.difficulty = level;
    syncStickFightUi();
    if (isStickFightCpu('p1') || isStickFightCpu('p2')) {
        prepareStickFightRound();
    }
}

function resetStickFightRoundState() {
    if (!stickFightState) return;

    if (stickFightState.victoryLoop) clearInterval(stickFightState.victoryLoop);
    stickFightState.victoryLoop = null;
    stickFightState.matchResult = null;
    stickFightState.winnerId = null;
    stickFightState.loserId = null;
    stickFightState.endingFall = false;
    stickFightState.victoryFrame = 0;
    stickFightState.timeLeft = stickFightConfig.roundTime;
    stickFightState.roundActive = false;
    stickFightState.inputs.p1 = { left: false, right: false, jump: false, shield: false };
    stickFightState.inputs.p2 = { left: false, right: false, jump: false, shield: false };
    if (stickFightState.tapTimeout) clearTimeout(stickFightState.tapTimeout);
    if (stickFightState.gestureMoveTimeout) clearTimeout(stickFightState.gestureMoveTimeout);
    stickFightState.tapTimeout = null;
    stickFightState.gestureMoveTimeout = null;
    stickFightState.touchGesture = null;
    stickFightState.projectiles = [];
    stickFightState.effects = [];
    const difficulty = getStickFightDifficultyProfile();
    const p1CharacterKey = stickFightState.characterSelections.p1;
    const p2CharacterKey = stickFightState.characterSelections.p2;
    stickFightState.fighters = [
        createStickFighter('p1', p1CharacterKey, 150, { left: 'KeyA', right: 'KeyD', jump: 'KeyW', shield: 'KeyS', punch: 'KeyF', kick: 'KeyG', uppercut: 'KeyR', dash: 'KeyT', skill1: 'KeyY', skill2: 'KeyU' }, isStickFightCpu('p1')
            ? { healthMultiplier: difficulty.cpuHealthMultiplier, damageMultiplier: difficulty.cpuDamageMultiplier }
            : {}),
        createStickFighter('p2', p2CharacterKey, 570, { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', shield: 'ShiftRight', punch: 'Slash', kick: 'Period', uppercut: 'Comma', dash: 'Semicolon', skill1: 'KeyK', skill2: 'KeyL' }, isStickFightCpu('p2')
            ? { healthMultiplier: difficulty.cpuHealthMultiplier, damageMultiplier: difficulty.cpuDamageMultiplier }
            : {})
    ];

    if (stickFightState.loop) clearInterval(stickFightState.loop);
    stickFightState.loop = null;
    window.stickFightInterval = null;

    updateStickFightHud();
    drawStickFight();
}

function prepareStickFightRound() {
    if (!stickFightState) return;
    resetStickFightRoundState();
    setStickFightStatus('Pick a mode and start the match.');
    syncStickFightMatchLayout();
}

function startStickFightRound() {
    if (!stickFightState) return;
    resetStickFightRoundState();
    stickFightState.roundActive = true;
    stickFightState.loop = setInterval(updateStickFight, 1000 / 60);
    window.stickFightInterval = stickFightState.loop;

    updateStickFightHud();
    const difficulty = getStickFightDifficultyProfile();
    const controlSummary = `${isStickFightCpu('p1') ? 'CPU' : 'Human'} versus ${isStickFightCpu('p2') ? 'CPU' : 'Human'}`;
    setStickFightStatus(`Fight! ${stickFightState.fighters[0].name} versus ${stickFightState.fighters[1].name} (${controlSummary}${isStickFightCpu('p1') || isStickFightCpu('p2') ? `, ${difficulty.label}` : ''}).`);
    syncStickFightMatchLayout();
    drawStickFight();
}

function createStickFighter(id, characterKey, x, controls, combatTuning = {}) {
    const character = stickFightCharacters[characterKey] || stickFightCharacters.goku;
    const healthMultiplier = combatTuning.healthMultiplier ?? 1;
    const damageMultiplier = combatTuning.damageMultiplier ?? 1;
    return {
        id,
        characterKey,
        name: character.name,
        x,
        y: stickFightConfig.groundY,
        vx: 0,
        vy: 0,
        width: 28,
        height: 78,
        facing: id === 'p1' ? 1 : -1,
        color: character.color,
        accentColor: character.accent,
        auraColor: character.aura,
        glowColor: character.glow,
        subtitle: character.subtitle,
        specials: character.attacks,
        specialLabels: character.labels,
        controls,
        isCpu: isStickFightCpu(id),
        health: Math.max(1, Math.round(stickFightConfig.maxHealth * healthMultiplier)),
        maxHealth: Math.max(1, Math.round(stickFightConfig.maxHealth * healthMultiplier)),
        energy: stickFightConfig.maxEnergy,
        maxEnergy: stickFightConfig.maxEnergy,
        damageMultiplier,
        aiActionCooldown: 0,
        attackTimer: 0,
        attackCooldown: 0,
        attackType: null,
        hitConnected: false,
        attackQueued: null,
        hitFlash: 0,
        jumpHoldFrames: 0,
        shielding: false
    };
}

function toggleStickFightMobileMode(forceValue) {
    if (!stickFightState) return;
    stickFightState.mobileMode = typeof forceValue === 'boolean' ? forceValue : !stickFightState.mobileMode;
    releaseStickFightInputs('p1');
    syncStickFightUi();
    syncStickFightMatchLayout();
}

function syncStickFightUi() {
    if (!stickFightState) return;

    const difficulty = getStickFightDifficultyProfile();
    const mobileToggle = document.getElementById('stickfight-mobile-toggle');
    const fullscreenToggle = document.getElementById('stickfight-fullscreen-toggle');
    const musicToggle = document.getElementById('stickfight-music-toggle');
    const sfxToggle = document.getElementById('stickfight-sfx-toggle');
    const difficultyGroup = document.getElementById('stickfight-difficulty-group');
    const mobilePanel = document.getElementById('stickfight-mobile-panel');
    const mobileHint = document.getElementById('stickfight-mobile-hint');
    const p1Controls = document.getElementById('stickfight-p1-controls');
    const opponentTitle = document.getElementById('stickfight-opponent-title');
    const opponentControls = document.getElementById('stickfight-opponent-controls');
    const p1Name = document.getElementById('stickfight-p1-name');
    const p1Subtitle = document.getElementById('stickfight-p1-subtitle');
    const p2Name = document.getElementById('stickfight-p2-name');
    const p2Subtitle = document.getElementById('stickfight-p2-subtitle');
    const p1Human = document.getElementById('stickfight-p1-human');
    const p1Cpu = document.getElementById('stickfight-p1-cpu');
    const p2Human = document.getElementById('stickfight-p2-human');
    const p2Cpu = document.getElementById('stickfight-p2-cpu');
    const p1CharacterSelect = document.getElementById('stickfight-p1-character');
    const p2CharacterSelect = document.getElementById('stickfight-p2-character');
    const skill1Button = document.getElementById('stickfight-mobile-skill1');
    const skill2Button = document.getElementById('stickfight-mobile-skill2');
    const p1Character = stickFightCharacters[stickFightState.characterSelections.p1] || stickFightCharacters.goku;
    const p2Character = stickFightCharacters[stickFightState.characterSelections.p2] || stickFightCharacters.vegeta;
    ['easy', 'intermediate', 'advanced'].forEach(level => {
        const button = document.getElementById(`stickfight-difficulty-${level}`);
        if (button) {
            button.classList.toggle('active', stickFightState.difficulty === level);
        }
    });

    if (mobileToggle) {
        mobileToggle.classList.toggle('active', !!stickFightState.mobileMode);
        mobileToggle.textContent = stickFightState.mobileMode ? '📱 Mobile Mode On' : '📱 Mobile Mode';
    }

    if (fullscreenToggle) {
        fullscreenToggle.textContent = isStickFightFullscreen() ? '🡼 Exit Full Screen' : '⛶ Full Screen';
    }
    if (musicToggle) musicToggle.textContent = stickFightAudio.musicEnabled ? '🎵 Music On' : '🔇 Music Off';
    if (sfxToggle) sfxToggle.textContent = stickFightAudio.sfxEnabled ? '🔊 SFX On' : '🔇 SFX Off';

    if (difficultyGroup) {
        difficultyGroup.classList.toggle('single-player-only', isStickFightCpu('p1') || isStickFightCpu('p2'));
    }
    if (p1Human) p1Human.classList.toggle('active', !isStickFightCpu('p1'));
    if (p1Cpu) p1Cpu.classList.toggle('active', isStickFightCpu('p1'));
    if (p2Human) p2Human.classList.toggle('active', !isStickFightCpu('p2'));
    if (p2Cpu) p2Cpu.classList.toggle('active', isStickFightCpu('p2'));
    if (p1CharacterSelect) p1CharacterSelect.value = stickFightState.characterSelections.p1;
    if (p2CharacterSelect) p2CharacterSelect.value = stickFightState.characterSelections.p2;
    [['p1', 'stickfight-p1-portrait'], ['p2', 'stickfight-p2-portrait']].forEach(([playerId, imageId]) => {
        const image = document.getElementById(imageId);
        if (!image) return;
        const url = stickFightPortraitUrl(stickFightState.characterSelections[playerId]);
        image.hidden = !url;
        if (url && image.getAttribute('src') !== url) {
            image.onerror = () => { image.hidden = true; };
            image.src = url;
        }
    });
    ['auto', '3d', 'stick'].forEach(mode => {
        const button = document.getElementById(`stickfight-render-${mode}`);
        if (button) button.classList.toggle('active', stickFightState.renderMode === mode);
    });

    if (mobilePanel) {
        mobilePanel.classList.toggle('active', !!stickFightState.mobileMode);
    }

    if (mobileHint) {
        mobileHint.textContent = isStickFightCpu('p1')
            ? 'Both fighters are CPU controlled. Watch the battle unfold.'
            : 'Touch buttons to move and attack. Hold up to fly, swipe left or right to dash/move, swipe down for Skill 1, hold the arena for Skill 2, and double tap for an uppercut.';
    }

    if (p1Controls) {
        p1Controls.innerHTML = isStickFightCpu('p1')
            ? `${difficulty.label} CPU: ${p1Character.name} uses punches, kicks, uppercuts, dash strikes, ${p1Character.labels.skill1}, and ${p1Character.labels.skill2}.`
            : stickFightState.mobileMode
            ? `Touch Pad: Move / Fly<br>Hold Shield to guard<br>Tap left or right side of arena: Punch / Kick<br>Double tap arena: Uppercut<br>Swipe left or right: Move or dash strike<br>Swipe down: ${p1Character.labels.skill1}<br>Press and hold arena: ${p1Character.labels.skill2}`
            : `Move: A / D<br>Hold W: Fly<br>Hold S: Shield<br>Punch: F<br>Kick: G<br>Uppercut: R<br>Dash Strike: T<br>${p1Character.labels.skill1}: Y<br>${p1Character.labels.skill2}: U`;
    }

    if (p1Name) p1Name.textContent = `${p1Character.name}${isStickFightCpu('p1') ? ' CPU' : ' (P1)'}`;
    if (p1Subtitle) p1Subtitle.textContent = `${p1Character.subtitle}${isStickFightCpu('p1') ? ` • ${difficulty.label}` : ''}`;
    if (p2Name) p2Name.textContent = `${p2Character.name}${isStickFightCpu('p2') ? ' CPU' : ' (P2)'}`;
    if (p2Subtitle) {
        p2Subtitle.textContent = `${p2Character.subtitle}${isStickFightCpu('p2') ? ` • ${difficulty.label}` : ''}`;
    }
    if (skill1Button) skill1Button.textContent = p1Character.labels.skill1;
    if (skill2Button) skill2Button.textContent = p1Character.labels.skill2;

    if (opponentTitle) opponentTitle.textContent = `${p2Character.name}${isStickFightCpu('p2') ? ' CPU' : ' (Player 2)'}`;
    if (opponentControls) {
        opponentControls.innerHTML = isStickFightCpu('p2')
            ? `${difficulty.label} CPU: ${p2Character.name} uses punches, kicks, uppercuts, dash strikes, shields, ${p2Character.labels.skill1}, and ${p2Character.labels.skill2}.`
            : `Move: ← / →<br>Hold ↑: Fly<br>Hold Right Shift: Shield<br>Punch: /<br>Kick: .<br>Uppercut: ,<br>Dash Strike: ;<br>${p2Character.labels.skill1}: K<br>${p2Character.labels.skill2}: L`;
    }
}

function handleStickFightKeyDown(event) {
    if (!stickFightState) return;

    ensureStickFightAudio();
    scheduleStickFightMusic();
    const handled = updateStickFightInput(event.code, true);
    if (handled) event.preventDefault();
}

function handleStickFightKeyUp(event) {
    if (!stickFightState) return;
    const handled = updateStickFightInput(event.code, false);
    if (handled) event.preventDefault();
}

function updateStickFightInput(code, isDown) {
    if (!stickFightState || !stickFightState.fighters.length) return false;

    let handled = false;
    stickFightState.fighters.forEach(fighter => {
        if (isStickFightCpu(fighter.id)) return;
        const input = stickFightState.inputs[fighter.id];
        if (!input) return;

        if (code === fighter.controls.left) {
            input.left = isDown;
            handled = true;
        } else if (code === fighter.controls.right) {
            input.right = isDown;
            handled = true;
        } else if (code === fighter.controls.jump) {
            input.jump = isDown;
            handled = true;
        } else if (code === fighter.controls.shield) {
            input.shield = isDown;
            handled = true;
        } else if (isDown && code === fighter.controls.punch) {
            queueStickFightAttack(fighter.id, 'punch');
            handled = true;
        } else if (isDown && code === fighter.controls.kick) {
            queueStickFightAttack(fighter.id, 'kick');
            handled = true;
        } else if (isDown && code === fighter.controls.uppercut) {
            queueStickFightAttack(fighter.id, 'uppercut');
            handled = true;
        } else if (isDown && code === fighter.controls.dash) {
            queueStickFightAttack(fighter.id, 'dash');
            handled = true;
        } else if (isDown && code === fighter.controls.skill1) {
            queueStickFightAttack(fighter.id, fighter.specials.skill1);
            handled = true;
        } else if (isDown && code === fighter.controls.skill2) {
            queueStickFightAttack(fighter.id, fighter.specials.skill2);
            handled = true;
        }
    });

    return handled;
}

function getStickFightAttackDefinition(type) {
    return type ? stickFightAttackConfig[type] || null : null;
}

function getStickFightDifficultyProfile() {
    return stickFightDifficultyConfig[stickFightState?.difficulty] || stickFightDifficultyConfig.intermediate;
}

function getStickFightCpuCooldown(frames) {
    return Math.max(1, Math.round(frames * stickFightConfig.cpuActionCooldownMultiplier));
}

function getStickFightFighter(id) {
    return stickFightState?.fighters?.find(fighter => fighter.id === id) || null;
}

function queueStickFightAttack(fighterId, attackType) {
    if (!stickFightState) return;
    const fighter = getStickFightFighter(fighterId);
    if (!fighter || !stickFightAttackConfig[attackType]) return;

    const input = stickFightState.inputs[fighterId];
    if (input) {
        if (input.left && !input.right) fighter.facing = -1;
        if (input.right && !input.left) fighter.facing = 1;
    }
    fighter.attackQueued = attackType;
}

function releaseStickFightInputs(fighterId) {
    if (!stickFightState?.inputs?.[fighterId]) return;
    stickFightState.inputs[fighterId] = { left: false, right: false, jump: false, shield: false };
}

function updateStickFight() {
    if (!stickFightState || !stickFightState.roundActive) {
        drawStickFight();
        return;
    }

    const [p1, p2] = stickFightState.fighters;

    if (isStickFightCpu('p1')) {
        updateStickFightAI(p1, p2);
    }
    if (isStickFightCpu('p2')) {
        updateStickFightAI(p2, p1);
    }

    applyStickFightInput(p1, stickFightState.inputs.p1);
    applyStickFightInput(p2, stickFightState.inputs.p2);
    separateStickFighters(p1, p2);
    p1.facing = p1.x <= p2.x ? 1 : -1;
    p2.facing = p2.x >= p1.x ? -1 : 1;

    resolveStickFightAttack(p1, p2);
    resolveStickFightAttack(p2, p1);
    updateStickFightProjectiles();
    updateStickFightEffects();

    const defeated = stickFightState.fighters.find(f => f.health <= 0);
    if (defeated) {
        const winner = defeated.id === 'p1' ? p2 : p1;
        finishStickFight(winner === p1 ? 'p1' : 'p2', `🥊 ${winner.name} wins by knockout!`);
        return;
    }

    stickFightState.timeLeft = Math.max(0, stickFightState.timeLeft - (1 / 60));
    if (stickFightState.timeLeft <= 0) {
        if (p1.health === p2.health) {
            finishStickFight('draw', '⏱️ Time up! The match ends in a draw.');
        } else {
            const winner = p1.health > p2.health ? p1 : p2;
            finishStickFight(winner.id, `⏱️ Time up! ${winner.name} wins on health.`);
        }
        return;
    }

    updateStickFightHud();
    drawStickFight();
}

function applyStickFightInput(fighter, input) {
    if (!fighter || !input) return;

    const currentAttack = getStickFightAttackDefinition(fighter.attackType);

    if (fighter.attackCooldown > 0) fighter.attackCooldown--;
    if (fighter.attackTimer > 0) fighter.attackTimer--;
    if (fighter.hitFlash > 0) fighter.hitFlash--;
    fighter.shielding = !!input.shield;

    if (fighter.attackTimer <= 0) {
        fighter.attackTimer = 0;
        fighter.attackType = null;
        fighter.hitConnected = false;
    }

    let move = 0;
    if (input.left) move -= 1;
    if (input.right) move += 1;
    const movementMultiplier = fighter.isCpu ? stickFightConfig.cpuMoveSpeedMultiplier : 1;
    fighter.vx = move * stickFightConfig.moveSpeed * movementMultiplier * (currentAttack ? currentAttack.moveScale ?? 0.25 : 1);
    fighter.x += fighter.vx;

    const onGround = fighter.y >= stickFightConfig.groundY;
    if (input.jump && !fighter.isCpu) {
        fighter.jumpHoldFrames++;
    } else {
        fighter.jumpHoldFrames = 0;
    }
    if (input.jump && onGround) {
        fighter.vy = stickFightConfig.jumpVelocity;
        fighter.y = stickFightConfig.groundY - 1;
    }

    if (fighter.attackType === 'dash' && fighter.attackTimer > 0) {
        fighter.x += fighter.facing * (currentAttack?.lungeSpeed || 0) * movementMultiplier;
    }

    const isFlying = input.jump && !fighter.isCpu
        && fighter.jumpHoldFrames >= stickFightConfig.flightActivationFrames
        && !onGround;
    if (isFlying) {
        fighter.vy = Math.max(
            stickFightConfig.flightMaxRiseSpeed,
            Math.min(fighter.vy - stickFightConfig.flightLift, stickFightConfig.flightHoverSpeed)
        );
    }
    fighter.vy += stickFightConfig.gravity;
    fighter.y += fighter.vy;
    if (isFlying && fighter.y < stickFightConfig.flightCeiling) {
        fighter.y = stickFightConfig.flightCeiling;
        fighter.vy = 0;
    }
    if (fighter.y > stickFightConfig.groundY) {
        fighter.y = stickFightConfig.groundY;
        fighter.vy = 0;
    }

    fighter.x = Math.max(30, Math.min(stickFightConfig.width - 30, fighter.x));

    if (fighter.attackQueued && fighter.attackCooldown <= 0 && fighter.attackTimer <= 0) {
        const attackDefinition = getStickFightAttackDefinition(fighter.attackQueued);
        if (attackDefinition.projectile && fighter.energy < attackDefinition.energyCost) {
            setStickFightStatus(`${fighter.name} needs ${attackDefinition.energyCost} energy to use ${fighter.specialLabels[Object.keys(fighter.specials).find(key => fighter.specials[key] === fighter.attackQueued) || 'skill1']}.`);
            fighter.attackQueued = null;
            return;
        }
        fighter.attackType = fighter.attackQueued;
        fighter.attackTimer = attackDefinition.timer;
        fighter.attackCooldown = attackDefinition.cooldown;
        fighter.hitConnected = false;
        if (attackDefinition.projectile) {
            fighter.energy = Math.max(0, fighter.energy - attackDefinition.energyCost);
        }
        if (fighter.attackType === 'uppercut' && onGround) {
            fighter.vy = Math.min(fighter.vy, -6.4);
            fighter.y = Math.min(fighter.y, stickFightConfig.groundY - 1);
        } else if (attackDefinition.projectile) {
            spawnStickFightProjectile(fighter, attackDefinition);
            fighter.vx *= 0.35;
        }
        playStickFightSfx(attackDefinition.projectile ? 'special' : fighter.attackType);
    }
    fighter.attackQueued = null;
}

function separateStickFighters(p1, p2) {
    if (!p1 || !p2) return;
    const minGap = 38;
    const distance = Math.abs(p1.x - p2.x);
    if (distance >= minGap) return;

    const push = (minGap - distance) / 2;
    if (p1.x <= p2.x) {
        p1.x -= push;
        p2.x += push;
    } else {
        p1.x += push;
        p2.x -= push;
    }

    p1.x = Math.max(30, Math.min(stickFightConfig.width - 30, p1.x));
    p2.x = Math.max(30, Math.min(stickFightConfig.width - 30, p2.x));
}

function resolveStickFightAttack(attacker, defender) {
    if (!attacker || !defender || !attacker.attackType || attacker.attackTimer <= 0 || attacker.hitConnected) return;

    attacker.facing = attacker.x <= defender.x ? 1 : -1;
    defender.facing = defender.x < attacker.x ? 1 : -1;

    const attackDefinition = getStickFightAttackDefinition(attacker.attackType);
    if (!attackDefinition || attackDefinition.projectile) return;

    const activeWindow = attackDefinition.activeWindow;
    const elapsed = attackDefinition.timer - attacker.attackTimer;
    if (elapsed < activeWindow[0] || elapsed > activeWindow[1]) return;

    const reach = attackDefinition.reach;
    const verticalReach = attackDefinition.verticalReach;
    const distanceX = defender.x - attacker.x;
    const closeEnough = Math.abs(distanceX) <= reach && Math.sign(distanceX || attacker.facing) === attacker.facing;
    const closeY = Math.abs(defender.y - attacker.y) <= verticalReach;

    if (closeEnough && closeY) {
        const damage = Math.max(1, Math.round(attackDefinition.damage * (attacker.damageMultiplier ?? 1)));
        applyStickFightDamage(attacker, defender, damage, attackDefinition.knockbackX, attackDefinition.knockbackY, attacker.facing);
        grantStickFightEnergy(attacker, attackDefinition.energyGain ?? damage);
        attacker.hitConnected = true;
        spawnStickFightBurst(defender.x, defender.y - 44, attackDefinition.effectColor, 10);
        playStickFightSfx('hit');
    }
}

function applyStickFightDamage(attacker, defender, damage, knockbackX = 0, knockbackY = 0, knockbackDirection = 1) {
    if (!defender) return 0;
    const blocked = !!defender.shielding;
    const damageMultiplier = blocked ? stickFightConfig.shieldDamageMultiplier : 1;
    const knockbackMultiplier = blocked ? stickFightConfig.shieldKnockbackMultiplier : 1;
    const actualDamage = Math.max(1, Math.round(damage * damageMultiplier));

    defender.health = Math.max(0, defender.health - actualDamage);
    defender.x += knockbackDirection * knockbackX * knockbackMultiplier;
    defender.vy = Math.min(defender.vy, knockbackY * knockbackMultiplier);
    defender.hitFlash = blocked ? 4 : 8;
    if (blocked) {
        spawnStickFightBurst(defender.x, defender.y - 44, '#67e8f9', 8);
        playStickFightSfx('shield');
    }
    return actualDamage;
}

function updateStickFightAI(cpu, target) {
    if (!cpu || !target) return;

    const difficulty = getStickFightDifficultyProfile();
    const input = stickFightState.inputs[cpu.id];
    input.left = false;
    input.right = false;
    input.jump = false;
    input.shield = false;

    const distance = target.x - cpu.x;
    const absDistance = Math.abs(distance);
    const isTargetAbove = target.y < cpu.y - 18;
    const targetAttack = target.attackTimer > 0 || stickFightState.projectiles.some(projectile => projectile.ownerId === target.id);

    if (targetAttack && absDistance < 230 && Math.random() < 0.16) {
        input.shield = true;
    }

    if (absDistance > difficulty.moveThreshold) {
        input.right = distance > 0;
        input.left = distance < 0;
    }

    if (isTargetAbove && cpu.y >= stickFightConfig.groundY) {
        input.jump = true;
    }

    if (cpu.aiActionCooldown > 0) {
        cpu.aiActionCooldown--;
        return;
    }

    const skill1 = cpu.specials.skill1;
    const skill2 = cpu.specials.skill2;
    const skill1Definition = getStickFightAttackDefinition(skill1);
    const skill2Definition = getStickFightAttackDefinition(skill2);
    const canUseSkill1 = !!skill1Definition && cpu.energy >= skill1Definition.energyCost;
    const canUseSkill2 = !!skill2Definition && cpu.energy >= skill2Definition.energyCost;
    const shouldUseSpecial = absDistance > difficulty.specialDistance
        ? Math.random() < difficulty.specialChance
        : absDistance > difficulty.meleeRange * 1.5 && Math.random() < difficulty.specialChance * 0.3;

    if ((canUseSkill1 || canUseSkill2) && cpu.attackCooldown <= 0 && cpu.attackTimer <= 0 && shouldUseSpecial) {
        const wantsFinisher = target.health < 36 && Math.random() < difficulty.finisherChance;
        const selectedSkill = wantsFinisher && canUseSkill2 ? skill2 : canUseSkill1 ? skill1 : skill2;
        queueStickFightAttack(cpu.id, selectedSkill);
        cpu.aiActionCooldown = getStickFightCpuCooldown(difficulty.actionCooldowns.special);
    } else if (absDistance < difficulty.meleeRange && cpu.attackCooldown <= 0 && cpu.attackTimer <= 0 && Math.random() < difficulty.meleeChance) {
        if (target.y < cpu.y - 12 && Math.random() < difficulty.uppercutChance) {
            queueStickFightAttack(cpu.id, 'uppercut');
        } else {
            queueStickFightAttack(cpu.id, Math.random() < difficulty.kickChance ? 'kick' : 'punch');
        }
        cpu.aiActionCooldown = getStickFightCpuCooldown(difficulty.actionCooldowns.melee);
    } else if (absDistance < difficulty.dashRange && cpu.attackCooldown <= 0 && cpu.attackTimer <= 0 && Math.random() < difficulty.dashChance) {
        if (distance > 0) {
            input.right = true;
        } else {
            input.left = true;
        }
        queueStickFightAttack(cpu.id, 'dash');
        cpu.aiActionCooldown = getStickFightCpuCooldown(difficulty.actionCooldowns.dash);
    } else if (absDistance < 120 && Math.random() < difficulty.jumpChance && cpu.y >= stickFightConfig.groundY) {
        input.jump = true;
        cpu.aiActionCooldown = getStickFightCpuCooldown(difficulty.actionCooldowns.jump);
    }
}

function updateStickFightHud() {
    if (!stickFightState) return;
    const [p1, p2] = stickFightState.fighters;
    const p1Health = document.getElementById('stickfight-p1-health');
    const p2Health = document.getElementById('stickfight-p2-health');
    const p1Energy = document.getElementById('stickfight-p1-energy');
    const p2Energy = document.getElementById('stickfight-p2-energy');
    const p1HealthValue = document.getElementById('stickfight-p1-health-value');
    const p2HealthValue = document.getElementById('stickfight-p2-health-value');
    const p1EnergyValue = document.getElementById('stickfight-p1-energy-value');
    const p2EnergyValue = document.getElementById('stickfight-p2-energy-value');
    const p1Guard = document.getElementById('stickfight-p1-guard');
    const p2Guard = document.getElementById('stickfight-p2-guard');
    const status = document.getElementById('stickfight-status');

    if (p1Health) p1Health.style.width = `${p1 ? (p1.health / (p1.maxHealth || stickFightConfig.maxHealth)) * 100 : 100}%`;
    if (p2Health) p2Health.style.width = `${p2 ? (p2.health / (p2.maxHealth || stickFightConfig.maxHealth)) * 100 : 100}%`;
    if (p1Energy) p1Energy.style.width = `${p1 ? (p1.energy / p1.maxEnergy) * 100 : 0}%`;
    if (p2Energy) p2Energy.style.width = `${p2 ? (p2.energy / p2.maxEnergy) * 100 : 0}%`;
    if (p1HealthValue) p1HealthValue.textContent = `${p1?.health ?? 0} / ${p1?.maxHealth ?? stickFightConfig.maxHealth}`;
    if (p2HealthValue) p2HealthValue.textContent = `${p2?.health ?? 0} / ${p2?.maxHealth ?? stickFightConfig.maxHealth}`;
    if (p1EnergyValue) p1EnergyValue.textContent = `${p1?.energy ?? 0} / ${p1?.maxEnergy ?? stickFightConfig.maxEnergy}`;
    if (p2EnergyValue) p2EnergyValue.textContent = `${p2?.energy ?? 0} / ${p2?.maxEnergy ?? stickFightConfig.maxEnergy}`;
    if (p1Guard) {
        p1Guard.textContent = p1?.shielding ? 'Shield active: 75% blocked' : 'Guard ready';
        p1Guard.classList.toggle('active', !!p1?.shielding);
    }
    if (p2Guard) {
        p2Guard.textContent = p2?.shielding ? 'Shield active: 75% blocked' : 'Guard ready';
        p2Guard.classList.toggle('active', !!p2?.shielding);
    }
    if (status && stickFightState.roundActive && p1 && p2) {
        status.textContent = `${p1.name}: ${p1.health} HP, ${p1.energy} EN | ${p2.name}: ${p2.health} HP, ${p2.energy} EN | Time: ${Math.ceil(stickFightState.timeLeft)}s`;
    }
}

function grantStickFightEnergy(fighter, amount) {
    if (!fighter || amount <= 0) return;
    const previousEnergy = fighter.energy;
    fighter.energy = Math.min(fighter.maxEnergy, fighter.energy + amount);
    const energyAdded = fighter.energy - previousEnergy;
    if (energyAdded > 0) {
        spawnStickFightEnergyPopup(fighter, energyAdded);
    }
}

function spawnStickFightEnergyPopup(fighter, amount) {
    if (!stickFightState) return;
    stickFightState.effects.push({
        x: fighter.x,
        y: fighter.y - 105,
        vx: 0,
        vy: -0.7,
        life: 42,
        maxLife: 42,
        size: 16,
        color: '#fef08a',
        text: `+${amount}`
    });
}

function setStickFightStatus(message) {
    if (stickFightState) stickFightState.statusText = message;
    const status = document.getElementById('stickfight-status');
    if (status) status.textContent = message;
}

function drawStickFight() {
    if (!stickFightState || !stickFightState.ctx) return;

    const { ctx, canvas } = stickFightState;
    const scaleX = stickFightState.renderScale?.x || 1;
    const scaleY = stickFightState.renderScale?.y || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

    drawStickFightBackdrop();

    if (!stickFightState.fighters.length) return;
    stickFightState.projectiles.forEach(drawStickFightProjectile);
    stickFightState.effects.forEach(drawStickFightEffect);
    const view = stickFightState.use3d ? stickFightState.view3d : null;
    stickFightState.fighters.forEach(fighter => {
        if (view?.hasModel(fighter.id)) return;
        drawStickFighter(fighter);
    });
    drawStickFightResultOverlay();
    if (view) view.render(stickFight3DSnapshot());
}

function drawStickFightBackdrop() {
    const { ctx } = stickFightState;
    const sky = ctx.createLinearGradient(0, 0, 0, stickFightConfig.height);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.32, '#2563eb');
    sky.addColorStop(0.62, '#67e8f9');
    sky.addColorStop(0.621, '#bef264');
    sky.addColorStop(1, '#3f6212');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, stickFightConfig.width, stickFightConfig.height);

    ctx.fillStyle = 'rgba(253, 224, 71, 0.92)';
    ctx.beginPath();
    ctx.arc(602, 58, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    [[110, 58, 36], [185, 72, 28], [530, 82, 40]].forEach(([x, y, r]) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.arc(x + r * 0.95, y + 4, r * 0.8, 0, Math.PI * 2);
        ctx.arc(x - r * 0.9, y + 5, r * 0.7, 0, Math.PI * 2);
        ctx.fill();
    });

    ctx.fillStyle = 'rgba(30, 41, 59, 0.4)';
    ctx.beginPath();
    ctx.moveTo(0, 215);
    ctx.lineTo(120, 150);
    ctx.lineTo(208, 214);
    ctx.lineTo(315, 140);
    ctx.lineTo(442, 212);
    ctx.lineTo(560, 136);
    ctx.lineTo(720, 214);
    ctx.lineTo(720, 278);
    ctx.lineTo(0, 278);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(15, 118, 110, 0.42)';
    for (let index = 0; index < 8; index++) {
        ctx.beginPath();
        ctx.ellipse(50 + index * 95, 286, 50, 11, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 292);
    ctx.lineTo(stickFightConfig.width, 292);
    ctx.stroke();
}

function drawStickFightFighterAura(fighter, auraPower) {
    const { ctx } = stickFightState;
    ctx.fillStyle = fighter.auraColor;
    ctx.beginPath();
    ctx.ellipse(0, -35, 26 + auraPower * 16, 50 + auraPower * 10, 0, 0, Math.PI * 2);
    ctx.fill();
}

function drawStickFightHair(fighter) {
    const { ctx } = stickFightState;
    ctx.fillStyle = fighter.accentColor;
    ctx.beginPath();
    if (fighter.characterKey === 'vegeta') {
        ctx.moveTo(-12, -68);
        ctx.lineTo(-5, -92);
        ctx.lineTo(0, -71);
        ctx.lineTo(6, -98);
        ctx.lineTo(10, -70);
        ctx.lineTo(16, -88);
        ctx.lineTo(14, -64);
    } else if (fighter.characterKey === 'gohan') {
        ctx.moveTo(-14, -67);
        ctx.lineTo(-9, -88);
        ctx.lineTo(-2, -76);
        ctx.lineTo(4, -98);
        ctx.lineTo(10, -76);
        ctx.lineTo(17, -86);
        ctx.lineTo(13, -63);
    } else if (fighter.characterKey === 'piccolo') {
        ctx.moveTo(-13, -67);
        ctx.lineTo(-8, -78);
        ctx.lineTo(-4, -68);
        ctx.lineTo(0, -101);
        ctx.lineTo(5, -70);
        ctx.lineTo(12, -80);
        ctx.lineTo(15, -65);
    } else if (fighter.characterKey === 'trunks') {
        ctx.moveTo(-15, -66);
        ctx.quadraticCurveTo(-18, -86, -7, -91);
        ctx.quadraticCurveTo(5, -97, 16, -84);
        ctx.lineTo(14, -61);
        ctx.lineTo(7, -73);
        ctx.lineTo(0, -65);
        ctx.lineTo(-7, -74);
    } else if (fighter.characterKey === 'frieza') {
        ctx.ellipse(0, -76, 12, 15, 0, Math.PI, Math.PI * 2);
        ctx.fillStyle = fighter.color;
        ctx.beginPath();
        ctx.arc(0, -78, 5, 0, Math.PI * 2);
        ctx.fill();
        return;
    } else if (fighter.characterKey === 'broly') {
        ctx.moveTo(-16, -65);
        ctx.lineTo(-19, -82);
        ctx.lineTo(-10, -78);
        ctx.lineTo(-13, -98);
        ctx.lineTo(-3, -87);
        ctx.lineTo(2, -108);
        ctx.lineTo(7, -88);
        ctx.lineTo(18, -100);
        ctx.lineTo(13, -78);
        ctx.lineTo(19, -82);
        ctx.lineTo(13, -64);
    } else if (fighter.characterKey === 'android18') {
        ctx.moveTo(-14, -66);
        ctx.quadraticCurveTo(-18, -83, -9, -91);
        ctx.quadraticCurveTo(0, -98, 10, -90);
        ctx.quadraticCurveTo(18, -82, 14, -64);
        ctx.lineTo(7, -70);
        ctx.lineTo(0, -63);
        ctx.lineTo(-8, -71);
    } else if (fighter.characterKey === 'android17') {
        ctx.moveTo(-14, -66);
        ctx.lineTo(-12, -84);
        ctx.lineTo(-4, -91);
        ctx.lineTo(4, -87);
        ctx.lineTo(14, -94);
        ctx.lineTo(15, -64);
        ctx.lineTo(7, -72);
        ctx.lineTo(0, -65);
        ctx.lineTo(-7, -73);
    } else if (fighter.characterKey === 'krillin') {
        ctx.fillStyle = fighter.accentColor;
        ctx.arc(0, -72, 10, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fighter.color;
        [-6, 0, 6].forEach(x => {
            ctx.beginPath();
            ctx.arc(x, -66, 1.5, 0, Math.PI * 2);
            ctx.fill();
        });
        return;
    } else if (fighter.characterKey === 'cell') {
        ctx.moveTo(-13, -66);
        ctx.lineTo(-12, -86);
        ctx.lineTo(-5, -78);
        ctx.lineTo(0, -104);
        ctx.lineTo(5, -78);
        ctx.lineTo(13, -87);
        ctx.lineTo(14, -65);
    } else if (fighter.characterKey === 'majinbuu') {
        ctx.moveTo(-12, -66);
        ctx.quadraticCurveTo(-5, -78, 0, -82);
        ctx.quadraticCurveTo(7, -87, 12, -101);
        ctx.lineTo(14, -66);
        ctx.lineTo(7, -72);
        ctx.lineTo(0, -65);
        ctx.lineTo(-7, -73);
    } else if (fighter.characterKey === 'android16') {
        ctx.moveTo(-14, -66);
        ctx.lineTo(-10, -87);
        ctx.lineTo(-3, -78);
        ctx.lineTo(2, -96);
        ctx.lineTo(8, -79);
        ctx.lineTo(15, -88);
        ctx.lineTo(14, -64);
    } else {
        ctx.moveTo(-14, -68);
        ctx.lineTo(-10, -86);
        ctx.lineTo(-3, -73);
        ctx.lineTo(3, -95);
        ctx.lineTo(8, -72);
        ctx.lineTo(16, -84);
        ctx.lineTo(10, -64);
    }
    ctx.closePath();
    ctx.fill();
}

function drawStickFightCharacterDetails(fighter) {
    const { ctx } = stickFightState;
    ctx.save();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = fighter.color;

    ctx.fillStyle = fighter.characterKey === 'piccolo' ? '#14532d' : fighter.accentColor;
    ctx.fillRect(-7, -40, 14, 16);
    ctx.fillStyle = fighter.characterKey === 'frieza' ? '#f5d0fe' : fighter.color;
    ctx.fillRect(-6, -12, 12, 8);

    ctx.fillStyle = fighter.characterKey === 'goku' || fighter.characterKey === 'gohan' ? '#f97316' : fighter.color;
    ctx.fillRect(-9, -25, 18, 4);

    ctx.strokeStyle = fighter.characterKey === 'piccolo' ? '#facc15' : fighter.accentColor;
    ctx.beginPath();
    ctx.moveTo(-17, -24);
    ctx.lineTo(-10, -20);
    ctx.moveTo(17, -24);
    ctx.lineTo(10, -20);
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-5, -59);
    ctx.lineTo(-1, -58);
    ctx.moveTo(4, -59);
    ctx.lineTo(8, -58);
    ctx.stroke();

    if (fighter.characterKey === 'piccolo') {
        ctx.fillStyle = 'rgba(22, 101, 52, 0.9)';
        ctx.beginPath();
        ctx.moveTo(-14, -39);
        ctx.lineTo(-25, -18);
        ctx.lineTo(-10, -22);
        ctx.lineTo(-7, -38);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(14, -39);
        ctx.lineTo(25, -18);
        ctx.lineTo(10, -22);
        ctx.lineTo(7, -38);
        ctx.fill();
    }

    if (fighter.characterKey === 'android18') {
        ctx.fillStyle = '#111827';
        ctx.fillRect(-8, -40, 16, 17);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-8, -24, 16, 3);
    }

    if (fighter.characterKey === 'android17') {
        ctx.fillStyle = '#1e3a8a';
        ctx.fillRect(-8, -40, 16, 17);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(-9, -26, 18, 4);
    }

    if (fighter.characterKey === 'krillin') {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(-8, -40, 16, 17);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(-8, -24, 16, 3);
        ctx.strokeStyle = '#fef3c7';
        ctx.beginPath();
        ctx.moveTo(-5, -34);
        ctx.lineTo(5, -34);
        ctx.stroke();
    }

    if (fighter.characterKey === 'cell') {
        ctx.fillStyle = '#365314';
        ctx.fillRect(-8, -40, 16, 17);
        ctx.fillStyle = '#84cc16';
        ctx.fillRect(-8, -25, 16, 3);
        ctx.fillStyle = '#bef264';
        ctx.beginPath();
        ctx.arc(-5, -35, 2, 0, Math.PI * 2);
        ctx.arc(5, -29, 2, 0, Math.PI * 2);
        ctx.fill();
    }

    if (fighter.characterKey === 'majinbuu') {
        ctx.fillStyle = '#f9a8d4';
        ctx.fillRect(-8, -40, 16, 17);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-8, -25, 16, 3);
        ctx.strokeStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(-6, -33);
        ctx.lineTo(6, -33);
        ctx.stroke();
    }

    if (fighter.characterKey === 'android16') {
        ctx.fillStyle = '#166534';
        ctx.fillRect(-8, -40, 16, 17);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(-8, -25, 16, 3);
        ctx.strokeStyle = '#fef3c7';
        ctx.beginPath();
        ctx.moveTo(-7, -35);
        ctx.lineTo(7, -35);
        ctx.stroke();
    }

    if (fighter.characterKey === 'trunks') {
        ctx.strokeStyle = fighter.accentColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-8, -39);
        ctx.lineTo(8, -39);
        ctx.stroke();
    }
    ctx.restore();
}

function drawStickFightProjectile(projectile) {
    const { ctx } = stickFightState;
    ctx.save();
    ctx.shadowBlur = 24;
    ctx.shadowColor = projectile.glowColor;
    if (projectile.sprite === 'beam') {
        ctx.strokeStyle = projectile.color;
        ctx.lineWidth = projectile.trailWidth;
        ctx.beginPath();
        ctx.moveTo(projectile.x - Math.sign(projectile.vx || 1) * 40, projectile.y);
        ctx.lineTo(projectile.x + Math.sign(projectile.vx || 1) * 18, projectile.y);
        ctx.stroke();
    }
    ctx.fillStyle = projectile.color;
    ctx.beginPath();
    ctx.arc(projectile.x, projectile.y, projectile.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = projectile.glowColor;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(projectile.x - Math.sign(projectile.vx || 1) * 5, projectile.y - 4, Math.max(4, projectile.radius * 0.42), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawStickFightEffect(effect) {
    const { ctx } = stickFightState;
    ctx.save();
    ctx.globalAlpha = Math.max(0, effect.life / effect.maxLife);
    if (effect.text) {
        ctx.font = `700 ${effect.size}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.85)';
        ctx.strokeText(effect.text, effect.x, effect.y);
        ctx.fillStyle = effect.color;
        ctx.fillText(effect.text, effect.x, effect.y);
        ctx.restore();
        return;
    }
    ctx.fillStyle = effect.color;
    ctx.beginPath();
    ctx.arc(effect.x, effect.y, effect.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawStickFighter(fighter) {
    const { ctx } = stickFightState;
    const baseX = fighter.x;
    const baseY = fighter.y;
    const attackDefinition = getStickFightAttackDefinition(fighter.attackType);
    const attackOffset = fighter.attackTimer > 0 && attackDefinition ? attackDefinition.drawOffset || 0 : 0;
    const attackArmY = attackDefinition?.armY ?? -24;
    const attackLegY = attackDefinition?.legY ?? 16;
    const celebrating = !stickFightState.roundActive && stickFightState.winnerId === fighter.id;
    const defeated = !stickFightState.roundActive && stickFightState.loserId === fighter.id;
    const isFlying = !defeated && !fighter.isCpu
        && fighter.jumpHoldFrames >= stickFightConfig.flightActivationFrames
        && fighter.y < stickFightConfig.groundY;
    const auraPower = defeated ? 0 : isFlying ? 0.85 : fighter.attackTimer > 0 && attackDefinition?.projectile ? 1 : fighter.hitFlash > 0 ? 0.65 : 0.18;

    ctx.save();
    ctx.translate(baseX, baseY - (defeated ? 2 : 0));
    if (defeated) ctx.rotate(Math.PI / 2);
    ctx.scale(fighter.facing, 1);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = fighter.hitFlash > 0 ? '#f59e0b' : fighter.color;

    if (auraPower > 0) {
        drawStickFightFighterAura(fighter, auraPower);
    }

    if (fighter.shielding && !defeated) {
        ctx.strokeStyle = 'rgba(103, 232, 249, 0.95)';
        ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
        ctx.lineWidth = 3;
        ctx.shadowBlur = 16;
        ctx.shadowColor = '#67e8f9';
        ctx.beginPath();
        ctx.arc(9, -38, 38, -Math.PI * 0.72, Math.PI * 0.72);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
    }

    if (isFlying) {
        ctx.strokeStyle = fighter.glowColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-10, 12);
        ctx.lineTo(-16, 25);
        ctx.moveTo(0, 12);
        ctx.lineTo(0, 30);
        ctx.moveTo(10, 12);
        ctx.lineTo(16, 25);
        ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(0, -60, 13, 0, Math.PI * 2);
    ctx.stroke();
    drawStickFightHair(fighter);

    ctx.beginPath();
    ctx.moveTo(0, -47);
    ctx.lineTo(0, -15);
    ctx.stroke();

    ctx.fillStyle = fighter.accentColor;
    ctx.fillRect(-7, -40, 14, 16);
    ctx.fillRect(-6, -12, 12, 8);
    drawStickFightCharacterDetails(fighter);

    ctx.beginPath();
    ctx.moveTo(0, -38);
    if (celebrating) {
        ctx.lineTo(-22, -66);
        ctx.moveTo(0, -38);
        ctx.lineTo(22, -66);
    } else {
        ctx.lineTo(-18, -22);
        ctx.moveTo(0, -38);
        ctx.lineTo(18 + attackOffset, attackArmY);
    }
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, -15);
    if (celebrating) {
        ctx.lineTo(-22, 18);
        ctx.moveTo(0, -15);
        ctx.lineTo(22, 18);
    } else {
        ctx.lineTo(-14, 16);
        ctx.moveTo(0, -15);
        ctx.lineTo(attackOffset > 0 ? 20 + attackOffset : 14, attackOffset > 0 ? attackLegY : 16);
    }
    ctx.stroke();

    if (fighter.attackTimer > 0 && !defeated) {
        ctx.strokeStyle = attackDefinition?.effectColor || 'rgba(239, 68, 68, 0.45)';
        ctx.lineWidth = attackDefinition?.trailWidth || 7;
        ctx.shadowBlur = 18;
        ctx.shadowColor = attackDefinition?.glowColor || attackDefinition?.effectColor || fighter.glowColor;
        ctx.beginPath();
        ctx.moveTo(16, fighter.attackType === 'kick' || fighter.attackType === 'dash' ? 0 : -24);
        ctx.lineTo(45 + attackOffset, fighter.attackType === 'uppercut' ? -34 : fighter.attackType === 'kick' ? -3 : -20);
        ctx.stroke();
    }

    ctx.restore();
}

function drawStickFightResultOverlay() {
    if (!stickFightState?.matchResult) return;
    const { ctx } = stickFightState;
    const winner = stickFightState.fighters.find(fighter => fighter.id === stickFightState.winnerId);
    const isDraw = stickFightState.matchResult === 'draw';
    const pulse = 0.92 + Math.sin(stickFightState.victoryFrame / 10) * 0.08;

    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.68)';
    ctx.fillRect(12, 12, 220, 62);
    ctx.strokeStyle = isDraw ? '#facc15' : winner?.accentColor || '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, 220, 62);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = isDraw ? '#facc15' : winner?.glowColor || '#fef08a';
    ctx.shadowBlur = 10;
    ctx.globalAlpha = pulse;
    ctx.font = '900 22px sans-serif';
    ctx.fillStyle = isDraw ? '#fef08a' : winner?.accentColor || '#fef08a';
    ctx.fillText(isDraw ? 'DRAW' : 'VICTORY', 122, 31);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.font = '700 14px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(isDraw ? 'No winner this round' : `${winner?.name || 'Fighter'} wins!`, 122, 51);
    ctx.font = '600 10px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.fillText('Press Start Match for a rematch', 122, 66);
    ctx.restore();
}

function finishStickFight(result, message) {
    if (!stickFightState) return;
    stickFightState.roundActive = false;
    syncStickFightMatchLayout();
    stickFightState.matchResult = null;
    stickFightState.winnerId = result === 'draw' ? null : result;
    stickFightState.loserId = result === 'p1' ? 'p2' : result === 'p2' ? 'p1' : null;
    stickFightState.victoryFrame = 0;
    stickFightState.fighters.forEach(fighter => {
        fighter.vx = 0;
        fighter.attackType = null;
        fighter.attackTimer = 0;
        fighter.attackQueued = null;
    });
    if (stickFightState.victoryLoop) clearInterval(stickFightState.victoryLoop);
    const winner = stickFightState.fighters.find(fighter => fighter.id === stickFightState.winnerId);
    if (winner) {
        winner.y = stickFightConfig.groundY;
        winner.vy = 0;
    }
    const loser = stickFightState.fighters.find(fighter => fighter.id === stickFightState.loserId);
    stickFightState.endingFall = !!loser && loser.y < stickFightConfig.groundY - 1;
    if (loser && stickFightState.endingFall) {
        loser.vy = Math.max(loser.vy, 1.5);
    } else if (loser) {
        loser.y = stickFightConfig.groundY;
        loser.vy = 0;
    }
    stickFightState.victoryLoop = setInterval(() => {
        if (!stickFightState) return;
        stickFightState.victoryFrame++;
        if (stickFightState.endingFall && loser) {
            loser.vy += stickFightConfig.gravity;
            loser.y += loser.vy;
            if (loser.y >= stickFightConfig.groundY) {
                loser.y = stickFightConfig.groundY;
                loser.vy = 0;
                stickFightState.endingFall = false;
                completeStickFight(result, message);
            }
        }
        drawStickFight();
    }, 1000 / 30);
    if (stickFightState.loop) {
        clearInterval(stickFightState.loop);
        stickFightState.loop = null;
        window.stickFightInterval = null;
    }
    if (!stickFightState.endingFall) completeStickFight(result, message);
}

function completeStickFight(result, message) {
    if (!stickFightState || stickFightState.matchResult) return;
    stickFightState.matchResult = result;
    stopStickFightMusic();
    playStickFightSfx('ko');

    if (result === 'p1') {
        localStorage.setItem('stickfight-score-p1', String((parseInt(localStorage.getItem('stickfight-score-p1') || '0', 10)) + 1));
    } else if (result === 'p2') {
        localStorage.setItem('stickfight-score-p2', String((parseInt(localStorage.getItem('stickfight-score-p2') || '0', 10)) + 1));
    } else {
        localStorage.setItem('stickfight-score-draw', String((parseInt(localStorage.getItem('stickfight-score-draw') || '0', 10)) + 1));
    }

    updateStickFightScoreboard();
    setStickFightStatus(message);
    drawStickFight();
}

function updateStickFightScoreboard() {
    const p1 = document.getElementById('stickfight-score-p1');
    const p2 = document.getElementById('stickfight-score-p2');
    const draw = document.getElementById('stickfight-score-draw');
    if (p1) p1.textContent = localStorage.getItem('stickfight-score-p1') || '0';
    if (p2) p2.textContent = localStorage.getItem('stickfight-score-p2') || '0';
    if (draw) draw.textContent = localStorage.getItem('stickfight-score-draw') || '0';
}

function stopStickFight() {
    if (!stickFightState) return;
    if (stickFightState.loop) clearInterval(stickFightState.loop);
    if (stickFightState.victoryLoop) clearInterval(stickFightState.victoryLoop);
    stopStickFightMusic();
    if (stickFightState.tapTimeout) clearTimeout(stickFightState.tapTimeout);
    if (stickFightState.gestureMoveTimeout) clearTimeout(stickFightState.gestureMoveTimeout);
    if (stickFightState.cleanup?.length) {
        stickFightState.cleanup.forEach(cleanup => cleanup());
    }
    if (stickFightState.pseudoFullscreen) {
        stickFightState.shell.classList.remove('stickfight-fullscreen');
        document.body.classList.remove('stickfight-fullscreen-active');
    }
    if (isStickFightFullscreen()) {
        exitStickFightFullscreen().catch(() => {});
    }
    window.stickFightInterval = null;
    document.getElementById('modal-stickfight')?.classList.remove('stickfight-match-active');
    document.body.classList.remove('stickfight-phone-match');
    disposeStickFight3D();
    stickFightState = null;
}

function bindStickFightMobileControls() {
    if (!stickFightState) return;

    const cleanup = [];
    const controls = document.querySelectorAll('#game-stickfight [data-stickfight-input], #game-stickfight [data-stickfight-attack]');
    controls.forEach(button => {
        const inputType = button.dataset.stickfightInput;
        const attackType = button.dataset.stickfightAttack;

        const heldPointers = new Set();

        const refreshHeldInput = () => {
            if (!stickFightState || !inputType) return;
            stickFightState.inputs.p1[inputType] = heldPointers.size > 0;
            button.classList.toggle('active', heldPointers.size > 0);
        };

        const onPointerDown = (event) => {
            if (!stickFightState?.mobileMode) return;
            event.preventDefault();
            try { button.setPointerCapture(event.pointerId); } catch (error) { /* capture is optional */ }
            heldPointers.add(event.pointerId);
            if (inputType) {
                refreshHeldInput();
            } else if (attackType) {
                queueStickFightAttack('p1', attackType);
                button.classList.add('active');
            }
        };

        const onPointerUp = (event) => {
            if (!stickFightState?.mobileMode) return;
            event.preventDefault();
            heldPointers.delete(event.pointerId);
            if (inputType) {
                refreshHeldInput();
            } else if (heldPointers.size === 0) {
                button.classList.remove('active');
            }
        };

        button.addEventListener('pointerdown', onPointerDown);
        button.addEventListener('pointerup', onPointerUp);
        button.addEventListener('pointercancel', onPointerUp);
        cleanup.push(() => {
            button.removeEventListener('pointerdown', onPointerDown);
            button.removeEventListener('pointerup', onPointerUp);
            button.removeEventListener('pointercancel', onPointerUp);
        });
    });

    if (stickFightState.canvas) {
        const onPointerDown = (event) => {
            if (!stickFightState?.mobileMode || event.pointerType === 'mouse') return;
            stickFightState.touchGesture = {
                x: event.clientX,
                y: event.clientY,
                time: Date.now()
            };
        };

        const onPointerUp = (event) => {
            if (!stickFightState?.mobileMode || event.pointerType === 'mouse' || !stickFightState.touchGesture) return;
            event.preventDefault();
            handleStickFightTouchGesture(event.clientX, event.clientY);
            stickFightState.touchGesture = null;
        };

        stickFightState.canvas.addEventListener('pointerdown', onPointerDown);
        stickFightState.canvas.addEventListener('pointerup', onPointerUp);
        stickFightState.canvas.addEventListener('pointercancel', onPointerUp);
        cleanup.push(() => {
            stickFightState.canvas.removeEventListener('pointerdown', onPointerDown);
            stickFightState.canvas.removeEventListener('pointerup', onPointerUp);
            stickFightState.canvas.removeEventListener('pointercancel', onPointerUp);
        });
    }

    stickFightState.cleanup = cleanup;
}

function bindStickFightViewport() {
    if (!stickFightState) return;
    const onResize = () => syncStickFightMatchLayout();
    const onFullscreenChange = () => {
        stickFightState.pseudoFullscreen = false;
        stickFightState.shell.classList.remove('stickfight-fullscreen');
        document.body.classList.remove('stickfight-fullscreen-active');
        syncStickFightUi();
        syncStickFightMatchLayout();
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    document.addEventListener('msfullscreenchange', onFullscreenChange);
    stickFightState.cleanup.push(() => {
        window.removeEventListener('resize', onResize);
        document.removeEventListener('fullscreenchange', onFullscreenChange);
        document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
        document.removeEventListener('msfullscreenchange', onFullscreenChange);
    });
}

function resizeStickFightCanvas() {
    if (!stickFightState?.canvas || !stickFightState.arena) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const fullscreen = isStickFightFullscreen();
    const phoneMatch = shouldUseStickFightPhoneMatchLayout();
    let displayWidth = Math.max(320, stickFightState.arena.clientWidth - 6);
    if (!fullscreen && !phoneMatch) {
        displayWidth = Math.min(displayWidth, stickFightConfig.width);
    }
    let displayHeight = displayWidth * (stickFightConfig.height / stickFightConfig.width);
    if (fullscreen || phoneMatch) {
        const maxHeight = phoneMatch
            ? Math.max(96, stickFightState.arena.clientHeight - 12)
            : Math.max(240, window.innerHeight - 190);
        const maxWidth = phoneMatch
            ? Math.max(160, stickFightState.arena.clientWidth - 12)
            : displayWidth;
        displayWidth = Math.min(displayWidth, maxWidth);
        displayHeight = displayWidth * (stickFightConfig.height / stickFightConfig.width);
        if (displayHeight > maxHeight) {
            displayHeight = maxHeight;
            displayWidth = displayHeight * (stickFightConfig.width / stickFightConfig.height);
        }
    }
    stickFightState.canvas.style.width = `${displayWidth}px`;
    stickFightState.canvas.style.height = `${displayHeight}px`;
    stickFightState.canvas.width = Math.round(displayWidth * dpr);
    stickFightState.canvas.height = Math.round(displayHeight * dpr);
    stickFightState.ctx = stickFightState.canvas.getContext('2d');
    stickFightState.ctx.imageSmoothingEnabled = true;
    stickFightState.renderScale = {
        x: stickFightState.canvas.width / stickFightConfig.width,
        y: stickFightState.canvas.height / stickFightConfig.height
    };
    stickFightState.view3d?.resize();
    drawStickFight();
}

async function toggleStickFightFullscreen() {
    if (!stickFightState?.shell) return;
    try {
        if (isStickFightFullscreen()) {
            if (stickFightState.pseudoFullscreen) {
                stickFightState.pseudoFullscreen = false;
                stickFightState.shell.classList.remove('stickfight-fullscreen');
                document.body.classList.remove('stickfight-fullscreen-active');
            } else {
                await exitStickFightFullscreen();
            }
        } else if (stickFightState.shell.requestFullscreen || stickFightState.shell.webkitRequestFullscreen || stickFightState.shell.msRequestFullscreen) {
            await requestStickFightFullscreen(stickFightState.shell);
        } else {
            stickFightState.pseudoFullscreen = true;
            stickFightState.shell.classList.add('stickfight-fullscreen');
            document.body.classList.add('stickfight-fullscreen-active');
        }
    } catch (error) {
        console.warn('Unable to toggle fullscreen mode.', error);
        if (!stickFightState.pseudoFullscreen) {
            stickFightState.pseudoFullscreen = true;
            stickFightState.shell.classList.add('stickfight-fullscreen');
            document.body.classList.add('stickfight-fullscreen-active');
        } else {
            setStickFightStatus('Fullscreen is not available in this browser.');
        }
    }
    syncStickFightUi();
    resizeStickFightCanvas();
}

function spawnStickFightProjectile(fighter, attackDefinition) {
    if (!stickFightState) return;
    const projectile = {
        ownerId: fighter.id,
        x: fighter.x + fighter.facing * (attackDefinition.spawnOffset || 34),
        y: fighter.y - (attackDefinition.originY || 42),
        vx: fighter.facing * (attackDefinition.projectileSpeed || 8),
        radius: attackDefinition.radius || 14,
        damage: Math.max(1, Math.round(attackDefinition.damage * (fighter.damageMultiplier ?? 1))),
        energyGain: attackDefinition.energyGain ?? attackDefinition.damage,
        knockbackX: attackDefinition.knockbackX,
        knockbackY: attackDefinition.knockbackY,
        color: attackDefinition.effectColor,
        glowColor: attackDefinition.glowColor,
        sprite: attackDefinition.sprite || 'orb',
        life: attackDefinition.sprite === 'orb' ? 120 : 80,
        trailWidth: attackDefinition.trailWidth || 10,
        burstCount: attackDefinition.burstCount || 12
    };
    stickFightState.projectiles.push(projectile);
    spawnStickFightBurst(projectile.x, projectile.y, projectile.color, Math.max(8, Math.round(projectile.radius / 2)));
}

function updateStickFightProjectiles() {
    if (!stickFightState?.projectiles?.length) return;
    const survivors = [];
    stickFightState.projectiles.forEach(projectile => {
        projectile.x += projectile.vx;
        projectile.life--;
        projectile.y += Math.sin(projectile.life / 10) * (projectile.sprite === 'orb' ? 0.45 : 0.18);
        if (projectile.x < -80 || projectile.x > stickFightConfig.width + 80 || projectile.life <= 0) {
            return;
        }

        const target = stickFightState.fighters.find(fighter => fighter.id !== projectile.ownerId);
        if (target) {
            const hitX = Math.abs(target.x - projectile.x) <= projectile.radius + 16;
            const hitY = Math.abs((target.y - 42) - projectile.y) <= projectile.radius + 26;
            if (hitX && hitY) {
                const attacker = stickFightState.fighters.find(fighter => fighter.id === projectile.ownerId);
                applyStickFightDamage(attacker, target, projectile.damage, projectile.knockbackX, projectile.knockbackY, Math.sign(projectile.vx || 1));
                if (attacker) grantStickFightEnergy(attacker, projectile.energyGain);
                spawnStickFightBurst(projectile.x, projectile.y, projectile.color, projectile.burstCount);
                playStickFightSfx('projectile-hit');
                return;
            }
        }
        survivors.push(projectile);
    });
    stickFightState.projectiles = survivors;
}

function spawnStickFightBurst(x, y, color, count = 10) {
    if (!stickFightState) return;
    for (let index = 0; index < count; index++) {
        const angle = (Math.PI * 2 * index) / count;
        const speed = 0.8 + Math.random() * 2.8;
        stickFightState.effects.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.6,
            life: 18 + Math.floor(Math.random() * 10),
            maxLife: 28,
            size: 2 + Math.random() * 4,
            color
        });
    }
}

function updateStickFightEffects() {
    if (!stickFightState?.effects?.length) return;
    stickFightState.effects = stickFightState.effects.filter(effect => {
        effect.x += effect.vx;
        effect.y += effect.vy;
        effect.vy += 0.08;
        effect.life--;
        return effect.life > 0;
    });
}

function handleStickFightTouchGesture(endX, endY) {
    if (!stickFightState?.touchGesture || !stickFightState.canvas) return;

    const { x, y, time } = stickFightState.touchGesture;
    const deltaX = endX - x;
    const deltaY = endY - y;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);
    const duration = Date.now() - time;

    if (absY > 50 && absY > absX && deltaY < -16) {
        pulseStickFightJump('p1');
        return;
    }

    if (absY > 56 && absY > absX && deltaY > 20) {
        const p1 = getStickFightFighter('p1');
        if (p1?.specials?.skill1) {
            queueStickFightAttack('p1', p1.specials.skill1);
        }
        return;
    }

    if (absX > 44 && absX > absY) {
        if (absX > 90 || duration < 180) {
            stickFightState.inputs.p1.left = deltaX < 0;
            stickFightState.inputs.p1.right = deltaX > 0;
            queueStickFightAttack('p1', 'dash');
        } else {
            nudgeStickFightMove(deltaX < 0 ? 'left' : 'right');
        }
        return;
    }

    if (duration >= 420 && absX < 28 && absY < 28) {
        const p1 = getStickFightFighter('p1');
        if (p1?.specials?.skill2) {
            queueStickFightAttack('p1', p1.specials.skill2);
            return;
        }
    }

    if (duration < 260 && absX < 24 && absY < 24) {
        const rect = stickFightState.canvas.getBoundingClientRect();
        const isRightTap = endX - rect.left > rect.width / 2;
        if (stickFightState.tapTimeout) {
            clearTimeout(stickFightState.tapTimeout);
            stickFightState.tapTimeout = null;
            queueStickFightAttack('p1', 'uppercut');
        } else {
            stickFightState.tapTimeout = setTimeout(() => {
                queueStickFightAttack('p1', isRightTap ? 'kick' : 'punch');
                stickFightState.tapTimeout = null;
            }, 180);
        }
    }
}

function nudgeStickFightMove(direction) {
    if (!stickFightState?.inputs?.p1) return;
    stickFightState.inputs.p1.left = direction === 'left';
    stickFightState.inputs.p1.right = direction === 'right';
    if (stickFightState.gestureMoveTimeout) clearTimeout(stickFightState.gestureMoveTimeout);
    stickFightState.gestureMoveTimeout = setTimeout(() => {
        if (!stickFightState?.inputs?.p1) return;
        stickFightState.inputs.p1.left = false;
        stickFightState.inputs.p1.right = false;
        stickFightState.gestureMoveTimeout = null;
    }, 180);
}

function pulseStickFightJump(fighterId) {
    if (!stickFightState?.inputs?.[fighterId]) return;
    stickFightState.inputs[fighterId].jump = true;
    setTimeout(() => {
        if (!stickFightState?.inputs?.[fighterId]) return;
        stickFightState.inputs[fighterId].jump = false;
    }, 120);
}

function getStickFightFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement || null;
}

function isStickFightFullscreen() {
    if (!stickFightState?.shell) return false;
    return getStickFightFullscreenElement() === stickFightState.shell || !!stickFightState.pseudoFullscreen;
}

async function requestStickFightFullscreen(element) {
    if (element.requestFullscreen) {
        return element.requestFullscreen();
    }
    if (element.webkitRequestFullscreen) {
        return element.webkitRequestFullscreen();
    }
    if (element.msRequestFullscreen) {
        return element.msRequestFullscreen();
    }
    return Promise.reject(new Error('Fullscreen API unavailable.'));
}

async function exitStickFightFullscreen() {
    if (document.exitFullscreen) {
        return document.exitFullscreen();
    }
    if (document.webkitExitFullscreen) {
        return document.webkitExitFullscreen();
    }
    if (document.msExitFullscreen) {
        return document.msExitFullscreen();
    }
    return Promise.resolve();
}

// ============= HANGMAN =============
const hangmanWords = [
    { word: 'rainbow', hint: 'Appears after rain' },
    { word: 'volcano', hint: 'Erupts with lava' },
    { word: 'compass', hint: 'Shows direction' },
    { word: 'penguin', hint: 'A flightless bird' },
    { word: 'lantern', hint: 'A portable light source' },
    { word: 'diamond', hint: 'A precious gemstone' },
    { word: 'pyramid', hint: 'Ancient Egyptian structure' },
    { word: 'tsunami', hint: 'A giant ocean wave' },
    { word: 'cactus', hint: 'Desert plant with spines' },
    { word: 'leopard', hint: 'A spotted big cat' },
    { word: 'dolphin', hint: 'A clever sea mammal' },
    { word: 'tornado', hint: 'A spinning wind storm' },
    { word: 'blanket', hint: 'Keeps you warm in bed' },
    { word: 'kitchen', hint: 'Room where food is cooked' },
    { word: 'bicycle', hint: 'A two-wheeled vehicle' },
    { word: 'captain', hint: 'Leader of a ship or team' },
    { word: 'library', hint: 'A place full of books' },
    { word: 'magnet', hint: 'Attracts iron objects' },
    { word: 'pirate', hint: 'Sails the sea looking for treasure' }
];

const HANGMAN_QUIZ_SIZE = 20;
let hangmanLibraryCache = null;

const hangmanStages = [
    `
  +---+
  |   |
      |
      |
      |
      |
=========`,
    `
  +---+
  |   |
  O   |
      |
      |
      |
=========`,
    `
  +---+
  |   |
  O   |
  |   |
      |
      |
=========`,
    `
  +---+
  |   |
  O   |
 /|   |
      |
      |
=========`,
    `
  +---+
  |   |
  O   |
 /|\\  |
      |
      |
=========`,
    `
  +---+
  |   |
  O   |
 /|\\  |
 /    |
      |
=========`,
    `
  +---+
  |   |
  O   |
 /|\\  |
 / \\  |
      |
=========`
];

let hangmanWord, hangmanHint, hangmanGuessed, hangmanWrong;
let hangmanAnswered, hangmanScore, hangmanTotal, hangmanIndex;

function normalizeHangmanEntry(entry) {
    if (!entry || typeof entry.word !== 'string') return null;
    const word = entry.word.trim().toLowerCase();
    if (!word || word.length < 4 || word.length > 12 || !/^[a-z]+$/.test(word)) return null;
    return {
        word,
        hint: entry.hint && typeof entry.hint === 'string' ? entry.hint.trim() : 'A common English word'
    };
}

async function loadHangmanLibrary() {
    if (hangmanLibraryCache) return hangmanLibraryCache;

    const fallback = hangmanWords.map(normalizeHangmanEntry).filter(Boolean);
    try {
        const res = await fetch('data/hangman-library.json');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = await res.json();
        const parsed = Array.isArray(raw) ? raw.map(normalizeHangmanEntry).filter(Boolean) : [];
        hangmanLibraryCache = parsed.length ? parsed : fallback;
    } catch (error) {
        console.warn('Failed to load hangman library, using fallback list.', error);
        hangmanLibraryCache = fallback;
    }

    return hangmanLibraryCache;
}

function startHangmanRound() {
    const queue = window._hangmanQueue || [];
    const entry = queue[hangmanIndex];
    if (!entry) {
        endHangmanQuiz();
        return;
    }

    hangmanWord = entry.word;
    hangmanHint = entry.hint;
    hangmanGuessed = new Set();
    hangmanWrong = 0;
    hangmanAnswered = false;

    const progressEl = document.getElementById('hangman-progress');
    if (progressEl) {
        progressEl.textContent = `Question ${hangmanIndex + 1} of ${queue.length}`;
    }

    const scoreEl = document.getElementById('hangman-score');
    if (scoreEl) {
        scoreEl.textContent = `Score: ${hangmanScore} / ${hangmanTotal}`;
    }

    const hintEl = document.getElementById('hangman-hint');
    if (hintEl) {
        hintEl.textContent = hangmanWrong >= 3 ? `💡 ${hangmanHint}` : (isTouchGameUi() ? 'Hint unlocks after 3 misses · tap the letters' : 'Hint unlocks after 3 misses · type letters on your keyboard');
    }

    const statusEl = document.getElementById('hangman-status');
    if (statusEl) {
        statusEl.textContent = `Lives left: ${hangmanStages.length - 1 - hangmanWrong}`;
        statusEl.style.color = '';
    }

    const nextBtn = document.getElementById('hangman-next-btn');
    if (nextBtn) {
        nextBtn.style.display = 'none';
    }

    buildHangmanKeyboard();
    renderHangman();
}

function hangmanKeyHandler(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const letter = e.key.toLowerCase();
    if (!/^[a-z]$/.test(letter)) return;
    const modal = document.getElementById('modal-hangman');
    if (!modal || !modal.classList.contains('active')) return;
    e.preventDefault();
    guessHangman(letter);
}

async function initHangman(review = false) {
    document.removeEventListener('keydown', hangmanKeyHandler);
    const library = await loadHangmanLibrary();
    const missed = window.GameLearning ? window.GameLearning.missedItems('hangman') : [];
    const queue = review && missed.length
        ? missed.map((item) => ({ word: item.word, hint: item.hint || 'A common English word' }))
        : shuffleCopy(library).slice(0, Math.min(HANGMAN_QUIZ_SIZE, library.length));
    window._hangmanQueue = queue;

    hangmanIndex = 0;
    hangmanScore = 0;
    hangmanTotal = 0;

    const container = document.getElementById('game-hangman');
    if (!container) return;

    if (!queue.length) {
        container.innerHTML = '<p style="text-align:center; color:#ef4444; font-weight:600;">No hangman words available right now.</p>';
        return;
    }

    container.innerHTML = `
        <div class="score-display" id="hangman-score" style="margin-bottom:10px;">Score: 0 / 0</div>
        <div class="status-text" id="hangman-progress" style="margin-bottom:12px;">Question 1 of ${queue.length}</div>
        <div class="hangman-layout">
            <pre class="hangman-drawing" id="hangman-drawing"></pre>
            <div style="flex:1; min-width:200px;">
                <p class="scramble-hint" id="hangman-hint"></p>
                <div class="hangman-word" id="hangman-word"></div>
                <div class="status-text" id="hangman-status" style="min-height:28px;"></div>
                <div class="hangman-keyboard" id="hangman-keyboard"></div>
            </div>
        </div>
        <div style="text-align:center; margin-top:15px; display:flex; gap:10px; justify-content:center;">
            <button class="btn" id="hangman-next-btn" style="display:none;" onclick="nextHangmanQuestion()">Next ➡️</button>
            <button class="btn" style="background: linear-gradient(135deg,#334155,#0f172a);" onclick="initHangman()">New 20</button>
        </div>
    `;

    document.addEventListener('keydown', hangmanKeyHandler);
    startHangmanRound();
}

function renderHangman() {
    const drawEl = document.getElementById('hangman-drawing');
    const wordEl = document.getElementById('hangman-word');
    if (!drawEl || !wordEl) return;

    drawEl.textContent = hangmanStages[hangmanWrong];

    wordEl.replaceChildren();
    hangmanWord.split('').forEach(letter => {
        const span = document.createElement('div');
        span.className = 'hangman-letter';
        span.textContent = hangmanGuessed.has(letter) ? letter.toUpperCase() : '';
        wordEl.appendChild(span);
    });
}

function buildHangmanKeyboard() {
    const kb = document.getElementById('hangman-keyboard');
    if (!kb) return;
    kb.replaceChildren();
    'abcdefghijklmnopqrstuvwxyz'.split('').forEach(letter => {
        const btn = document.createElement('button');
        btn.className = 'hangman-key';
        btn.id = `hkey-${letter}`;
        btn.textContent = letter.toUpperCase();
        btn.onclick = () => guessHangman(letter);
        kb.appendChild(btn);
    });
}

function guessHangman(letter) {
    if (hangmanAnswered) return;
    if (hangmanGuessed.has(letter)) return;
    hangmanGuessed.add(letter);

    const btn = document.getElementById(`hkey-${letter}`);
    const statusEl = document.getElementById('hangman-status');

    if (hangmanWord.includes(letter)) {
        playGameSfx('correct');
        if (btn) btn.classList.add('right-key');
        // Check win
        const allRevealed = hangmanWord.split('').every(l => hangmanGuessed.has(l));
        if (allRevealed) {
            renderHangman();
            if (btn) btn.disabled = true;
            completeHangmanRound(true);
            if (window.GameLearning) window.GameLearning.clearMiss('hangman', hangmanWord);
            playGameSfx('win');
            if (statusEl) { statusEl.textContent = '🎉 You won!'; statusEl.style.color = '#10b981'; }
            return;
        }
    } else {
        hangmanWrong++;
        playGameSfx('wrong');
        if (btn) btn.classList.add('wrong-key');
        const hintEl = document.getElementById('hangman-hint');
        if (hintEl && hangmanWrong >= 3) hintEl.textContent = `💡 ${hangmanHint}`;
        if (hangmanWrong >= hangmanStages.length - 1) {
            hangmanGuessed = new Set(hangmanWord.split(''));
            renderHangman();
            if (btn) btn.disabled = true;
            completeHangmanRound(false);
            if (window.GameLearning) window.GameLearning.rememberMiss('hangman', { id: hangmanWord, word: hangmanWord, hint: hangmanHint });
            playGameSfx('lose');
            if (statusEl) {
                statusEl.textContent = `💀 Game over! The word was: ${hangmanWord.toUpperCase()}`;
                statusEl.style.color = '#ef4444';
            }
            return;
        }
    }
    if (btn) btn.disabled = true;
    if (statusEl && !hangmanAnswered) {
        statusEl.textContent = `Lives left: ${hangmanStages.length - 1 - hangmanWrong}`;
        statusEl.style.color = '';
    }
    renderHangman();
}

function completeHangmanRound(won) {
    if (hangmanAnswered) return;
    hangmanAnswered = true;
    hangmanTotal++;
    if (won) hangmanScore++;

    const scoreEl = document.getElementById('hangman-score');
    if (scoreEl) {
        scoreEl.textContent = `Score: ${hangmanScore} / ${hangmanTotal}`;
    }

    disableHangmanKeyboard();

    const nextBtn = document.getElementById('hangman-next-btn');
    if (nextBtn) {
        const isLast = hangmanIndex >= (window._hangmanQueue.length - 1);
        nextBtn.textContent = isLast ? 'See Results 🏁' : 'Next ➡️';
        nextBtn.style.display = 'inline-block';
    }
}

function nextHangmanQuestion() {
    hangmanIndex++;
    if (hangmanIndex >= window._hangmanQueue.length) {
        endHangmanQuiz();
    } else {
        startHangmanRound();
    }
}

function endHangmanQuiz() {
    const container = document.getElementById('game-hangman');
    if (!container) return;
    const pct = hangmanTotal ? Math.round((hangmanScore / hangmanTotal) * 100) : 0;
    const badge = pct >= 90 ? '🏅' : pct >= 70 ? '🎯' : '🪢';
    container.innerHTML = `
        <div style="text-align:center; padding: 25px;">
            <div style="font-size:4em; margin-bottom:12px;">${badge}</div>
            <h3 style="font-size:1.8em; color:#2c3e50; margin-bottom:10px;">Hangman Complete!</h3>
            <p style="font-size:1.2em; color:#7f8c8d; margin-bottom:20px;">You solved <strong style="color:#667eea;">${hangmanScore}</strong> out of <strong>${hangmanTotal}</strong> words.</p>
            ${learningRewardHtml(hangmanScore, hangmanTotal)}
            <button class="btn" onclick="initHangman()">Play New 20 🔁</button>
            ${reviewMissedButton('hangman', 'initHangman(true)')}
        </div>
    `;
}

function disableHangmanKeyboard() {
    document.querySelectorAll('.hangman-key').forEach(b => { b.disabled = true; });
}

// ============= K-POP EMOJI QUIZ =============
const kpopEmojiGroups = [
    { group: 'BTS', emojis: '💜🎤🌍✨', hint: '7-member boy group, massive global fanbase' },
    { group: 'BLACKPINK', emojis: '🌹🖤💗💅', hint: 'Girl group with rose, black & pink vibes' },
    { group: 'EXO', emojis: '🌌⭐🔵🌠', hint: 'Stars from a galaxy, Korean-Chinese group' },
    { group: 'TWICE', emojis: '🦋🌈🎀✌️', hint: '9-member girl group, colorful & cheerful' },
    { group: 'SEVENTEEN', emojis: '1️⃣7️⃣💎🎪🎭', hint: '13 members, 3 units, 1 team' },
    { group: 'GOT7', emojis: '🦅7️⃣✈️🌟', hint: 'International 7-member boy group' },
    { group: 'Stray Kids', emojis: '🗝️🌀🎸🔥', hint: 'Self-produced boy group, known for intense concepts' },
    { group: 'RED VELVET', emojis: '🔴🍓🎪🌹', hint: 'Dual concept: red (bold) & velvet (soft)' },
    { group: 'NCT', emojis: '🔷💚🧩♾️', hint: 'Neo Culture Technology, unlimited members concept' },
    { group: 'ENHYPEN', emojis: '🌙🧛🗡️🌑', hint: 'Dark vampire-inspired debut concepts' },
    { group: 'aespa', emojis: '🤖🌸💫🪞', hint: 'AI avatars & real members coexist' },
    { group: 'IVE', emojis: '👑💙🌺🏆', hint: 'Regal girl group with crown imagery' },
    { group: 'LE SSERAFIM', emojis: '🪶🌊💛🔱', hint: 'Fearless concept, "I\'m the revolution"' },
    { group: 'ATEEZ', emojis: '🏴‍☠️🗺️⚓🔮', hint: 'Pirate concept, "Treasure" series' },
    { group: 'MONSTA X', emojis: '👾🔥🕶️💪', hint: 'Monster-themed powerful boy group' },
    { group: 'SHINee', emojis: '💎✨🕺🌟', hint: 'Shinee world, iconic SM boy group' },
    { group: 'f(x)', emojis: '⚗️🔬💜🌀', hint: 'Experimental girl group, named after a function' },
    { group: 'MAMAMOO', emojis: '🎷🌻🎤🌙', hint: 'Powerful vocal girl group with retro vibes' },
    { group: 'Super Junior', emojis: '👔🎩🕺🌏', hint: 'Large veteran boy group, pioneers of Hallyu' },
    { group: 'Girls\' Generation', emojis: '👧🍬🎵🏃', hint: 'SNSD, iconic girl group, "Gee"' }
];

const KPOP_QUIZ_SIZE = 20;
let kpopEmojiLibraryCache = null;

function normalizeKpopEmojiEntry(entry) {
    if (!entry || typeof entry.group !== 'string' || typeof entry.emojis !== 'string') return null;
    return {
        group: entry.group.trim(),
        emojis: entry.emojis.trim(),
        hint: entry.hint && typeof entry.hint === 'string' ? entry.hint.trim() : 'Guess the group from emoji clues'
    };
}

async function loadKpopEmojiLibrary() {
    if (kpopEmojiLibraryCache) return kpopEmojiLibraryCache;

    const fallback = kpopEmojiGroups.map(normalizeKpopEmojiEntry).filter(Boolean);
    try {
        const res = await fetch('data/kpop-emoji-library.json');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = await res.json();
        const parsed = Array.isArray(raw) ? raw.map(normalizeKpopEmojiEntry).filter(Boolean) : [];
        kpopEmojiLibraryCache = parsed.length ? parsed : fallback;
    } catch (error) {
        console.warn('Failed to load K-POP emoji library, using fallback list.', error);
        kpopEmojiLibraryCache = fallback;
    }

    return kpopEmojiLibraryCache;
}

let kpopScore, kpopTotal, kpopCurrentIndex, kpopAnswered;

async function initKpopEmoji(review = false) {
    const library = await loadKpopEmojiLibrary();
    const shuffled = shuffleCopy(library);
    const missed = window.GameLearning ? window.GameLearning.missedItems('kpopemoji') : [];

    kpopScore = 0;
    kpopTotal = 0;
    kpopAnswered = false;
    kpopCurrentIndex = 0;
    window._kpopQueue = review && missed.length ? missed : shuffled.slice(0, Math.min(KPOP_QUIZ_SIZE, shuffled.length));

    const container = document.getElementById('game-kpopemoji');
    if (!container) return;

    if (!window._kpopQueue.length) {
        container.innerHTML = '<p style="text-align:center; color:#ef4444; font-weight:600;">No K-POP emoji questions available right now.</p>';
        return;
    }

    container.innerHTML = `
        <style>
            .kpop-score { text-align:center; font-size:1.1em; font-weight:600; color:#667eea; margin-bottom:12px; }
            .kpop-progress { text-align:center; font-size:0.9em; color:#7f8c8d; margin-bottom:18px; }
            .kpop-emojis { text-align:center; font-size:3.5em; letter-spacing:8px; margin-bottom:14px; line-height:1.3; }
            .kpop-hint { text-align:center; color:#7f8c8d; font-size:0.92em; font-style:italic; margin-bottom:22px; min-height:22px; }
            .kpop-options { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:18px; }
            .kpop-opt-btn { padding:14px 10px; font-size:1em; font-weight:600; background:#f8f9fa; color:#2c3e50; border:2px solid #e9ecef; border-radius:12px; cursor:pointer; transition:all 0.2s; }
            .kpop-opt-btn:hover:not(:disabled) { background:#667eea; color:white; border-color:#667eea; transform:translateY(-2px); }
            .kpop-opt-btn.kpop-correct { background:#10b981 !important; color:white !important; border-color:#10b981 !important; }
            .kpop-opt-btn.kpop-wrong { background:#ef4444 !important; color:white !important; border-color:#ef4444 !important; }
            .kpop-status { text-align:center; font-size:1.05em; font-weight:600; min-height:28px; margin-bottom:10px; }
            .kpop-next-btn { display:inline-block; }
            .kpop-result { text-align:center; padding:20px; }
            .kpop-result .big-emoji { font-size:4em; margin-bottom:12px; }
        </style>
        <div class="kpop-score" id="kpop-score">Score: 0</div>
        <div class="kpop-progress" id="kpop-progress">Question 1 of ${window._kpopQueue.length}</div>
        <div class="kpop-emojis" id="kpop-emojis"></div>
        <div class="kpop-hint" id="kpop-hint"></div>
        <div class="kpop-options" id="kpop-options"></div>
        <div class="kpop-status" id="kpop-status"></div>
        <div style="display:flex; gap:10px; justify-content:center; margin-top:15px;">
            <button class="btn kpop-next-btn" id="kpop-next-btn" style="display:none;" onclick="nextKpopQuestion()">Next ➡️</button>
            <button class="btn" style="background: linear-gradient(135deg,#334155,#0f172a);" onclick="initKpopEmoji()">New 20</button>
        </div>
    `;

    renderKpopQuestion();
}

function renderKpopQuestion() {
    const queue = window._kpopQueue;
    const item = queue[kpopCurrentIndex];
    kpopAnswered = false;

    document.getElementById('kpop-score').textContent = `Score: ${kpopScore}`;
    document.getElementById('kpop-progress').textContent = `Question ${kpopCurrentIndex + 1} of ${queue.length}`;
    document.getElementById('kpop-emojis').textContent = item.emojis;
    document.getElementById('kpop-hint').textContent = `💡 ${item.hint}`;
    document.getElementById('kpop-status').textContent = '';
    const nextBtn = document.getElementById('kpop-next-btn');
    if (nextBtn) nextBtn.style.display = 'none';

    // Build 4 options: the correct answer + 3 random wrong answers
    const wrongPool = queue.filter((_, i) => i !== kpopCurrentIndex);
    const wrongs = shuffleCopy(wrongPool).slice(0, 3);
    const options = shuffleCopy([item, ...wrongs]);

    const optionsEl = document.getElementById('kpop-options');
    optionsEl.replaceChildren();
    options.forEach(opt => {
        const btn = document.createElement('button');
        btn.className = 'kpop-opt-btn';
        btn.textContent = opt.group;
        btn.onclick = () => answerKpop(opt.group, btn, item.group);
        optionsEl.appendChild(btn);
    });
}

function answerKpop(chosen, btn, correct) {
    if (kpopAnswered) return;
    kpopAnswered = true;
    kpopTotal++;

    const statusEl = document.getElementById('kpop-status');
    const optionsEl = document.getElementById('kpop-options');
    optionsEl.querySelectorAll('.kpop-opt-btn').forEach(b => { b.disabled = true; });

    if (chosen === correct) {
        btn.classList.add('kpop-correct');
        playGameSfx('correct');
        kpopScore++;
        if (window.GameLearning) window.GameLearning.clearMiss('kpopemoji', correct);
        document.getElementById('kpop-score').textContent = `Score: ${kpopScore}`;
        statusEl.textContent = '✅ Correct! 🎉';
        statusEl.style.color = '#10b981';
    } else {
        btn.classList.add('kpop-wrong');
        playGameSfx('wrong');
        const missedItem = (window._kpopQueue || [])[kpopCurrentIndex];
        if (window.GameLearning && missedItem) window.GameLearning.rememberMiss('kpopemoji', { ...missedItem, id: correct });
        // Highlight correct answer
        optionsEl.querySelectorAll('.kpop-opt-btn').forEach(b => {
            if (b.textContent === correct) b.classList.add('kpop-correct');
        });
        statusEl.textContent = `❌ It was ${correct}`;
        statusEl.style.color = '#ef4444';
    }

    const nextBtn = document.getElementById('kpop-next-btn');
    if (nextBtn) {
        const isLast = kpopCurrentIndex >= window._kpopQueue.length - 1;
        nextBtn.textContent = isLast ? 'See Results 🏁' : 'Next ➡️';
        nextBtn.style.display = 'block';
    }
}

function nextKpopQuestion() {
    kpopCurrentIndex++;
    if (kpopCurrentIndex >= window._kpopQueue.length) {
        endKpopEmoji();
    } else {
        renderKpopQuestion();
    }
}

function endKpopEmoji() {
    const container = document.getElementById('game-kpopemoji');
    if (!container) return;
    const pct = Math.round((kpopScore / kpopTotal) * 100);
    let medal = pct === 100 ? '🥇' : pct >= 80 ? '🥈' : pct >= 60 ? '🥉' : '🎤';
    let msg = pct === 100 ? 'Perfect K-POP Fan!' : pct >= 80 ? 'Amazing K-POP Knowledge!' : pct >= 60 ? 'Pretty Good Kpoppy!' : 'Keep stanning!';
    container.innerHTML = `
        <div class="kpop-result">
            <div class="big-emoji">${medal}</div>
            <h3 style="font-size:1.8em; color:#2c3e50; margin-bottom:10px;">${msg}</h3>
            <p style="font-size:1.3em; color:#7f8c8d; margin-bottom:20px;">
                You got <strong style="color:#667eea;">${kpopScore}</strong> out of <strong>${kpopTotal}</strong> correct!
            </p>
            ${learningRewardHtml(kpopScore, kpopTotal)}
            <button class="btn" onclick="initKpopEmoji()">Play Again 🔁</button>
            ${reviewMissedButton('kpopemoji', 'initKpopEmoji(true)')}
        </div>
        <style>
            .kpop-result { text-align:center; padding:20px; }
            .kpop-result .big-emoji { font-size:4em; margin-bottom:12px; }
        </style>
    `;
}

// ============= K-POP IDOL QUIZ =============
const kpopIdols = [
    { idol: 'IU', emojis: '🌸🎵🌙🦋', hint: "Korea's national sweetheart, actress & soloist" },
    { idol: 'G-Dragon', emojis: '👑💎🎨🔥', hint: 'BIGBANG leader, fashion icon & pioneer' },
    { idol: 'Taeyang', emojis: '☀️🌊💪🎤', hint: "BIGBANG member, known for 'Eyes, Nose, Lips'" },
    { idol: 'BoA', emojis: '👸🌟💃🎤', hint: 'Queen of K-pop, trailblazer of the Hallyu wave' },
    { idol: 'Taeyeon', emojis: '🌙🤍🎵✨', hint: "Girls' Generation leader, beloved soloist" },
    { idol: 'Sunmi', emojis: '🌙🎭💋🌊', hint: "Former Wonder Girls member, known for 'Gashina'" },
    { idol: 'Hwasa', emojis: '🔥💄👑🌹', hint: 'MAMAMOO member, fierce & confident soloist' },
    { idol: 'Jimin', emojis: '🌸💜🕊️🩰', hint: 'BTS member celebrated for graceful dancing' },
    { idol: 'V', emojis: '🐻🎨🌌💜', hint: 'BTS member with a deep voice & artistic soul' },
    { idol: 'Jennie', emojis: '💅🐝🌹👑', hint: 'BLACKPINK member & solo artist, effortlessly chic' },
    { idol: 'Lisa', emojis: '🦋💛🔥👸', hint: 'BLACKPINK main dancer from Thailand' },
    { idol: 'Rosé', emojis: '🌹🎸🍷🌷', hint: 'BLACKPINK member known for her airy, husky vocals' },
    { idol: 'Karina', emojis: '🤖🖤💙🪞', hint: 'aespa leader with sharp visuals & strong stage presence' },
    { idol: 'Seulgi', emojis: '🐻🌊🎤💃', hint: 'Red Velvet main dancer, bear-like cuteness' },
    { idol: 'Yeji', emojis: '🦊🔥💫🎯', hint: 'ITZY leader with fierce, charismatic performances' },
    { idol: 'Wonyoung', emojis: '👑🌸🤍🌟', hint: 'IVE center, known for elegant tall visuals' },
    { idol: 'Hanni', emojis: '🐱🎀💗🌸', hint: 'NewJeans Vietnamese-Australian member' },
    { idol: 'Kai', emojis: '🐆🕺🌙🌊', hint: "EXO's main dancer, powerful & sensual performer" },
    { idol: 'Taemin', emojis: '🌙🌹🕊️💎', hint: 'SHINee member, legendary solo performer' },
    { idol: 'Chungha', emojis: '💃🌺🔥🏆', hint: "Former I.O.I member, powerful solo dancer known for 'Gotta Go'" },
    // ENHYPEN
    { idol: 'Jungwon', emojis: '🐱🌙✨🎵', hint: 'ENHYPEN leader with cat-like features and charismatic stage presence' },
    { idol: 'Heeseung', emojis: '🎸🌟🎤💪', hint: 'ENHYPEN multi-talented main vocalist, dancer and rapper' },
    { idol: 'Jay', emojis: '🌏😄🇺🇸🎤', hint: 'ENHYPEN trilingual member raised in Seattle' },
    { idol: 'Jake', emojis: '🇦🇺🌺💙🎵', hint: 'ENHYPEN Australian member with warm, melodic vocals' },
    { idol: 'Sunghoon', emojis: '⛸️❄️🤍👑', hint: 'ENHYPEN former figure skater known as the ice prince' },
    { idol: 'Sunoo', emojis: '☀️😊🌻💛', hint: "ENHYPEN's sunshine member, famous for his bright crescent-eye smile" },
    { idol: 'Ni-ki', emojis: '🇯🇵💃🔥🐍', hint: 'ENHYPEN youngest member, Japanese main dancer with explosive stage presence' },
    // Stray Kids
    { idol: 'Bang Chan', emojis: '🇦🇺🎵🌙💪', hint: 'Stray Kids leader, Australian-born producer of 3RACHA' },
    { idol: 'Lee Know', emojis: '🐱💃🌟🔥', hint: 'Stray Kids main dancer and cat lover' },
    { idol: 'Changbin', emojis: '🎤💥🔥⚡', hint: 'Stray Kids rapper renowned for rapid-fire deep-voice delivery' },
    { idol: 'Hyunjin', emojis: '🎨🌹🌊👑', hint: 'Stray Kids visual, painter and artistic performer' },
    { idol: 'Han', emojis: '🌧️🎵💔✍️', hint: 'Stray Kids rapper and emotional lyricist of 3RACHA' },
    { idol: 'Felix', emojis: '🇦🇺🌙💛✨', hint: 'Stray Kids Australian member with a surprisingly deep voice and freckles' },
    { idol: 'Seungmin', emojis: '⚾🐶🎤🌸', hint: 'Stray Kids vocalist and passionate baseball fan' },
    { idol: 'I.N', emojis: '🐣🌟😊🎵', hint: 'Stray Kids youngest member (maknae) with bright, youthful energy' },
    // BABYMONSTER
    { idol: 'Rora', emojis: '🌟💙🎤✨', hint: 'BABYMONSTER Korean main vocalist with powerful stage presence' },
    { idol: 'Pharita', emojis: '🌺🇹🇭💃🌸', hint: 'BABYMONSTER Thai member known for graceful dancing' },
    { idol: 'Asa', emojis: '🇯🇵🌙🎵💫', hint: 'BABYMONSTER Japanese member with a captivating charisma' },
    { idol: 'Ahyeon', emojis: '🔥💪🎤👑', hint: 'BABYMONSTER Korean rapper and vocalist with fierce energy' },
    { idol: 'Rami', emojis: '🌹🎤💗🌟', hint: 'BABYMONSTER Korean member with a sweet, melodic voice' },
    { idol: 'Chiquita', emojis: '🇹🇭💛🌺🎵', hint: 'BABYMONSTER Thai member with vibrant, joyful performances' },
    { idol: 'Ruka', emojis: '🇯🇵🌊💙✨', hint: 'BABYMONSTER Japanese member with sharp dance skills' }
];

let kpopIdolLibraryCache = null;

function normalizeKpopIdolEntry(entry) {
    if (!entry || typeof entry.idol !== 'string' || typeof entry.emojis !== 'string') return null;
    return {
        idol: entry.idol.trim(),
        emojis: entry.emojis.trim(),
        hint: entry.hint && typeof entry.hint === 'string' ? entry.hint.trim() : 'Guess the idol from emoji clues'
    };
}

async function loadKpopIdolLibrary() {
    if (kpopIdolLibraryCache) return kpopIdolLibraryCache;

    const fallback = kpopIdols.map(normalizeKpopIdolEntry).filter(Boolean);
    try {
        const res = await fetch('data/kpop-idol-library.json');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = await res.json();
        const parsed = Array.isArray(raw) ? raw.map(normalizeKpopIdolEntry).filter(Boolean) : [];
        kpopIdolLibraryCache = parsed.length ? parsed : fallback;
    } catch (error) {
        console.warn('Failed to load K-POP idol library, using fallback list.', error);
        kpopIdolLibraryCache = fallback;
    }

    return kpopIdolLibraryCache;
}

let kpopIdolScore, kpopIdolTotal, kpopIdolCurrentIndex, kpopIdolAnswered;

async function initKpopIdol(review = false) {
    const library = await loadKpopIdolLibrary();
    const shuffled = shuffleCopy(library);
    const missed = window.GameLearning ? window.GameLearning.missedItems('kpopidol') : [];

    kpopIdolScore = 0;
    kpopIdolTotal = 0;
    kpopIdolAnswered = false;
    kpopIdolCurrentIndex = 0;
    window._kpopIdolQueue = review && missed.length ? missed : shuffled.slice(0, Math.min(KPOP_QUIZ_SIZE, shuffled.length));

    const container = document.getElementById('game-kpopidol');
    if (!container) return;

    if (!window._kpopIdolQueue.length) {
        container.innerHTML = '<p style="text-align:center; color:#ef4444; font-weight:600;">No K-POP idol questions available right now.</p>';
        return;
    }

    container.innerHTML = `
        <style>
            .idol-score { text-align:center; font-size:1.1em; font-weight:600; color:#e91e8c; margin-bottom:12px; }
            .idol-progress { text-align:center; font-size:0.9em; color:#7f8c8d; margin-bottom:18px; }
            .idol-emojis { text-align:center; font-size:3.5em; letter-spacing:8px; margin-bottom:14px; line-height:1.3; }
            .idol-hint { text-align:center; color:#7f8c8d; font-size:0.92em; font-style:italic; margin-bottom:22px; min-height:22px; }
            .idol-options { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:18px; }
            .idol-opt-btn { padding:14px 10px; font-size:1em; font-weight:600; background:#f8f9fa; color:#2c3e50; border:2px solid #e9ecef; border-radius:12px; cursor:pointer; transition:all 0.2s; }
            .idol-opt-btn:hover:not(:disabled) { background:#e91e8c; color:white; border-color:#e91e8c; transform:translateY(-2px); }
            .idol-opt-btn.idol-correct { background:#10b981 !important; color:white !important; border-color:#10b981 !important; }
            .idol-opt-btn.idol-wrong { background:#ef4444 !important; color:white !important; border-color:#ef4444 !important; }
            .idol-status { text-align:center; font-size:1.05em; font-weight:600; min-height:28px; margin-bottom:10px; }
            .idol-next-btn { display:inline-block; }
            .idol-result { text-align:center; padding:20px; }
            .idol-result .big-emoji { font-size:4em; margin-bottom:12px; }
        </style>
        <div class="idol-score" id="idol-score">Score: 0</div>
        <div class="idol-progress" id="idol-progress">Question 1 of ${window._kpopIdolQueue.length}</div>
        <div class="idol-emojis" id="idol-emojis"></div>
        <div class="idol-hint" id="idol-hint"></div>
        <div class="idol-options" id="idol-options"></div>
        <div class="idol-status" id="idol-status"></div>
        <div style="display:flex; gap:10px; justify-content:center; margin-top:15px;">
            <button class="btn idol-next-btn" id="idol-next-btn" style="display:none;" onclick="nextKpopIdolQuestion()">Next ➡️</button>
            <button class="btn" style="background: linear-gradient(135deg,#334155,#0f172a);" onclick="initKpopIdol()">New 20</button>
        </div>
    `;

    renderKpopIdolQuestion();
}

function renderKpopIdolQuestion() {
    const queue = window._kpopIdolQueue;
    const item = queue[kpopIdolCurrentIndex];
    kpopIdolAnswered = false;

    document.getElementById('idol-score').textContent = `Score: ${kpopIdolScore}`;
    document.getElementById('idol-progress').textContent = `Question ${kpopIdolCurrentIndex + 1} of ${queue.length}`;
    document.getElementById('idol-emojis').textContent = item.emojis;
    document.getElementById('idol-hint').textContent = `💡 ${item.hint}`;
    document.getElementById('idol-status').textContent = '';
    const nextBtn = document.getElementById('idol-next-btn');
    if (nextBtn) nextBtn.style.display = 'none';

    // Build 4 options: the correct answer + 3 random wrong answers
    const wrongPool = queue.filter((_, i) => i !== kpopIdolCurrentIndex);
    const wrongs = shuffleCopy(wrongPool).slice(0, 3);
    const options = shuffleCopy([item, ...wrongs]);

    const optionsEl = document.getElementById('idol-options');
    optionsEl.replaceChildren();
    options.forEach(opt => {
        const btn = document.createElement('button');
        btn.className = 'idol-opt-btn';
        btn.textContent = opt.idol;
        btn.onclick = () => answerKpopIdol(opt.idol, btn, item.idol);
        optionsEl.appendChild(btn);
    });
}

function answerKpopIdol(chosen, btn, correct) {
    if (kpopIdolAnswered) return;
    kpopIdolAnswered = true;
    kpopIdolTotal++;

    const statusEl = document.getElementById('idol-status');
    const optionsEl = document.getElementById('idol-options');
    optionsEl.querySelectorAll('.idol-opt-btn').forEach(b => { b.disabled = true; });

    if (chosen === correct) {
        btn.classList.add('idol-correct');
        playGameSfx('correct');
        kpopIdolScore++;
        if (window.GameLearning) window.GameLearning.clearMiss('kpopidol', correct);
        document.getElementById('idol-score').textContent = `Score: ${kpopIdolScore}`;
        statusEl.textContent = '✅ Correct! 🎉';
        statusEl.style.color = '#10b981';
    } else {
        btn.classList.add('idol-wrong');
        playGameSfx('wrong');
        const missedItem = (window._kpopIdolQueue || [])[kpopIdolCurrentIndex];
        if (window.GameLearning && missedItem) window.GameLearning.rememberMiss('kpopidol', { ...missedItem, id: correct });
        optionsEl.querySelectorAll('.idol-opt-btn').forEach(b => {
            if (b.textContent === correct) b.classList.add('idol-correct');
        });
        statusEl.textContent = `❌ It was ${correct}`;
        statusEl.style.color = '#ef4444';
    }

    const nextBtn = document.getElementById('idol-next-btn');
    if (nextBtn) {
        const isLast = kpopIdolCurrentIndex >= window._kpopIdolQueue.length - 1;
        nextBtn.textContent = isLast ? 'See Results 🏁' : 'Next ➡️';
        nextBtn.style.display = 'block';
    }
}

function nextKpopIdolQuestion() {
    kpopIdolCurrentIndex++;
    if (kpopIdolCurrentIndex >= window._kpopIdolQueue.length) {
        endKpopIdol();
    } else {
        renderKpopIdolQuestion();
    }
}

function endKpopIdol() {
    const container = document.getElementById('game-kpopidol');
    if (!container) return;
    const pct = Math.round((kpopIdolScore / kpopIdolTotal) * 100);
    let medal = pct === 100 ? '🥇' : pct >= 80 ? '🥈' : pct >= 60 ? '🥉' : '🌟';
    let msg = pct === 100 ? 'Ultimate Idol Expert!' : pct >= 80 ? 'Impressive Idol Knowledge!' : pct >= 60 ? 'Pretty Good Idol Fan!' : 'Keep stanning your faves!';
    container.innerHTML = `
        <div class="idol-result">
            <div class="big-emoji">${medal}</div>
            <h3 style="font-size:1.8em; color:#2c3e50; margin-bottom:10px;">${msg}</h3>
            <p style="font-size:1.3em; color:#7f8c8d; margin-bottom:20px;">
                You got <strong style="color:#e91e8c;">${kpopIdolScore}</strong> out of <strong>${kpopIdolTotal}</strong> correct!
            </p>
            ${learningRewardHtml(kpopIdolScore, kpopIdolTotal)}
            <button class="btn" onclick="initKpopIdol()">Play Again 🔁</button>
            ${reviewMissedButton('kpopidol', 'initKpopIdol(true)')}
        </div>
        <style>
            .idol-result { text-align:center; padding:20px; }
            .idol-result .big-emoji { font-size:4em; margin-bottom:12px; }
        </style>
    `;
}

// ============= 成语游戏 (CHENGYU QUIZ) =============
const chengyuList = [
    {
        chengyu: '一石二鸟',
        pinyin: 'yī shí èr niǎo',
        emoji: '🪨🐦🐦',
        meaning: 'Accomplish two things with a single action',
        meaning_cn: '一个行动，达到两个目的',
        story: 'Like throwing one stone and hitting two birds at the same time!'
    },
    {
        chengyu: '马到成功',
        pinyin: 'mǎ dào chéng gōng',
        emoji: '🐎🏆',
        meaning: 'Instant success as soon as you start',
        meaning_cn: '开始就立刻取得成功',
        story: 'When the horse arrives, success follows immediately — wish someone good luck!'
    },
    {
        chengyu: '画蛇添足',
        pinyin: 'huà shé tiān zú',
        emoji: '🐍🦶',
        meaning: 'Do something unnecessary that ruins the result',
        meaning_cn: '多此一举，反而坏事',
        story: 'Someone finished drawing a snake first, then added feet — snakes don\'t have feet!'
    },
    {
        chengyu: '守株待兔',
        pinyin: 'shǒu zhū dài tù',
        emoji: '🌳🐇⏳',
        meaning: 'Wait passively for luck instead of working hard',
        meaning_cn: '坐等机会，不主动努力',
        story: 'A farmer saw a rabbit run into a tree stump and die, so he stopped farming and waited by the stump forever!'
    },
    {
        chengyu: '亡羊补牢',
        pinyin: 'wáng yáng bǔ láo',
        emoji: '🐑🔧',
        meaning: 'Fix a problem after a loss — better late than never',
        meaning_cn: '出了问题再补救，亡羊补牢，未为迟也',
        story: 'After losing a sheep through a broken fence, mending the fence prevents further loss.'
    },
    {
        chengyu: '狐假虎威',
        pinyin: 'hú jiǎ hǔ wēi',
        emoji: '🦊🐯',
        meaning: 'Bully others by borrowing someone else\'s power',
        meaning_cn: '借别人的威势欺负人',
        story: 'A fox walked with a tiger and all animals fled — they feared the tiger, but the fox pretended they feared him!'
    },
    {
        chengyu: '掩耳盗铃',
        pinyin: 'yǎn ěr dào líng',
        emoji: '👂🔔🙈',
        meaning: 'Deceive yourself by ignoring obvious facts',
        meaning_cn: '自欺欺人',
        story: 'A thief covered his own ears while stealing a bell, thinking no one could hear it if he couldn\'t!'
    },
    {
        chengyu: '井底之蛙',
        pinyin: 'jǐng dǐ zhī wā',
        emoji: '🐸🪣',
        meaning: 'A narrow-minded person with limited knowledge',
        meaning_cn: '见识狭窄，眼界有限的人',
        story: 'A frog living at the bottom of a well thinks the little circle of sky above is the whole world.'
    },
    {
        chengyu: '对牛弹琴',
        pinyin: 'duì niú tán qín',
        emoji: '🐄🎵',
        meaning: 'Talk to someone who cannot understand you',
        meaning_cn: '说话不看对象，白费口舌',
        story: 'Playing a beautiful melody to a cow — the cow doesn\'t appreciate the music at all!'
    },
    {
        chengyu: '塞翁失马',
        pinyin: 'sài wēng shī mǎ',
        emoji: '🐎🔄',
        meaning: 'A seeming misfortune may turn out to be a blessing',
        meaning_cn: '祸兮福所倚，坏事可能变好事',
        story: 'An old man\'s horse ran away — neighbours said bad luck. Later the horse returned with more horses!'
    },
    {
        chengyu: '半途而废',
        pinyin: 'bàn tú ér fèi',
        emoji: '🏃💨❌',
        meaning: 'Give up halfway before finishing a task',
        meaning_cn: '做事做到一半就放弃',
        story: 'A student stopped studying halfway — he wasted all his earlier effort!'
    },
    {
        chengyu: '刻舟求剑',
        pinyin: 'kè zhōu qiú jiàn',
        emoji: '🚢🗡️',
        meaning: 'Try to solve a new problem with outdated thinking',
        meaning_cn: '用一成不变的方法应对变化的情况',
        story: 'A man dropped his sword from a boat, carved a mark on the boat\'s side, and looked for it there after landing!'
    },
    {
        chengyu: '南辕北辙',
        pinyin: 'nán yuán běi zhé',
        emoji: '🧭↕️',
        meaning: 'Act in the opposite way from what you intend',
        meaning_cn: '行动与目的相反',
        story: 'Wanting to go south but driving north — no matter how good the horses or how much food, you\'ll never arrive!'
    },
    {
        chengyu: '愚公移山',
        pinyin: 'yú gōng yí shān',
        emoji: '⛰️💪',
        meaning: 'Persevere despite enormous difficulty',
        meaning_cn: '坚持不懈，不畏艰难',
        story: 'An old man started moving two mountains blocking his village, saying his children and grandchildren would continue until done!'
    },
    {
        chengyu: '叶公好龙',
        pinyin: 'yè gōng hào lóng',
        emoji: '🐉😱',
        meaning: 'Pretend to love something you actually fear',
        meaning_cn: '表面上爱好某事，实际上并不真正喜欢',
        story: 'Lord Ye claimed to love dragons and decorated his home with them — when a real dragon appeared, he ran away in terror!'
    },
    {
        chengyu: '虎头蛇尾',
        pinyin: 'hǔ tóu shé wěi',
        emoji: '🐯🐍',
        meaning: 'Start strong but finish weakly',
        meaning_cn: '开始声势大，结尾草草了事',
        story: 'Like a creature with a fierce tiger\'s head but a thin, weak snake\'s tail — all bark at the start, nothing at the end!'
    },
    {
        chengyu: '滥竽充数',
        pinyin: 'làn yú chōng shù',
        emoji: '🎵😶',
        meaning: 'Pretend to have a skill you lack to make up the numbers',
        meaning_cn: '没有真才实学，混在行家里充数',
        story: 'A king liked his musicians to play together; one man who couldn\'t play hid among them. When the next king asked each to play solo, the fraud fled!'
    },
    {
        chengyu: '杯弓蛇影',
        pinyin: 'bēi gōng shé yǐng',
        emoji: '🍵🐍👁️',
        meaning: 'Be full of unnecessary suspicion and fear',
        meaning_cn: '疑神疑鬼，自寻烦恼',
        story: 'A man saw a snake\'s shadow in his wine cup, fell ill from fear, then realised it was just a reflection of a bow on the wall!'
    },
    {
        chengyu: '班门弄斧',
        pinyin: 'bān mén nòng fǔ',
        emoji: '🪓🧑‍🎨',
        meaning: 'Show off skills in front of an expert',
        meaning_cn: '在行家面前卖弄自己',
        story: 'Showing off your axe skills in front of Lu Ban — the greatest carpenter in ancient China — is embarrassing!'
    },
    {
        chengyu: '一箭双雕',
        pinyin: 'yī jiàn shuāng diāo',
        emoji: '🏹🦅🦅',
        meaning: 'Achieve two goals with a single effort',
        meaning_cn: '一举两得',
        story: 'A legendary archer shot one arrow and hit two eagles flying together — the origin of "kill two birds with one stone"!'
    }
];

let chengyuScore, chengyuTotal, chengyuCurrentIndex, chengyuAnswered;
const CHENGYU_QUIZ_SIZE = 20;
let chengyuLibraryCache = null;
let chengyuActiveCategory = 'all';
let chengyuShowEnglish = false;
let chengyuReviewMode = false;

const CHENGYU_CATEGORY_META = {
    all: { label: '全部 All' },
    beginner: { label: '基础 Beginner' },
    intermediate: { label: '进阶 Intermediate' },
    advanced: { label: '挑战 Advanced' }
};

function normalizeChengyuCategory(rawCategory) {
    if (!rawCategory || typeof rawCategory !== 'string') return null;
    const key = rawCategory.trim().toLowerCase();
    return CHENGYU_CATEGORY_META[key] ? key : null;
}

function inferChengyuCategory(entry) {
    const hint = `${entry.meaning_cn || ''}${entry.meaning || ''}`;
    const complexity = hint.length;
    if (complexity <= 18) return 'beginner';
    if (complexity <= 32) return 'intermediate';
    return 'advanced';
}

function normalizeChengyuEntry(entry) {
    const fallbackLabel = 'Classic Chinese idiom';
    const fallbackLabelCn = '常用成语';
    const normalized = {
        chengyu: entry.chengyu,
        pinyin: entry.pinyin || '—',
        emoji: entry.emoji || '📚',
        meaning: entry.meaning || fallbackLabel,
        meaning_cn: entry.meaning_cn || fallbackLabelCn,
        story: entry.story || `${entry.chengyu}：${entry.meaning_cn || fallbackLabelCn}`,
        story_en: entry.story_en || ''
    };
    const explicitCategory = normalizeChengyuCategory(entry.category);
    return {
        ...normalized,
        category: explicitCategory || inferChengyuCategory(normalized)
    };
}

function buildChengyuQueue(categoryKey, review = false) {
    const fullLibrary = window._chengyuLibrary || [];
    const pool = categoryKey === 'all'
        ? fullLibrary
        : fullLibrary.filter(item => item.category === categoryKey);
    const shuffled = shuffleCopy(pool);
    const quizSize = Math.min(CHENGYU_QUIZ_SIZE, shuffled.length);
    const missed = window.GameLearning ? window.GameLearning.missedItems('chengyu') : [];

    window._chengyuPool = pool;
    window._chengyuQueue = review && missed.length ? missed : shuffled.slice(0, quizSize);

    chengyuScore = 0;
    chengyuTotal = 0;
    chengyuCurrentIndex = 0;
    chengyuAnswered = false;
}

function startChengyuRound() {
    const categorySelect = document.getElementById('cy-category');
    chengyuActiveCategory = categorySelect ? categorySelect.value : 'all';
    buildChengyuQueue(chengyuActiveCategory, chengyuReviewMode);
    chengyuReviewMode = false;

    const emptyEl = document.getElementById('cy-empty');
    const panelEl = document.getElementById('cy-main-panel');
    if (!emptyEl || !panelEl) return;

    if (!window._chengyuQueue.length) {
        panelEl.style.display = 'none';
        emptyEl.style.display = 'block';
        emptyEl.textContent = 'This category has no Chengyu entries yet.';
        return;
    }

    panelEl.style.display = 'block';
    emptyEl.style.display = 'none';
    renderChengyuQuestion();
}

async function loadChengyuLibrary() {
    if (chengyuLibraryCache) {
        return chengyuLibraryCache;
    }

    const localLibrary = chengyuList.map(normalizeChengyuEntry);

    try {
        const response = await fetch('data/chengyu-library.json');
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const remoteLibraryRaw = await response.json();
        const remoteLibrary = Array.isArray(remoteLibraryRaw)
            ? remoteLibraryRaw
                .filter(item => item && typeof item.chengyu === 'string' && item.chengyu.trim())
                .map(normalizeChengyuEntry)
            : [];

        const merged = [...localLibrary, ...remoteLibrary];
        const seen = new Set();
        chengyuLibraryCache = merged.filter(item => {
            if (seen.has(item.chengyu)) return false;
            seen.add(item.chengyu);
            return true;
        });
    } catch (error) {
        console.warn('Failed to load external Chengyu library, using built-in list only.', error);
        chengyuLibraryCache = localLibrary;
    }

    return chengyuLibraryCache;
}

async function startChengyuReview() {
    chengyuReviewMode = true;
    await initChengyu();
}

async function initChengyu() {
    const fullLibrary = await loadChengyuLibrary();
    window._chengyuLibrary = fullLibrary;

    const container = document.getElementById('game-chengyu');
    if (!container) return;

    if (!window._chengyuLibrary.length) {
        container.innerHTML = '<p style="text-align:center; color:#ef4444; font-weight:600;">No Chengyu questions available right now.</p>';
        return;
    }

    container.innerHTML = `
        <style>
            .cy-score { text-align:center; font-size:1.1em; font-weight:600; color:#e74c3c; margin-bottom:8px; }
            .cy-progress { text-align:center; font-size:0.9em; color:#7f8c8d; margin-bottom:14px; }
            .cy-card { text-align:center; background:linear-gradient(135deg,#fff5f5 0%,#fff 100%); border:2px solid #fca5a5; border-radius:16px; padding:20px 16px 14px; margin-bottom:16px; }
            .cy-characters { font-size:3.2em; font-weight:900; color:#c0392b; letter-spacing:6px; margin-bottom:6px; line-height:1.2; font-family:'Noto Sans SC','SimSun','STSong',sans-serif; }
            .cy-pinyin { font-size:1em; color:#7f8c8d; letter-spacing:2px; margin-bottom:8px; }
            .cy-emoji { font-size:2.4em; margin-bottom:4px; }
            .cy-question-label { font-size:0.95em; color:#555; font-weight:600; }
            .cy-options { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:14px; }
            .cy-opt-btn { padding:14px 10px; font-size:0.92em; font-weight:600; background:#f8f9fa; color:#2c3e50; border:2px solid #e9ecef; border-radius:12px; cursor:pointer; transition:all 0.2s; line-height:1.4; }
            .cy-opt-btn:hover:not(:disabled) { background:#e74c3c; color:white; border-color:#e74c3c; transform:translateY(-2px); }
            .cy-opt-btn.cy-correct { background:#10b981 !important; color:white !important; border-color:#10b981 !important; }
            .cy-opt-btn.cy-wrong { background:#ef4444 !important; color:white !important; border-color:#ef4444 !important; }
            .cy-status { text-align:center; font-size:1em; font-weight:600; min-height:24px; margin-bottom:6px; }
            .cy-story { text-align:left; font-size:0.9em; color:#475569; min-height:20px; margin:10px 0; padding:12px; background:#fff7ed; border-radius:12px; line-height:1.5; }
            .cy-learn { display:none; }
            .cy-learn.visible { display:block; }
            .cy-learn p { margin:0 0 6px; }
            .cy-toggle { padding:10px 14px; font-size:0.9em; }
            .cy-opt-btn { min-height:44px; }
            .cy-next-btn { display:block; margin:0 auto; }
            .cy-toolbar { display:flex; justify-content:center; align-items:center; gap:10px; margin-bottom:14px; flex-wrap:wrap; }
            .cy-filter-label { font-size:0.95em; color:#555; font-weight:600; }
            .cy-filter-select { padding:10px 12px; border:2px solid #e9ecef; border-radius:10px; background:white; color:#2c3e50; font-size:0.95em; font-weight:600; }
            .cy-filter-btn { padding:10px 14px; font-size:0.9em; }
            .cy-empty { text-align:center; color:#ef4444; font-weight:600; margin:12px 0 16px; }
            .cy-result { text-align:center; padding:20px; }
            .cy-result .big-emoji { font-size:4em; margin-bottom:12px; }
        </style>
        <div class="cy-toolbar">
            <span class="cy-filter-label">分类 Category:</span>
            <select id="cy-category" class="cy-filter-select" onchange="startChengyuRound()">
                <option value="all">${CHENGYU_CATEGORY_META.all.label}</option>
                <option value="beginner">${CHENGYU_CATEGORY_META.beginner.label}</option>
                <option value="intermediate">${CHENGYU_CATEGORY_META.intermediate.label}</option>
                <option value="advanced">${CHENGYU_CATEGORY_META.advanced.label}</option>
            </select>
            <button class="btn cy-filter-btn" type="button" onclick="startChengyuRound()">随机新题 New 20</button>
            <button class="btn cy-toggle" type="button" id="cy-english-toggle" aria-pressed="false" onclick="toggleChengyuEnglish()">显示英文 Show English</button>
        </div>
        <div id="cy-empty" class="cy-empty" style="display:none;"></div>
        <div id="cy-main-panel">
            <div class="cy-score" id="cy-score">得分 Score: 0</div>
            <div class="cy-progress" id="cy-progress"></div>
            <div class="cy-card">
                <div class="cy-emoji" id="cy-emoji"></div>
                <div class="cy-characters" id="cy-characters"></div>
                <div class="cy-pinyin" id="cy-pinyin"></div>
                <div class="cy-question-label">这个成语是什么意思？ What does it mean?</div>
            </div>
            <div class="cy-options" id="cy-options"></div>
            <div class="cy-status" id="cy-status"></div>
            <div class="cy-story cy-learn" id="cy-story" aria-live="polite"></div>
            <button class="btn cy-next-btn" id="cy-next-btn" style="display:none;" onclick="nextChengyuQuestion()">下一题 Next ➡️</button>
        </div>
    `;

    const categorySelect = document.getElementById('cy-category');
    if (categorySelect) categorySelect.value = chengyuActiveCategory;
    startChengyuRound();
}

function renderChengyuQuestion() {
    const queue = window._chengyuQueue;
    const item = queue[chengyuCurrentIndex];
    if (!item) return;
    chengyuAnswered = false;

    document.getElementById('cy-score').textContent = `得分 Score: ${chengyuScore}`;
    const categoryLabel = CHENGYU_CATEGORY_META[chengyuActiveCategory]?.label || CHENGYU_CATEGORY_META.all.label;
    document.getElementById('cy-progress').textContent = `第 ${chengyuCurrentIndex + 1} 题，共 ${queue.length} 题（${categoryLabel}，随机抽题）`;
    document.getElementById('cy-emoji').textContent = item.emoji;
    document.getElementById('cy-characters').textContent = item.chengyu;
    document.getElementById('cy-pinyin').textContent = item.pinyin;
    document.getElementById('cy-status').textContent = '';
    const storyEl = document.getElementById('cy-story');
    storyEl.replaceChildren();
    storyEl.classList.remove('visible');
    const nextBtn = document.getElementById('cy-next-btn');
    if (nextBtn) nextBtn.style.display = 'none';
    syncChengyuEnglishToggle();

    // Wrong answers use other idioms' whole meanings, in the same language as the question options.
    const optionPool = (window._chengyuPool && window._chengyuPool.length >= 4) ? window._chengyuPool : queue;
    const correctText = chengyuOptionText(item);
    const wrongPool = optionPool.filter(entry => entry.chengyu !== item.chengyu && chengyuOptionText(entry) !== correctText);
    const wrongs = [];
    const used = new Set([correctText]);
    shuffleCopy(wrongPool).forEach(entry => {
        const text = chengyuOptionText(entry);
        if (wrongs.length >= 3 || used.has(text)) return;
        used.add(text);
        wrongs.push(entry);
    });
    const options = shuffleCopy([item, ...wrongs]);

    const optionsEl = document.getElementById('cy-options');
    optionsEl.replaceChildren();
    options.forEach(opt => {
        const btn = document.createElement('button');
        btn.className = 'cy-opt-btn';
        btn.type = 'button';
        btn.dataset.chengyu = opt.chengyu;
        btn.textContent = chengyuOptionText(opt);
        btn.onclick = () => answerChengyu(opt.chengyu, btn, item);
        optionsEl.appendChild(btn);
    });
}

function chengyuOptionText(entry) {
    return chengyuShowEnglish ? entry.meaning : entry.meaning_cn;
}

function syncChengyuEnglishToggle() {
    const toggle = document.getElementById('cy-english-toggle');
    if (!toggle) return;
    toggle.setAttribute('aria-pressed', chengyuShowEnglish ? 'true' : 'false');
    toggle.textContent = chengyuShowEnglish ? '显示中文 Show Chinese' : '显示英文 Show English';
}

function toggleChengyuEnglish() {
    chengyuShowEnglish = !chengyuShowEnglish;
    syncChengyuEnglishToggle();
    if (!chengyuAnswered) renderChengyuQuestion();
}

function answerChengyu(chosen, btn, item) {
    if (chengyuAnswered) return;
    chengyuAnswered = true;
    chengyuTotal++;

    const statusEl = document.getElementById('cy-status');
    const storyEl = document.getElementById('cy-story');
    const optionsEl = document.getElementById('cy-options');
    optionsEl.querySelectorAll('.cy-opt-btn').forEach(b => { b.disabled = true; });

    if (chosen === item.chengyu) {
        btn.classList.add('cy-correct');
        playGameSfx('correct');
        chengyuScore++;
        if (window.GameLearning) window.GameLearning.clearMiss('chengyu', item.chengyu);
        document.getElementById('cy-score').textContent = `得分 Score: ${chengyuScore}`;
        statusEl.textContent = '✅ 答对了！Correct! 🎉';
        statusEl.style.color = '#10b981';
    } else {
        btn.classList.add('cy-wrong');
        playGameSfx('wrong');
        if (window.GameLearning) window.GameLearning.rememberMiss('chengyu', { ...item, id: item.chengyu });
        optionsEl.querySelectorAll('.cy-opt-btn').forEach(b => {
            if (b.dataset.chengyu === item.chengyu) b.classList.add('cy-correct');
        });
        statusEl.textContent = `❌ 答错了！The answer was: ${item.chengyu}`;
        statusEl.style.color = '#ef4444';
    }

    storyEl.replaceChildren();
    const lines = [
        `拼音 Pinyin: ${item.pinyin}`,
        `意思 Meaning: ${item.meaning_cn}`,
        `English: ${item.meaning}`,
        `故事 Story: ${item.story}`,
    ];
    if (item.story_en) lines.push(item.story_en);
    lines.forEach(text => {
        const line = document.createElement('p');
        line.textContent = text;
        storyEl.appendChild(line);
    });
    storyEl.classList.add('visible');

    const nextBtn = document.getElementById('cy-next-btn');
    if (nextBtn) {
        const isLast = chengyuCurrentIndex >= window._chengyuQueue.length - 1;
        nextBtn.textContent = isLast ? '查看结果 See Results 🏁' : '下一题 Next ➡️';
        nextBtn.style.display = 'block';
    }
}

function nextChengyuQuestion() {
    chengyuCurrentIndex++;
    if (chengyuCurrentIndex >= window._chengyuQueue.length) {
        endChengyu();
    } else {
        renderChengyuQuestion();
    }
}

function endChengyu() {
    const container = document.getElementById('game-chengyu');
    if (!container) return;
    const pct = Math.round((chengyuScore / chengyuTotal) * 100);
    let medal = pct === 100 ? '🥇' : pct >= 80 ? '🥈' : pct >= 60 ? '🥉' : '📚';
    let msg = pct === 100 ? '成语大师！Chengyu Master!' : pct >= 80 ? '非常棒！Excellent!' : pct >= 60 ? '还不错！Good job!' : '继续加油！Keep practising!';
    playGameSfx(pct >= 60 ? 'win' : 'lose');
    container.innerHTML = `
        <div class="cy-result">
            <div class="big-emoji">${medal}</div>
            <h3 style="font-size:1.8em; color:#2c3e50; margin-bottom:10px;">${msg}</h3>
            <p style="font-size:1.3em; color:#7f8c8d; margin-bottom:20px;">
                你答对了 <strong style="color:#e74c3c;">${chengyuScore}</strong> / <strong>${chengyuTotal}</strong> 题！
            </p>
            ${learningRewardHtml(chengyuScore, chengyuTotal)}
            <button class="btn" onclick="initChengyu()">再玩一次 Play Again 🔁</button>
            ${reviewMissedButton('chengyu', 'startChengyuReview()')}
        </div>
        <style>
            .cy-result { text-align:center; padding:20px; }
            .cy-result .big-emoji { font-size:4em; margin-bottom:12px; }
        </style>
    `;
}
