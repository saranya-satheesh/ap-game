/* ================================================================
   Pay the Vendor – Accounts Payable Game
   script.js

   Structure:
     1. GAME_DATA  – all content, easy to edit
     2. STATE      – runtime state object
     3. RENDER     – functions that build the DOM
     4. DRAG-DROP  – HTML5 drag & drop handlers
     5. EVENTS     – button clicks, card removal
     6. SCORING    – per-stage & final scoring helpers
     7. INIT       – bootstrap
   ================================================================ */


/* ================================================================
   1. GAME_DATA
   Edit this object to change all game content without touching logic.
   ================================================================ */
const GAME_DATA = {
  stages: [
    {
      id: 1,
      character: {
        avatar: "🧑‍💼",
        name:   "Sam the Supplier"
      },
      scenario: "Sam has just completed a delivery and needs to submit the right paperwork to get the payment process started. Drag the correct documents to the handoff zone.",
      dropzoneLabel: "Hand off to Budget Holder →",
      cards: [
        { id: "s1_invoice",   emoji: "🧾", name: "Tax Invoice",              correct: true,  reason: "Required for any payment to be processed." },
        { id: "s1_delivery",  emoji: "📦", name: "Delivery Receipt",         correct: true,  reason: "Confirms the goods/services were actually delivered." },
        { id: "s1_po",        emoji: "📋", name: "Purchase Order Reference", correct: true,  reason: "Links the invoice back to an authorised purchase." },
        { id: "s1_brochure",  emoji: "📰", name: "Marketing Brochure",       correct: false, reason: "Marketing materials aren't needed for payment processing." },
        { id: "s1_expense",   emoji: "💳", name: "Personal Expense Claim",   correct: false, reason: "Personal expenses can't be included in a vendor payment." }
      ],
      feedback: "Without a complete document set, the Budget Holder can't verify the purchase or approve the expense. The three core documents are invoice, delivery receipt, and PO reference."
    },
    {
      id: 2,
      character: {
        avatar: "👩‍💼",
        name:   "Alex the Approver"
      },
      scenario: "Alex manages the departmental budget and must verify this expense, apply a budget code, and confirm goods were received before passing to payment prep.",
      dropzoneLabel: "Hand off to Payment Preparer →",
      cards: [
        { id: "s2_approved",  emoji: "✅", name: "Approved Invoice",              correct: true,  reason: "Approval from the Budget Holder authorises the spend." },
        { id: "s2_code",      emoji: "🔢", name: "Budget Code",                   correct: true,  reason: "Ensures the cost is recorded to the right account." },
        { id: "s2_grn",       emoji: "📄", name: "Goods Receipt Note",            correct: true,  reason: "Completes the three-way match: PO + Invoice + GRN." },
        { id: "s2_draft",     emoji: "📝", name: "Draft Invoice",                 correct: false, reason: "Only the final approved invoice should proceed, not a draft." },
        { id: "s2_wrongbudg", emoji: "📊", name: "Another Department's Budget",   correct: false, reason: "Wrong budget code would charge the expense to the wrong account." }
      ],
      feedback: "The three-way match (PO + Invoice + GRN) is the core control that prevents paying for things never ordered or received."
    },
    {
      id: 3,
      character: {
        avatar: "🧑‍💻",
        name:   "Jordan the Processor"
      },
      scenario: "Jordan builds the weekly payment run and must package the right items for the Approver to review before any money moves.",
      dropzoneLabel: "Hand off to Payment Approver →",
      cards: [
        { id: "s3_payinst",  emoji: "💸", name: "Payment Instruction",    correct: true,  reason: "Tells the bank who to pay, how much, and the reference." },
        { id: "s3_remit",    emoji: "📧", name: "Remittance Advice",       correct: true,  reason: "Notifies the vendor what is being paid so they can reconcile." },
        { id: "s3_invcopy",  emoji: "📎", name: "Approved Invoice Copy",   correct: true,  reason: "Gives the Approver evidence to verify the payment." },
        { id: "s3_dup",      emoji: "⚠️", name: "Duplicate Entry",         correct: false, reason: "Duplicate payments are a common AP error — always check before including." },
        { id: "s3_unverif",  emoji: "🚫", name: "Unverified Bank Account", correct: false, reason: "Unverified bank details are a fraud risk. Always confirm through a trusted channel." }
      ],
      feedback: "Payment fraud and duplicate payments are two of the biggest AP risks. The Preparer is the last line of defence before authorisation."
    },
    {
      id: 4,
      character: {
        avatar: "🧑‍⚖️",
        name:   "Morgan the Manager"
      },
      scenario: "Morgan holds final authority over outgoing payments and must ensure every item is documented and verified before releasing funds.",
      dropzoneLabel: "Authorise & Release Payment →",
      cards: [
        { id: "s4_signedauth", emoji: "✍️",  name: "Signed Authorisation",    correct: true,  reason: "No payment should leave without formal sign-off." },
        { id: "s4_batch",      emoji: "✔️",  name: "Verified Payment Batch",  correct: true,  reason: "Confirms every payment in the batch has been reviewed." },
        { id: "s4_audit",      emoji: "📚",  name: "Audit Trail",             correct: true,  reason: "Essential for compliance, audits, and dispute resolution." },
        { id: "s4_unapproved", emoji: "❌",  name: "Unapproved Invoice",      correct: false, reason: "Never approve a payment that skipped the approval chain." },
        { id: "s4_verbal",     emoji: "🗣️", name: "Verbal Instruction Only", correct: false, reason: "Verbal-only instructions are a major fraud vector. Always require documentation." }
      ],
      feedback: "The Payment Approver is the ultimate control. Weak authorisation practices lead to fraud, errors, and compliance failures."
    }
  ],

  /* Narrative shown on summary screen based on total stars (max 12) */
  narratives: [
    { min: 12, max: 12, text: "Flawless! Sam was paid on time, the books are clean, and everyone is happy." },
    { min: 9,  max: 11, text: "Sam got paid with minor delays. A few missteps, but the process held up." },
    { min: 5,  max: 8,  text: "Sam had to follow up to chase payment. Some documents went missing along the way." },
    { min: 0,  max: 4,  text: "Sam's invoice is stuck in a queue. The finance team has some explaining to do." }
  ],

  /* Short one-line outcomes for per-stage summary rows */
  stageOutcomes: {
    3: "Perfect — all documents delivered cleanly.",
    2: "Delivered with some wrong attempts along the way.",
    1: "Partial — some key documents were missing.",
    0: "Nothing correct — stage had to be escalated."
  }
};


/* ================================================================
   2. STATE
   All mutable runtime state lives here.
   ================================================================ */
const STATE = {
  currentStage:    0,      // index into GAME_DATA.stages
  droppedCardIds:  [],     // card IDs currently in the drop zone
  wrongAttempts:   0,      // wrong drops in the current stage
  stageScores:     [],     // array of { stars, droppedCorrect, totalCorrect } per stage
  dragEnterCount:  0       // counter to prevent dragenter/dragleave flickering
};


/* ================================================================
   3. RENDER
   Functions that build / update the DOM from STATE.
   ================================================================ */

/** Render the game screen for the current stage */
function renderStage() {
  const stage = GAME_DATA.stages[STATE.currentStage];

  /* Update header progress */
  const pct = (STATE.currentStage / GAME_DATA.stages.length) * 100;
  document.getElementById("progress-fill").style.width = pct + "%";
  document.getElementById("stage-label").textContent =
    `Stage ${STATE.currentStage + 1} of ${GAME_DATA.stages.length}`;

  /* Left column */
  document.getElementById("character-avatar").textContent = stage.character.avatar;
  document.getElementById("character-name").textContent   = stage.character.name;
  document.getElementById("scenario-text").textContent    = stage.scenario;

  /* Centre column */
  document.getElementById("dropzone-label").textContent = stage.dropzoneLabel;
  const dz = document.getElementById("dropzone");
  dz.innerHTML = "";
  dz.classList.remove("has-cards", "drag-over");

  /* Right column — build draggable cards */
  const panel = document.getElementById("cards-panel");
  panel.innerHTML = "";
  stage.cards.forEach(card => createCardElement(card, "panel"));

  /* Show game screen */
  document.getElementById("game-screen").classList.remove("hidden");
  document.getElementById("feedback-screen").classList.add("hidden");
  document.getElementById("summary-screen").classList.add("hidden");
}

/** Create and append a card DOM element to either panel or dropzone */
function createCardElement(cardData, destination) {
  const el = document.createElement("div");
  el.className  = "card";
  el.id         = "card-" + cardData.id;
  el.dataset.id = cardData.id;
  el.draggable  = true;

  el.innerHTML = `
    <span class="card-emoji">${cardData.emoji}</span>
    <span class="card-name">${cardData.name}</span>
  `;

  /* Drag events */
  el.addEventListener("dragstart", onDragStart);
  el.addEventListener("dragend",   onDragEnd);

  if (destination === "panel") {
    document.getElementById("cards-panel").appendChild(el);
  } else {
    /* Drop zone: click to remove */
    el.addEventListener("click", onDropzoneCardClick);
    el.classList.add("snap-in"); // removed after animation
    document.getElementById("dropzone").appendChild(el);
    updateDropzoneState();
  }

  return el;
}

/** Toggle the has-cards class used to hide the placeholder text */
function updateDropzoneState() {
  const dz    = document.getElementById("dropzone");
  const count = dz.querySelectorAll(".card").length;
  dz.classList.toggle("has-cards", count > 0);
}

/** Render the per-stage feedback modal */
function renderFeedback(stageResult) {
  const stage  = GAME_DATA.stages[STATE.currentStage];
  const screen = document.getElementById("feedback-screen");

  /* Icon based on stars */
  const icons = { 3: "🏆", 2: "👍", 1: "⚠️", 0: "❌" };
  document.getElementById("feedback-icon").textContent = icons[stageResult.stars] || "💬";
  document.getElementById("feedback-title").textContent =
    stageResult.stars === 3 ? "Perfect handoff!" :
    stageResult.stars === 2 ? "Good, with some fumbles" :
    stageResult.stars === 1 ? "Partial handoff" : "Missed the mark";

  document.getElementById("feedback-body").textContent = stage.feedback;

  /* Build per-card feedback rows */
  const container = document.getElementById("feedback-items");
  container.innerHTML = "";

  stage.cards.forEach(card => {
    const wasDropped  = STATE.droppedCardIds.includes(card.id);
    const isMissed    = card.correct && !wasDropped;
    const isCorrect   = card.correct && wasDropped;
    const isWrong     = !card.correct && wasDropped;
    if (!wasDropped && !card.correct) return; // neither dropped nor expected — skip

    const row = document.createElement("div");
    row.className = "feedback-item " + (isCorrect ? "correct" : isWrong ? "incorrect" : "missed");

    const iconMap = { correct: "✅", incorrect: "❌", missed: "⚠️" };
    const typeKey = isCorrect ? "correct" : isWrong ? "incorrect" : "missed";
    const labelMap = {
      correct:   "Included correctly",
      incorrect: "Should not be here",
      missed:    "Missing — should have been included"
    };

    row.innerHTML = `
      <span class="feedback-item-icon">${card.emoji}</span>
      <div class="feedback-item-text">
        <strong>${card.name}</strong>
        <span>${labelMap[typeKey]} — ${card.reason}</span>
      </div>
    `;
    container.appendChild(row);
  });

  /* Update next button label on final stage */
  const btn = document.getElementById("next-stage-btn");
  btn.textContent =
    STATE.currentStage === GAME_DATA.stages.length - 1 ? "See Final Results →" : "Continue →";

  screen.classList.remove("hidden");
}

/** Render the final summary screen */
function renderSummary() {
  const totalStars = STATE.stageScores.reduce((s, r) => s + r.stars, 0);

  /* Headline */
  document.getElementById("summary-headline").textContent =
    `${totalStars} / ${GAME_DATA.stages.length * 3} Stars`;

  /* Narrative */
  const narrativeEntry = GAME_DATA.narratives.find(
    n => totalStars >= n.min && totalStars <= n.max
  );
  document.getElementById("summary-narrative").textContent =
    narrativeEntry ? narrativeEntry.text : "";

  /* Total star row */
  document.getElementById("total-stars").innerHTML = starsHTML(totalStars, GAME_DATA.stages.length * 3);

  /* Per-stage breakdown */
  const stagesEl = document.getElementById("summary-stages");
  stagesEl.innerHTML = "";
  STATE.stageScores.forEach((result, idx) => {
    const stage = GAME_DATA.stages[idx];
    const div   = document.createElement("div");
    div.className = "summary-stage";
    div.innerHTML = `
      <div class="summary-stage-title">Stage ${idx + 1} — ${stage.character.name}</div>
      <div class="summary-stage-stars">${starsHTML(result.stars, 3)}</div>
      <div class="summary-stage-outcome">${GAME_DATA.stageOutcomes[result.stars]}</div>
    `;
    stagesEl.appendChild(div);
  });

  /* Update progress bar to 100% */
  document.getElementById("progress-fill").style.width = "100%";
  document.getElementById("stage-label").textContent   = "Complete!";

  document.getElementById("game-screen").classList.add("hidden");
  document.getElementById("feedback-screen").classList.add("hidden");
  document.getElementById("summary-screen").classList.remove("hidden");
}

/** Return an HTML string of star emoji for a score out of max */
function starsHTML(score, max) {
  let html = "";
  for (let i = 0; i < max; i++) {
    html += `<span class="${i < score ? "star-filled" : "star-empty"}">★</span>`;
  }
  return html;
}


/* ================================================================
   4. DRAG-DROP HANDLERS
   Uses HTML5 Drag and Drop API.
   dragEnterCount prevents flickering when hovering over child elements.
   ================================================================ */

let activeDragId = null; // card ID currently being dragged

function onDragStart(e) {
  activeDragId = e.currentTarget.dataset.id;
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", activeDragId);
  /* Slight delay so the browser renders the ghost before we dim the original */
  requestAnimationFrame(() => {
    const el = document.getElementById("card-" + activeDragId);
    if (el) el.classList.add("dragging");
  });
}

function onDragEnd(e) {
  const el = document.getElementById("card-" + activeDragId);
  if (el) el.classList.remove("dragging");
  activeDragId = null;
}

/* Wire up the drop zone */
const dropzone = document.getElementById("dropzone");

dropzone.addEventListener("dragenter", e => {
  e.preventDefault();
  STATE.dragEnterCount++;
  dropzone.classList.add("drag-over");
});

dropzone.addEventListener("dragleave", () => {
  STATE.dragEnterCount--;
  if (STATE.dragEnterCount <= 0) {
    STATE.dragEnterCount = 0;
    dropzone.classList.remove("drag-over");
  }
});

dropzone.addEventListener("dragover", e => {
  e.preventDefault(); // required to allow drop
  e.dataTransfer.dropEffect = "move";
});

dropzone.addEventListener("drop", e => {
  e.preventDefault();
  STATE.dragEnterCount = 0;
  dropzone.classList.remove("drag-over");

  const cardId = e.dataTransfer.getData("text/plain");
  if (!cardId) return;

  /* Ignore if already in the drop zone */
  if (STATE.droppedCardIds.includes(cardId)) return;

  const stage    = GAME_DATA.stages[STATE.currentStage];
  const cardData = stage.cards.find(c => c.id === cardId);
  if (!cardData) return;

  if (cardData.correct) {
    /* Correct card — move it into drop zone */
    STATE.droppedCardIds.push(cardId);

    /* Remove from panel */
    const panelEl = document.getElementById("card-" + cardId);
    if (panelEl) panelEl.remove();

    /* Create new instance in drop zone */
    const dzCard = createCardElement(cardData, "dropzone");
    dzCard.classList.add("flash-green");
    /* Clean up animation classes after they finish */
    dzCard.addEventListener("animationend", () => {
      dzCard.classList.remove("snap-in", "flash-green");
    }, { once: true });

  } else {
    /* Wrong card — shake it in place */
    STATE.wrongAttempts++;
    const panelEl = document.getElementById("card-" + cardId);
    if (panelEl) {
      panelEl.classList.remove("shake"); // reset before re-triggering
      void panelEl.offsetWidth;          // force reflow
      panelEl.classList.add("shake");
      panelEl.addEventListener("animationend", () => {
        panelEl.classList.remove("shake");
      }, { once: true });
    }
    showToast(`❌ ${cardData.name} — ${cardData.reason}`);
  }
});


/* ================================================================
   5. EVENTS
   Button clicks and card removal from drop zone.
   ================================================================ */

/** Click on a card inside the drop zone — return it to the panel */
function onDropzoneCardClick(e) {
  const el     = e.currentTarget;
  const cardId = el.dataset.id;

  /* Remove from state */
  STATE.droppedCardIds = STATE.droppedCardIds.filter(id => id !== cardId);

  /* Remove from DOM */
  el.remove();
  updateDropzoneState();

  /* Recreate in panel */
  const stage    = GAME_DATA.stages[STATE.currentStage];
  const cardData = stage.cards.find(c => c.id === cardId);
  if (cardData) createCardElement(cardData, "panel");
}

/** Hand Off button — evaluate the current drop zone contents */
document.getElementById("handoff-btn").addEventListener("click", () => {
  const stage         = GAME_DATA.stages[STATE.currentStage];
  const correctIds    = stage.cards.filter(c => c.correct).map(c => c.id);
  const droppedCorrect = STATE.droppedCardIds.filter(id => correctIds.includes(id));

  /* Compute stars for this stage */
  const allCorrect    = droppedCorrect.length === correctIds.length;
  const anyIncorrect  = STATE.droppedCardIds.some(id => !correctIds.includes(id));
  let stars;
  if (allCorrect && STATE.wrongAttempts === 0 && !anyIncorrect) {
    stars = 3;
  } else if (allCorrect) {
    stars = 2;
  } else if (droppedCorrect.length > 0) {
    stars = 1;
  } else {
    stars = 0;
  }

  /* Store result */
  STATE.stageScores.push({
    stars,
    droppedCorrect: droppedCorrect.length,
    totalCorrect:   correctIds.length
  });

  renderFeedback({ stars });
});

/** Continue / Final Results button on feedback screen */
document.getElementById("next-stage-btn").addEventListener("click", () => {
  const isLast = STATE.currentStage === GAME_DATA.stages.length - 1;
  if (isLast) {
    renderSummary();
  } else {
    /* Advance to next stage */
    STATE.currentStage++;
    STATE.droppedCardIds = [];
    STATE.wrongAttempts  = 0;
    STATE.dragEnterCount = 0;
    renderStage();
  }
});

/** Play Again button on summary screen */
document.getElementById("play-again-btn").addEventListener("click", () => {
  /* Reset state */
  STATE.currentStage   = 0;
  STATE.droppedCardIds = [];
  STATE.wrongAttempts  = 0;
  STATE.stageScores    = [];
  STATE.dragEnterCount = 0;

  renderStage();
});


/* ================================================================
   6. SCORING HELPERS
   (Scoring logic is inline in the handoff handler above.
    This section holds utility helpers.)
   ================================================================ */

/** Show a toast notification for a short duration */
let toastTimer = null;
function showToast(message, duration = 3500) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show", "error-toast");

  /* Clear any existing timer */
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show", "error-toast");
    toastTimer = null;
  }, duration);
}


/* ================================================================
   7. INIT
   Bootstrap the game when the DOM is ready.
   ================================================================ */
document.addEventListener("DOMContentLoaded", () => {
  renderStage();
});
