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
            trackWidth: 600,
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
            carOffsetFromCenter: 0,
            visualCarY: 0.75, // For smooth boost transition
            // Config
            config: {
                easyMode: false,
                hardMode: false
            },
            // Ads/Billboards
            billboardCounter: 0,
            currentAdIndex: 0,
            ads: ['assets/ads/billboard.png'],
            billboards: [],
            // Dynamic Assets
            assetLists: {
                obstacles: ['rock', 'tree', 'camel'],
                collectables: ['dates', 'coffee']
            }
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

        this.dynamicAssets = {
            obstacles: ['1000033418.png', '1000033419.png', '1000033420.png', '1000033422.png', '1000033424.png'],
            collectables: ['1000033421.png', '1000033423.png']
        };

        this.loadImages();
        this.resize();
        window.addEventListener('resize', () => this.resize());
        this.setupInput();
    }

    loadImages() {
        const imageSources = {
            sand: 'assets/map/sand_texture.jpg',
            road: 'assets/map/road_texture.jpg',
            boost: 'assets/ui/boost.png',
            magnet: 'assets/ui/magnet.png',
            billboard: 'assets/ads/billboard.png',
            car1: 'assets/ui/car1.png',
            car2: 'assets/ui/car2.png',
            car3: 'assets/ui/car3.png'
        };

        // Load static assets
        for (const [key, src] of Object.entries(imageSources)) {
            const img = new Image();
            img.src = src;
            this.assets.images[key] = img;
        }

        // Load dynamic obstacles
        this.dynamicAssets.obstacles.forEach(filename => {
            const key = filename.split('.')[0];
            const img = new Image();
            img.src = `assets/obstacles/${filename}`;
            this.assets.images[key] = img;
        });

        // Load dynamic collectables
        this.dynamicAssets.collectables.forEach(filename => {
            const key = filename.split('.')[0];
            const img = new Image();
            img.src = `assets/collectables/${filename}`;
            this.assets.images[key] = img;
        });

        // Initialize car with default
        this.assets.images.car = this.assets.images.car1;
    }

    setCar(carKey) {
        if (this.assets.images[carKey]) {
            this.assets.images.car = this.assets.images[carKey];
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
        this.state.trackWidth = 500;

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
        this.state.visualCarY = 0.75;

        // Reset Game Objects
        this.state.segments = [];
        this.state.obstacles = [];
        this.state.coins = [];
        this.state.billboards = [];
        this.state.billboardCounter = 0;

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
        const width = Math.max(300, 500 - (newIndex * 0.3));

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

        // Spawn Obstacles/Coins - Every 6 segments to double the distance
        if (newIndex % 6 === 0) {
            this.spawnObjects(newSeg);
        }
    }

    spawnObjects(seg) {
        // Only spawn every 5 segments to create clear rows and avoid overcrowding
        if (seg.index % 5 !== 0) return;

        const laneCount = 4;
        const laneWidth = seg.width / laneCount;

        // Billboard logic - Every 40 segments, show a large ad on the side
        this.state.billboardCounter++;
        if (this.state.billboardCounter >= 40) {
            this.state.billboardCounter = 0;
            const adSrc = this.state.ads[this.state.currentAdIndex];
            this.state.currentAdIndex = (this.state.currentAdIndex + 1) % this.state.ads.length;

            // Spawn billboard on the right side, outside the track
            const offset = seg.width / 2 + 180;
            const x = seg.p1.x + (seg.p2.x - seg.p1.x) / 2 + Math.cos(seg.angle + Math.PI / 2) * offset;
            const y = seg.p1.y + (seg.p2.y - seg.p1.y) / 2 + Math.sin(seg.angle + Math.PI / 2) * offset;

            this.state.billboards.push({
                x, y,
                angle: seg.angle,
                image: adSrc,
                width: 350,
                height: 180
            });

            // Return early to keep this segment (and the road) clear for the ad
            return;
        }

        // Varied row: Pick 4 different things from the pool
        const obstaclePool = this.dynamicAssets.obstacles.map(f => f.split('.')[0]);
        const collectablePool = this.dynamicAssets.collectables.map(f => f.split('.')[0]);
        const pool = [...obstaclePool, ...collectablePool];

        // Shuffle pool
        const shuffled = pool.sort(() => Math.random() - 0.5);

        for (let i = 0; i < laneCount; i++) {
            this.spawnItemInLane(seg, i, shuffled[i % shuffled.length]);
        }
    }

    spawnItemInLane(seg, laneIndex, type) {
        const laneCount = 4;
        const laneWidth = seg.width / laneCount;
        const laneCenter = -seg.width / 2 + (laneIndex + 0.5) * laneWidth;

        // Random placement inside its lane (jitter) - Clamped to stay inside road
        const maxJitter = laneWidth * 0.2;
        const jitter = (Math.random() - 0.5) * maxJitter;
        const offset = Math.max(-seg.width / 2 + 50, Math.min(seg.width / 2 - 50, laneCenter + jitter));

        const x = seg.p1.x + (seg.p2.x - seg.p1.x) / 2 + Math.cos(seg.angle + Math.PI / 2) * offset;
        const y = seg.p1.y + (seg.p2.y - seg.p1.y) / 2 + Math.sin(seg.angle + Math.PI / 2) * offset;

        const isObstacle = this.dynamicAssets.obstacles.some(f => f.startsWith(type));

        if (isObstacle) {
            this.state.obstacles.push({ x, y, radius: 30, type, lane: laneIndex + 1 });
        } else {
            this.state.coins.push({
                x, y,
                radius: 30,
                type: type,
                collected: false,
                lane: laneIndex + 1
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
        let acceleration = dt * 5;

        if (this.state.boostActive) {
            targetMaxSpeed *= 2.2; // Increased from 1.8 for more power
            acceleration *= 8; // Faster acceleration during boost
        }

        this.state.speed = Math.min(targetMaxSpeed, this.state.speed + acceleration);

        // Smooth visualCarY transition
        const targetY = this.state.boostActive ? 0.65 : 0.75;
        const lerpSpeed = 2.0; // Speed of transition
        this.state.visualCarY += (targetY - this.state.visualCarY) * lerpSpeed * dt;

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

        // Update Position with Drift Physics
        const driftFactor = Math.abs(car.turnRate) * 0.2; // 20% slide factor
        const slideAngle = car.angle + (car.turnRate > 0 ? -Math.PI / 2 : Math.PI / 2) * driftFactor;

        car.x += Math.cos(car.angle) * this.state.speed * dt;
        car.y += Math.sin(car.angle) * this.state.speed * dt;

        // Add lateral slide during drift
        if (Math.abs(car.turnRate) > 1.5) {
            const slideSpeed = this.state.speed * 0.3;
            car.x += Math.cos(car.angle + (car.turnRate > 0 ? Math.PI / 2 : -Math.PI / 2)) * slideSpeed * dt;
        }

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

        // Update Magnetized Coins movement
        this.state.coins.forEach(coin => {
            if (coin.magnetized && !coin.collected) {
                const dx = car.x - coin.x;
                const dy = car.y - coin.y;
                const dist = Math.hypot(dx, dy);
                const moveDist = 1200 * dt; // Fast fly to car

                if (dist < moveDist) {
                    coin.x = car.x;
                    coin.y = car.y;
                } else {
                    coin.x += (dx / dist) * moveDist;
                    coin.y += (dy / dist) * moveDist;
                }
            }
        });

        // Collision Detection
        this.checkCollisions();

        // Cleanup old objects to prevent overcrowding and lag
        const cleanupDist = 2000;
        this.state.obstacles = this.state.obstacles.filter(obs => {
            const d = Math.hypot(car.x - obs.x, car.y - obs.y);
            // Keep if it's ahead or not too far behind
            return d < 4000;
        });
        this.state.coins = this.state.coins.filter(coin => {
            if (coin.collected) return false;
            const d = Math.hypot(car.x - coin.x, car.y - coin.y);
            return d < 4000;
        });
        this.state.billboards = this.state.billboards.filter(bb => {
            const d = Math.hypot(car.x - bb.x, car.y - bb.y);
            return d < 5000;
        });

        // Update UI
        if (this.callbacks.onScore) {
            // Find obstacles in the upcoming segments to show on indicators
            const obstacleLanes = new Set();
            const carY = this.state.car.y;
            let isTransitioning = false;

            // Look ahead for obstacles
            this.state.obstacles.forEach(obs => {
                const dist = Math.hypot(this.state.car.x - obs.x, this.state.car.y - obs.y);
                if (dist < 1200 && dist > 100) { // Within range
                    // Determine lane based on offset from center
                    // We need to find the segment this obstacle belongs to or just use its relative position
                    // For simplicity, we can store the lane in the obstacle object when spawning
                    if (obs.lane) obstacleLanes.add(obs.lane);
                }
            });

            // Check if we just passed a row (for the red flash effect)
            // If the closest obstacle is very close or just behind, trigger flash
            const closestDist = Math.min(...this.state.obstacles.map(obs => Math.hypot(this.state.car.x - obs.x, this.state.car.y - obs.y)), 2000);
            if (closestDist < 150) isTransitioning = true;

            this.callbacks.onScore(this.state.score, Math.floor(this.state.distance), {
                boostCooldown: Math.max(0, this.state.boostCooldown),
                magnetCooldown: Math.max(0, this.state.magnetCooldown),
                boostActive: this.state.boostActive,
                carOffset: this.state.carOffsetFromCenter,
                obstacleLanes: Array.from(obstacleLanes),
                isTransitioning: isTransitioning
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

        // Set coins to fly towards car
        this.state.coins.forEach(coin => {
            if (!coin.collected) {
                const d = Math.hypot(this.state.car.x - coin.x, this.state.car.y - coin.y);
                if (d < 1500) {
                    coin.magnetized = true;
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
        ctx.translate(width / 2, height * this.state.visualCarY);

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

        // Use a solid color first to avoid pattern seams
        ctx.fillStyle = '#E6D5B8';
        ctx.fillRect(
            car.x - viewWidth * 2,
            car.y - viewHeight * 2,
            viewWidth * 4,
            viewHeight * 4
        );

        if (sandPattern) {
            ctx.fillStyle = sandPattern;
            ctx.fillRect(
                car.x - viewWidth * 2,
                car.y - viewHeight * 2,
                viewWidth * 4,
                viewHeight * 4
            );
        }

        // Draw Road Texture
        this.drawRoad(ctx, segments, images.road);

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

        // Boost Shake Effect
        let shakeX = 0;
        let shakeY = 0;
        if (this.state.boostActive) {
            // More subtle, high-frequency shake
            shakeX = (Math.random() - 0.5) * 4;
            shakeY = (Math.random() - 0.5) * 4;
        }

        ctx.translate(car.x + shakeX, car.y + shakeY);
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
        ctx.strokeStyle = 'rgba(139, 115, 85, 0.6)'; // Original border style
        ctx.lineWidth = 8;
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
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.lineWidth = 3;
        ctx.setLineDash([20, 20]);

        for (const seg of segments) {
            ctx.beginPath();
            ctx.moveTo(seg.p1.x, seg.p1.y);
            ctx.lineTo(seg.p2.x, seg.p2.y);
            ctx.stroke();
        }

        ctx.setLineDash([]); // Reset dash
    }

    drawRoad(ctx, segments, roadImg) {
        if (!roadImg || !roadImg.complete || segments.length === 0) return;

        ctx.save();
        const roadPattern = ctx.createPattern(roadImg, 'repeat');
        ctx.fillStyle = roadPattern;

        // Draw the road as one continuous shape to avoid gaps
        ctx.beginPath();

        // Left side of the road (going forward)
        for (let i = 0; i < segments.length; i++) {
            const seg = segments[i];
            const dx = seg.p2.x - seg.p1.x;
            const dy = seg.p2.y - seg.p1.y;
            const angle = Math.atan2(dy, dx);
            const perpX = Math.cos(angle + Math.PI / 2);
            const perpY = Math.sin(angle + Math.PI / 2);
            const w = seg.width / 2 + 1; // Slight overlap for safety

            if (i === 0) {
                ctx.moveTo(seg.p1.x + perpX * w, seg.p1.y + perpY * w);
            }
            ctx.lineTo(seg.p2.x + perpX * w, seg.p2.y + perpY * w);
        }

        // Right side of the road (coming back)
        for (let i = segments.length - 1; i >= 0; i--) {
            const seg = segments[i];
            const dx = seg.p2.x - seg.p1.x;
            const dy = seg.p2.y - seg.p1.y;
            const angle = Math.atan2(dy, dx);
            const perpX = Math.cos(angle + Math.PI / 2);
            const perpY = Math.sin(angle + Math.PI / 2);
            const w = seg.width / 2 + 1;

            ctx.lineTo(seg.p2.x - perpX * w, seg.p2.y - perpY * w);
            ctx.lineTo(seg.p1.x - perpX * w, seg.p1.y - perpY * w);
        }

        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }
}
