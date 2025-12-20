class GameEngine {
    constructor(canvasId, callbacks) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.callbacks = callbacks; // onScore, onGameOver

        this.state = {
            isPlaying: false,
            score: 0,
            distance: 0,
            speed: 0,
            maxSpeed: 800,
            trackWidth: 1000,
            segments: [],
            obstacles: [],
            coins: [],
            car: {
                x: 0,
                y: 0,
                z: 0,
                angle: -Math.PI / 2, // Facing Up
                driftAngle: 0,
                turnRate: 0
            },
            camera: {
                x: 0,
                y: 0,
                zoom: 1
            },
            // Power-ups
            boostActive: false,
            boostCooldown: 0,
            boostDuration: 0,
            magnetCooldown: 0,
            // Position tracking
            carOffsetFromCenter: 0, // negative = left, positive = right
            // Config
            config: {
                easyMode: false,
                hardMode: false
            },
            // Ads/Billboards
            billboardCounter: 0,
            currentAdIndex: 0,
            ads: ['assets/ads/billboard.png'], // Add more if they exist
            billboards: []
        };

        this.lastTime = 0;
        this.input = {
            left: false,
            right: false
        };

        this.assets = {
            images: {},
            // Placeholders
            carColor: '#2D3436',
            sandColor: '#E6D5B8',
            wallColor: '#C2B280'
        };

        this.loadImages();
        this.resize();
        window.addEventListener('resize', () => this.resize());
        this.setupInput();
    }

    loadImages() {
        const imageSources = {
            car: 'assets/car.png',
            sand: 'assets/sand_texture2.png',
            rock: 'assets/rock.png',
            tree: 'assets/tree.png',
            camel: 'assets/camel.png',
            dates: 'assets/dates.png',
            coffee: 'assets/coffee.png',
            boost: 'assets/boost.png',
            magnet: 'assets/magnet.png',
            billboard: 'assets/ads/billboard.png'
        };

        for (const [key, src] of Object.entries(imageSources)) {
            const img = new Image();
            img.onload = () => {
                console.log(`Loaded: ${key}`);
            };
            img.onerror = () => {
                console.error(`Failed to load image: ${src}`);
            };
            img.src = src;
            this.assets.images[key] = img;
        }
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    setupInput() {
        const handleStart = (x) => {
            const mid = window.innerWidth / 2;
            if (x < mid) {
                this.input.left = true;
                this.input.right = false;
            } else {
                this.input.left = false;
                this.input.right = true;
            }
        };

        const handleEnd = () => {
            this.input.left = false;
            this.input.right = false;
        };

        // Touch
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            handleStart(e.touches[0].clientX);
        }, { passive: false });

        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            handleEnd();
        });

        // Mouse
        this.canvas.addEventListener('mousedown', (e) => {
            handleStart(e.clientX);
        });

        window.addEventListener('mouseup', () => {
            handleEnd();
        });
    }

    start() {
        this.state.isPlaying = true;
        this.state.score = 0;
        this.state.distance = 0;
        this.state.speed = 250; // Reduced from 400 for better initial control
        this.state.trackWidth = 1000;

        // Reset Car - position it on the track
        this.state.car.x = 0;
        this.state.car.y = 0; // Will be adjusted to match track
        this.state.car.angle = -Math.PI / 2;
        this.state.car.turnRate = 0;

        // Reset Power-ups
        this.state.boostActive = false;
        this.state.boostCooldown = 0;
        this.state.boostDuration = 0;
        this.state.magnetCooldown = 0;
        this.state.carOffsetFromCenter = 0;

        // Generate Initial Track
        this.state.segments = [];
        this.generateInitialTrack();

        // Position car on first segment
        if (this.state.segments.length > 0) {
            this.state.car.y = this.state.segments[0].p1.y;
        }

        this.resize(); // Force resize on start
        this.lastTime = performance.now();
        requestAnimationFrame((t) => this.loop(t));
    }

    generateInitialTrack() {
        // Create a straight path first
        let x = 0;
        let y = 200;
        let angle = -Math.PI / 2;

        for (let i = 0; i < 20; i++) {
            const length = 100;
            const segment = {
                index: i,
                p1: { x, y },
                p2: {
                    x: x + Math.cos(angle) * length,
                    y: y + Math.sin(angle) * length
                },
                width: this.state.trackWidth,
                angle: angle,
                curvature: 0
            };

            this.state.segments.push(segment);

            x = segment.p2.x;
            y = segment.p2.y;
        }
    }

    extendTrack() {
        const lastSeg = this.state.segments[this.state.segments.length - 1];
        const newIndex = lastSeg.index + 1;

        // Procedural Logic
        // Vary curvature using noise or random walk
        // We want a "Wadi" feel -> meandering curves

        let curvature = lastSeg.curvature;
        // Change curvature randomly but smoothly
        const change = (Math.random() - 0.5) * 0.2;
        curvature += change;
        // Clamp curvature
        curvature = Math.max(-0.1, Math.min(0.1, curvature));

        // Sometimes force a straight or sharp turn
        if (Math.random() < 0.05) curvature = (Math.random() - 0.5) * 0.3; // Sharp turn

        const angle = lastSeg.angle + curvature;
        const length = 100;

        // Narrowing track logic
        const width = Math.max(800, 1000 - (newIndex * 0.5));

        const newSeg = {
            index: newIndex,
            p1: { x: lastSeg.p2.x, y: lastSeg.p2.y },
            p2: {
                x: lastSeg.p2.x + Math.cos(angle) * length,
                y: lastSeg.p2.y + Math.sin(angle) * length
            },
            width: width,
            angle: angle,
            curvature: curvature
        };

        this.state.segments.push(newSeg);

        // Remove old segments
        if (this.state.segments.length > 50) {
            this.state.segments.shift();
        }

        // Spawn Obstacles/Coins - Only every 3 segments to reduce density
        if (newIndex % 3 === 0) {
            this.spawnObjects(newSeg);
        }
    }

    spawnObjects(seg) {
        const laneCount = 4;
        const laneWidth = seg.width / laneCount;

        // Billboard logic
        this.state.billboardCounter++;
        if (this.state.billboardCounter >= 15) { // Every 15 segments
            this.state.billboardCounter = 0;
            const adSrc = this.state.ads[this.state.currentAdIndex];
            this.state.currentAdIndex = (this.state.currentAdIndex + 1) % this.state.ads.length;

            // Spawn billboard on the left (Lane 1)
            const laneCenter = -seg.width / 2 + laneWidth / 2;
            const x = seg.p1.x + (seg.p2.x - seg.p1.x) / 2 + Math.cos(seg.angle + Math.PI / 2) * laneCenter;
            const y = seg.p1.y + (seg.p2.y - seg.p1.y) / 2 + Math.sin(seg.angle + Math.PI / 2) * laneCenter;

            this.state.billboards.push({
                x, y,
                angle: seg.angle,
                image: adSrc,
                width: laneWidth * 0.8,
                height: laneWidth * 0.4
            });

            // Block this lane with an invisible obstacle or just a rock
            this.state.obstacles.push({
                x, y,
                radius: laneWidth / 2,
                type: 'rock', // Visual representation of the billboard base/block
                isBillboard: true
            });

            // Spawn items in other lanes
            for (let i = 1; i < laneCount; i++) {
                this.spawnItemInLane(seg, i);
            }
            return;
        }

        // Normal row: 4 random things in 4 lanes
        for (let i = 0; i < laneCount; i++) {
            this.spawnItemInLane(seg, i);
        }
    }

    spawnItemInLane(seg, laneIndex) {
        const laneCount = 4;
        const laneWidth = seg.width / laneCount;
        const laneCenter = -seg.width / 2 + (laneIndex + 0.5) * laneWidth;

        // Random placement inside its lane (jitter)
        const jitter = (Math.random() - 0.5) * laneWidth * 0.6;
        const offset = laneCenter + jitter;

        const x = seg.p1.x + (seg.p2.x - seg.p1.x) / 2 + Math.cos(seg.angle + Math.PI / 2) * offset;
        const y = seg.p1.y + (seg.p2.y - seg.p1.y) / 2 + Math.sin(seg.angle + Math.PI / 2) * offset;

        const roll = Math.random();
        if (roll < 0.15) { // Reduced from 0.4 to 0.15 for fewer obstacles
            // Obstacle
            const typeRoll = Math.random();
            let type = 'rock';
            if (typeRoll > 0.7) type = 'tree';
            else if (typeRoll > 0.4) type = 'camel';

            this.state.obstacles.push({ x, y, radius: 30, type }); // Unified radius
        } else if (roll < 0.25) { // Reduced from 0.7 to 0.25 for fewer items
            // Collectable
            this.state.coins.push({
                x, y,
                radius: 30, // Unified radius with obstacles
                type: Math.random() > 0.5 ? 'dates' : 'coffee',
                collected: false,
                lane: laneIndex + 1 // 1-4
            });
        }
    }

    loop(time) {
        if (!this.state.isPlaying) return;

        const dt = Math.min((time - this.lastTime) / 1000, 0.1);
        this.lastTime = time;

        this.update(dt);
        this.draw();

        requestAnimationFrame((t) => this.loop(t));
    }

    update(dt) {
        const { car } = this.state;
        const { input } = this;

        // Update Power-up Timers
        if (this.state.boostCooldown > 0) this.state.boostCooldown -= dt;
        if (this.state.magnetCooldown > 0) this.state.magnetCooldown -= dt;

        if (this.state.boostActive) {
            this.state.boostDuration -= dt;
            if (this.state.boostDuration <= 0) {
                this.state.boostActive = false;
            }
        }

        // Speed increase
        let targetMaxSpeed = this.state.maxSpeed;
        let acceleration = dt * 5; // Reduced from 10 to slow down speed ramp-up

        if (this.state.boostActive) {
            targetMaxSpeed *= 1.8; // Boost speed
            acceleration *= 5;
        }

        this.state.speed = Math.min(targetMaxSpeed, this.state.speed + acceleration);

        // Turning Physics
        const turnSpeed = 3.0;
        if (this.input.left) {
            car.turnRate -= turnSpeed * dt;
        } else if (this.input.right) {
            car.turnRate += turnSpeed * dt;
        } else {
            // Return to center
            car.turnRate *= 0.9;
        }

        // Clamp turn rate
        car.turnRate = Math.max(-2.5, Math.min(2.5, car.turnRate));

        // Update Angle
        car.angle += car.turnRate * dt;

        // Update Position
        car.x += Math.cos(car.angle) * this.state.speed * dt;
        car.y += Math.sin(car.angle) * this.state.speed * dt;

        // Update Distance
        const speedMultiplier = this.state.boostActive ? 2 : 1;
        this.state.distance += this.state.speed * dt * 0.01; // Scale down
        this.state.score += Math.floor(this.state.speed * dt * 0.1 * speedMultiplier);

        // Camera Follow
        this.state.camera.x = car.x;
        this.state.camera.y = car.y;

        // Generate new track if needed
        const distToLastSeg = Math.hypot(
            car.x - this.state.segments[this.state.segments.length - 1].p2.x,
            car.y - this.state.segments[this.state.segments.length - 1].p2.y
        );

        if (distToLastSeg < 2000) {
            this.extendTrack();
        }

        // Collision Detection
        this.checkCollisions();

        // Update UI
        if (this.callbacks.onScore) {
            // Find coins in the upcoming segments to show on indicators
            const coinLanes = new Set();
            const carY = this.state.car.y;

            // Look ahead a bit
            this.state.coins.forEach(coin => {
                if (!coin.collected) {
                    const dist = Math.hypot(this.state.car.x - coin.x, this.state.car.y - coin.y);
                    if (dist < 1000) { // Within 1000 units
                        if (coin.lane) coinLanes.add(coin.lane);
                    }
                }
            });

            this.callbacks.onScore(this.state.score, Math.floor(this.state.distance), {
                boostCooldown: Math.max(0, this.state.boostCooldown),
                magnetCooldown: Math.max(0, this.state.magnetCooldown),
                boostActive: this.state.boostActive,
                carOffset: this.state.carOffsetFromCenter,
                coinLanes: Array.from(coinLanes)
            });
        }
    }

    checkCollisions() {
        // 1. Check if off-track
        // Find closest segment
        let closestSeg = null;
        let minDist = Infinity;

        // Optimization: Check only recent segments
        // In a real implementation, use a spatial grid or index
        for (const seg of this.state.segments) {
            const d = Math.hypot(this.state.car.x - seg.p1.x, this.state.car.y - seg.p1.y);
            if (d < minDist) {
                minDist = d;
                closestSeg = seg;
            }
        }

        if (closestSeg) {
            // Distance from line segment
            // Vector P1 -> P2
            const dx = closestSeg.p2.x - closestSeg.p1.x;
            const dy = closestSeg.p2.y - closestSeg.p1.y;
            const lenSq = dx * dx + dy * dy;

            // Project Car onto Segment
            let t = ((this.state.car.x - closestSeg.p1.x) * dx + (this.state.car.y - closestSeg.p1.y) * dy) / lenSq;
            t = Math.max(0, Math.min(1, t));

            const projX = closestSeg.p1.x + t * dx;
            const projY = closestSeg.p1.y + t * dy;

            const distFromCenter = Math.hypot(this.state.car.x - projX, this.state.car.y - projY);

            // Determine side (left/right)
            const angle = Math.atan2(dy, dx);
            const perpX = Math.cos(angle + Math.PI / 2);
            const perpY = Math.sin(angle + Math.PI / 2);

            // Dot product to find side
            const dot = (this.state.car.x - projX) * perpX + (this.state.car.y - projY) * perpY;
            this.state.carOffsetFromCenter = dot; // positive = left (based on perp angle), negative = right

            if (distFromCenter > closestSeg.width / 2 && !this.state.config.easyMode) {
                this.gameOver();
            }
        }

        // 2. Check Obstacles
        if (!this.state.config.easyMode) {
            for (const obs of this.state.obstacles) {
                const d = Math.hypot(this.state.car.x - obs.x, this.state.car.y - obs.y);
                if (d < obs.radius + 20) { // 20 is car radius approx
                    this.gameOver();
                }
            }
        }

        // 3. Check Coins
        this.state.coins.forEach(coin => {
            if (!coin.collected) {
                const d = Math.hypot(this.state.car.x - coin.x, this.state.car.y - coin.y);
                if (d < coin.radius + 30) {
                    coin.collected = true;
                    this.state.score += 500;
                }
            }
        });
    }

    gameOver() {
        this.state.isPlaying = false;
        this.state.boostActive = false;
        if (this.callbacks.onGameOver) {
            this.callbacks.onGameOver(this.state.score);
        }
    }

    activateBoost() {
        if (!this.state.isPlaying || this.state.boostCooldown > 0) return;
        this.state.boostActive = true;
        this.state.boostDuration = 2.0; // 2 seconds of boost
        this.state.boostCooldown = 5.0; // 5 seconds cooldown
    }

    activateMagnet() {
        if (!this.state.isPlaying || this.state.magnetCooldown > 0) return;

        // Collect all currently visible coins
        this.state.coins.forEach(coin => {
            if (!coin.collected) {
                // Check if coin is reasonably close to car (e.g. within 1000px)
                const d = Math.hypot(this.state.car.x - coin.x, this.state.car.y - coin.y);
                if (d < 1500) {
                    coin.collected = true;
                    this.state.score += 500;
                }
            }
        });

        this.state.magnetCooldown = 10.0; // 10 seconds cooldown
    }

    draw() {
        const { ctx, canvas } = this;
        const { width, height } = canvas;
        const { car, camera, segments, obstacles, coins } = this.state;
        const { images } = this.assets;

        // Clear background
        ctx.fillStyle = '#FFF8E7';
        ctx.fillRect(0, 0, width, height);

        ctx.save();

        // Camera Transform
        ctx.translate(width / 2, height * 0.7); // Car at 70% height
        ctx.scale(camera.zoom, camera.zoom);
        ctx.translate(-camera.x, -camera.y);

        // Draw Track - seamless style without grid
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';


        // Draw Sand Texture Pattern if available, else color
        let sandPattern = null;
        if (images.sand && images.sand.complete && images.sand.naturalWidth > 0) {
            try {
                sandPattern = ctx.createPattern(images.sand, 'repeat');
            } catch (e) {
                console.error('Failed to create sand pattern:', e);
                sandPattern = null;
            }
        }

        // NEW APPROACH: Draw a large continuous ground instead of individual segments
        // This eliminates ALL seams
        if (sandPattern) {
            ctx.fillStyle = sandPattern;
        } else {
            ctx.fillStyle = '#E6D5B8';
        }


        // Draw a very large rectangle covering the entire visible area
        const viewWidth = width / camera.zoom;
        const viewHeight = height / camera.zoom;
        ctx.fillRect(
            car.x - viewWidth,
            car.y - viewHeight,
            viewWidth * 2,
            viewHeight * 2
        );

        // Draw road borders to show the track path clearly
        this.drawRoadBorders(ctx, segments);

        // Draw Billboards
        for (const bb of this.state.billboards) {
            ctx.save();
            ctx.translate(bb.x, bb.y);
            ctx.rotate(bb.angle + Math.PI / 2);

            const img = images.billboard;
            if (img && img.complete) {
                ctx.drawImage(img, -bb.width / 2, -bb.height / 2, bb.width, bb.height);
            } else {
                ctx.fillStyle = '#2d3436';
                ctx.fillRect(-bb.width / 2, -bb.height / 2, bb.width, bb.height);
            }
            ctx.restore();
        }


        // Draw Obstacles
        for (const obs of obstacles) {
            ctx.save();
            ctx.translate(obs.x, obs.y);

            const img = images[obs.type];
            if (img && img.complete) {
                // Draw Image
                const size = 60; // Unified visual size (radius 30 * 2)
                ctx.drawImage(img, -size / 2, -size / 2, size, size);
            } else {
                // Fallback
                if (obs.type === 'rock') {
                    ctx.fillStyle = '#636e72';
                    ctx.beginPath();
                    ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
                    ctx.fill();
                } else if (obs.type === 'camel') {
                    ctx.fillStyle = '#d35400';
                    ctx.fillRect(-15, -15, 30, 30);
                } else {
                    // Tree fallback
                    ctx.fillStyle = '#2d3436';
                    ctx.fillRect(-5, -5, 10, 10);
                    ctx.fillStyle = '#00b894';
                    ctx.beginPath();
                    ctx.arc(0, -20, 20, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            ctx.restore();
        }

        // Draw Coins
        for (const coin of coins) {
            if (coin.collected) continue;
            ctx.save();
            ctx.translate(coin.x, coin.y);

            const img = images[coin.type];
            if (img && img.complete) {
                const size = 60; // Unified visual size
                // Bobbing animation
                const bob = Math.sin(performance.now() / 200) * 5;
                ctx.drawImage(img, -size / 2, -size / 2 + bob, size, size);
            } else {
                // Fallback
                ctx.beginPath();
                ctx.arc(0, 0, coin.radius, 0, Math.PI * 2);
                ctx.fillStyle = coin.type === 'dates' ? '#8B4513' : '#fdcb6e';
                ctx.fill();
            }
            ctx.restore();
        }

        // Draw Car
        ctx.save();
        ctx.translate(car.x, car.y);
        ctx.rotate(car.angle + Math.PI / 2); // Adjust for drawing upright

        if (images.car && images.car.complete) {
            // Car Aspect Ratio 1:2 (as per ASSETS_NEEDED.md: 128x256)
            const carWidth = 50;
            const carHeight = 100;
            ctx.drawImage(images.car, -carWidth / 2, -carHeight / 2, carWidth, carHeight);
        } else {
            // Car Body (fallback)
            ctx.fillStyle = '#2d3436';
            ctx.fillRect(-15, -30, 30, 60);

            // Car Windows
            ctx.fillStyle = '#74b9ff';
            ctx.fillRect(-12, -10, 24, 15);

            // Headlights
            ctx.fillStyle = '#ffeaa7';
            ctx.fillRect(-12, -32, 8, 5);
            ctx.fillRect(4, -32, 8, 5);
        }

        // Drift particles (if turning hard)
        if (Math.abs(car.turnRate) > 1.0) {
            // Draw dust
            ctx.fillStyle = 'rgba(230, 213, 184, 0.5)';
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                const offsetX = (Math.random() - 0.5) * 30;
                const offsetY = 40 + Math.random() * 20;
                ctx.arc(offsetX, offsetY, 8 + Math.random() * 8, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.restore();

        ctx.restore();

        // Touch Zones Flash - Visual feedback when pressing left/right
        if (this.input.left || this.input.right) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            if (this.input.left) {
                // Left side flash
                ctx.fillRect(0, 0, width / 2, height);
            } else {
                // Right side flash
                ctx.fillRect(width / 2, 0, width / 2, height);
            }
        }
    }

    drawRoadBorders(ctx, segments) {
        // Draw visible road borders to show the track clearly
        ctx.strokeStyle = 'rgba(139, 115, 85, 0.8)'; // Darker brown for borders
        ctx.lineWidth = 12; // Thicker borders
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        for (const seg of segments) {
            const dx = seg.p2.x - seg.p1.x;
            const dy = seg.p2.y - seg.p1.y;
            const angle = Math.atan2(dy, dx);
            const perpX = Math.cos(angle + Math.PI / 2);
            const perpY = Math.sin(angle + Math.PI / 2);

            const w = seg.width / 2;

            // Left border
            ctx.beginPath();
            ctx.moveTo(seg.p1.x + perpX * w, seg.p1.y + perpY * w);
            ctx.lineTo(seg.p2.x + perpX * w, seg.p2.y + perpY * w);
            ctx.stroke();

            // Right border
            ctx.beginPath();
            ctx.moveTo(seg.p1.x - perpX * w, seg.p1.y - perpY * w);
            ctx.lineTo(seg.p2.x - perpX * w, seg.p2.y - perpY * w);
            ctx.stroke();
        }

        // Draw center dashed line for guidance
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 4;
        ctx.setLineDash([40, 40]); // Longer dashes, further apart

        for (const seg of segments) {
            ctx.beginPath();
            ctx.moveTo(seg.p1.x, seg.p1.y);
            ctx.lineTo(seg.p2.x, seg.p2.y);
            ctx.stroke();
        }

        ctx.setLineDash([]); // Reset dash
    }
}
