// Main App Logic
class GameApp {
    constructor() {
        this.screens = {
            menu: document.getElementById('main-menu'),
            hud: document.getElementById('hud'),
            gameOver: document.getElementById('game-over')
        };

        this.elements = {
            score: document.getElementById('score-display'),
            distance: document.getElementById('distance-display'),
            finalScore: document.getElementById('final-score-display'),
            highScore: document.getElementById('high-score-display'),
            startBtn: document.getElementById('start-btn'),
            restartBtn: document.getElementById('restart-btn'),
            leaderboardBtn: document.getElementById('leaderboard-btn'),
            // New elements
            boostBtn: document.getElementById('boost-btn'),
            magnetBtn: document.getElementById('magnet-btn'),
            posLeft: document.getElementById('position-left'),
            posRight: document.getElementById('position-right')
        };

        // Check if GameEngine is loaded
        if (typeof GameEngine === 'undefined') {
            console.error('GameEngine not loaded!');
            alert('خطأ: لم يتم تحميل محرك اللعبة. تأكد من وجود ملف js/game.js');
            return;
        }

        this.engine = new GameEngine('gameCanvas', {
            onScore: (score, distance, powerups) => this.updateHUD(score, distance, powerups),
            onGameOver: (score) => this.handleGameOver(score)
        });

        this.init();
    }

    init() {
        console.log('Game Initialized');

        if (this.elements.startBtn) {
            this.elements.startBtn.addEventListener('click', () => {
                console.log('Start button clicked');
                this.startGame();
            });
        } else {
            console.error('Start button not found!');
        }

        if (this.elements.restartBtn) {
            this.elements.restartBtn.addEventListener('click', () => this.startGame());
        }

        if (this.elements.leaderboardBtn) {
            this.elements.leaderboardBtn.addEventListener('click', () => alert('قريباً...'));
        }

        if (this.elements.boostBtn) {
            this.elements.boostBtn.addEventListener('click', () => this.engine.activateBoost());
        }

        if (this.elements.magnetBtn) {
            this.elements.magnetBtn.addEventListener('click', () => this.engine.activateMagnet());
        }

        // Load High Score
        const savedScore = localStorage.getItem('wadi_highscore') || 0;
        if (this.elements.highScore) {
            this.elements.highScore.textContent = savedScore;
        }
    }

    startGame() {
        console.log('Starting Game...');
        this.showScreen('hud');
        this.engine.start();
    }

    handleGameOver(score) {
        if (this.elements.finalScore) this.elements.finalScore.textContent = score;

        // Check High Score
        const currentHigh = parseInt(localStorage.getItem('wadi_highscore') || 0);
        if (score > currentHigh) {
            localStorage.setItem('wadi_highscore', score);
            if (this.elements.highScore) this.elements.highScore.textContent = score;
        } else {
            if (this.elements.highScore) this.elements.highScore.textContent = currentHigh;
        }

        this.showScreen('gameOver');
    }

    updateHUD(score, distance, powerups) {
        if (this.elements.score) this.elements.score.textContent = score;
        if (this.elements.distance) this.elements.distance.textContent = distance + ' كم';

        // Update Power-ups
        if (powerups) {
            if (this.elements.boostBtn) {
                const cooldown = Math.ceil(powerups.boostCooldown);
                const text = this.elements.boostBtn.querySelector('.cooldown-text');
                if (text) text.textContent = cooldown > 0 ? cooldown + 's' : 'BOOST';
                this.elements.boostBtn.disabled = cooldown > 0;

                if (powerups.boostActive) {
                    this.elements.boostBtn.classList.add('active');
                } else {
                    this.elements.boostBtn.classList.remove('active');
                }
            }

            if (this.elements.magnetBtn) {
                const cooldown = Math.ceil(powerups.magnetCooldown);
                const text = this.elements.magnetBtn.querySelector('.cooldown-text');
                if (text) text.textContent = cooldown > 0 ? cooldown + 's' : 'التقط';
                this.elements.magnetBtn.disabled = cooldown > 0;
            }

            // Update Position Indicator
            if (this.elements.posLeft && this.elements.posRight) {
                // carOffset: positive = left, negative = right
                if (powerups.carOffset > 20) {
                    this.elements.posLeft.classList.add('active');
                    this.elements.posRight.classList.remove('active');
                } else if (powerups.carOffset < -20) {
                    this.elements.posRight.classList.add('active');
                    this.elements.posLeft.classList.remove('active');
                } else {
                    this.elements.posLeft.classList.remove('active');
                    this.elements.posRight.classList.remove('active');
                }
            }
        }
    }

    showScreen(screenName) {
        // Hide all
        Object.values(this.screens).forEach(el => {
            if (el) {
                el.classList.remove('active');
                el.classList.add('hidden');
            }
        });

        // Show target
        const target = this.screens[screenName];
        if (target) {
            target.classList.remove('hidden');
            target.classList.add('active');
        }
    }
}

// Initialize
window.addEventListener('DOMContentLoaded', () => {
    new GameApp();
});
