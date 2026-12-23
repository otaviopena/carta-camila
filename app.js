// 25/12/2026 00:00 no Panamá (UTC-5, sem horário de verão) = 05:00 UTC
const ABERTURA = Date.UTC(2026, 11, 25, 5, 0, 0);
const CHAVE_LOCAL = "carta.resposta";

// Pré-visualização só funciona rodando localmente: ?agora=1 ignora a data
const LOCAL = ["localhost", "127.0.0.1", ""].includes(location.hostname);
const PREVIA = LOCAL && new URLSearchParams(location.search).has("agora");

const $ = (id) => document.getElementById(id);

function normalizar(txt) {
  return txt.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/\s+/g, " ");
}

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function derivar(resposta) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(normalizar(resposta)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: b64(CONFIG.sal), iterations: CONFIG.iteracoes },
    base, 512);
  return { verificador: hex(bits.slice(0, 32)), chave: bits.slice(32) };
}

function mostrar(id) {
  document.querySelectorAll(".tela").forEach((t) => (t.hidden = t.id !== id));
  if (id === "tela-abertura") datilografar();
  if (id === "tela-pergunta") setTimeout(() => $("resposta").focus(), 300);
  if (id === "tela-contagem") iniciarContagem();
}

function datilografar() {
  const el = document.querySelector("#tela-abertura .datilografado");
  const texto = el.dataset.texto;
  el.textContent = "";
  let i = 0;
  (function proximo() {
    if (i < texto.length) {
      el.textContent += texto[i++];
      setTimeout(proximo, 55 + Math.random() * 90);
    } else {
      el.classList.add("pronto");
      document.querySelector("#tela-abertura .aparece").classList.add("visivel");
    }
  })();
}

// --- pergunta ---
$("pergunta-texto").textContent = CONFIG.pergunta;

$("form-pergunta").addEventListener("submit", async (e) => {
  e.preventDefault();
  const campo = $("resposta");
  const { verificador } = await derivar(campo.value);
  if (verificador === CONFIG.verificador) {
    try { localStorage.setItem(CHAVE_LOCAL, campo.value); } catch {}
    mostrar(agora() >= ABERTURA ? "tela-carta" : "tela-contagem");
    if (agora() >= ABERTURA) abrirCarta();
  } else {
    $("pergunta-erro").textContent = "Não é bem isso. Tente de novo.";
    const form = $("form-pergunta");
    form.classList.remove("tremer"); void form.offsetWidth; form.classList.add("tremer");
    campo.select();
  }
});

// --- contagem ---
const agora = () => (PREVIA ? ABERTURA : Date.now());
let timer;

function iniciarContagem() {
  $("hora-local").textContent = "No seu relógio: " + new Date(ABERTURA).toLocaleString("pt-BR", {
    day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit",
  }) + ".";
  const pad = (n) => String(n).padStart(2, "0");
  const tick = () => {
    const resto = ABERTURA - agora();
    if (resto <= 0) { clearInterval(timer); mostrar("tela-carta"); abrirCarta(); return; }
    const s = Math.floor(resto / 1000);
    $("c-dias").textContent = pad(Math.floor(s / 86400));
    $("c-horas").textContent = pad(Math.floor(s / 3600) % 24);
    $("c-min").textContent = pad(Math.floor(s / 60) % 60);
    $("c-seg").textContent = pad(s % 60);
  };
  clearInterval(timer);
  tick();
  timer = setInterval(tick, 1000);
}

// --- carta (cifrada com a resposta; só existe em carta.enc.json) ---
async function abrirCarta() {
  const el = $("carta");
  el.textContent = "abrindo…";
  try {
    const resp = await fetch("carta.enc.json", { cache: "no-store" });
    if (!resp.ok) throw new Error("ainda não selada");
    const { iv, dados } = await resp.json();
    const { chave } = await derivar(localStorage.getItem(CHAVE_LOCAL) || "");
    const k = await crypto.subtle.importKey("raw", chave, "AES-GCM", false, ["decrypt"]);
    const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(iv) }, k, b64(dados));
    el.textContent = new TextDecoder().decode(claro);
  } catch {
    el.textContent = "A carta está a caminho. Volte em alguns minutos.";
  }
}

// --- início ---
(async function () {
  let salva = null;
  try { salva = localStorage.getItem(CHAVE_LOCAL); } catch {}
  if (salva && (await derivar(salva)).verificador === CONFIG.verificador) {
    if (agora() >= ABERTURA) { mostrar("tela-carta"); abrirCarta(); }
    else mostrar("tela-contagem");
  } else {
    mostrar("tela-abertura");
  }
})();

document.querySelectorAll("[data-ir]").forEach((b) =>
  b.addEventListener("click", () => mostrar(b.dataset.ir)));
