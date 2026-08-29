/**
 * Physics Simulation Engine using Matter.js
 * Handles world creation, map layouts, marble dynamics, obstacles, collision events, and bottom drain sensors.
 */
class PhysicsWorld {
    constructor(canvasWidth, canvasHeight, callbacks = {}) {
        this.width = canvasWidth;
        this.height = canvasHeight;
        this.callbacks = callbacks; // { onMarbleFallen, onPegHit, onBouncerHit }

        this.engine = Matter.Engine.create({
            enableSleeping: false,
            gravity: { x: 0, y: 1.1, scale: 0.001 }
        });

        this.world = this.engine.world;
        
        this.marbles = [];      // Array of active marble objects
        this.obstacles = [];    // Array of pegs, rotators, bouncers
        this.rotators = [];     // Spinners needing manual rotation increment
        this.sensors = [];

        this.setupBoundaries();
    }

    // Resize world boundaries
    resize(newWidth, newHeight) {
        this.width = newWidth;
        this.height = newHeight;
        this.clearWorld();
        this.setupBoundaries();
    }

    // Outer boundaries & Bottom sensor line
    setupBoundaries() {
        const wallThickness = 100;
        const w = this.width;
        const h = this.height;

        // Left & Right walls
        const leftWall = Matter.Bodies.rectangle(
            -wallThickness / 2, h / 2, wallThickness, h * 2,
            { isStatic: true, label: 'wall', friction: 0, restitution: 0.8 }
        );
        const rightWall = Matter.Bodies.rectangle(
            w + wallThickness / 2, h / 2, wallThickness, h * 2,
            { isStatic: true, label: 'wall', friction: 0, restitution: 0.8 }
        );

        // Top cap
        const topWall = Matter.Bodies.rectangle(
            w / 2, -wallThickness / 2, w * 2, wallThickness,
            { isStatic: true, label: 'wall' }
        );

        // Bottom finish drain sensor line
        this.finishSensor = Matter.Bodies.rectangle(
            w / 2, h + 30, w * 3, 40,
            { isStatic: true, isSensor: true, label: 'sensor_drain' }
        );

        Matter.World.add(this.world, [leftWall, rightWall, topWall, this.finishSensor]);

        // Setup Collision Event Handler
        Matter.Events.on(this.engine, 'collisionStart', (event) => {
            event.pairs.forEach(pair => {
                const { bodyA, bodyB } = pair;
                
                // Sensor drain trigger
                if (bodyA === this.finishSensor || bodyB === this.finishSensor) {
                    const marbleBody = bodyA === this.finishSensor ? bodyB : bodyA;
                    if (marbleBody.customData && !marbleBody.customData.hasFallen) {
                        marbleBody.customData.hasFallen = true;
                        if (this.callbacks.onMarbleFallen) {
                            this.callbacks.onMarbleFallen(marbleBody.customData);
                        }
                        this.removeMarble(marbleBody);
                    }
                    return;
                }

                // Obstacle hits
                const checkObstacle = (marble, obstacle) => {
                    if (marble.customData && obstacle.label === 'peg') {
                        if (this.callbacks.onPegHit) {
                            const speed = Math.hypot(marble.velocity.x, marble.velocity.y);
                            this.callbacks.onPegHit(obstacle, speed);
                        }
                    } else if (marble.customData && obstacle.label === 'bouncer') {
                        // Apply strong bounce impulse upwards/outwards
                        const normalX = marble.position.x - obstacle.position.x;
                        const normalY = marble.position.y - obstacle.position.y;
                        const dist = Math.hypot(normalX, normalY) || 1;
                        
                        Matter.Body.applyForce(marble, marble.position, {
                            x: (normalX / dist) * 0.025,
                            y: -0.035
                        });

                        if (this.callbacks.onBouncerHit) {
                            this.callbacks.onBouncerHit(obstacle);
                        }
                    }
                };

                if (bodyA.customData) checkObstacle(bodyA, bodyB);
                if (bodyB.customData) checkObstacle(bodyB, bodyA);
            });
        });
    }

    // Add obstacle to both JS array and Matter World cleanly
    addObstacle(body) {
        this.obstacles.push(body);
        Matter.World.add(this.world, body);
    }

    // Dynamic sizing based on canvas width to guarantee marbles never get stuck between obstacles
    getDynamicPegRadius() {
        return Math.max(3.5, Math.min(7, Math.floor(this.width / 110)));
    }

    getDynamicMarbleRadius() {
        const colGap = this.width / 10;
        const pegR = this.getDynamicPegRadius();
        const maxAllowedRadius = (colGap - 2 * pegR) * 0.32;
        return Math.max(5, Math.min(13, Math.floor(maxAllowedRadius)));
    }

    // 1. Classic Plinko Map Layout
    buildClassicMap(w, startY, playableH) {
        const rows = 9;
        const rowHeight = playableH / (rows + 1);
        const pegR = this.getDynamicPegRadius();

        for (let r = 0; r < rows; r++) {
            const y = startY + (r + 1) * rowHeight;
            const cols = (r % 2 === 0) ? 9 : 8;
            const colSpacing = w / (cols + 1);

            for (let c = 0; c < cols; c++) {
                const x = (c + 1) * colSpacing + ((r % 2 === 0) ? 0 : colSpacing / 2);
                
                // Create peg circle with dynamic pegRadius
                const peg = Matter.Bodies.circle(x, y, pegR, {
                    isStatic: true,
                    label: 'peg',
                    restitution: 0.85,
                    friction: 0.05
                });
                this.addObstacle(peg);
            }
        }

        // Add 2 rotating pinwheel spinners in middle
        const spinnerLength = Math.max(35, Math.floor(w * 0.12));
        this.createSpinner(w * 0.28, startY + playableH * 0.45, spinnerLength, 0.03);
        this.createSpinner(w * 0.72, startY + playableH * 0.45, spinnerLength, -0.03);

        // Add triangular wall bouncers
        this.createWallBouncers(w, startY, playableH);
    }

    // 2. Chaos Maze Map Layout
    buildChaosMap(w, startY, playableH) {
        const spinnerLength = Math.max(40, Math.floor(w * 0.13));
        const pegR = this.getDynamicPegRadius();

        const spinnerPositions = [
            { x: w * 0.5, y: startY + playableH * 0.2, len: spinnerLength * 1.2, speed: 0.04 },
            { x: w * 0.25, y: startY + playableH * 0.5, len: spinnerLength, speed: -0.05 },
            { x: w * 0.75, y: startY + playableH * 0.5, len: spinnerLength, speed: 0.05 },
            { x: w * 0.5, y: startY + playableH * 0.75, len: spinnerLength * 1.3, speed: -0.03 }
        ];

        spinnerPositions.forEach(p => this.createSpinner(p.x, p.y, p.len, p.speed));

        // Randomly scattered pegs & bouncers
        for (let i = 0; i < 25; i++) {
            const rx = Math.random() * (w - 100) + 50;
            const ry = startY + Math.random() * (playableH - 40);

            if (i % 6 === 0) {
                // Spring bouncer pad
                const bouncer = Matter.Bodies.circle(rx, ry, Math.max(10, Math.floor(16 * (w / 800))), {
                    isStatic: true,
                    label: 'bouncer',
                    restitution: 1.5
                });
                this.addObstacle(bouncer);
            } else {
                const peg = Matter.Bodies.circle(rx, ry, pegR, {
                    isStatic: true,
                    label: 'peg',
                    restitution: 0.9
                });
                this.addObstacle(peg);
            }
        }

        this.createWallBouncers(w, startY, playableH);
    }

    // 3. Funnel Drop Map Layout
    buildFunnelMap(w, startY, playableH) {
        const pegR = this.getDynamicPegRadius();

        // Top Funnel Ramps with generous center gap
        const rampLeft1 = Matter.Bodies.rectangle(w * 0.2, startY + 60, w * 0.4, 14, {
            isStatic: true, angle: 0.38, label: 'wall', friction: 0.05, restitution: 0.5
        });
        const rampRight1 = Matter.Bodies.rectangle(w * 0.8, startY + 60, w * 0.4, 14, {
            isStatic: true, angle: -0.38, label: 'wall', friction: 0.05, restitution: 0.5
        });

        // Middle Funnel Ramps
        const rampLeft2 = Matter.Bodies.rectangle(w * 0.23, startY + playableH * 0.5, w * 0.36, 14, {
            isStatic: true, angle: -0.33, label: 'wall', friction: 0.05, restitution: 0.5
        });
        const rampRight2 = Matter.Bodies.rectangle(w * 0.77, startY + playableH * 0.5, w * 0.36, 14, {
            isStatic: true, angle: 0.33, label: 'wall', friction: 0.05, restitution: 0.5
        });

        // Bottom Funnel Ramps
        const rampLeft3 = Matter.Bodies.rectangle(w * 0.28, startY + playableH * 0.85, w * 0.42, 14, {
            isStatic: true, angle: 0.28, label: 'wall', friction: 0.05, restitution: 0.5
        });
        const rampRight3 = Matter.Bodies.rectangle(w * 0.72, startY + playableH * 0.85, w * 0.42, 14, {
            isStatic: true, angle: -0.28, label: 'wall', friction: 0.05, restitution: 0.5
        });

        [rampLeft1, rampRight1, rampLeft2, rampRight2, rampLeft3, rampRight3].forEach(r => this.addObstacle(r));

        // Spinners in choke points
        const spinnerLength = Math.max(35, Math.floor(w * 0.11));
        this.createSpinner(w * 0.5, startY + playableH * 0.28, spinnerLength, 0.04);
        this.createSpinner(w * 0.5, startY + playableH * 0.65, spinnerLength, -0.04);

        // Scattered Pegs inside funnels
        for (let i = 0; i < 18; i++) {
            const peg = Matter.Bodies.circle(
                w * 0.2 + Math.random() * (w * 0.6),
                startY + Math.random() * playableH,
                pegR,
                { isStatic: true, label: 'peg', restitution: 0.85 }
            );
            this.addObstacle(peg);
        }
    }

    // 4. Giant Tower Map Layout
    buildTowerMap(w, startY, playableH) {
        const levels = 5;
        const hStep = playableH / levels;
        const pegR = this.getDynamicPegRadius();

        for (let i = 0; i < levels; i++) {
            const y = startY + (i + 0.8) * hStep;
            const isEven = i % 2 === 0;

            const rampWidth = w * 0.6;
            const rampX = isEven ? rampWidth / 2 + 15 : w - (rampWidth / 2 + 15);
            const rampAngle = isEven ? 0.2 : -0.2;

            const ramp = Matter.Bodies.rectangle(rampX, y, rampWidth, 14, {
                isStatic: true,
                angle: rampAngle,
                label: 'wall',
                friction: 0.02,
                restitution: 0.6
            });
            this.addObstacle(ramp);

            // Bouncer pad on end of ramp
            const bouncerX = isEven ? rampX + rampWidth / 2 - 20 : rampX - rampWidth / 2 + 20;
            const bouncer = Matter.Bodies.circle(bouncerX, y - 25, Math.max(10, Math.floor(14 * (w / 800))), {
                isStatic: true,
                label: 'bouncer',
                restitution: 1.4
            });
            this.addObstacle(bouncer);

            // Pegs above ramps
            for (let p = 0; p < 3; p++) {
                const px = rampX - rampWidth / 3 + p * (rampWidth / 3);
                const peg = Matter.Bodies.circle(px, y - 50, pegR, {
                    isStatic: true, label: 'peg', restitution: 0.8
                });
                this.addObstacle(peg);
            }
        }
    }

    // Create Rotating Pinwheel
    createSpinner(x, y, length, angularVel) {
        const spinner = Matter.Bodies.rectangle(x, y, length, 12, {
            isStatic: true,
            label: 'peg',
            restitution: 0.8,
            friction: 0.1
        });
        spinner.customAngularVel = angularVel;
        this.addObstacle(spinner);
        this.rotators.push(spinner);
    }

    // Create Side Wall Bounce Pads
    createWallBouncers(w, startY, playableH) {
        const bouncerSize = Math.max(18, Math.floor(30 * (w / 800)));
        const leftBouncer = Matter.Bodies.polygon(20, startY + playableH * 0.35, 3, bouncerSize, {
            isStatic: true, angle: Math.PI / 6, label: 'bouncer', restitution: 1.4
        });
        const rightBouncer = Matter.Bodies.polygon(w - 20, startY + playableH * 0.35, 3, bouncerSize, {
            isStatic: true, angle: -Math.PI / 6, label: 'bouncer', restitution: 1.4
        });
        const leftBouncer2 = Matter.Bodies.polygon(20, startY + playableH * 0.7, 3, bouncerSize, {
            isStatic: true, angle: Math.PI / 6, label: 'bouncer', restitution: 1.4
        });
        const rightBouncer2 = Matter.Bodies.polygon(w - 20, startY + playableH * 0.7, 3, bouncerSize, {
            isStatic: true, angle: -Math.PI / 6, label: 'bouncer', restitution: 1.4
        });

        [leftBouncer, rightBouncer, leftBouncer2, rightBouncer2].forEach(b => this.addObstacle(b));
    }

    // Launch Cannon Marble
    fireMarble(personData, cannonAngle, customSpeed = null, customOffset = 0) {
        const muzzleDist = 55;
        const perpX = Math.cos(cannonAngle) * customOffset;
        const perpY = -Math.sin(cannonAngle) * customOffset;

        const muzzleX = this.width / 2 + Math.sin(cannonAngle) * muzzleDist + perpX;
        const muzzleY = 60 + Math.cos(cannonAngle) * muzzleDist + perpY;

        const speed = customSpeed || (12 + Math.random() * 3);
        const vx = Math.sin(cannonAngle) * speed + (Math.random() - 0.5) * 1.5;
        const vy = Math.cos(cannonAngle) * speed + (Math.random() - 0.5) * 1.5;

        // DYNAMIC MARBLE RADIUS: Guarantees marble is always significantly smaller than gap between pegs
        const marbleRadius = this.getDynamicMarbleRadius();

        const body = Matter.Bodies.circle(muzzleX, muzzleY, marbleRadius, {
            restitution: 0.9, // Higher bouncy to prevent sticking
            friction: 0.002,
            frictionAir: 0.001,
            density: 0.0015,
            label: 'marble'
        });

        Matter.Body.setVelocity(body, { x: vx, y: vy });

        const customData = {
            id: personData.id,
            name: personData.name,
            color: personData.color,
            radius: marbleRadius,
            body: body,
            trail: [],
            hasFallen: false,
            stuckFrames: 0
        };

        body.customData = customData;
        this.marbles.push(customData);
        Matter.World.add(this.world, body);

        return customData;
    }

    // Remove Marble when fallen
    removeMarble(body) {
        Matter.World.remove(this.world, body);
        this.marbles = this.marbles.filter(m => m.body !== body);
    }

    // Clear world obstacles & marbles
    clearWorld() {
        this.marbles.forEach(m => Matter.World.remove(this.world, m.body));
        this.marbles = [];

        this.obstacles.forEach(o => Matter.World.remove(this.world, o));
        this.obstacles = [];
        this.rotators = [];
    }

    // Physics Engine Step Update
    step(delta = 16.666) {
        // Step Matter Engine
        Matter.Engine.update(this.engine, delta);

        // Update Rotator Obstacles
        this.rotators.forEach(rotator => {
            Matter.Body.setAngle(rotator, rotator.angle + rotator.customAngularVel);
        });

        // Anti-Stuck Check & Motion Trails
        const h = this.height;
        this.marbles.forEach(m => {
            const body = m.body;
            const pos = body.position;
            const speed = Math.hypot(body.velocity.x, body.velocity.y);

            // Anti-jam: if marble is trapped resting on a peg above finish line, give a micro nudge pop
            if (speed < 0.3 && pos.y < h - 70) {
                m.stuckFrames = (m.stuckFrames || 0) + 1;
                if (m.stuckFrames > 25) { // Stuck for > 0.4s
                    Matter.Body.applyForce(body, pos, {
                        x: (Math.random() - 0.5) * 0.004,
                        y: -0.002 // Micro pop upwards/sideways off peg
                    });
                }
            } else {
                m.stuckFrames = 0;
            }

            m.trail.push({ x: pos.x, y: pos.y });
            if (m.trail.length > 8) {
                m.trail.shift();
            }
        });
    }
}
