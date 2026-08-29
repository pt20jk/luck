/**
 * Main Application Logic & Custom Canvas Renderer
 * Controls raffle state, user inputs, live scoreboards, particle animations, and winner detection.
 */
document.addEventListener('DOMContentLoaded', () => {
    // Canvas & Context Setup
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const canvasWrapper = document.getElementById('canvasWrapper');

    // UI Elements
    const nameInput = document.getElementById('nameInput');
    const nameCountBadge = document.getElementById('nameCountBadge');
    const mapSelect = document.getElementById('mapSelect');
    const fireSpeedRange = document.getElementById('fireSpeedRange');
    const speedValueText = document.getElementById('speedValueText');
    const soundToggle = document.getElementById('soundToggle');
    const btnStart = document.getElementById('btnStart');
    const btnReset = document.getElementById('btnReset');
    const btnClearNames = document.getElementById('btnClearNames');
    const presetButtons = document.querySelectorAll('.btn-preset[data-count]');

    // Live Stats Elements
    const statTotal = document.getElementById('statTotal');
    const statInPlay = document.getElementById('statInPlay');
    const statFallen = document.getElementById('statFallen');
    const fallenList = document.getElementById('fallenList');
    const gameStatusText = document.getElementById('gameStatusText');

    // Winner Modal Elements
    const winnerModal = document.getElementById('winnerModal');
    const winnerNameDisplay = document.getElementById('winnerNameDisplay');
    const winnerSubInfo = document.getElementById('winnerSubInfo');
    const btnModalReplay = document.getElementById('btnModalReplay');
    const btnModalClose = document.getElementById('btnModalClose');

    // Marble Color Palette (Vibrant Neon Hues)
    const MARBLE_COLORS = [
        '#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6',
        '#06b6d4', '#ef4444', '#14b8a6', '#f97316', '#a855f7',
        '#eab308', '#6366f1', '#f43f5e', '#84cc16', '#0284c7'
    ];

    // State Variables
    let physics = null;
    let gameState = 'IDLE'; // 'IDLE', 'FIRING', 'PLAYING', 'FINISHED'
    let participants = [];
    let firingQueue = [];
    let fallenOrder = [];
    let winner = null;
    let totalCount = 0;

    // Cannon Visual Properties
    const cannon = {
        x: 0,
        y: 50,
        length: 50,
        width: 30,
        angle: 0,
        recoil: 0,
        aimDirection: 1
    };

    // Particles System
    let particles = [];

    // Cannon firing interval timer
    let fireTimer = null;
    let fireIntervalMs = 300;

    // Initialize Canvas & Physics World Size
    function resizeCanvas() {
        const rect = canvasWrapper.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;

        cannon.x = canvas.width / 2;

        if (!physics) {
            physics = new PhysicsWorld(canvas.width, canvas.height, {
                onMarbleFallen: handleMarbleFallen,
                onPegHit: handlePegHit,
                onBouncerHit: handleBouncerHit
            });
            physics.loadMap(mapSelect.value);
        } else {
            physics.resize(canvas.width, canvas.height);
            physics.loadMap(mapSelect.value);
        }
    }

    // Parse Participant Names from Textarea
    function getParsedNames() {
        const raw = nameInput.value;
        const names = raw
            .split(/[\n,]+/)
            .map(n => n.trim())
            .filter(n => n.length > 0);
        return names;
    }

    // Update Badge Count & Total Stats
    function updateNameCount() {
        const names = getParsedNames();
        nameCountBadge.textContent = `${names.length}명`;
        statTotal.textContent = names.length;
        statInPlay.textContent = 0;
        statFallen.textContent = 0;
    }

    // Populate Sample Presets
    function loadPresetNames(count) {
        const samplePool = [
            '김철수', '이영희', '박민수', '최지훈', '정수빈',
            '강태양', '윤아름', '임현우', '한지민', '송준호',
            '오서연', '서동현', '신유진', '권우진', '황다은',
            '안재현', '송은지', '류성민', '전소민', '고경표'
        ];
        const selected = samplePool.slice(0, count);
        nameInput.value = selected.join('\n');
        updateNameCount();
    }

    // Initialize & Fire Cannon Sequence
    function startRaffle() {
        const names = getParsedNames();
        if (names.length < 2) {
            alert('최소 2명 이상의 이름을 입력해주세요!');
            return;
        }

        // Prepare Participant Objects
        participants = names.map((name, index) => ({
            id: index + 1,
            name: name,
            color: MARBLE_COLORS[index % MARBLE_COLORS.length]
        }));

        totalCount = participants.length;
        firingQueue = [...participants];
        fallenOrder = [];
        winner = null;

        // Update UI States
        gameState = 'FIRING';
        btnStart.disabled = true;
        btnReset.disabled = false;
        nameInput.disabled = true;

        statTotal.textContent = totalCount;
        statInPlay.textContent = 0;
        statFallen.textContent = 0;

        fallenList.innerHTML = '';
        
        // Reset Physics Engine
        physics.loadMap(mapSelect.value);

        // Audio setup
        audioManager.enabled = soundToggle.checked;

        // ⚡ SIMULTANEOUS BURST LAUNCH - 100% Fair for every participant at t = 0!
        cannon.recoil = 20;
        audioManager.playCannonFire();
        spawnCannonParticles();
        spawnCannonParticles();

        const n = participants.length;
        participants.forEach((person, idx) => {
            // Distribute launch spread angle evenly across cannon firing arc (-0.4 to +0.4 rad)
            const angleRatio = n > 1 ? (idx / (n - 1)) - 0.5 : 0;
            const fireAngle = angleRatio * 0.7 + (Math.random() - 0.5) * 0.12;
            const offset = angleRatio * 32; // Offset along cannon mouth rim
            const speed = 11 + Math.random() * 4.5;

            physics.fireMarble(person, fireAngle, speed, offset);
        });

        firingQueue = [];
        statInPlay.textContent = totalCount;
        gameState = 'PLAYING';
        gameStatusText.textContent = `전체 ${totalCount}명 동시 발사 완료! 100% 공평하게 시작됩니다!`;
    }

    // Reset Game State
    function resetRaffle() {
        if (fireTimer) clearInterval(fireTimer);
        fireTimer = null;

        gameState = 'IDLE';
        firingQueue = [];
        fallenOrder = [];
        winner = null;

        btnStart.disabled = false;
        btnReset.disabled = true;
        nameInput.disabled = false;

        physics.clearWorld();
        physics.loadMap(mapSelect.value);

        fallenList.innerHTML = '<li class="empty-msg">대포를 발사하면 탈락자 순위가 기록됩니다.</li>';
        gameStatusText.textContent = '대포 준비 완료! 이름 입력 후 [발사]를 누르세요.';
        updateNameCount();
    }

    // Handle Marble Fallen at Bottom Sensor
    function handleMarbleFallen(marbleData) {
        audioManager.playDrainSound();

        const rank = fallenOrder.length + 1;
        fallenOrder.push({
            rank: rank,
            id: marbleData.id,
            name: marbleData.name,
            color: marbleData.color
        });

        statInPlay.textContent = physics.marbles.length;
        statFallen.textContent = fallenOrder.length;

        // Append to Fallen List UI
        const li = document.createElement('li');
        li.className = 'fallen-item';
        li.style.borderLeftColor = marbleData.color;
        li.innerHTML = `
            <span class="rank">${rank}등</span>
            <span class="name">${marbleData.name}</span>
            <span class="status-tag">탈락</span>
        `;
        fallenList.appendChild(li);
        fallenList.scrollTop = fallenList.scrollHeight;

        // WINNER DETECTION:
        // Rule: The LAST marble to fall is the WINNER!
        // Case A: Only 1 marble left in play (and all launched) -> That 1 marble is the winner!
        // Case B: All marbles have fallen -> The last one recorded in fallenOrder is the winner!

        if (gameState === 'PLAYING' || gameState === 'FIRING') {
            if (physics.marbles.length === 1 && firingQueue.length === 0) {
                // The single marble remaining on map is the Winner!
                const lastRemaining = physics.marbles[0];
                declareWinner(lastRemaining.name, lastRemaining.color);
            } else if (physics.marbles.length === 0 && firingQueue.length === 0 && fallenOrder.length === totalCount) {
                // All marbles fell, last one in fallenOrder is Winner!
                const lastFallen = fallenOrder[fallenOrder.length - 1];
                declareWinner(lastFallen.name, lastFallen.color);
            }
        }
    }

    // Declare Final Winner
    function declareWinner(winnerName, winnerColor) {
        if (gameState === 'FINISHED') return;
        gameState = 'FINISHED';

        winner = { name: winnerName, color: winnerColor };

        gameStatusText.textContent = `🏆 최종 당첨자: ${winnerName}! 축하합니다! 🏆`;
        audioManager.playWinnerFanfare();

        // Highlight last item in fallen list UI as winner
        const items = fallenList.querySelectorAll('.fallen-item');
        if (items.length > 0) {
            const lastItem = items[items.length - 1];
            lastItem.classList.add('winner-item');
            const tag = lastItem.querySelector('.status-tag');
            if (tag) tag.textContent = '👑 최종 당첨';
        }

        // Launch Confetti Fireworks
        triggerFireworks();

        // Show Modal Popup after slight delay
        setTimeout(() => {
            winnerNameDisplay.textContent = winnerName;
            winnerNameDisplay.style.color = winnerColor;
            winnerSubInfo.textContent = `총 ${totalCount}명 중 마지막까지 남아 최종 당첨되었습니다!`;
            winnerModal.classList.add('active');
        }, 1200);
    }

    // Confetti Fireworks Trigger
    function triggerFireworks() {
        if (typeof confetti === 'function') {
            confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
            setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 55, origin: { x: 0 } }), 300);
            setTimeout(() => confetti({ particleCount: 80, angle: 120, spread: 55, origin: { x: 1 } }), 500);
        }
    }

    // Peg Hit FX Callback
    function handlePegHit(peg, speed) {
        const ratio = Math.min(speed / 10, 1);
        audioManager.playPegBounce(ratio);

        // Spawn hit spark particle
        particles.push({
            x: peg.position.x,
            y: peg.position.y,
            vx: (Math.random() - 0.5) * 3,
            vy: (Math.random() - 0.5) * 3,
            radius: 3,
            color: '#6366f1',
            life: 1,
            decay: 0.05
        });
    }

    // Bouncer Hit FX Callback
    function handleBouncerHit(bouncer) {
        audioManager.playBouncerPad();

        for (let i = 0; i < 6; i++) {
            particles.push({
                x: bouncer.position.x,
                y: bouncer.position.y,
                vx: (Math.random() - 0.5) * 6,
                vy: (Math.random() - 0.5) * 6,
                radius: 4,
                color: '#f59e0b',
                life: 1,
                decay: 0.04
            });
        }
    }

    // Spawn Cannon Smoke Particles
    function spawnCannonParticles() {
        const muzzleX = cannon.x + Math.sin(cannon.angle) * cannon.length;
        const muzzleY = cannon.y + Math.cos(cannon.angle) * cannon.length;

        for (let i = 0; i < 12; i++) {
            particles.push({
                x: muzzleX,
                y: muzzleY,
                vx: Math.sin(cannon.angle) * 4 + (Math.random() - 0.5) * 4,
                vy: Math.cos(cannon.angle) * 4 + (Math.random() - 0.5) * 4,
                radius: Math.random() * 5 + 3,
                color: Math.random() > 0.5 ? '#ec4899' : '#06b6d4',
                life: 1,
                decay: 0.03
            });
        }
    }

    // Main Render Loop (60 FPS)
    function render() {
        // Step Physics Engine
        if (physics) {
            physics.step();
        }

        // Clear Canvas with sleek subtle background
        ctx.fillStyle = '#070913';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw Subtle Grid Lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
        ctx.lineWidth = 1;
        const gridSize = 40;
        for (let x = 0; x < canvas.width; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
        }
        for (let y = 0; y < canvas.height; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }

        // 1. Draw Obstacles (Pegs, Spinners, Bouncers, Walls)
        if (physics) {
            physics.obstacles.forEach(obs => {
                ctx.save();
                ctx.translate(obs.position.x, obs.position.y);
                ctx.rotate(obs.angle);

                if (obs.label === 'peg') {
                    if (obs.circleRadius) {
                        // Round Peg
                        ctx.beginPath();
                        ctx.arc(0, 0, obs.circleRadius, 0, Math.PI * 2);
                        ctx.fillStyle = '#818cf8';
                        ctx.shadowColor = '#6366f1';
                        ctx.shadowBlur = 10;
                        ctx.fill();
                    } else {
                        // Spinner Rect Bar
                        const w = obs.bounds.max.x - obs.bounds.min.x;
                        const h = obs.bounds.max.y - obs.bounds.min.y;
                        ctx.fillStyle = '#06b6d4';
                        ctx.shadowColor = '#06b6d4';
                        ctx.shadowBlur = 12;
                        ctx.fillRect(-w / 2, -h / 2, w, h);
                    }
                } else if (obs.label === 'bouncer') {
                    ctx.beginPath();
                    if (obs.circleRadius) {
                        ctx.arc(0, 0, obs.circleRadius, 0, Math.PI * 2);
                    } else {
                        // Polygon triangle bouncer
                        ctx.moveTo(obs.vertices[0].x - obs.position.x, obs.vertices[0].y - obs.position.y);
                        ctx.lineTo(obs.vertices[1].x - obs.position.x, obs.vertices[1].y - obs.position.y);
                        ctx.lineTo(obs.vertices[2].x - obs.position.x, obs.vertices[2].y - obs.position.y);
                        ctx.closePath();
                    }
                    ctx.fillStyle = '#f59e0b';
                    ctx.shadowColor = '#f59e0b';
                    ctx.shadowBlur = 15;
                    ctx.fill();
                } else if (obs.label === 'wall') {
                    // Wall / Funnel Ramp
                    const w = obs.bounds.max.x - obs.bounds.min.x;
                    const h = obs.bounds.max.y - obs.bounds.min.y;
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
                    ctx.fillRect(-w / 2, -h / 2, w, h);
                }

                ctx.restore();
            });
        }

        // 2. Draw Bottom Drain Sensor Line
        const drainY = canvas.height - 20;
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(0, drainY);
        ctx.lineTo(canvas.width, drainY);
        ctx.stroke();
        ctx.setLineDash([]); // Reset line dash

        ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
        ctx.fillRect(0, drainY, canvas.width, 20);

        // 3. Draw Marbles & Names
        if (physics) {
            physics.marbles.forEach(m => {
                const pos = m.body.position;

                // Motion Trail
                if (m.trail.length > 1) {
                    ctx.beginPath();
                    ctx.moveTo(m.trail[0].x, m.trail[0].y);
                    for (let i = 1; i < m.trail.length; i++) {
                        ctx.lineTo(m.trail[i].x, m.trail[i].y);
                    }
                    ctx.strokeStyle = m.color;
                    ctx.lineWidth = m.radius * 0.8;
                    ctx.lineCap = 'round';
                    ctx.globalAlpha = 0.3;
                    ctx.stroke();
                    ctx.globalAlpha = 1.0;
                }

                // Glossy Sphere Marble Body
                ctx.save();
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, m.radius, 0, Math.PI * 2);

                const grad = ctx.createRadialGradient(
                    pos.x - m.radius * 0.3, pos.y - m.radius * 0.3, m.radius * 0.1,
                    pos.x, pos.y, m.radius
                );
                grad.addColorStop(0, '#ffffff');
                grad.addColorStop(0.3, m.color);
                grad.addColorStop(1, '#000000');

                ctx.fillStyle = grad;
                ctx.shadowColor = m.color;
                ctx.shadowBlur = 12;
                ctx.fill();

                // Marble Highlight Dot
                ctx.beginPath();
                ctx.arc(pos.x - m.radius * 0.35, pos.y - m.radius * 0.35, m.radius * 0.25, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
                ctx.fill();
                ctx.restore();

                // Name Text Label Floating Above Marble
                ctx.save();
                const fontSize = Math.max(9, Math.min(12, Math.floor(m.radius * 0.95)));
                ctx.font = `bold ${fontSize}px Pretendard, sans-serif`;
                ctx.textAlign = 'center';
                
                // Text Background Pill
                const textWidth = ctx.measureText(m.name).width;
                const pillH = fontSize + 6;
                ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
                ctx.beginPath();
                ctx.roundRect(pos.x - textWidth / 2 - 5, pos.y - m.radius - pillH - 4, textWidth + 10, pillH, 5);
                ctx.fill();
                ctx.strokeStyle = m.color;
                ctx.lineWidth = 1;
                ctx.stroke();

                // Name Text
                ctx.fillStyle = '#ffffff';
                ctx.fillText(m.name, pos.x, pos.y - m.radius - 8);
                ctx.restore();
            });
        }

        // 4. Draw Cannon Muzzle Launcher at Top
        ctx.save();
        ctx.translate(cannon.x, cannon.y);
        ctx.rotate(cannon.angle);

        // Cannon Recoil Offset
        const currentLength = cannon.length - (cannon.recoil > 0 ? cannon.recoil : 0);
        if (cannon.recoil > 0) cannon.recoil -= 1;

        // Cannon Barrel
        const barrelGrad = ctx.createLinearGradient(-cannon.width / 2, 0, cannon.width / 2, 0);
        barrelGrad.addColorStop(0, '#334155');
        barrelGrad.addColorStop(0.5, '#94a3b8');
        barrelGrad.addColorStop(1, '#1e293b');

        ctx.fillStyle = barrelGrad;
        ctx.fillRect(-cannon.width / 2, 0, cannon.width, currentLength);
        ctx.strokeStyle = '#ec4899';
        ctx.lineWidth = 2;
        ctx.strokeRect(-cannon.width / 2, 0, cannon.width, currentLength);

        // Cannon Rim
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(-cannon.width / 2 - 3, currentLength - 5, cannon.width + 6, 6);

        ctx.restore();

        // Cannon Base Dome Pivot
        ctx.save();
        ctx.beginPath();
        ctx.arc(cannon.x, cannon.y, 28, 0, Math.PI * 2);
        const baseGrad = ctx.createRadialGradient(cannon.x, cannon.y, 5, cannon.x, cannon.y, 28);
        baseGrad.addColorStop(0, '#6366f1');
        baseGrad.addColorStop(1, '#0f172a');
        ctx.fillStyle = baseGrad;
        ctx.shadowColor = '#6366f1';
        ctx.shadowBlur = 15;
        ctx.fill();
        ctx.restore();

        // 5. Draw Particles
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life -= p.decay;

            if (p.life <= 0) {
                particles.splice(i, 1);
                continue;
            }

            ctx.save();
            ctx.globalAlpha = p.life;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius * p.life, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 8;
            ctx.fill();
            ctx.restore();
        }

        requestAnimationFrame(render);
    }

    // Event Listeners Initialization
    function initEvents() {
        window.addEventListener('resize', resizeCanvas);

        nameInput.addEventListener('input', updateNameCount);

        presetButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                const count = parseInt(btn.getAttribute('data-count'), 10);
                loadPresetNames(count);
            });
        });

        btnClearNames.addEventListener('click', () => {
            nameInput.value = '';
            updateNameCount();
        });

        if (fireSpeedRange) {
            fireSpeedRange.addEventListener('input', (e) => {
                const val = parseInt(e.target.value, 10);
                if (speedValueText) speedValueText.textContent = `${val}ms`;
            });
        }

        soundToggle.addEventListener('change', (e) => {
            audioManager.enabled = e.target.checked;
        });

        mapSelect.addEventListener('change', (e) => {
            if (gameState === 'IDLE' || gameState === 'FINISHED') {
                resetRaffle();
                physics.loadMap(e.target.value);
            }
        });

        btnStart.addEventListener('click', startRaffle);
        btnReset.addEventListener('click', resetRaffle);

        btnModalReplay.addEventListener('click', () => {
            winnerModal.classList.remove('active');
            resetRaffle();
            setTimeout(startRaffle, 300);
        });

        btnModalClose.addEventListener('click', () => {
            winnerModal.classList.remove('active');
        });
    }

    // App Initialization Boot Sequence
    function init() {
        resizeCanvas();
        loadPresetNames(10);
        initEvents();
        requestAnimationFrame(render);
    }

    init();
});
