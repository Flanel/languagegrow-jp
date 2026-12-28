/**
 * LinguaGrow JP learning domain.
 * Real FSRS-6 via ts-fsrs 5.4.2. The scheduler is independent of storage/UI.
 * All clocks are supplied by callers and all state mutations return a new snapshot.
 */
import { fsrs, createEmptyCard, Rating, FSRSVersion, generatorParameters } from "ts-fsrs";

export const ALGORITHM_VERSION = FSRSVersion;
export const SCHEDULER_CONFIG = Object.freeze({
  request_retention: 0.9, enable_fuzz: false, enable_short_term: false,
});
const params = generatorParameters(SCHEDULER_CONFIG);
const scheduler = fsrs(params);
const DAY = 86_400_000;
const skills = ["recognition", "recall"];

export function createEmptyState(profile = {}) {
  return {
    profile: { name: "Pelajar", minutes: 25, newCap: 5, theme: "dark", ...profile },
    cards: {}, attempts: [], reviews: [], session: null, revision: 0,
    completedSessions: 0,
  };
}

// A saved checkpoint or preferences are enough to warrant initial import.
export function hasLocalProgress(s) {
  return Boolean(s && (s.revision > 0 || s.session || s.attempts?.length ||
    s.reviews?.length || Object.keys(s.cards||{}).length || s.completedSessions))
}

function toDate(value) {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value ?? Date.now());
  if (!Number.isFinite(date.getTime())) throw new Error("Waktu tidak valid.");
  return date;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function assertSkill(skill) {
  if (!skills.includes(skill)) throw new Error("Jenis kemampuan tidak tersedia.");
}

export function flattenItems(pack) {
  return (pack?.units ?? []).flatMap(unit => (unit.items ?? []).map(item => ({
    ...item, unitId: unit.id, unitTitle: unit.title,
  })));
}

export function getItem(pack, id) {
  return flattenItems(pack).find(item => item.id === id) ?? null;
}

/** Preserve meaningful Japanese script differences, dakuten, sokuon and vowel marks.
 * NFKC accepts half/full width compatibility and NFC composition; no transliteration.
 */
export function normalizeAnswer(answer) {
  return String(answer ?? "").normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("id-ID");
}

export function gradeAnswer(item, skill, answer) {
  assertSkill(skill);
  const exercise = item?.[skill];
  if (!exercise || typeof exercise.answer !== "string") throw new Error("Soal belum memiliki kunci jawaban.");
  const valid = [...new Set([exercise.answer, ...(exercise.accepted ?? [])])];
  const normalized = normalizeAnswer(answer);
  return {
    correct: normalized !== "" && valid.some(value => normalizeAnswer(value) === normalized),
    expected: exercise.answer,
    accepted: valid,
    normalized,
  };
}

function hash(text) {
  let n = 2166136261;
  for (const char of text) n = Math.imul(n ^ char.charCodeAt(0), 16777619) >>> 0;
  return n;
}

function orderedChoices(item, id) {
  const exercise = item.recognition;
  if (!exercise) return undefined;
  const choices = [];
  const seen = new Set();
  for (const value of [exercise.answer, ...(exercise.distractors ?? [])]) {
    if (typeof value !== "string") continue;
    const key = normalizeAnswer(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    choices.push(value);
  }
  return choices.sort((a,b) => hash(id + a) - hash(id + b) || a.localeCompare(b));
}

export function makeStep(item, skill, phase, index) {
  assertSkill(skill);
  if (!item?.id || !["learn","practice","review"].includes(phase)) throw new Error("Langkah tidak valid.");
  const id = `${index}:${item.id}:${skill}:${phase}`;
  const step = {
    id, itemId: item.id, skill, phase, cardKey: `${item.id}:${skill}`,
    exerciseKey: `${item.id}:${skill}`,
  };
  if (skill === "recognition" && phase !== "learn") step.choices = orderedChoices(item, id);
  return step;
}

function cardSnapshot(card) {
  return {
    ...card,
    due: toDate(card.due).toISOString(),
    last_review: card.last_review ? toDate(card.last_review).toISOString() : null,
  };
}

export function initialCardState(itemId, skill, now) {
  assertSkill(skill);
  const startedAt = toDate(now);
  // Introduction is not an independent recall. Create a NEW FSRS card and
  // schedule its *first eligible* test after one day without crediting review.
  const card = createEmptyCard(startedAt);
  card.due = new Date(startedAt.getTime() + DAY);
  const fullCardState = cardSnapshot(card);
  return {
    cardKey: `${itemId}:${skill}`, itemId, skill,
    algorithmVersion: ALGORITHM_VERSION,
    schedulerConfig: {
      ...SCHEDULER_CONFIG, maximum_interval: params.maximum_interval,
      weights: [...params.w],
    },
    dueAt: fullCardState.due, fullCardState, rowVersion: 0,
    introducedAt: startedAt.toISOString(),
  };
}

function normalizeRating(value) {
  const rating = Number.isInteger(value) ? value : Rating[String(value ?? "").charAt(0).toUpperCase() + String(value ?? "").slice(1).toLowerCase()];
  if (![Rating.Again, Rating.Hard, Rating.Good, Rating.Easy].includes(rating)) throw new Error("Rating review tidak valid.");
  return rating;
}

export function nextCardState(previous, { rating, now, itemId, skill }) {
  const when = toDate(now);
  const base = previous ?? initialCardState(itemId, skill, when);
  if (base.algorithmVersion !== ALGORITHM_VERSION) throw new Error("Versi sumber jadwal berbeda. Sinkronisasi diperlukan.");
  if (base.fullCardState.last_review && toDate(base.fullCardState.last_review) > when) throw new Error("Waktu review lebih awal dari review sebelumnya.");
  const result = scheduler.next(base.fullCardState, when, normalizeRating(rating));
  const fullCardState = cardSnapshot(result.card);
  return {
    ...base, dueAt: fullCardState.due, fullCardState,
    rowVersion: Number(base.rowVersion ?? 0) + 1,
  };
}

export function dueCards(state, now) {
  const cutoff = toDate(now).getTime();
  return Object.values(state?.cards ?? {})
    .filter(card => Number.isFinite(Date.parse(card.dueAt)) && Date.parse(card.dueAt) <= cutoff)
    .sort((a,b) => Date.parse(a.dueAt) - Date.parse(b.dueAt)
      || (a.skill === b.skill ? 0 : a.skill === "recognition" ? -1 : 1)
      || a.cardKey.localeCompare(b.cardKey));
}

/**
 * Prioritize overdue cards, one independently tested skill per item in a
 * session. After a review shows feedback, testing another skill of the same
 * item would no longer be independent. It remains due for the next session.
 */
export function buildPlan(pack, state, {mode = "daily", unitId, newCap = state?.profile?.newCap ?? 5, now} = {}) {
  const all = flattenItems(pack);
  const scope = mode === "unit" ? all.filter(item => item.unitId === unitId) : all;
  const lookup = new Map(scope.map(item => [item.id, item]));
  const steps = [];
  const reviewedItems = new Set();
  const due = dueCards(state, now).filter(card => lookup.has(card.itemId));
  const reviewLimit = Math.max(4, Math.min(20, Math.round((state?.profile?.minutes ?? 25) * .65)));
  for (const card of due) {
    if (steps.length >= reviewLimit || reviewedItems.has(card.itemId)) continue;
    const item = lookup.get(card.itemId);
    steps.push(makeStep(item, card.skill, "review", steps.length));
    reviewedItems.add(item.id);
  }
  if (mode === "review") return steps;

  const taughtItems = new Set(Object.values(state?.cards ?? {}).map(card => card.itemId));
  // Brief corrective retrieval when a known, non-overdue item has repeatedly
  // caused trouble. Never expose answers before its independently due review.
  if (mode === "daily") {
    const dueItemIds = new Set(due.map(card => card.itemId));
    const errors = summarize(state, now).errors.filter(error =>
      error.count >= 2 && taughtItems.has(error.itemId) && !dueItemIds.has(error.itemId)
      && lookup.has(error.itemId));
    const seenErrors = new Set();
    for (const error of errors) {
      if (seenErrors.size >= 2 || seenErrors.has(error.itemId)) continue;
      steps.push({...makeStep(lookup.get(error.itemId), error.skill, "practice", steps.length), reason: "error-bank"});
      seenErrors.add(error.itemId);
    }
  }
  // Backlog cap: learning is paused when distinct overdue work cannot fit.
  const distinctDueCount = new Set(due.map(card => card.itemId)).size;
  const capped = distinctDueCount > reviewLimit ? 0 : Math.max(0, Math.min(5, Number(newCap) || 0));
  const intro = scope.filter(item => !taughtItems.has(item.id)).slice(0, capped);
  for (const item of intro) {
    steps.push(makeStep(item, "recognition", "learn", steps.length));
    for (const skill of skills) steps.push(makeStep(item, skill, "practice", steps.length));
  }
  // Revisit an already known unit only as practice if there is no due work.
  if (mode === "unit" && steps.length === 0 && scope.length) {
    for (const item of scope.filter(item => taughtItems.has(item.id)).slice(0, 10)) {
      steps.push(makeStep(item, "recall", "practice", steps.length));
    }
  }
  return steps;
}

function chooseRating(correct, rating) {
  if (!correct) return Rating.Again;
  if (rating == null || rating === "") return Rating.Good;
  const requested = normalizeRating(rating);
  // A correct answer must use Hard/Good/Easy; Again is reserved for failed recall.
  return requested === Rating.Again ? Rating.Hard : requested;
}

function isSameRequest(attempt, step, answer, usedHint, rating) {
  return attempt.stepId === step.id
    && attempt.itemId === step.itemId
    && attempt.answer === String(answer ?? "")
    && attempt.usedHint === Boolean(usedHint)
    && (attempt.requestedRating ?? null) === (rating == null || rating === "" ? null : String(rating));
}

/**
 * Commit one immutable local attempt, update an eligible FSRS review/card, and
 * advance the plan atomically as a single pure snapshot. The data adapter still
 * must persist with server-side owner and revision checks.
 */
export function processStep(state, step, {
  answer = "", usedHint = false, rating, now, requestId, item, pack,
} = {}) {
  if (!requestId || typeof requestId !== "string") throw new Error("ID percobaan wajib diisi untuk mencegah duplikasi.");
  const old = (state.attempts ?? []).find(attempt => attempt.id === requestId);
  if (old) {
    if (!isSameRequest(old, step, answer, usedHint, rating)) throw new Error("ID percobaan telah dipakai untuk jawaban lain.");
    return { state, feedback: old.feedback, duplicate: true };
  }
  const target = item ?? getItem(pack, step.itemId);
  if (!target || target.id !== step.itemId) throw new Error("Konten soal tidak ditemukan.");
  const session = state.session;
  if (!session || session.status !== "active"
    || session.steps?.[session.index]?.id !== step.id) throw new Error("Sesi telah berubah. Muat ulang langkah saat ini.");
  const canonicalStep = session.steps[session.index];
  if (canonicalStep.itemId !== step.itemId || canonicalStep.cardKey !== step.cardKey
    || canonicalStep.phase !== step.phase || canonicalStep.skill !== step.skill) throw new Error("Langkah sesi tidak cocok.");

  const timestamp = toDate(now);
  const next = clone(state);
  next.cards ??= {};
  next.attempts ??= [];
  next.reviews ??= [];
  const previous = next.cards[step.cardKey];
  const firstInSession = !next.attempts.some(a => a.sessionId === session.id && a.itemId === target.id);
  const delayedDue = previous && Date.parse(previous.dueAt) <= timestamp.getTime();
  let classification, graded = {correct: null, expected: null}, selectedRating = null;
  if (step.phase === "learn") {
    classification = "learn";
    for (const skill of skills) {
      const cardKey = `${target.id}:${skill}`;
      if (!next.cards[cardKey]) next.cards[cardKey] = initialCardState(target.id, skill, timestamp);
    }
  } else {
    graded = gradeAnswer(target, step.skill, answer);
    classification = usedHint ? "assisted" : step.phase === "review" && firstInSession && delayedDue ? "cold" : "practice";
    if (classification === "cold") selectedRating = chooseRating(graded.correct, rating);
  }

  let scheduled = false;
  if (selectedRating !== null) {
    const updated = nextCardState(previous, {rating: selectedRating, now: timestamp, itemId: target.id, skill: step.skill});
    next.cards[step.cardKey] = updated;
    next.reviews.push({
      id: requestId + ":review", attemptId: requestId, cardKey: step.cardKey,
      itemId: target.id, rating: selectedRating, beforeState: clone(previous),
      afterState: clone(updated), reviewedAt: timestamp.toISOString(),
    });
    scheduled = true;
  }
  const feedback = {
    classification, correct: graded.correct, expected: graded.expected,
    explanation: target.explanation ?? "", scheduled, rating: selectedRating,
    nextDue: scheduled ? next.cards[step.cardKey].dueAt : null,
  };
  next.attempts.push({
    id: requestId, sessionId: session.id, stepId: step.id, itemId: target.id,
    cardKey: step.cardKey, skill: step.skill, phase: step.phase, classification,
    correct: graded.correct, answer: String(answer ?? ""), expected: graded.expected,
    usedHint: Boolean(usedHint), requestedRating: rating == null || rating === "" ? null : String(rating),
    errorTag: graded.correct === false ? target.errorTag ?? target.kind ?? "recall" : null,
    submittedAt: timestamp.toISOString(), feedback,
  });
  next.session.index += 1;
  if (next.session.index >= next.session.steps.length) {
    next.session.status = "complete";
    next.session.completedAt = timestamp.toISOString();
    next.completedSessions = (next.completedSessions ?? 0) + 1;
  }
  next.revision = Number(next.revision ?? 0) + 1;
  return { state: next, feedback, duplicate: false };
}

export function summarize(state, now) {
  const attempts = (state?.attempts ?? []).filter(attempt => attempt.classification !== "learn");
  const cold = attempts.filter(attempt => attempt.classification === "cold");
  const errorsByKey = new Map();
  for (const attempt of attempts) {
    if (attempt.correct !== false) continue;
    const key = `${attempt.itemId}:${attempt.skill}`;
    const entry = errorsByKey.get(key) ?? {itemId: attempt.itemId, skill: attempt.skill, count: 0, coldCount: 0, errorTag: attempt.errorTag};
    entry.count += 1;
    if (attempt.classification === "cold") entry.coldCount += 1;
    errorsByKey.set(key, entry);
  }
  return {
    due: dueCards(state, now).length,
    learned: new Set(Object.values(state?.cards ?? {}).map(card => card.itemId)).size,
    attempted: attempts.length,
    coldCorrect: cold.filter(attempt => attempt.correct === true).length,
    coldTotal: cold.length,
    assistedTotal: attempts.filter(attempt => attempt.classification === "assisted").length,
    practiceTotal: attempts.filter(attempt => attempt.classification === "practice").length,
    errors: [...errorsByKey.values()].sort((a,b) => b.coldCount - a.coldCount || b.count - a.count || a.itemId.localeCompare(b.itemId)),
    completedSessions: state?.completedSessions ?? 0,
  };
}
