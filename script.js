/**
 * Simulador de Dados D6 com bolinhas (pips) - Three.js
 * Inspirado em dice-simulator.com - apenas dados de 6 lados
 */

const DICE_SIZE = 0.6;
const PIP_COLOR = "#1a1a20";
const DICE_COLOR = "#e8e4dc";

// BoxGeometry: 0=+x, 1=-x, 2=+y, 3=-y, 4=+z, 5=-z
// Dado padrão (opostos somam 7): +x=2,-x=5 | +y=3,-y=4 | +z=1,-z=6
const FACE_VALUE_ORDER = [2, 5, 4, 3, 1, 6];

// Rotações para mostrar cada valor na face frontal (frente para câmera em +Z)
const FACE_ROTATIONS = {
	1: { x: 0, y: 0, z: 0 }, // +z já aponta para câmera
	2: { x: 0, y: -Math.PI / 2, z: 0 }, // +x → frente
	3: { x: -Math.PI / 2, y: 0, z: 0 }, // +y → frente
	4: { x: Math.PI / 2, y: 0, z: 0 }, // -y → frente
	5: { x: 0, y: Math.PI / 2, z: 0 }, // -x → frente
	6: { x: 0, y: Math.PI, z: 0 }, // -z → frente
};

// Coordenadas dos pips em grid 3x3 (0-2 para x e y)
const PIP_POSITIONS = {
	1: [[1, 1]],
	2: [
		[0, 0],
		[2, 2],
	],
	3: [
		[0, 0],
		[1, 1],
		[2, 2],
	],
	4: [
		[0, 0],
		[2, 0],
		[0, 2],
		[2, 2],
	],
	5: [
		[0, 0],
		[2, 0],
		[1, 1],
		[0, 2],
		[2, 2],
	],
	6: [
		[0, 0],
		[0, 1],
		[0, 2],
		[2, 0],
		[2, 1],
		[2, 2],
	],
};

const diceArea = document.getElementById("dice-area");
const diceCountEl = document.getElementById("dice-count");
const resultValue = document.getElementById("result-value");
const historyList = document.getElementById("history-list");

let diceCount = 1;
let lastDiceSum = null;
let history = [];

// Three.js
let scene, camera, renderer;
let diceMeshes = [];
let isRolling = false;
let animationId = null;

// Cria textura de canvas com pips para um valor (1-6)
function createPipTexture(value) {
	const size = 128;
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext("2d");

	ctx.fillStyle = DICE_COLOR;
	ctx.fillRect(0, 0, size, size);

	const pad = size * 0.15;
	const cellSize = (size - pad * 2) / 3;
	const pipRadius = cellSize * 0.36;

	ctx.fillStyle = PIP_COLOR;
	const positions = PIP_POSITIONS[value];
	for (const [gx, gy] of positions) {
		const cx = pad + (gx + 0.5) * cellSize;
		const cy = pad + (gy + 0.5) * cellSize;
		ctx.beginPath();
		ctx.arc(cx, cy, pipRadius, 0, Math.PI * 2);
		ctx.fill();
	}

	const texture = new THREE.CanvasTexture(canvas);
	texture.needsUpdate = true;
	return texture;
}

// Cria os 6 materiais para as faces do dado
function createDiceMaterials() {
	const materials = [];
	for (let i = 0; i < 6; i++) {
		const value = FACE_VALUE_ORDER[i];
		const texture = createPipTexture(value);
		materials.push(
			new THREE.MeshStandardMaterial({
				map: texture,
				color: 0xffffff,
				roughness: 0.4,
				metalness: 0.1,
			})
		);
	}
	return materials;
}

// Cria um mesh de dado
function createDiceMesh() {
	const geometry = new THREE.BoxGeometry(
		DICE_SIZE,
		DICE_SIZE,
		DICE_SIZE,
		1,
		1,
		1
	);
	const materials = createDiceMaterials();
	const mesh = new THREE.Mesh(geometry, materials);
	return mesh;
}

// Inicializa cena Three.js
function initThree() {
	const canvas = document.getElementById("dice-canvas");
	const rect = diceArea.getBoundingClientRect();
	const width = diceArea.clientWidth;
	const height = 220;

	scene = new THREE.Scene();
	scene.background = new THREE.Color(0x1a1a20);

	camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 100);
	camera.position.set(0, 0, 4);
	camera.lookAt(0, 0, 0);

	renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
	renderer.setSize(width, height);
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;

	const ambient = new THREE.AmbientLight(0xffffff, 0.6);
	scene.add(ambient);

	const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
	dirLight.position.set(3, 5, 4);
	dirLight.castShadow = true;
	scene.add(dirLight);

	const fillLight = new THREE.DirectionalLight(0xf5e6d3, 0.3);
	fillLight.position.set(-2, 1, -2);
	scene.add(fillLight);

	syncDiceMeshes();
	animate();
}

// Posiciona os dados na cena
function syncDiceMeshes() {
	const diff = diceCount - diceMeshes.length;

	if (diff > 0) {
		for (let i = 0; i < diff; i++) {
			const mesh = createDiceMesh();
			setDiceRotation(mesh, 1);
			scene.add(mesh);
			diceMeshes.push(mesh);
		}
	} else if (diff < 0) {
		for (let i = 0; i < -diff; i++) {
			const mesh = diceMeshes.pop();
			scene.remove(mesh);
			mesh.geometry.dispose();
			mesh.material.forEach((m) => m.dispose());
		}
	}

	layoutDice();
}

function layoutDice() {
	const spacing = DICE_SIZE * 1.4;
	const totalWidth = (diceMeshes.length - 1) * spacing;
	const startX = -totalWidth / 2;

	diceMeshes.forEach((mesh, i) => {
		mesh.position.x = startX + i * spacing;
		mesh.position.y = 0;
		mesh.position.z = 0;
	});
}

function setDiceRotation(mesh, value) {
	const r = FACE_ROTATIONS[value];
	mesh.rotation.set(r.x, r.y, r.z);
}

function rollSingleDice() {
	return Math.floor(Math.random() * 6) + 1;
}

// Anima e rola um dado - Euler com fix explícito no final
function animateAndRollDice(mesh) {
	return new Promise((resolve) => {
		const targetValue = rollSingleDice();
		const targetRot = FACE_ROTATIONS[targetValue];
		const duration = 1000 + Math.random() * 400;
		const startTime = performance.now();
		const spins = 4 + Math.floor(Math.random() * 3);
		const startX = mesh.rotation.x;
		const startY = mesh.rotation.y;
		const startZ = mesh.rotation.z;
		const endX = startX + spins * Math.PI * 2 + targetRot.x;
		const endY = startY + spins * Math.PI * 2 + targetRot.y;
		const endZ = startZ + spins * Math.PI * 2 + targetRot.z;

		function update(currentTime) {
			const elapsed = currentTime - startTime;
			const progress = Math.min(elapsed / duration, 1);

			if (progress >= 1) {
				setDiceRotation(mesh, targetValue);
				resolve(targetValue);
				return;
			}

			const eased = 1 - Math.pow(1 - progress, 3);
			// Nos últimos 8% fixa na rotação final para evitar artefato de Euler
			if (eased >= 0.92) {
				setDiceRotation(mesh, targetValue);
			} else {
				mesh.rotation.x = startX + (endX - startX) * eased;
				mesh.rotation.y = startY + (endY - startY) * eased;
				mesh.rotation.z = startZ + (endZ - startZ) * eased;
			}

			animationId = requestAnimationFrame(update);
		}

		requestAnimationFrame(update);
	});
}

async function rollDice() {
	if (isRolling || diceMeshes.length === 0) return;
	isRolling = true;

	const promises = diceMeshes.map((mesh) => animateAndRollDice(mesh));
	const values = await Promise.all(promises);
	lastDiceSum = values.reduce((a, b) => a + b, 0);
	const total = lastDiceSum;

	resultValue.textContent = total;

	const rollDesc = `${values.join(" + ")} = ${total}`;
	history.unshift(rollDesc);
	if (history.length > 10) history.pop();
	renderHistory();

	isRolling = false;
}

function renderHistory() {
	if (history.length === 0) {
		historyList.innerHTML =
			'<li class="history-empty">Nenhuma rolagem ainda</li>';
	} else {
		historyList.innerHTML = history.map((h) => `<li>${h}</li>`).join("");
	}
}

function reset() {
	diceMeshes.forEach((mesh) => setDiceRotation(mesh, 1));
	lastDiceSum = null;
	resultValue.textContent = "0";
	history = [];
	renderHistory();
}

function updateResultDisplay() {
	if (lastDiceSum !== null) {
		resultValue.textContent = lastDiceSum;
	} else {
		resultValue.textContent = "0";
	}
}

function animate() {
	requestAnimationFrame(animate);
	renderer.render(scene, camera);
}

function handleResize() {
	const width = diceArea.clientWidth;
	const height = 220;
	camera.aspect = width / height;
	camera.updateProjectionMatrix();
	renderer.setSize(width, height);
}

// Event listeners
document.getElementById("btn-less").addEventListener("click", () => {
	if (diceCount > 1) {
		diceCount--;
		diceCountEl.textContent = diceCount;
		syncDiceMeshes();
		lastDiceSum = null;
		updateResultDisplay();
	}
});

document.getElementById("btn-more").addEventListener("click", () => {
	if (diceCount < 9) {
		diceCount++;
		diceCountEl.textContent = diceCount;
		syncDiceMeshes();
		lastDiceSum = null;
		updateResultDisplay();
	}
});

document.getElementById("btn-roll").addEventListener("click", rollDice);
document.getElementById("btn-reset").addEventListener("click", reset);

window.addEventListener("resize", handleResize);

// Inicialização
initThree();
renderHistory();
resultValue.textContent = "0";
