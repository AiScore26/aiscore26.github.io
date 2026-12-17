/* =========================================================
   AI Score : site public
   Ce fichier ne contient AUCUN contenu payant ni aucune règle de calcul.
   Le score, l’aperçu, le rapport et le guide viennent du serveur (Supabase),
   qui vérifie le paiement Squidlane avant de délivrer quoi que ce soit.
   ========================================================= */

/* ---------- 1. RÉGLAGES ---------- */
const CONFIG = {
  brand: "AI Score",
  // Adresse des fonctions Supabase, ex. "https://abcdefgh.supabase.co/functions/v1"
  apiBase: "https://azlvkzgkmlvdbwnxtaxx.supabase.co/functions/v1",
  // Adresse publique du site (sert aux partages), ex. "https://aiscore.fr/"
  siteUrl: "",
  cgvUrl: "conditions-generales/",
  privacyUrl: "confidentialite/",
  refundUrl: "remboursement/",
};
const QUIZ = window.AIS_QUIZ;
const PRICE = QUIZ.prices;

/* ---------- 2. OUTILS ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const easeOut = (k) => 1 - Math.pow(1 - k, 2.2);
const colorFor = (v) => (v >= 70 ? "#ff4d4f" : v >= 50 ? "#ff8a3d" : v >= 30 ? "#ffc23d" : "#2fd27c");
const siteBase = () => CONFIG.siteUrl || location.origin + location.pathname;

function show(id) {
  $$(".screen").forEach((s) => s.classList.toggle("is-active", s.id === id));
  window.scrollTo({ top: 0, behavior: "instant" });
}

async function api(path, { method = "GET", body } = {}) {
  if (!CONFIG.apiBase) throw new Error("CONFIG.apiBase n’est pas renseigné");
  const res = await fetch(CONFIG.apiBase.replace(/\/$/, "") + path, {
    method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined,
  });
  let data = {}; try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

/* ---------- 3. ÉTAT (conservé le temps du paiement) ---------- */
const STORE = "ais_v1";
let ans = {}, pos = 0, session = null, teaser = null, meta = null, token = null;
let lead = { prenom: "", email: "", tel: "", news: false };
function save() { try { localStorage.setItem(STORE, JSON.stringify({ ans, session, lead })); } catch {} }
function load() { try { const s = JSON.parse(localStorage.getItem(STORE) || "null"); if (s) { ans = s.ans || {}; session = s.session || null; lead = { ...lead, ...(s.lead || {}) }; } } catch {} }

/* ---------- 4. QUIZ ---------- */
const QS = QUIZ.questions;
function view(q) {
  if (q.id === "role") return { ...q, opts: q.byFam[ans.fam] || [], insight: q.insightByFam[ans.fam] };
  if (q.variants) {
    const key = q.id === "aiorg" ? (ans.struct === "indep" ? "indep" : "default") : (["sometimes", "daily"].includes(ans.aiuse) ? "user" : "default");
    return { ...q, ...q.variants[key] };
  }
  return q;
}
const srcLink = (src) => (src ? `<a class="src" href="${esc(src.u)}" target="_blank" rel="noopener">Source : ${src.n}</a>` : "");

function startQuiz() { ans = {}; pos = 0; session = null; teaser = null; show("quiz"); renderQ(); }

function renderQ() {
  const q = view(QS[pos]);
  $("#q-bar").style.width = Math.round((pos / QS.length) * 100) + "%";
  $("#q-count").textContent = `Question ${pos + 1} sur ${QS.length}`;
  const ins = q.insight;
  $("#q-body").innerHTML = `
    <p class="q-kicker">${q.kicker}</p>
    <h2 class="q-title">${q.title}</h2>
    ${q.help ? `<p class="q-help">${q.help}</p>` : `<div style="height:14px"></div>`}
    <div class="opts ${q.grid2 ? "grid2" : ""}">
      ${q.opts.map((o) => `
        <button class="opt ${ans[q.id] === o.v ? "is-picked" : ""}" data-v="${esc(o.v)}" type="button">
          ${o.ico ? `<span class="opt-ico" aria-hidden="true">${o.ico}</span>` : ""}
          <span>${o.label}${o.sub ? `<small>${o.sub}</small>` : ""}</span>
        </button>`).join("")}
    </div>
    ${ins ? `<div class="insight"><b>Le saviez-vous ? ${ins.num}.</b> ${ins.text}<br>${srcLink(ins.src)}</div>` : ""}`;
  $$(".opt", $("#q-body")).forEach((b) => b.addEventListener("click", () => pick(q.id, b)));
  const first = $(".opt", $("#q-body")); if (first) first.focus({ preventScroll: true });
}

let picking = false;
function pick(id, btn) {
  if (picking) return;
  picking = true;
  const prev = ans[id];
  ans[id] = btn.dataset.v;
  if (id === "fam" && prev !== ans.fam) delete ans.role;
  if (id === "struct" && (prev === "indep") !== (ans.struct === "indep")) delete ans.aiorg;
  if (id === "aiuse") delete ans.aidetail;
  $$(".opt", $("#q-body")).forEach((b) => b.classList.toggle("is-picked", b === btn));
  setTimeout(() => {
    picking = false;
    if (pos < QS.length - 1) { pos++; renderQ(); window.scrollTo({ top: 0, behavior: "smooth" }); }
    else { $("#q-bar").style.width = "100%"; runAnalysis(); }
  }, 260);
}
$("#q-back").addEventListener("click", () => { if (pos === 0) return show("home"); pos--; renderQ(); });

/* ---------- 5. ANALYSE : animation + calcul serveur en parallèle ---------- */
async function runAnalysis() {
  show("analyse");
  const steps = [
    "Identification de votre métier",
    "Comparaison avec les 923 métiers analysés par Coface et l’OEM",
    "Croisement avec 142 393 suppressions de postes liées à l’IA en 2026",
    "Calcul de la part automatisable de vos tâches",
    "Évaluation de votre capacité d’adaptation",
    "Détermination de votre groupe de profil",
    "Rédaction de votre rapport personnalisé",
  ];
  const ul = $("#a-steps");
  ul.innerHTML = steps.map((s) => `<li><span class="step-ico"></span><span>${s}</span></li>`).join("");
  const lis = $$("li", ul);
  const per = matchMedia("(prefers-reduced-motion: reduce)").matches ? 250 : 950;
  const total = per * steps.length;
  const pct = $("#a-pct");
  const t0 = performance.now();
  (function tick(now) { const k = Math.min(1, (now - t0) / total); pct.textContent = Math.round(100 * k) + "%"; if (k < 1) requestAnimationFrame(tick); })(t0);
  lis.forEach((li, i) => {
    setTimeout(() => li.classList.add("is-run"), i * per);
    setTimeout(() => { li.classList.remove("is-run"); li.classList.add("is-done"); }, i * per + per * 0.85);
  });
  const call = api("/score", { method: "POST", body: { answers: ans } }).catch((e) => ({ status: 0, data: { error: e.message } }));
  const [res] = await Promise.all([call, sleep(total + 400)]);
  if (res.status !== 200) return showError("Votre analyse n’a pas pu être calculée", "Vérifiez votre connexion puis réessayez. Vos réponses sont conservées.", () => runAnalysis());
  session = res.data.session; teaser = res.data.teaser; save();
  renderPurchase();
}

function showError(title, text, retry) {
  $("#rep-body").innerHTML = `<div class="block state-box"><h1>${title}</h1><p class="muted">${text}</p>${retry ? `<button class="btn btn-cta" type="button" id="err-retry">Réessayer</button>` : ""}</div>`;
  show("report");
  if (retry) $("#err-retry").addEventListener("click", retry);
}

/* ---------- 6. PAGE D’ACHAT (aperçu sans pourcentage) ---------- */
function legalLinks() {
  return `<footer class="legal-links">
    <a href="${CONFIG.cgvUrl}" target="_blank" rel="noopener">Conditions générales de vente</a>
    <a href="${CONFIG.privacyUrl}" target="_blank" rel="noopener">Confidentialité</a>
    <a href="${CONFIG.refundUrl}" target="_blank" rel="noopener">Politique de remboursement</a>
  </footer>`;
}

function renderPurchase() {
  const t = teaser;
  const blurLines = (n) => Array.from({ length: n }, (_, i) => `<span class="bl" style="width:${92 - ((i * 17) % 35)}%"></span>`).join("");
  const hidden = (label, n, cls) => Array.from({ length: n }, () => `<li class="is-blur"><span class="tl-tag ${cls}">${label}</span> <span class="blur-word">██████ ████████ ██████</span></li>`).join("");
  $("#buy-body").innerHTML = `
    <div class="buy-head">
      <span class="rep-badge">✓ Analyse terminée · 15 réponses analysées</span>
      <h1>Votre rapport est prêt.</h1>
      <p class="r-sub">Métier analysé : <strong>${esc(t.roleLabel)}</strong></p>
    </div>
    <div class="buy-grid">
      <div class="buy-main">
        <section class="block lock-card">
          <p class="lock-kicker">Votre résultat</p>
          <div class="gauge gauge-locked" aria-hidden="true">
            <svg viewBox="0 0 220 130"><defs><linearGradient id="gl" x1="0" x2="1"><stop offset="0" stop-color="#2fd27c"/><stop offset=".45" stop-color="#ffc23d"/><stop offset=".75" stop-color="#ff8a3d"/><stop offset="1" stop-color="#ff4d4f"/></linearGradient></defs>
              <path d="M20 115 A90 90 0 0 1 200 115" fill="none" stroke="url(#gl)" stroke-width="16" stroke-linecap="round" opacity=".35"/></svg>
            <div class="gauge-val"><div class="gauge-num lock-num">??<span>%</span></div></div>
            <div class="lock-ico">🔒</div>
          </div>
          <p class="gauge-cap">de risque d’être remplacé(e) par l’IA d’ici <span class="blur-word">██ ans</span></p>
          <div class="tl-locked">${["D’ici 2 ans", "D’ici 5 ans", "D’ici 10 ans"].map((y) => `<div class="tl"><div class="tl-y">${y}</div><div class="tl-p blur-word">??%</div></div>`).join("")}</div>
        </section>
        <section class="block profile-tease">
          <p class="lock-kicker">Votre groupe de profil</p>
          <div class="pt-head"><span class="pt-ico">${t.profile.ico}</span><div><h2>« ${t.profile.name} »</h2><p>${t.profile.tagline}</p></div></div>
          <p class="muted" style="margin:14px 0 0">Votre rapport détaille ce que ce profil implique pour vous à 2, 5 et 10 ans, votre principal atout, votre principal danger et la stratégie qui fonctionne pour ce profil.</p>
        </section>
        <section class="block">
          <p class="lock-kicker">Ce que l’analyse a détecté</p>
          <div class="detect">
            <div class="det det-red"><b>${t.riskCount}</b><span>facteurs qui <strong>augmentent</strong> votre risque</span></div>
            <div class="det det-green"><b>${t.protCount}</b><span>facteurs qui vous <strong>protègent</strong></span></div>
            <div class="det det-amber"><b>${t.condToWork}/5</b><span>conditions de maintien <strong>à travailler</strong></span></div>
          </div>
          <ul class="tease-list">
            <li><span class="tl-tag red">Risque</span> ${t.firstRisk}</li>
            ${hidden("Risque", t.riskCount - 1, "red")}${hidden("Protège", t.protCount, "green")}
          </ul>
        </section>
        <section class="block preview">
          <p class="lock-kicker">Aperçu de votre rapport</p>
          <div class="pv-sec"><h3>1. Votre résultat expliqué, chiffres et sources à l’appui</h3>${blurLines(4)}</div>
          <div class="pv-sec"><h3>2. Votre profil « ${t.profile.name} » : trajectoire à 2, 5 et 10 ans</h3>${blurLines(3)}</div>
          <div class="pv-sec"><h3>3. Analyse détaillée de votre secteur</h3>${blurLines(4)}</div>
          <div class="pv-fade">+ les 5 conditions, votre plan d’action, le programme de 30 jours, 3 consignes à copier et les signaux d’alerte</div>
        </section>
      </div>
      <aside class="buy-side">
        <div class="price-card" id="checkout">
          <p class="pc-title">Débloquez votre rapport complet</p>
          <ul class="offer-list small">
            <li>Votre <strong>pourcentage de risque</strong> et votre horizon (2, 5, 10 ans)</li>
            <li>Les <strong>explications chiffrées</strong> et sourcées de votre score</li>
            <li>L’analyse de votre <strong>profil</strong> et de votre <strong>secteur</strong></li>
            <li>Les <strong>5 conditions</strong> pour garder votre poste, avec votre situation sur chacune</li>
            <li>Votre <strong>plan d’action personnalisé</strong></li>
            <li>Un <strong>programme de 30 jours</strong>, jour par jour</li>
            <li><strong>3 consignes</strong> prêtes à copier dans ChatGPT</li>
            <li>Vos résultats et votre lien personnel <strong>envoyés par e-mail</strong></li>
            <li>Les <strong>signaux d’alerte</strong> à surveiller dans votre entreprise</li>
          </ul>
          <div class="pc-price"><b>${PRICE.report}</b><span>paiement unique, TTC<br>accès immédiat</span></div>
          <form class="form" id="buy-form" novalidate>
            <div class="row2">
              <div><label for="b-first">Prénom</label><input class="field" id="b-first" autocomplete="given-name" required></div>
              <div><label for="b-tel">Téléphone <span class="opt-lbl">(facultatif)</span></label><input class="field" id="b-tel" type="tel" autocomplete="tel" inputmode="tel"></div>
            </div>
            <label for="b-mail">E-mail (vous y recevrez vos résultats et le lien de votre rapport)</label>
            <input class="field" id="b-mail" type="email" autocomplete="email" inputmode="email" required>
            <label class="consent"><input type="checkbox" id="b-cgv" required><span>J’accepte les <a href="${CONFIG.cgvUrl}" target="_blank" rel="noopener">conditions générales de vente</a> et je demande l’accès immédiat à mon rapport. Je reconnais qu’une fois le rapport affiché, je renonce à mon droit de rétractation.</span></label>
            <label class="consent"><input type="checkbox" id="b-news"><span>Je souhaite recevoir des conseils pour me protéger de l’IA par e-mail (facultatif, désinscription en un clic). <a href="${CONFIG.privacyUrl}" target="_blank" rel="noopener">Confidentialité</a>.</span></label>
            <p class="form-err" id="b-err" role="alert"></p>
            <button class="btn btn-cta btn-xl btn-block" type="submit" id="b-btn">Payer ${PRICE.report} et voir mon résultat</button>
            <p class="form-note">🔒 Paiement sécurisé, encaissé par Inflowpay sur une page de paiement Squidlane.</p>
          </form>
        </div>
        <div class="faq">
          <details><summary>Pourquoi le rapport est-il payant ?</summary><p>Le questionnaire est gratuit. Le rapport complet est un document personnalisé de plusieurs pages, construit à partir de vos réponses et d’une vingtaine d’études récentes, avec un plan d’action concret.</p></details>
          <details><summary>Que vais-je recevoir exactement ?</summary><p>Votre rapport s’affiche immédiatement après le paiement, et vous recevez un e-mail avec vos résultats et votre lien personnel pour le rouvrir à tout moment, sur n’importe quel appareil. Vous pouvez aussi l’enregistrer en PDF.</p></details>
          <details><summary>Le pourcentage est-il une certitude ?</summary><p>Non. C’est une estimation indicative, construite à partir d’études qui mesurent l’exposition des métiers à l’IA. Elle sert à comprendre votre situation et à agir, pas à prédire votre avenir à coup sûr.</p></details>
          <details><summary>Que faites-vous de mes données ?</summary><p>Vos réponses servent uniquement à produire votre rapport. Votre e-mail sert à vous l’envoyer, et à vous écrire uniquement si vous l’avez accepté. Aucune donnée n’est revendue.</p></details>
        </div>
      </aside>
    </div>
    ${legalLinks()}`;
  show("buy");
  if (lead.prenom) $("#b-first").value = lead.prenom;
  if (lead.email) $("#b-mail").value = lead.email;
  if (lead.tel) $("#b-tel").value = lead.tel;
  $("#b-news").checked = !!lead.news;
  $("#buy-form").addEventListener("submit", submitPurchase);
}

async function submitPurchase(e) {
  e.preventDefault();
  const first = $("#b-first").value.trim(), tel = $("#b-tel").value.trim(), mail = $("#b-mail").value.trim();
  const err = $("#b-err");
  if (!first) { err.textContent = "Indiquez votre prénom."; return $("#b-first").focus(); }
  if (tel && !/^\+?[0-9 .()-]{6,20}$/.test(tel)) { err.textContent = "Ce numéro de téléphone ne semble pas valide (vous pouvez aussi le laisser vide)."; return $("#b-tel").focus(); }
  if (!EMAIL_RE.test(mail)) { err.textContent = "Cette adresse e-mail ne semble pas valide."; return $("#b-mail").focus(); }
  if (!$("#b-cgv").checked) { err.textContent = "Cochez la case des conditions de vente pour continuer."; return; }
  err.textContent = "";
  const btn = $("#b-btn"); btn.disabled = true; btn.textContent = "Redirection vers le paiement…";
  lead = { prenom: first, email: mail, tel, news: $("#b-news").checked };
  save();
  try {
    const { status, data } = await api("/checkout", { method: "POST", body: { product: "report", session, prenom: first, email: mail, tel, newsletter: lead.news, cgv: true } });
    if (status === 200 && /^https?:\/\//.test(data.url || "")) { location.href = data.url; return; }
    throw new Error(data.error || "HTTP " + status);
  } catch (x) {
    console.warn(x);
    btn.disabled = false; btn.textContent = `Payer ${PRICE.report} et voir mon résultat`;
    err.textContent = "Le paiement n’a pas pu démarrer. Réessayez dans un instant ou contactez-nous.";
  }
}

/* ---------- 7. RAPPORT (délivré par le serveur après vérification du paiement) ---------- */
async function openReport(t) {
  token = t;
  $("#rep-body").innerHTML = `<div class="block state-box"><div class="spinner" aria-hidden="true"></div><h1>Ouverture de votre rapport…</h1><p class="muted" id="rep-wait">Vérification de votre paiement.</p></div>`;
  show("report");
  for (let i = 0; i < 25; i++) {
    let r;
    try { r = await api("/report?t=" + encodeURIComponent(t)); } catch { r = { status: 0, data: {} }; }
    if (r.status === 200) return renderReport(r.data);
    if (r.status === 402) { $("#rep-wait").textContent = "Votre paiement est en cours de confirmation par la banque. Cela prend en général quelques secondes…"; await sleep(3000); continue; }
    if (r.status === 403) return showError("Accès retiré", "Ce rapport correspond à une commande remboursée. Pour toute question, écrivez-nous.");
    if (r.status === 404) return showError("Lien inconnu", "Ce lien de rapport n’est pas valide. Copiez-le en entier depuis l’e-mail reçu, ou contactez-nous.");
    await sleep(3000);
  }
  showError("Paiement non confirmé pour l’instant", "Nous n’avons pas encore reçu la confirmation de votre paiement. Rouvrez ce lien dans quelques minutes, ou utilisez celui de l’e-mail que vous allez recevoir.", () => openReport(t));
}

function countUp(el, to, ms) {
  const t0 = performance.now();
  (function f(now) { const k = Math.min(1, (now - t0) / ms); el.textContent = Math.round(to * easeOut(k)) + "%"; if (k < 1) requestAnimationFrame(f); })(t0);
}

function renderReport(data) {
  meta = data.meta;
  $("#rep-body").innerHTML = data.html.replace(/<div class="rep-actions">[\s\S]*?<\/div>\s*$/, "") + `
    <div class="rep-actions">
      <button class="btn btn-cta" type="button" id="rep-print">Enregistrer en PDF</button>
      <button class="btn btn-ghost" type="button" id="rep-img">Télécharger l’image de mon résultat</button>
      <button class="btn btn-ghost" type="button" id="rep-share">Partager mon résultat</button>
    </div>`;
  show("report");
  requestAnimationFrame(() => setTimeout(() => {
    const arc = $("#g-arc"); if (arc) arc.style.strokeDashoffset = String(282.7 * (1 - meta.R / 100));
    const num = $("#g-num"); if (num) countUp(num, meta.R, 1600);
    $$("#report .tl-fill").forEach((el) => (el.style.height = el.dataset.h + "%"));
  }, 150));
  const people = $("#report .people");
  if (people) {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      $$("#report .person").forEach((p) => { const i = +p.dataset.i; if (i < meta.R) setTimeout(() => p.classList.add("is-hit"), 200 + i * 15); });
    }), { threshold: 0.15 });
    io.observe(people);
  }
  $$(".copy").forEach((b) => b.addEventListener("click", async () => {
    const ok = await copyText($("#pr-" + b.dataset.i).textContent);
    b.textContent = ok ? "Copié ✓" : "Sélectionnez le texte";
    setTimeout(() => (b.textContent = "Copier"), 2000);
  }));
  $("#rep-print").addEventListener("click", downloadReportPDF);
  $("#rep-share").addEventListener("click", openShare);
  $("#rep-img").addEventListener("click", downloadResultImage);
  $$("[data-guide-buy]").forEach((link) => link.addEventListener("click", (ev) => { ev.preventDefault(); openGuideCheckout(); }));
}

/* Achat du guide : accord explicite sur les CGV avant le paiement */
function openGuideCheckout() {
  const m = modal(`
    <h2 id="md-title">Le guide complet · ${PRICE.guide}</h2>
    <p class="muted">« Rester indispensable à l’ère de l’IA » : accès immédiat après le paiement, en ligne et en PDF. Le lien d’accès vous est aussi envoyé par e-mail.</p>
    <label class="consent"><input type="checkbox" id="g-cgv"><span>J’accepte les <a href="${CONFIG.cgvUrl}" target="_blank" rel="noopener">conditions générales de vente</a> et je demande l’accès immédiat au guide. Je reconnais qu’une fois l’accès ouvert, je renonce à mon droit de rétractation.</span></label>
    <p class="form-err" id="g-err" role="alert"></p>
    <button class="btn btn-cta btn-xl btn-block" type="button" id="g-go">Continuer vers le paiement</button>
    <p class="form-note">🔒 Paiement sécurisé, encaissé par Inflowpay sur une page de paiement Squidlane.</p>`);
  $("#g-go", m).addEventListener("click", async () => {
    if (!$("#g-cgv", m).checked) { $("#g-err", m).textContent = "Cochez la case des conditions de vente pour continuer."; return; }
    const btn = $("#g-go", m); btn.disabled = true; btn.textContent = "Redirection vers le paiement…";
    try {
      const { status, data } = await api("/checkout", { method: "POST", body: { product: "guide", reportToken: token, cgv: true } });
      if (status === 200 && /^https?:\/\//.test(data.url || "")) { location.href = data.url; return; }
      throw new Error(data.error || "HTTP " + status);
    } catch (x) {
      console.warn(x); btn.disabled = false; btn.textContent = "Continuer vers le paiement";
      $("#g-err", m).textContent = "Le paiement n’a pas pu démarrer. Réessayez dans un instant.";
    }
  });
}

function modal(inner) {
  let m = $("#ais-modal");
  if (!m) { m = document.createElement("div"); m.id = "ais-modal"; m.className = "modal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-labelledby", "md-title"); document.body.appendChild(m); }
  m.innerHTML = `<div class="modal-box modal-narrow"><button class="modal-x" type="button" aria-label="Fermer">✕</button>${inner}</div>`;
  m.classList.add("is-open"); document.body.style.overflow = "hidden";
  const close = () => { m.classList.remove("is-open"); document.body.style.overflow = ""; document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  $(".modal-x", m).addEventListener("click", close);
  m.addEventListener("click", (e) => { if (e.target === m) close(); });
  return m;
}

/* ---------- 8. PDF DU RAPPORT (générateur partagé : pdf.js) ---------- */
const REPORT_ATOMS = "p, h1, h2, h3, li, pre, figure, tr, .factor, .cond, .action, .prompt, .sig, .tj, .col, .tl, .sb-row, .people, .gauge, .pt-head, .gc-cover, .gc-buy, .timeline, .detect, .summary, .rule, .r-kicker, .rep-badge, .ceo";
async function downloadReportPDF() {
  const btn = $("#rep-print");
  if (btn.disabled) return;
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = "Création du PDF… 0 %";
  PDFExport.toast("Création de votre rapport en PDF… Cela prend quelques secondes.", "busy");
  let box;
  try {
    box = document.createElement("div");
    box.className = "pdf-doc";
    box.innerHTML = $("#rep-body").innerHTML;
    document.body.appendChild(box);
    box.querySelectorAll(".toc, .rep-actions, .copy").forEach((e) => e.remove());
    const arc = box.querySelector("#g-arc"); if (arc) { arc.style.transition = "none"; arc.style.strokeDashoffset = String(282.7 * (1 - meta.R / 100)); }
    box.querySelectorAll("[id]").forEach((e) => { if (!e.closest("svg")) e.removeAttribute("id"); });
    const num = box.querySelector(".gauge-num"); if (num) num.textContent = meta.R + "%";
    box.querySelectorAll(".tl-fill").forEach((e) => (e.style.height = e.dataset.h + "%"));
    box.querySelectorAll(".person").forEach((p) => p.classList.toggle("is-hit", +p.dataset.i < meta.R));
    const name = ["ai-score-rapport", PDFExport.slug(meta.prenom), new Date().toISOString().slice(0, 10)].filter(Boolean).join("-") + ".pdf";
    const out = await PDFExport.render({
      vendor: "vendor/", box, bg: [10, 13, 20], atoms: REPORT_ATOMS,
      footerLeft: `${CONFIG.brand} · Rapport personnel${meta.prenom ? " de " + meta.prenom : ""}${meta.ref ? " · réf. " + meta.ref : ""}`,
      fileName: name, title: "AI Score : votre métier face à l'IA", author: CONFIG.brand,
      subject: `Risque estimé : ${meta.R} % d'ici ${meta.H} ans`,
      onProgress: (p) => (btn.textContent = `Création du PDF… ${p} %`),
    });
    PDFExport.toast(PDFExport.whereText(esc(out.name), out.pages), "ok");
  } catch (e) {
    console.error(e);
    PDFExport.toast("Le PDF n’a pas pu être créé sur cet appareil. Utilisez l’impression de votre navigateur et choisissez « Enregistrer au format PDF ».", "err");
    setTimeout(() => window.print(), 600);
  } finally {
    if (box) box.remove();
    btn.disabled = false; btn.textContent = label;
  }
}

/* ---------- 9. PARTAGE (Facebook, story Instagram, lien + publication) ---------- */
const shareText = () =>
  `Selon AI Score, j’ai ${meta.R} % de risque d’être remplacé(e) par l’IA d’ici ${meta.H} ans 😳\n` +
  `Et vous ? Faites aussi le test, ça prend 3 minutes 👉 ${siteBase()}`;

async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; }
  catch {
    const ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch {}
    ta.remove(); return ok;
  }
}

function storyCanvas() {
  const W = 1080, H = 1920, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  const col = colorFor(meta.R);
  const font = (w, s) => `${w} ${s}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, "#0a0d14"); bg.addColorStop(1, "#171c33");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, 760, 40, W / 2, 760, 700); glow.addColorStop(0, col + "55"); glow.addColorStop(1, "transparent");
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.textAlign = "center";
  g.fillStyle = "#ffc23d"; g.font = font(800, 40); g.fillText("AI SCORE", W / 2, 200);
  g.fillStyle = "#ffffff"; g.font = font(800, 72); g.fillText("L’IA va-t-elle prendre", W / 2, 330); g.fillText("mon travail ?", W / 2, 420);
  const cx = W / 2, cy = 960, rad = 330;
  g.lineCap = "round"; g.lineWidth = 56;
  g.strokeStyle = "#263049"; g.beginPath(); g.arc(cx, cy, rad, Math.PI, 2 * Math.PI); g.stroke();
  const arc = g.createLinearGradient(cx - rad, 0, cx + rad, 0);
  arc.addColorStop(0, "#2fd27c"); arc.addColorStop(.45, "#ffc23d"); arc.addColorStop(.75, "#ff8a3d"); arc.addColorStop(1, "#ff4d4f");
  g.strokeStyle = arc; g.beginPath(); g.arc(cx, cy, rad, Math.PI, Math.PI + Math.PI * meta.R / 100); g.stroke();
  g.fillStyle = col; g.font = font(900, 230); g.fillText(meta.R + "%", cx, cy - 10);
  g.fillStyle = "#d6dbe6"; g.font = font(600, 52); g.fillText("de risque d’être remplacé(e)", W / 2, 1110);
  g.fillText(`par l’IA d’ici ${meta.H} ans`, W / 2, 1180);
  g.fillStyle = col; g.font = font(800, 44); g.fillText(meta.levelLabel.toUpperCase(), W / 2, 1280);
  g.fillStyle = "#ffffff"; g.font = font(900, 110); g.fillText("Et vous ?", W / 2, 1520);
  g.fillStyle = "#ffcc33";
  const bw = 820, bh = 130, bx = (W - bw) / 2, by = 1600;
  g.beginPath(); g.roundRect ? g.roundRect(bx, by, bw, bh, 65) : g.rect(bx, by, bw, bh); g.fill();
  g.fillStyle = "#111111"; g.font = font(800, 54); g.fillText("Faites aussi le test", W / 2, by + 84);
  g.fillStyle = "#a9b2c6"; g.font = font(600, 36); g.fillText(siteBase().replace(/^https?:\/\//, "").replace(/\/$/, ""), W / 2, 1810);
  return c;
}

/* Téléchargement direct de l’image du résultat (même visuel que la story Instagram) */
async function downloadResultImage() {
  try {
    const blob = await new Promise((res, rej) => storyCanvas().toBlob((b) => (b ? res(b) : rej(new Error("Image vide"))), "image/png"));
    const name = `ai-score-${meta.R}.png`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    PDFExport.toast(`<b>✓ Votre image a été téléchargée</b><br>Fichier : <code>${esc(name)}</code><br>Vous la trouverez dans le dossier <b>Téléchargements</b> de votre appareil. Sur iPhone : app <b>Fichiers</b> › Téléchargements, ou appui long sur l’image pour l’enregistrer dans Photos. Sur Android : app <b>Fichiers</b> ou <b>Galerie</b>.`, "ok");
  } catch (e) {
    console.error(e);
    PDFExport.toast("L’image n’a pas pu être créée sur cet appareil. Utilisez le bouton « Partager mon résultat ».", "err");
  }
}

function openShare() {
  const preview = storyCanvas().toDataURL("image/png");
  const m = modal(`
      <h2 id="md-title">Partager mon résultat</h2>
      <p class="muted">Votre publication est prête. Vous pouvez la modifier avant de la partager.</p>
      <div class="sh-grid">
        <img class="sh-story" src="${preview}" alt="Aperçu de la story : ${meta.R} % de risque d’ici ${meta.H} ans">
        <div>
          <label for="sh-text" class="sh-lbl">Texte de la publication</label>
          <textarea id="sh-text" class="field sh-text" rows="5">${esc(shareText())}</textarea>
          <div class="sh-btns">
            <button class="sh-btn sh-fb" type="button" id="sh-fb"><span>f</span> Partager sur Facebook</button>
            <button class="sh-btn sh-ig" type="button" id="sh-ig"><span>◎</span> En story Instagram</button>
            <button class="sh-btn sh-cp" type="button" id="sh-cp"><span>🔗</span> Copier le lien et la publication</button>
          </div>
          <p class="sh-hint" id="sh-hint" role="status"></p>
        </div>
      </div>`);
  m.querySelector(".modal-box").classList.remove("modal-narrow");
  const hint = (t) => ($("#sh-hint", m).innerHTML = t);
  $("#sh-fb", m).addEventListener("click", async () => {
    await copyText($("#sh-text", m).value);
    window.open("https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(siteBase()), "fbshare", "width=640,height=640");
    hint("✓ Texte copié. Facebook ne permet pas de pré-remplir le message : <b>collez-le</b> (appui long ou Ctrl+V) dans votre publication.");
  });
  $("#sh-ig", m).addEventListener("click", async () => {
    const txt = $("#sh-text", m).value;
    await copyText(txt);
    const blob = await new Promise((res) => storyCanvas().toBlob(res, "image/png"));
    const file = new File([blob], `ai-score-${meta.R}.png`, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: txt }); hint("✓ Choisissez Instagram, puis « Story ». Ajoutez le sticker « Lien » avec l’adresse du test : le texte est déjà copié."); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    hint("✓ Image téléchargée et texte copié. Sur votre téléphone : ouvrez Instagram, créez une <b>story</b>, ajoutez cette image, puis le sticker <b>« Lien »</b> avec l’adresse du test.");
  });
  $("#sh-cp", m).addEventListener("click", async () => {
    const ok = await copyText($("#sh-text", m).value);
    hint(ok ? "✓ Lien et publication copiés : collez-les où vous voulez (WhatsApp, LinkedIn, e-mail…)." : "Sélectionnez le texte ci-dessus et copiez-le.");
  });
}

/* ---------- 10. DÉMARRAGE ---------- */
$$("[data-brand]").forEach((el) => (el.textContent = CONFIG.brand));
$$("[data-price]").forEach((el) => (el.textContent = PRICE.report));
$$("[data-start]").forEach((b) => b.addEventListener("click", startQuiz));

(async function boot() {
  load();
  const qs = new URLSearchParams(location.search);
  if (qs.get("t")) {
    await openReport(qs.get("t"));
    // Lien « &guide=1 » (e-mail de vente du guide) : ouvre directement l’achat du guide sous le rapport
    if (qs.get("guide") === "1" && document.querySelector("[data-guide-buy]")) {
      document.getElementById("guide-offer")?.scrollIntoView({ block: "start" });
      openGuideCheckout();
    }
    return;
  }
  if (qs.get("achat")) {
    try {
      const { status, data } = await api("/score?session=" + encodeURIComponent(qs.get("achat")));
      if (status === 200) { session = data.session; teaser = data.teaser; save(); return renderPurchase(); }
    } catch {}
  }
})();
