// --- CẤU HÌNH CANVAS ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let cw, ch;

function resizeCanvas() {
    cw = canvas.width = canvas.parentElement.clientWidth;
    ch = canvas.height = canvas.parentElement.clientHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// --- TẢI HÌNH ẢNH (ASSETS) ---
const ASSETS = { basket: new Image(), apple: new Image(), carrot: new Image(), bomb: new Image() };
ASSETS.basket.src = './assets/basket.png';
ASSETS.apple.src = './assets/apple.png';
ASSETS.carrot.src = './assets/carrot.png';
ASSETS.bomb.src = './assets/bomb.png';

// --- CẤU HÌNH GAME CHUẨN ---
const CONFIG = {
    BOMB_PROBABILITY: 0.15, // Tỉ lệ rớt bom 15%
    BUFF_PROBABILITY: 0.04, // Tỉ lệ rớt đồ hỗ trợ 4% (Hiếm)
    FEVER_MULTIPLIER: 2
};

// --- CÁC LỚP ĐỐI TƯỢNG (OOP) ---
class Player {
    constructor() {
        this.w = 80; this.h = 60;
        this.x = cw / 2 - this.w / 2;
        this.y = ch - this.h - 20;
        this.color = '#FF9800'; 
        this.targetX = this.x;
        this.shield = false; 
    }
    update() {
        this.x += (this.targetX - this.x - this.w/2) * 0.2;
        if(this.x < 0) this.x = 0;
        if(this.x + this.w > cw) this.x = cw - this.w;
    }
    draw(ctx) {
        if (this.shield) {
            ctx.beginPath(); ctx.arc(this.x + this.w/2, this.y + this.h/2, 60, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0, 191, 255, 0.3)'; ctx.fill();
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0, 191, 255, 0.8)'; ctx.stroke();
        }
        if (ASSETS.basket.complete && ASSETS.basket.naturalHeight !== 0) {
            ctx.drawImage(ASSETS.basket, this.x, this.y, this.w, this.h);
        } else {
            ctx.fillStyle = this.color; ctx.beginPath(); ctx.roundRect(this.x, this.y, this.w, this.h, [10, 10, 20, 20]); ctx.fill();
        }
    }
}

class Item {
    constructor(level) {
        this.r = Math.random() * 10 + 15;
        this.x = Math.random() * (cw - this.r * 2) + this.r;
        this.y = -this.r;
        // Đã giảm tốc độ rơi lơ lửng, chill hơn
        this.vy = Math.random() * 1.5 + (1.5 + level * 0.3); 
        
        const rand = Math.random();
        if (rand < CONFIG.BOMB_PROBABILITY) {
            this.type = 'bomb'; this.img = ASSETS.bomb; this.points = -30; this.color = '#333'; 
        } else if (rand > 1 - CONFIG.BUFF_PROBABILITY) {
            this.type = 'buff'; this.r = 20; 
            const buffTypes = ['x2', 'time', 'shield', 'slow'];
            this.buffType = buffTypes[Math.floor(Math.random() * buffTypes.length)];
            this.points = 0; this.color = '#FFD700';
        } else {
            this.type = 'good'; this.img = Math.random() > 0.5 ? ASSETS.apple : ASSETS.carrot; 
            this.points = 10; this.color = ['#4CAF50', '#8BC34A', '#CDDC39'][Math.floor(Math.random()*3)]; 
        }
    }
    update() { 
        let currentVy = Game.activeBuffs.slow > 0 ? this.vy * 0.5 : this.vy;
        this.y += currentVy; 
    }
    draw(ctx) {
        if (this.type === 'buff') {
            ctx.shadowColor = '#FFD700'; ctx.shadowBlur = 15; ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; 
            ctx.font = '22px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            let icon = '';
            if(this.buffType === 'x2') icon = '⭐'; if(this.buffType === 'time') icon = '⏱️';
            if(this.buffType === 'shield') icon = '🛡️'; if(this.buffType === 'slow') icon = '❄️';
            ctx.fillText(icon, this.x, this.y); return;
        }
        if (this.img && this.img.complete && this.img.naturalHeight !== 0) {
            ctx.drawImage(this.img, this.x - this.r, this.y - this.r, this.r * 2, this.r * 2);
        } else {
            ctx.fillStyle = this.type === 'bomb' ? '#333' : '#4CAF50';
            ctx.beginPath(); ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2); ctx.fill();
        }
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x; this.y = y; this.vx = (Math.random() - 0.5) * 10; this.vy = (Math.random() - 0.5) * 10;
        this.life = 1; this.color = color;
    }
    update() { this.x += this.vx; this.y += this.vy; this.life -= 0.05; }
    draw(ctx) {
        ctx.globalAlpha = Math.max(0, this.life); ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, 5, 5); ctx.globalAlpha = 1;
    }
}

// --- ENGINE TỔNG MÁY ---
const Game = {
    state: 'MENU', 
    score: 0,
    time: 60,
    timePlayed: 0, 
    level: 1,
    combo: 0,
    feverMode: false,
    player: null,
    items: [],
    particles: [],
    timerInterval: null,
    shakeTime: 0,
    activeBuffs: { x2: 0, slow: 0 },

    init() {
        this.bindEvents();
        requestAnimationFrame(this.loop.bind(this));
    },

    bindEvents() {
        document.getElementById('btn-play').addEventListener('click', () => this.start());
        document.getElementById('btn-replay').addEventListener('click', () => this.start());
        
        // Sự kiện Gamble
        document.getElementById('btn-gamble-yes').addEventListener('click', () => this.rollSlot());
        document.getElementById('btn-gamble-no').addEventListener('click', () => this.resumeFromGamble());
        document.getElementById('btn-gamble-continue').addEventListener('click', () => this.resumeFromGamble());

        const moveHandler = (e) => {
            if(this.state !== 'PLAYING') return;
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const rect = canvas.getBoundingClientRect();
            this.player.targetX = clientX - rect.left;
        };
        canvas.addEventListener('mousemove', moveHandler);
        canvas.addEventListener('touchmove', moveHandler);
    },

    start() {
        document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
        document.getElementById('ui-hud').classList.add('active');
        
        this.state = 'PLAYING';
        this.score = 0;
        this.time = 60;
        this.timePlayed = 0;
        this.level = 1;
        this.combo = 0;
        this.activeBuffs = { x2: 0, slow: 0 };
        this.items = [];
        this.particles = [];
        this.player = new Player();
        this.updateHUD();

        clearInterval(this.timerInterval);
        this.timerInterval = setInterval(() => {
            if(this.state === 'PLAYING') {
                this.time--;
                this.timePlayed++; // Bộ đếm thời gian thực chơi
                
                if(this.activeBuffs.x2 > 0) this.activeBuffs.x2--;
                if(this.activeBuffs.slow > 0) this.activeBuffs.slow--;

                if(this.time % 20 === 0) this.level++; 
                
                this.updateHUD();
                
                // Mở Gamble mỗi 30s nếu có điểm
                if(this.timePlayed % 30 === 0 && this.score > 0) {
                    this.triggerGamble();
                }

                if(this.time <= 0) this.gameOver();
            }
        }, 1000);
    },

    // --- LOGIC GAMBLE VÒNG QUAY NHÂN PHẨM ---
    triggerGamble() {
        this.state = 'GAMBLE'; // Tạm dừng game
        document.getElementById('ui-gamble').classList.add('active');
        
        document.getElementById('gamble-actions').style.display = 'flex';
        document.getElementById('btn-gamble-continue').style.display = 'none';
        document.getElementById('gamble-msg').innerHTML = '';
        document.querySelectorAll('.slot').forEach(el => el.innerText = '?');
    },

    rollSlot() {
        document.getElementById('gamble-actions').style.display = 'none';
        let slots = [document.getElementById('slot-1'), document.getElementById('slot-2'), document.getElementById('slot-3')];
        
        let intervals = [];
        slots.forEach((slot, i) => {
            slot.classList.add('spin');
            intervals[i] = setInterval(() => slot.innerText = Math.floor(Math.random() * 7) + 1, 50);
        });

        setTimeout(() => {
            let results = [];
            let isWin = Math.random() < 0.25; // Tỉ lệ ăn X2 là 25%

            if (isWin) {
                let winNum = Math.floor(Math.random() * 7) + 1;
                results = [winNum, winNum, winNum];
            } else {
                results = [1, 2, 3].sort(() => Math.random() - 0.5);
            }

            slots.forEach((slot, i) => {
                clearInterval(intervals[i]);
                slot.classList.remove('spin');
                slot.innerText = results[i];
            });

            if (results[0] === results[1] && results[1] === results[2]) {
                this.score *= 2;
                document.getElementById('gamble-msg').innerHTML = `<span style="color:var(--primary)">🎉 TRÚNG MÁNH! ĐIỂM X2: ${this.score}</span>`;
            } else {
                this.score = 0; 
                document.getElementById('gamble-msg').innerHTML = `<span style="color:var(--danger)">💀 TOANG RỒI! BẠN ĐÃ MẤT TRẮNG ĐIỂM!</span>`;
            }
            
            this.updateHUD();
            document.getElementById('btn-gamble-continue').style.display = 'block';
        }, 1500);
    },

    resumeFromGamble() {
        document.getElementById('ui-gamble').classList.remove('active');
        this.state = 'PLAYING'; // Chơi tiếp
    },
    // --- KẾT THÚC GAMBLE ---

    spawnItem() {
        // Mật độ giảm đi để nhìn thoáng hơn
        let spawnRate = this.feverMode ? 0.06 : 0.015 + (this.level * 0.005);
        if(Math.random() < spawnRate) {
            this.items.push(new Item(this.level));
        }
    },

    checkCollisions() {
        for (let i = this.items.length - 1; i >= 0; i--) {
            let item = this.items[i];
            
            if (item.y > ch + item.r) {
                if(item.type === 'good') this.resetCombo();
                this.items.splice(i, 1);
                continue;
            }

            let closestX = Math.max(this.player.x, Math.min(item.x, this.player.x + this.player.w));
            let closestY = Math.max(this.player.y, Math.min(item.y, this.player.y + this.player.h));
            let distanceX = item.x - closestX;
            let distanceY = item.y - closestY;
            
            if ((distanceX * distanceX + distanceY * distanceY) < (item.r * item.r)) {
                this.handleCatch(item);
                this.items.splice(i, 1);
            }
        }
    },

    handleCatch(item) {
        for(let i=0; i<10; i++) this.particles.push(new Particle(item.x, item.y, item.color));

        if (item.type === 'bomb') {
            if (this.player.shield) {
                this.player.shield = false;
                for(let i=0; i<15; i++) this.particles.push(new Particle(item.x, item.y, '#00BFFF')); 
            } else {
                this.score = Math.max(0, this.score + item.points);
                this.shakeTime = 10;
                this.resetCombo();
            }
        } 
        else if (item.type === 'buff') {
            if (item.buffType === 'x2') this.activeBuffs.x2 = 10; 
            if (item.buffType === 'time') {
                this.time += 15;
                for(let i=0; i<10; i++) this.particles.push(new Particle(item.x, item.y, '#FF00FF'));
            }
            if (item.buffType === 'shield') this.player.shield = true;
            if (item.buffType === 'slow') this.activeBuffs.slow = 10; 
        }
        else {
            this.combo++;
            let multiplier = 1;
            
            if (this.combo >= 10) { this.feverMode = true; multiplier = CONFIG.FEVER_MULTIPLIER; }
            else if (this.combo >= 5) multiplier = 1.5;
            
            if (this.activeBuffs.x2 > 0) multiplier *= 2;
            
            this.score += Math.floor(item.points * multiplier);
        }
        this.updateHUD();
    },

    resetCombo() {
        this.combo = 0; this.feverMode = false;
        document.getElementById('combo-fill').style.width = '0%'; document.getElementById('combo-text').innerText = '';
    },

    updateHUD() {
        document.getElementById('score').innerText = this.score; document.getElementById('time').innerText = this.time;
        if(this.combo > 2) {
            document.getElementById('combo-fill').style.width = Math.min(100, this.combo * 10) + '%';
            document.getElementById('combo-text').innerText = `Combo x${this.combo}!`;
        }
    },

    gameOver() {
        this.state = 'GAMEOVER';
        clearInterval(this.timerInterval);
        document.getElementById('ui-hud').classList.remove('active');
        document.getElementById('ui-gameover').classList.add('active');
        document.getElementById('final-score-val').innerText = this.score;

        let fomoHtml = "";
        let voucherBox = document.getElementById('voucher-box');
        
        if (this.score < 200) {
            fomoHtml = "Cố chút nữa là được Voucher 10% rồi! 😢 Mua ngay nhận ưu đãi an ủi 5% nhé!";
            voucherBox.style.display = "block"; document.getElementById('voucher-code').innerText = "FARM5";
        } else if (this.score >= 500) {
            fomoHtml = "Đỉnh quá! BẠN VỪA TRÚNG VOUCHER 20%. 🔥 Sử dụng ngay kẻo lỡ!";
            voucherBox.style.display = "block"; document.getElementById('voucher-code').innerText = "FARM20";
        }

        document.getElementById('fomo-message').innerHTML = fomoHtml;
        API.saveScoreAndGetVoucher(this.score);
    },

    render() {
        ctx.fillStyle = this.feverMode ? 'rgba(255, 235, 59, 0.3)' : '#87CEEB';
        if(!this.feverMode) { ctx.clearRect(0, 0, cw, ch); } else { ctx.fillRect(0, 0, cw, ch); }

        if(this.shakeTime > 0) {
            ctx.save();
            let dx = (Math.random() - 0.5) * 10; let dy = (Math.random() - 0.5) * 10;
            ctx.translate(dx, dy); this.shakeTime--;
        }

        if(this.player) this.player.draw(ctx);
        this.items.forEach(item => item.draw(ctx));
        this.particles.forEach(p => p.draw(ctx));

        if(this.shakeTime > 0) ctx.restore();

        if (this.state === 'PLAYING' || this.state === 'GAMBLE') {
            ctx.font = 'bold 16px Arial'; ctx.textAlign = 'left'; let textY = 90; 
            if (this.activeBuffs.x2 > 0) { ctx.fillStyle = '#FF9800'; ctx.fillText(`⭐ x2 Điểm (${this.activeBuffs.x2}s)`, 15, textY); textY += 25; }
            if (this.activeBuffs.slow > 0) { ctx.fillStyle = '#00BFFF'; ctx.fillText(`❄️ Đóng băng (${this.activeBuffs.slow}s)`, 15, textY); textY += 25; }
        }
    },

    loop(timestamp) {
        if(this.state === 'PLAYING') {
            this.player.update();
            this.spawnItem();
            this.items.forEach(item => item.update());
            this.checkCollisions();
            
            for(let i = this.particles.length-1; i>=0; i--) {
                this.particles[i].update();
                if(this.particles[i].life <= 0) this.particles.splice(i, 1);
            }
        }
        this.render();
        requestAnimationFrame(this.loop.bind(this));
    }
};

Game.init();