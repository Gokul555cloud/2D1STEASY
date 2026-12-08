const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const ui = {
    level: document.getElementById("level"),
    score: document.getElementById("score"),
    timer: document.getElementById("timer"),
    captured: document.getElementById("captured"),
    total: document.getElementById("total"),
    pressureBar: document.getElementById("pressureBar"),
    tensionBar: document.getElementById("tensionBar"),
    focusBar: document.getElementById("focusBar"),
    pressureText: document.getElementById("pressureText"),
    tensionText: document.getElementById("tensionText"),
    focusText: document.getElementById("focusText"),
    message: document.getElementById("message")
};

const levels = [
    { name: "Beginner Workshop", targets: 3, time: 120, difficulty: 1 },
    { name: "Resonance Room", targets: 4, time: 110, difficulty: 1.3 },
    { name: "Pressure Chamber", targets: 5, time: 105, difficulty: 1.6 },
    { name: "Master Acoustic Lab", targets: 6, time: 100, difficulty: 2 }
];

const game = {
    running: false,
    level: 0,
    score: 0,
    timer: 120,
    pressure: 0,
    tension: 0,
    focus: 0,
    captured: 0,
    selected: -1,
    machines: [],
    lastTime: 0,
    elapsed: 0,
    status: "ready"
};

const player = {
    x: 70,
    y: 390,
    width: 27,
    height: 36,
    speed: 210,
    color: "#ffd166"
};

const keys = {};

const obstacles = [
    { x: 0, y: 0, w: 900, h: 18 },
    { x: 0, y: 482, w: 900, h: 18 },
    { x: 0, y: 0, w: 18, h: 500 },
    { x: 882, y: 0, w: 18, h: 500 },
    { x: 180, y: 105, w: 540, h: 65 },
    { x: 180, y: 280, w: 540, h: 65 }
];

function createLevel() {
    const config = levels[game.level];

    game.timer = config.time;
    game.pressure = 0;
    game.tension = 0;
    game.focus = 0;
    game.captured = 0;
    game.selected = -1;
    game.elapsed = 0;

    player.x = 70;
    player.y = 390;

    game.machines = [];

    const positions = [
        [125, 210],
        [345, 210],
        [565, 210],
        [785, 210],
        [125, 405],
        [785, 405]
    ];

    for (let i = 0; i < config.targets; i++) {
        game.machines.push({
            x: positions[i][0],
            y: positions[i][1],
            radius: 27,
            targetFocus: 35 + Math.floor(Math.random() * 4) * 10,
            focus: 0,
            captured: false,
            active: false,
            bladeAngle: 0,
            color: "#d99b51"
        });
    }

    ui.level.textContent = game.level + 1;
    ui.total.textContent = config.targets;

    updateHUD();
}

function startGame() {
    game.level = 0;
    game.score = 0;
    game.status = "playing";
    game.running = true;

    createLevel();

    ui.message.style.display = "none";
    game.lastTime = performance.now();

    requestAnimationFrame(gameLoop);
}

function restartGame() {
    startGame();
}

function collision(a, b) {
    return (
        a.x < b.x + b.w &&
        a.x + a.width > b.x &&
        a.y < b.y + b.h &&
        a.y + a.height > b.y
    );
}

function canMove(x, y) {
    const next = {
        x,
        y,
        width: player.width,
        height: player.height
    };

    return !obstacles.some(o => collision(next, o));
}

function updatePlayer(dt) {
    let dx = 0;
    let dy = 0;

    if (keys.ArrowUp || keys.w) dy -= 1;
    if (keys.ArrowDown || keys.s) dy += 1;
    if (keys.ArrowLeft || keys.a) dx -= 1;
    if (keys.ArrowRight || keys.d) dx += 1;

    const length = Math.hypot(dx, dy);

    if (length > 0) {
        dx /= length;
        dy /= length;
    }

    const nextX = player.x + dx * player.speed * dt;
    const nextY = player.y + dy * player.speed * dt;

    if (canMove(nextX, player.y)) {
        player.x = nextX;
    }

    if (canMove(player.x, nextY)) {
        player.y = nextY;
    }
}

function nearestMachine() {
    let index = -1;
    let shortest = Infinity;

    game.machines.forEach((m, i) => {
        if (m.captured) return;

        const distance = Math.hypot(
            player.x + player.width / 2 - m.x,
            player.y + player.height / 2 - m.y
        );

        if (distance < shortest) {
            shortest = distance;
            index = i;
        }
    });

    return shortest <= 85 ? index : -1;
}

function interact() {
    if (!game.running) return;

    const index = nearestMachine();

    if (index === -1) {
        showMessage("Move closer to an aperture machine!");
        return;
    }

    if (game.selected === index) {
        game.selected = -1;
        game.focus = 0;
        game.tension = Math.max(0, game.tension - 5);
        game.machines[index].active = false;
    } else {
        game.machines.forEach(m => m.active = false);

        game.selected = index;
        game.machines[index].active = true;
        game.focus = game.machines[index].focus;
    }
}

function adjustShutter() {
    if (!game.running || game.selected === -1) return;

    const machine = game.machines[game.selected];

    if (machine.captured) return;

    machine.focus = Math.min(100, machine.focus + 10);
    machine.bladeAngle += 30;

    game.focus = machine.focus;

    game.pressure += 4 * levels[game.level].difficulty;
    game.tension += 5 * levels[game.level].difficulty;

    if (game.pressure >= 100) {
        game.pressure = 100;
        endGame(false, "Critical pressure redline reached!");
        return;
    }

    if (game.tension >= 100) {
        game.tension = 100;
        endGame(false, "String tension became too high!");
        return;
    }

    updateHUD();
}

function captureSilhouette() {
    if (!game.running || game.selected === -1) return;

    const machine = game.machines[game.selected];

    if (machine.captured) return;

    const difference = Math.abs(
        machine.focus - machine.targetFocus
    );

    if (difference <= 5) {
        machine.captured = true;
        machine.active = false;

        game.captured++;
        game.score += 100 + game.level * 50;

        game.pressure = Math.max(0, game.pressure - 12);
        game.tension = Math.max(0, game.tension - 15);

        game.selected = -1;
        game.focus = 0;

        if (game.captured >= levels[game.level].targets) {
            completeLevel();
        }

    } else {
        game.pressure += 8;
        game.tension += 10;

        showMessage(
            "Unclear silhouette! Adjust the focus and try again."
        );

        if (game.pressure >= 100) {
            endGame(false, "Critical pressure redline reached!");
        } else if (game.tension >= 100) {
            endGame(false, "String tension became too high!");
        }
    }

    updateHUD();
}

function completeLevel() {
    game.running = false;
    game.status = "levelComplete";

    if (game.level < 3) {
        game.level++;

        ui.message.innerHTML = `
            <h2>LEVEL COMPLETE!</h2>
            <p>Excellent work! All silhouettes captured.</p>
            <p>Score: ${game.score}</p>
            <button id="nextBtn">NEXT LEVEL</button>
        `;

        ui.message.style.display = "flex";

        document.getElementById("nextBtn").onclick = () => {
            createLevel();
            game.running = true;
            game.status = "playing";
            ui.message.style.display = "none";
            game.lastTime = performance.now();
            requestAnimationFrame(gameLoop);
        };

    } else {
        endGame(true, "You mastered all four acoustic workshops!");
    }
}

function endGame(won, message) {
    game.running = false;
    game.status = won ? "won" : "lost";

    ui.message.innerHTML = `
        <h2>${won ? "🏆 GAME COMPLETED!" : "GAME OVER"}</h2>
        <p>${message}</p>
        <p>Final Score: ${game.score}</p>
        <button id="againBtn">PLAY AGAIN</button>
    `;

    ui.message.style.display = "flex";

    document.getElementById("againBtn").onclick = restartGame;
}

function showMessage(message) {
    const old = document.getElementById("notice");

    if (old) old.remove();

    const notice = document.createElement("div");
    notice.id = "notice";
    notice.textContent = message;

    notice.style.cssText = `
        position:absolute;
        top:10px;
        left:50%;
        transform:translateX(-50%);
        background:#202b39;
        color:white;
        padding:10px 15px;
        border-radius:8px;
        z-index:5;
        max-width:90%;
        font-size:13px;
    `;

    document.querySelector(".canvas-wrapper").appendChild(notice);

    setTimeout(() => notice.remove(), 1600);
}

function updateHUD() {
    ui.level.textContent = game.level + 1;
    ui.score.textContent = game.score;
    ui.timer.textContent = Math.max(0, Math.ceil(game.timer));
    ui.captured.textContent = game.captured;

    ui.pressureBar.style.width = game.pressure + "%";
    ui.tensionBar.style.width = game.tension + "%";
    ui.focusBar.style.width = game.focus + "%";

    ui.pressureText.textContent = Math.round(game.pressure) + "%";
    ui.tensionText.textContent = Math.round(game.tension) + "%";
    ui.focusText.textContent = Math.round(game.focus) + "%";

    ui.pressureBar.style.background =
        game.pressure >= 75 ? "#ff4040" : "#35d399";
}

function updateGame(dt) {
    updatePlayer(dt);

    game.elapsed += dt;
    game.timer -= dt;

    game.tension = Math.max(0, game.tension - 2 * dt);
    game.pressure = Math.max(0, game.pressure - 1.5 * dt);

    if (game.timer <= 0) {
        game.timer = 0;
        endGame(false, "The workshop light faded before completion!");
    }

    updateHUD();
}

// DRAW WORKSHOP

function drawBackground() {
    ctx.fillStyle = "#263746";
    ctx.fillRect(0, 0, 900, 500);

    ctx.fillStyle = "#34495b";
    ctx.fillRect(18, 18, 864, 464);

    // Workshop floor
    ctx.strokeStyle = "#42586b";
    ctx.lineWidth = 1;

    for (let x = 30; x < 900; x += 45) {
        ctx.beginPath();
        ctx.moveTo(x, 18);
        ctx.lineTo(x, 482);
        ctx.stroke();
    }

    // Ceiling lights
    for (let x of [180, 450, 720]) {
        ctx.fillStyle = "#ffdf9c";
        ctx.fillRect(x - 30, 30, 60, 5);

        ctx.fillStyle = "rgba(255, 207, 120, 0.07)";
        ctx.beginPath();
        ctx.moveTo(x - 90, 35);
        ctx.lineTo(x + 90, 35);
        ctx.lineTo(x + 145, 270);
        ctx.lineTo(x - 145, 270);
        ctx.fill();
    }

    // Workbench obstacles
    ctx.fillStyle = "#704b32";

    obstacles.slice(4).forEach(o => {
        ctx.fillRect(o.x, o.y, o.w, o.h);

        ctx.fillStyle = "#bd8651";
        ctx.fillRect(o.x, o.y, o.w, 8);

        ctx.fillStyle = "#704b32";
    });

    // Background machine labels
    ctx.fillStyle = "#f2c47d";
    ctx.font = "13px Arial";
    ctx.fillText("ACOUSTIC WORKSHOP", 350, 65);
}

function drawMachine(machine, index) {
    ctx.save();

    // Machine base
    ctx.fillStyle = machine.captured ? "#24785d" : "#9b673b";
    ctx.fillRect(machine.x - 35, machine.y - 30, 70, 60);

    ctx.fillStyle = "#d8a66a";
    ctx.fillRect(machine.x - 29, machine.y - 24, 58, 48);

    // Aperture rings
    ctx.strokeStyle = machine.captured ? "#55e6ad" : "#4b3429";
    ctx.lineWidth = 5;

    ctx.beginPath();
    ctx.arc(machine.x, machine.y, 21, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "#202b39";
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.arc(machine.x, machine.y, 14, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating shutter blades
    ctx.translate(machine.x, machine.y);
    ctx.rotate(machine.bladeAngle * Math.PI / 180);

    ctx.fillStyle = "#202b39";

    for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -18);
        ctx.lineTo(9, -11);
        ctx.closePath();
        ctx.fill();
    }

    ctx.restore();

    // Machine status
    ctx.fillStyle = "white";
    ctx.font = "12px Arial";
    ctx.textAlign = "center";

    let status = machine.captured
        ? "CAPTURED"
        : machine.active
            ? "ACTIVE"
            : "RIG " + (index + 1);

    ctx.fillText(status, machine.x, machine.y + 48);

    // Selection indicator
    if (machine.active) {
        ctx.strokeStyle = "#ffe36e";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(machine.x, machine.y, 39, 0, Math.PI * 2);
        ctx.stroke();
    }

    ctx.textAlign = "left";
}

function drawPlayer() {
    // Player shadow
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(player.x + 3, player.y + 31, 25, 6);

    // Body
    ctx.fillStyle = player.color;
    ctx.fillRect(player.x, player.y + 10, player.width, 25);

    // Head
    ctx.fillStyle = "#f4c7a1";
    ctx.beginPath();
    ctx.arc(player.x + 13, player.y + 7, 9, 0, Math.PI * 2);
    ctx.fill();

    // Hair
    ctx.fillStyle = "#44302a";
    ctx.fillRect(player.x + 5, player.y - 1, 17, 5);

    // Legs
    ctx.fillStyle = "#34495e";
    ctx.fillRect(player.x + 3, player.y + 32, 8, 5);
    ctx.fillRect(player.x + 17, player.y + 32, 8, 5);
}

function drawInteraction() {
    const index = nearestMachine();

    if (index !== -1 && game.running) {
        const machine = game.machines[index];

        ctx.fillStyle = "#fff0ad";
        ctx.font = "bold 14px Arial";
        ctx.textAlign = "center";
        ctx.fillText("PRESS E TO INTERACT", machine.x, machine.y - 48);
        ctx.textAlign = "left";
    }
}

function drawInstructions() {
    ctx.fillStyle = "rgba(8,15,25,0.8)";
    ctx.fillRect(25, 445, 850, 28);

    ctx.fillStyle = "#ffffff";
    ctx.font = "13px Arial";

    ctx.fillText(
        "E: Select Machine   |   SPACE: Adjust Shutter   |   F: Capture",
        40,
        464
    );
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawBackground();

    game.machines.forEach((machine, i) => {
        drawMachine(machine, i);
    });

    drawPlayer();
    drawInteraction();
    drawInstructions();
}

function gameLoop(timestamp) {
    if (!game.running) return;

    const dt = Math.min((timestamp - game.lastTime) / 1000, 0.05);
    game.lastTime = timestamp;

    updateGame(dt);
    draw();

    if (game.running) {
        requestAnimationFrame(gameLoop);
    }
}

// KEYBOARD CONTROLS

document.addEventListener("keydown", event => {
    const key = event.key.length === 1
        ? event.key.toLowerCase()
        : event.key;

    if ([
        "ArrowUp", "ArrowDown",
        "ArrowLeft", "ArrowRight", " "
    ].includes(event.key)) {
        event.preventDefault();
    }

    if (keys[key]) return;

    keys[key] = true;

    if (key === "e") interact();
    if (key === " ") adjustShutter();
    if (key === "f") captureSilhouette();
});

document.addEventListener("keyup", event => {
    const key = event.key.length === 1
        ? event.key.toLowerCase()
        : event.key;

    keys[key] = false;
});

// MOBILE BUTTON CONTROLS

document.querySelectorAll(".mobile-controls button").forEach(button => {
    const key = button.dataset.key;

    button.addEventListener("pointerdown", event => {
        event.preventDefault();

        if (key === "e") interact();
        else if (key === " ") adjustShutter();
        else if (key === "f") captureSilhouette();
        else keys[key] = true;
    });

    const release = () => {
        keys[key] = false;
    };

    button.addEventListener("pointerup", release);
    button.addEventListener("pointerleave", release);
    button.addEventListener("pointercancel", release);
});

// BUTTONS

document.getElementById("startBtn").addEventListener(
    "click",
    startGame
);

document.getElementById("restartBtn").addEventListener(
    "click",
    restartGame
);

// INITIAL SCREEN

drawBackground();
createLevel();
draw();