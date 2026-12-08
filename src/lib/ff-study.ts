// Copied unchanged from the Fast Forward app (SteeleBroz/fast-forward-grade-5-reading lib/study.ts, commit d7b2ff7).
// If the prompt or checker changes there, copy it here again.
// Study Packs: shared logic for the parent import flow and the learner study engine.
// The AI work happens in ChatGPT. This file builds the prompt, checks the pasted pack,
// schedules missions across weekdays, and picks question versions during a session.

export type QType = 'multiple_choice' | 'true_false' | 'word_bank' | 'matching' | 'order' | 'select_all';
export const QTYPES: QType[] = ['multiple_choice', 'true_false', 'word_bank', 'matching', 'order', 'select_all'];
export type AnswerKeyRow = { number: string; question: string; answer: string; source: string; his_answer: string; note: string };

export type StudyPack = { id: string; learner_id: string; subject: string; title: string; test_date: string; check_notes: string[]; created_at: string; format?: number; answer_key_report?: AnswerKeyRow[]; archived_at?: string | null };
export type StudyLesson = { id: string; pack_id: string; title: string; sort_order: number; guide_number?: string | null };
export type StudyFact = { id: string; pack_id: string; lesson_id: string; prompt: string; answer: string; tip: string | null; sort_order: number };
export type StudyQuestion = { id: string; pack_id: string; qtype: QType; question: string; choices: unknown; fact_ids: string[]; sort_order: number; style?: string | null };
export type StudyMission = { id: string; pack_id: string; mission_index: number; scheduled_date: string; kind: 'lesson' | 'review' | 'practice_test'; title: string; fact_ids: string[]; completed_at: string | null };
export type FactProgress = { learner_id: string; fact_id: string; pack_id: string; correct_count: number; wrong_count: number; streak_versions: string[]; mastered_at: string | null; last_seen_at: string | null };
export type BonusAssignment = { id: string; pack_id: string; learner_id: string; minutes: number; due_date: string; created_at: string; completed_at: string | null };
export type SessionLog = { id: string; learner_id: string; pack_id: string; kind: string; mission_id: string | null; started_at: string; completed_at: string | null; active_seconds: number; correct: number; total: number ; missed_fact_ids?: string[]; fix_for?: string | null; fix_required?: boolean };
export type StudyFlashcard = { id: string; learner_id: string; pack_id: string | null; front: string; back: string; last_mark: 'needs_study' | 'know_it' | null; made_by_kid?: boolean; created_at: string };

export const SUBJECTS = ['Social Studies', 'Science', 'Math', 'Reading / ELA', 'Spelling', 'Other'];
export const CHATGPT_URL = 'https://chatgpt.com/';

// ---------- dates (local time, weekdays only for planning) ----------
export function localISO(d = new Date()) {
  const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function parseISO(value: string) { const [y, m, d] = value.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); }
export function isWeekend(value: string) { const day = parseISO(value).getDay(); return day === 0 || day === 6; }
export function addDays(value: string, n: number) { const d = parseISO(value); d.setDate(d.getDate() + n); return localISO(d); }
export function dayLabel(value: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', opts).format(parseISO(value));
}
/** Weekdays from today up to (not including) the test date. Weekends are never counted in the plan. */
export const FULL_REVIEW_TITLE = 'Full Review: whole study guide';

export function planDays(today: string, testDate: string) {
  const days: string[] = [];
  for (let d = today; d < testDate && days.length < 40; d = addDays(d, 1)) if (!isWeekend(d)) days.push(d);
  return days.length ? days : [today];
}
export function weekdaysLeft(today: string, testDate: string) {
  let n = 0; for (let d = today; d < testDate && n < 60; d = addDays(d, 1)) if (!isWeekend(d)) n++; return n;
}

// ---------- ids ----------
export function uuid() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); });
}
export function shuffle<T>(items: T[]) { const a = [...items]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const norm = (s: unknown) => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

// ---------- prompts ----------
export function buildStudyPrompt(o: { name: string; grade: number; subject: string; testDate: string }) {
  const when = dayLabel(o.testDate, { weekday: 'long', month: 'long', day: 'numeric' });
  return `I'm attaching photos of my son's ${o.subject} study guide. ${o.name} is in grade ${o.grade} and has ADHD with a 504 plan (questions read aloud, extra time). His test is on ${when}. His teacher uses multiple choice, fill-in-the-blank, matching, and written questions.

He will study in a tap-only practice app, so he never types or writes. Please turn the study guide into a study pack for that app.

How to build it:
1. Shrink the guide into 2 to 5 small lessons (for example: Vocabulary, a group of people, a group of events).
2. In each lesson, list the key facts. Each fact has a short "prompt" (a word, name, place, or idea) and a simple "answer" in kid-friendly words, 12 words or fewer. Add an optional short memory "tip" when it really helps.
3. Cover everything on the study guide. Don't add things that aren't on it.
4. Write 3 or 4 DIFFERENT versions of a question for every fact, using a mix of these types:
   - "multiple_choice": 4 choices, all believable, taken from the same lesson when possible
   - "true_false"
   - "word_bank": a sentence with ____ for the missing word, plus 4 word choices
   - "matching": 3 to 6 pairs from one lesson (each pair points to its fact)
   - "order": only when the guide has a real sequence (timeline, steps)
   Ask in different directions too (give the word and ask the meaning, then give the meaning and ask the word).
5. The "answer" of a multiple_choice or word_bank question must exactly match one of its choices.
6. Make one flashcard per fact.
7. In "check_with_notes", list anything I should double-check against his class notes (unclear handwriting, missing pages, things the teacher may stress).

Reply with ONLY one code block in exactly this JSON format, nothing before or after it:

\`\`\`json
{
  "format": "study-pack-v1",
  "title": "Short test title",
  "lessons": [
    { "title": "Vocabulary", "facts": [
      { "id": "F1", "prompt": "Merchant", "answer": "Someone who buys and sells goods", "tip": "Merchants make money from trade" }
    ] }
  ],
  "questions": [
    { "type": "multiple_choice", "facts": ["F1"], "question": "What is a merchant?", "choices": ["Someone who buys and sells goods", "A sailor who finds new lands", "A tool that shows direction", "A Spanish conqueror"], "answer": "Someone who buys and sells goods" },
    { "type": "true_false", "facts": ["F1"], "question": "A merchant is someone who buys and sells goods.", "answer": true },
    { "type": "word_bank", "facts": ["F1"], "question": "A ____ buys and sells goods.", "choices": ["merchant", "missionary", "ally", "conquistador"], "answer": "merchant" },
    { "type": "matching", "question": "Match each word to its meaning.", "pairs": [ { "fact": "F1", "left": "Merchant", "right": "Buys and sells goods" } ] },
    { "type": "order", "facts": ["F2", "F3", "F4"], "question": "Put these in order, first to last.", "items": ["First event", "Second event", "Third event"] }
  ],
  "flashcards": [ { "front": "Merchant", "back": "Someone who buys and sells goods" } ],
  "check_with_notes": ["Example: page 2 was blurry near the bottom"]
}
\`\`\``;
}

/** Study pack v2: built around the paper study guide, numbered to match it, in the teacher's question styles. */
export function buildStudyPromptV2(o: { name: string; grade: number; subject: string; testDate: string }) {
  const when = dayLabel(o.testDate, { weekday: 'long', month: 'long', day: 'numeric' });
  return `I'm attaching photos of ${o.name}'s ${o.subject} study guide, and his teacher's class notes if I have them. The study guide might be his filled-in copy, a blank copy, or the teacher's answer key. ${o.name} is in grade ${o.grade} and has ADHD with a 504 plan (questions read aloud, extra time). His test is on ${when}.

His teacher's tests follow the study guide almost exactly. Each study guide question becomes one or two test questions, asked in a slightly different way. So the goal is NOT a giant quiz. The goal is to know every study guide answer cold.

He studies in a tap-only app, so he never types or writes. He studies 10 to 15 minutes a day: Study 1st Half and Study 2nd Half are about 7 minutes each, and the Full Review is about 12 minutes. So keep it small:
- Aim for about 30 facts for the whole guide (a vocab list can use 2 per word). Combine small details into one fact when the test would ask them together.
- Write questions the way his teacher's Google Forms tests ask them (see STEP C).

STEP A: Make the answer key
Answer every study guide question, in the same order and with the same numbers as the paper.
- Use this order of trust: the teacher's answer key or class notes first, then the textbook pages listed on the guide, then ${o.name}'s written answers (check them), and only then your own grade ${o.grade} knowledge.
- If his answer is incomplete, fill in what's missing. If it's wrong, fix it. Write answers in simple grade ${o.grade} words.
- For each answer, set "source" to one of: "teacher_key", "notes", "his_answer_checked", "fixed", "filled_in", "not_in_notes". Use "not_in_notes" when you had to answer from your own knowledge, so I can double-check it.
- Put what he wrote in "his_answer" (or "" if blank or not given), and a short reason in "note" when you changed or added something.

STEP B: Turn each study guide question into a study item
- Each study guide question is one item, with the same number as the paper ("number": "6").
- Inside each item, list the facts he must know. A list question (like "describe each organ") gets one fact per part. A steps question gets one fact per step, in order.
- Each fact has a short "prompt" (the word, part, or idea) and an "answer" in kid-friendly words, 15 words or fewer, plus an optional short memory "tip" when it really helps.
- Cover everything on the study guide. Don't add anything that isn't on it.

STEP C: Write the questions the way his teacher does
Write about 2 questions per fact: one plain question, and one story or applied question (use a kid's name, like "Mia scrapes her knee. What happens first?"). Mix in these teacher styles:
- "multiple_choice" with 4 believable choices from the same unit. Some should be "Which is NOT...", "Which statement is TRUE...", or "Which BEST explains...".
- "select_all": "Select all that apply" with 4 to 6 choices and 2 or more right answers.
- "true_false".
- "matching": a grid for list questions, 3 to 7 pairs, each pair points to its fact. Use matching to cover several facts in one question, for example each colony to why it was settled, or each colony to its founder.
- "order": for every steps question, put the steps in order.
- Story and diagram problems, like the teacher's: "Sandy connected the wire to the battery but the bulb did not light. What is the most likely reason?" or "Bulb A burns out in a parallel circuit. What happens to bulb C?"
- If the guide asks him to label a map, turn it into multiple choice or matching with location clues (for example "Which Southern colony is farthest south?").
- Use "Which is NOT..." at least twice when the subject is social studies or science, because those trip him up.
Set "style" on each question to one of: "plain", "story", "not", "true_statement", "best", "select_all", "true_false", "matching", "order". Use "word_bank" as the type for a fill-in-the-blank sentence with ____ and 4 word choices (for a vocab list, every word on the list).
Every question gets a "why": one short sentence a grade ${o.grade} kid understands, explaining the right answer.
The "answer" of a multiple_choice question must exactly match one of its choices. The "answers" of a select_all question must each exactly match one of its choices.

IF THE STUDY GUIDE IS A VOCABULARY LIST
He needs to know what each word means AND how to use it in a sentence.
- In Step A, answer each word with its meaning in easy grade 4 to 5 words, plus one short example sentence a grade 4 to 5 kid would say. Keep every meaning the guide gives (for example, both meanings of a word), and mention any synonyms the guide lists.
- In Step B, each word is one item with exactly 2 facts: "prompt": "Heaved means" with the easy meaning as the answer, and "prompt": "Heaved in a sentence" with the example sentence as the answer.
- In Step C, write 4 questions per word: "What does ___ mean?", a story question where a kid does the word ("Jayden used all his strength to lift the giant pumpkin. What did he do?"), "Which sentence uses ___ correctly?" with 1 correct sentence and 3 sentences that misuse the word, and a "word_bank" fill-in-the-blank sentence. His teacher's vocab quiz is a sentence with a blank and EVERY word on the list as the choices (A to J), so each word_bank question must list all of the words on the list as its choices. Add matching questions of 5 words each, word to meaning.
- Never use hard words inside a meaning. If the guide's definition uses a hard word, explain it in easy words.

Also make one flashcard per fact, and in "check_with_notes" list anything I should double-check (blurry photos, answers you weren't sure about).

Reply with ONLY one code block in exactly this JSON format, nothing before or after it:

\`\`\`json
{
  "format": "study-pack-v2",
  "title": "Human Body",
  "answer_key": [
    { "number": "6", "question": "Describe the job of each organ.", "answer": "Liver: makes bile and filters toxins. Heart: pumps blood.", "source": "fixed", "his_answer": "Liver cleans blood", "note": "Added that the liver makes bile" }
  ],
  "items": [
    { "number": "6", "title": "Organs", "facts": [
      { "id": "F1", "prompt": "Liver", "answer": "Makes bile and filters toxins out of the body", "tip": "Liver = filter" }
    ] }
  ],
  "questions": [
    { "type": "multiple_choice", "style": "plain", "facts": ["F1"], "question": "What is a job of the liver?", "choices": ["Makes bile and filters toxins", "Pumps blood", "Forms urine", "Absorbs water"], "answer": "Makes bile and filters toxins", "why": "The liver is the body's filter and it also makes bile." },
    { "type": "select_all", "style": "select_all", "facts": ["F1", "F2"], "question": "Select all the jobs of the liver.", "choices": ["Makes bile", "Filters toxins", "Pumps blood", "Forms urine"], "answers": ["Makes bile", "Filters toxins"], "why": "The liver makes bile and filters toxins." },
    { "type": "true_false", "style": "true_false", "facts": ["F1"], "question": "The liver pumps blood through the body.", "answer": false, "why": "The heart pumps blood. The liver filters toxins." },
    { "type": "matching", "style": "matching", "question": "Match each organ to its job.", "pairs": [ { "fact": "F1", "left": "Liver", "right": "Makes bile, filters toxins" } ], "why": "Each organ has its own job." },
    { "type": "order", "style": "order", "facts": ["F5", "F6", "F7"], "question": "Put the steps in order, first to last.", "items": ["First step", "Second step", "Third step"], "why": "This is the order the steps happen." }
  ],
  "flashcards": [ { "front": "Liver", "back": "Makes bile and filters toxins" } ],
  "check_with_notes": ["Example: #3 was hard to read in the photo"]
}
\`\`\``;
}

export function buildCheckWorkPrompt(o: { name: string; grade: number }) {
  return `I'm attaching photos of ${o.name}'s finished assignment. He's in grade ${o.grade} and has ADHD. I want to make sure his work is correct before he turns it in, but I want HIM to fix his own mistakes.

Please:
1. Check every answer, one question at a time.
2. For each answer that looks wrong or incomplete, tell me the question number, what's off, and a short hint I can give him so he can fix it himself. Don't rewrite his answer and don't give the final answer unless I ask.
3. If you can't read something, or you're not sure, say so instead of guessing.
4. List the questions that look correct so we can skip them.
5. End with a short summary of any patterns, like a skill he keeps missing, in 2 or 3 sentences.

Keep it short and easy to scan.`;
}

export function fixItMessage(errors: string[]) {
  return `The study app couldn't import this pack. Please fix these problems and send the complete corrected pack again, in one json code block, using the exact same format:\n${errors.map(e => `- ${e}`).join('\n')}`;
}

// ---------- parse + validate a pasted pack ----------
export type DraftFact = { ref: string; prompt: string; answer: string; tip: string };
export type DraftLesson = { title: string; facts: DraftFact[]; guideNumber?: string };
export type DraftQuestion = { type: QType; question: string; facts: string[]; style?: string; why?: string; answers?: string[]; choices?: string[]; answer?: string; pairs?: { fact: string; left: string; right: string }[]; items?: string[] };
export type DraftPack = { title: string; format: 1 | 2; answerKey: AnswerKeyRow[]; lessons: DraftLesson[]; questions: DraftQuestion[]; flashcards: { front: string; back: string }[]; checkNotes: string[] };
export type ParseResult = { pack: DraftPack | null; errors: string[]; warnings: string[] };

function extractJson(text: string): unknown {
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1];
  const start = t.indexOf('{'); const end = t.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('no json');
  t = t.slice(start, end + 1).replace(/[\u201C\u201D]/g, '"').replace(/,\s*([}\]])/g, '$1');
  return JSON.parse(t);
}
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');

export function parsePack(text: string): ParseResult {
  const errors: string[] = []; const warnings: string[] = [];
  let raw: Record<string, unknown>;
  try { raw = extractJson(text) as Record<string, unknown>; }
  catch { return { pack: null, errors: ["This doesn't look like a complete study pack. In ChatGPT, tap the Copy button on the code block and paste the whole thing here."], warnings }; }
  if (!raw || typeof raw !== 'object') return { pack: null, errors: ['The pasted pack is empty.'], warnings };

  const v2 = str(raw.format) === 'study-pack-v2' || Array.isArray(raw.items);
  const lessonsRaw = v2 ? (Array.isArray(raw.items) ? raw.items : []) : Array.isArray(raw.lessons) ? raw.lessons : [];
  if (!lessonsRaw.length) errors.push(v2 ? 'The pack has no study guide items.' : 'The pack has no lessons.');
  const refs = new Set<string>(); let auto = 1;
  const lessons: DraftLesson[] = lessonsRaw.map((l, li) => {
    const lesson = (l || {}) as Record<string, unknown>;
    const facts = (Array.isArray(lesson.facts) ? lesson.facts : []).map((f, fi) => {
      const fact = (f || {}) as Record<string, unknown>;
      let ref = str(fact.id) || `AUTO${auto++}`;
      if (refs.has(ref)) { errors.push(`Fact id "${ref}" is used more than once. Every fact needs its own id.`); ref = `${ref}_${li}_${fi}`; }
      refs.add(ref);
      const prompt = str(fact.prompt); const answer = str(fact.answer);
      if (!prompt || !answer) errors.push(`Lesson ${li + 1}, fact ${fi + 1} is missing its prompt or answer.`);
      return { ref, prompt, answer, tip: str(fact.tip) };
    });
    const guideNumber = v2 ? str(lesson.number) || String(li + 1) : undefined;
    if (!facts.length) errors.push(`${v2 ? `Study guide #${guideNumber}` : `Lesson ${li + 1}`} ("${str(lesson.title) || 'untitled'}") has no facts.`);
    return { title: str(lesson.title) || (v2 ? `Question ${guideNumber}` : `Lesson ${li + 1}`), facts, guideNumber };
  });

  const questions: DraftQuestion[] = [];
  const qRaw = Array.isArray(raw.questions) ? raw.questions : [];
  if (!qRaw.length) errors.push('The pack has no questions.');
  qRaw.forEach((q, qi) => {
    const item = (q || {}) as Record<string, unknown>; const n = qi + 1;
    const type = str(item.type) as QType; const question = str(item.question);
    const facts = (Array.isArray(item.facts) ? item.facts : []).map(str).filter(Boolean);
    const bad = facts.filter(f => !refs.has(f));
    const style = str(item.style) || undefined; const why = str(item.why) || undefined;
    if (!QTYPES.includes(type)) { errors.push(`Question ${n} has an unknown type "${str(item.type)}".`); return; }
    if (!question) { errors.push(`Question ${n} has no question text.`); return; }
    if (bad.length) { errors.push(`Question ${n} points to fact id(s) that don't exist: ${bad.join(', ')}.`); return; }
    if (type === 'multiple_choice' || type === 'word_bank') {
      const choices = (Array.isArray(item.choices) ? item.choices : []).map(str).filter(Boolean);
      const answer = str(item.answer);
      if (choices.length < 2) { errors.push(`Question ${n} needs at least 2 choices.`); return; }
      if (new Set(choices.map(norm)).size !== choices.length) { errors.push(`Question ${n} has the same choice listed twice.`); return; }
      const match = choices.find(c => norm(c) === norm(answer));
      if (!match) { errors.push(`Question ${n}: the answer "${answer}" isn't exactly one of its choices.`); return; }
      if (!facts.length) { errors.push(`Question ${n} isn't linked to a fact.`); return; }
      questions.push({ type, question, facts, choices, answer: match, style, why });
    } else if (type === 'select_all') {
      const choices = (Array.isArray(item.choices) ? item.choices : []).map(str).filter(Boolean);
      const answersRaw = (Array.isArray(item.answers) ? item.answers : Array.isArray(item.answer) ? item.answer : []).map(str).filter(Boolean);
      if (choices.length < 3) { errors.push(`Question ${n} (select all) needs at least 3 choices.`); return; }
      if (new Set(choices.map(norm)).size !== choices.length) { errors.push(`Question ${n} has the same choice listed twice.`); return; }
      const answers = answersRaw.map(a => choices.find(c => norm(c) === norm(a)));
      if (!answers.length || answers.some(a => !a)) { errors.push(`Question ${n} (select all): every answer in "answers" must exactly match one of its choices.`); return; }
      if (!facts.length) { errors.push(`Question ${n} isn't linked to a fact.`); return; }
      questions.push({ type, question, facts, choices, answers: Array.from(new Set(answers as string[])), style, why });
    } else if (type === 'true_false') {
      const a = item.answer; const v = typeof a === 'boolean' ? a : norm(a) === 'true' ? true : norm(a) === 'false' ? false : null;
      if (v === null) { errors.push(`Question ${n} (true/false) needs an answer of true or false.`); return; }
      if (!facts.length) { errors.push(`Question ${n} isn't linked to a fact.`); return; }
      questions.push({ type, question, facts, answer: v ? 'True' : 'False', style, why });
    } else if (type === 'matching') {
      const pairs = (Array.isArray(item.pairs) ? item.pairs : []).map(p => { const pr = (p || {}) as Record<string, unknown>; return { fact: str(pr.fact), left: str(pr.left), right: str(pr.right) }; });
      if (pairs.length < 2) { errors.push(`Question ${n} (matching) needs at least 2 pairs.`); return; }
      if (pairs.some(p => !p.left || !p.right)) { errors.push(`Question ${n} (matching) has a pair missing a side.`); return; }
      if (new Set(pairs.map(p => norm(p.left))).size !== pairs.length || new Set(pairs.map(p => norm(p.right))).size !== pairs.length) { errors.push(`Question ${n} (matching) repeats an item. Each side must be different.`); return; }
      const badPair = pairs.filter(p => p.fact && !refs.has(p.fact));
      if (badPair.length) { errors.push(`Question ${n} (matching) points to fact id(s) that don't exist: ${badPair.map(p => p.fact).join(', ')}.`); return; }
      if (pairs.every(p => !p.fact)) { errors.push(`Question ${n} (matching) pairs aren't linked to facts.`); return; }
      questions.push({ type, question, facts: Array.from(new Set(pairs.map(p => p.fact).filter(Boolean))), pairs, style, why });
    } else {
      const items = (Array.isArray(item.items) ? item.items : []).map(str).filter(Boolean);
      if (items.length < 2) { errors.push(`Question ${n} (order) needs at least 2 items.`); return; }
      if (new Set(items.map(norm)).size !== items.length) { errors.push(`Question ${n} (order) repeats an item.`); return; }
      if (!facts.length) { errors.push(`Question ${n} isn't linked to a fact.`); return; }
      questions.push({ type, question, facts, items, style, why });
    }
  });

  const allFacts = lessons.flatMap(l => l.facts);
  const coverage = new Map<string, number>(); questions.forEach(q => q.facts.forEach(f => coverage.set(f, (coverage.get(f) || 0) + 1)));
  const none = allFacts.filter(f => !coverage.get(f.ref)); const one = allFacts.filter(f => coverage.get(f.ref) === 1);
  if (none.length) errors.push(`These facts have no questions: ${none.slice(0, 8).map(f => f.prompt || f.ref).join(', ')}${none.length > 8 ? '…' : ''}. Every fact needs ${v2 ? 'about 2 questions' : '3 or 4 question versions'}.`);
  if (one.length && !v2) warnings.push(`${one.length} fact${one.length === 1 ? ' has' : 's have'} only one question version, so retakes will repeat it.`);

  let flashcards = (Array.isArray(raw.flashcards) ? raw.flashcards : []).map(c => { const card = (c || {}) as Record<string, unknown>; return { front: str(card.front), back: str(card.back) }; }).filter(c => c.front && c.back);
  if (!flashcards.length) { flashcards = allFacts.filter(f => f.prompt && f.answer).map(f => ({ front: f.prompt, back: f.answer })); if (allFacts.length) warnings.push('No flashcards were included, so one was made for each fact.'); }
  const checkNotes = (Array.isArray(raw.check_with_notes) ? raw.check_with_notes : []).map(str).filter(Boolean);
  const title = str(raw.title) || 'Study pack';
  const answerKey: AnswerKeyRow[] = v2 ? (Array.isArray(raw.answer_key) ? raw.answer_key : []).map((r, i) => {
    const row = (r || {}) as Record<string, unknown>;
    return { number: str(row.number) || String(i + 1), question: str(row.question), answer: str(row.answer), source: str(row.source) || 'not_in_notes', his_answer: str(row.his_answer), note: str(row.note) };
  }).filter(r => r.question || r.answer) : [];
  if (v2 && !answerKey.length) warnings.push('No answer key was included, so you can’t compare it to his study guide. You can still approve the pack.');
  return { pack: errors.length ? null : { title, format: v2 ? 2 : 1, answerKey, lessons, questions, flashcards, checkNotes }, errors: errors.slice(0, 12), warnings };
}

// ---------- build the import payload + weekday mission plan ----------
export type PlannedMission = { id: string; mission_index: number; scheduled_date: string; kind: StudyMission['kind']; title: string; fact_ids: string[]; skip?: boolean };
export const HALF_TITLES = ['Study 1st half', 'Study 2nd half'] as const;
/** Size of one run, so a day of study stays at 10 to 15 minutes. */
export const RUN_LIMITS = { half: 12, retries: 4, review: 20, fixIt: 8 } as const;

/** Every calendar day from today up to (not including) the test. Weekends count, since Full Review is every day. */
export function allDays(today: string, testDate: string) {
  const days: string[] = [];
  for (let d = today; d < testDate && days.length < 40; d = addDays(d, 1)) days.push(d);
  return days.length ? days : [today];
}
export function daysUntil(today: string, testDate: string) {
  return Math.round((parseISO(testDate).getTime() - parseISO(today).getTime()) / 86400000);
}

/** Split study items in order into two halves with about the same number of facts. */
export function splitHalves<T>(groups: T[], size: (g: T) => number): [T[], T[]] {
  if (groups.length < 2) return [groups, []];
  const total = groups.reduce((n, g) => n + size(g), 0);
  let best = 1; let bestDiff = Infinity; let run = 0;
  for (let i = 1; i < groups.length; i++) { run += size(groups[i - 1]); const diff = Math.abs(total / 2 - run); if (diff < bestDiff) { bestDiff = diff; best = i; } }
  return [groups.slice(0, best), groups.slice(best)];
}

export function buildImport(draft: DraftPack, subject: string, testDate: string, today = localISO(), opts: { skipLearn?: boolean; replacePackId?: string | null } = {}) {
  const packId = uuid();
  const refToId = new Map<string, string>();
  const lessons = draft.lessons.map((l, i) => ({ id: uuid(), title: l.title, sort_order: i, facts: l.facts, guide_number: l.guideNumber || null }));
  const facts = lessons.flatMap(l => l.facts.map((f, i) => { const id = uuid(); refToId.set(f.ref, id); return { id, lesson_id: l.id, prompt: f.prompt, answer: f.answer, tip: f.tip, sort_order: i }; }));
  const questions = draft.questions.map((q, i) => {
    const id = uuid(); const fact_ids = q.facts.map(r => refToId.get(r)).filter(Boolean) as string[];
    const base = { id, qtype: q.type, question: q.question, fact_ids, sort_order: i, style: q.style || null };
    const why = q.why ? { why: q.why } : {};
    if (q.type === 'multiple_choice' || q.type === 'word_bank') return { ...base, choices: q.choices, answer_key: { value: q.answer, ...why } };
    if (q.type === 'select_all') return { ...base, choices: q.choices, answer_key: { values: q.answers, ...why } };
    if (q.type === 'true_false') return { ...base, choices: ['True', 'False'], answer_key: { value: q.answer, ...why } };
    if (q.type === 'matching') {
      const pairs = (q.pairs || []).map(p => ({ left: p.left, right: p.right, fact: p.fact ? refToId.get(p.fact) || null : null }));
      return { ...base, choices: { left: pairs.map(p => p.left), right: shuffle(pairs.map(p => p.right)) }, answer_key: { pairs, ...why } };
    }
    const items = q.items || []; let mixed = shuffle(items); let guard = 0;
    while (items.length > 1 && mixed.every((x, k) => x === items[k]) && guard++ < 10) mixed = shuffle(items);
    return { ...base, choices: { items: mixed }, answer_key: { order: items, ...why } };
  });

  const allIds = facts.map(f => f.id);
  const missions: PlannedMission[] = [];
  const push = (date: string, kind: PlannedMission['kind'], title: string, ids: string[], skip = false) => missions.push({ id: uuid(), mission_index: missions.length, scheduled_date: date, kind, title, fact_ids: ids, skip });
  let days: string[];

  if (draft.format === 2) {
    // Learn it in two halves, then Full Review every day until the test.
    days = allDays(today, testDate);
    const groups = lessons.map(l => facts.filter(f => f.lesson_id === l.id).map(f => f.id));
    let halves: string[][];
    if (groups.length >= 2) { const [a, b] = splitHalves(groups, g => g.length); halves = [a.flat(), b.flat()]; }
    else { const ids = groups[0] || []; const mid = Math.ceil(ids.length / 2); halves = [ids.slice(0, mid), ids.slice(mid)]; }
    const skip = !!opts.skipLearn;
    const learnDays = skip ? [days[0], days[0]] : days.length >= 3 ? [days[0], days[1]] : [days[0], days[0]];
    halves.forEach((ids, i) => { if (ids.length) push(learnDays[i], 'lesson', HALF_TITLES[i], ids, skip); });
    const firstReview = skip ? 0 : days.length >= 3 ? 2 : days.length === 2 ? 1 : 0;
    days.slice(firstReview).forEach(d => push(d, 'practice_test', FULL_REVIEW_TITLE, allIds));
  } else {
    // Chunk lessons into missions of at most 8 facts.
    const chunks: { title: string; fact_ids: string[] }[] = [];
    lessons.forEach(l => {
      const ids = facts.filter(f => f.lesson_id === l.id).map(f => f.id);
      const parts = Math.max(1, Math.ceil(ids.length / 8)); const size = Math.ceil(ids.length / parts);
      for (let p = 0; p < parts; p++) chunks.push({ title: parts > 1 ? `${l.title} (part ${p + 1})` : l.title, fact_ids: ids.slice(p * size, (p + 1) * size) });
    });
    days = planDays(today, testDate);
    if (days.length === 1) {
      push(days[0], 'lesson', chunks.map(c => c.title).join(' + '), allIds);
      push(days[0], 'practice_test', FULL_REVIEW_TITLE, allIds);
    } else {
      const lessonDays = days.length - 1;
      if (chunks.length <= lessonDays) {
        chunks.forEach((c, i) => push(days[i], 'lesson', c.title, c.fact_ids));
        for (let i = chunks.length; i < lessonDays; i++) {
          if (i === chunks.length) push(days[i], 'practice_test', 'Full Review: practice round', allIds);
          else push(days[i], 'review', 'Review day: mixed practice', allIds);
        }
      } else {
        let cursor = 0;
        for (let d = 0; d < lessonDays; d++) {
          const take = Math.ceil((chunks.length - cursor) / (lessonDays - d));
          const group = chunks.slice(cursor, cursor + take); cursor += take;
          push(days[d], 'lesson', group.map(g => g.title).join(' + '), group.flatMap(g => g.fact_ids));
        }
      }
      push(days[days.length - 1], 'practice_test', FULL_REVIEW_TITLE, allIds);
    }
  }
  const payload = {
    pack: { id: packId, subject, title: draft.title, test_date: testDate, check_notes: draft.checkNotes, format: draft.format, answer_key_report: draft.answerKey },
    lessons: lessons.map(({ id, title, sort_order, guide_number }) => ({ id, title, sort_order, guide_number })),
    facts, questions, missions, flashcards: draft.flashcards,
    replace_pack_id: opts.replacePackId || null,
  };
  return { payload, days, missions, lessons };
}

/** "#1 to #4" style label for the study guide numbers a set of facts covers. */
export function guideRange(factIds: string[], facts: StudyFact[], lessons: StudyLesson[]) {
  const lessonIds = new Set(facts.filter(f => factIds.includes(f.id)).map(f => f.lesson_id));
  const nums = lessons.filter(l => lessonIds.has(l.id)).sort((a, b) => a.sort_order - b.sort_order).map(l => l.guide_number || String(l.sort_order + 1));
  if (!nums.length) return '';
  if (nums.length === 1) return `#${nums[0]}`;
  return `#${nums[0]} to #${nums[nums.length - 1]}`;
}

export const STYLE_LABELS: Record<string, string> = {
  plain: 'Multiple choice', story: 'Story question', not: 'Which is NOT', true_statement: 'Which is TRUE', best: 'BEST answer',
  select_all: 'Select all that apply', true_false: 'True or false', matching: 'Matching', order: 'Put in order',
};
export function styleLabel(q: Pick<StudyQuestion, 'qtype' | 'style'>) {
  if (q.qtype === 'word_bank') return 'Fill in the blank';
  if (q.style && STYLE_LABELS[q.style]) return STYLE_LABELS[q.style];
  return STYLE_LABELS[q.qtype === 'multiple_choice' ? 'plain' : q.qtype] || 'Question';
}

// ---------- session engine helpers ----------
export type QueueItem = { key: string; questionId: string; retryFor?: string[] };

export function singleVersions(questions: StudyQuestion[], factId: string) {
  return questions.filter(q => q.qtype !== 'matching' && q.qtype !== 'order' && q.fact_ids.includes(factId));
}

/** Pick the version of a fact the learner has seen least, never one already used this session if avoidable. */
export function pickVersion(questions: StudyQuestion[], factId: string, attemptCounts: Record<string, number>, usedThisSession: Set<string>) {
  let pool = singleVersions(questions, factId);
  if (!pool.length) pool = questions.filter(q => q.fact_ids.includes(factId));
  if (!pool.length) return null;
  const fresh = pool.filter(q => !usedThisSession.has(q.id));
  const candidates = fresh.length ? fresh : pool;
  const min = Math.min(...candidates.map(q => attemptCounts[q.id] || 0));
  const best = candidates.filter(q => (attemptCounts[q.id] || 0) === min);
  return best[Math.floor(Math.random() * best.length)];
}

export function buildQueue(targetFacts: string[], questions: StudyQuestion[], attemptCounts: Record<string, number>, opts: { keepOrder?: boolean; groupsCover?: boolean } = {}) {
  const used = new Set<string>(); const items: QueueItem[] = []; const covered = new Set<string>();
  const targetSet = new Set(targetFacts);
  // One group question (matching / order) for variety when it covers 2+ target facts.
  for (const type of ['matching', 'order'] as const) {
    const groups = questions.filter(q => q.qtype === type && q.fact_ids.filter(f => targetSet.has(f)).length >= 2)
      .sort((a, b) => (attemptCounts[a.id] || 0) - (attemptCounts[b.id] || 0));
    if (groups[0]) { used.add(groups[0].id); items.push({ key: uuid(), questionId: groups[0].id }); if (opts.groupsCover) groups[0].fact_ids.forEach(x => covered.add(x)); }
  }
  for (const f of targetFacts) {
    if (covered.has(f)) continue;
    const q = pickVersion(questions, f, attemptCounts, used);
    if (!q) continue;
    used.add(q.id); q.fact_ids.forEach(x => covered.add(x));
    items.push({ key: uuid(), questionId: q.id });
  }
  // Keep group questions away from the very first screen.
  const singlesRaw = items.filter(i => { const q = questions.find(x => x.id === i.questionId); return q && q.qtype !== 'matching' && q.qtype !== 'order'; });
  const singles = opts.keepOrder ? singlesRaw : shuffle(singlesRaw);
  const groups = items.filter(i => !singles.includes(i));
  const out = [...singles];
  groups.forEach((g, i) => out.splice(Math.min(out.length, 2 + i * 4 + Math.floor(Math.random() * 3)), 0, g));
  return { queue: out, used };
}

export function isMasteredFact(p: FactProgress | undefined) { return !!p?.mastered_at; }

export function speak(text: string, rate = 1) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text); u.rate = rate; u.lang = 'en-US';
  window.speechSynthesis.speak(u);
}
export function stopSpeaking() { if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel(); }

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch { return false; }
  }
}


// ---------------------------------------------------------------- tries
export type TryAnswer = { value?: string | null; values?: string[]; pairs?: Record<string, string>; order?: string[] };
export type TryKey = { value?: string; values?: string[]; why?: string; order?: string[]; pairs?: { left: string; right: string; fact?: string | null }[] };
const tnorm = (x: string | null | undefined) => (x || '').trim().toLowerCase();
/** Matching pairs he got wrong, worked out from his answer and the key. */
export function wrongPairs(a: TryAnswer, k: TryKey) { return (k.pairs || []).filter(p => tnorm(a.pairs?.[p.left]) !== tnorm(p.right)); }
export function answerText(qtype: string, a: TryAnswer | null, k?: TryKey) {
  if (!a) return '';
  if (qtype === 'select_all') return (a.values || []).join(', ') || 'Nothing picked';
  if (qtype === 'order') return (a.order || []).join(' → ');
  if (qtype === 'matching') { const wrong = k ? new Set(wrongPairs(a, k).map(p => p.left)) : null; return Object.entries(a.pairs || {}).filter(([l]) => !wrong || wrong.has(l)).map(([l, r]) => `${l} → ${r}`).join('; '); }
  return a.value || '';
}
export function keyText(qtype: string, k: TryKey, a?: TryAnswer | null) {
  if (qtype === 'select_all') return (k.values || []).join(', ');
  if (qtype === 'order') return (k.order || []).join(' → ');
  if (qtype === 'matching') return (a ? wrongPairs(a, k) : (k.pairs || [])).map(p => `${p.left} → ${p.right}`).join('; ');
  return k.value || '';
}
export function clock(seconds: number) { const s = Math.max(0, Math.round(seconds)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }


// ---------------------------------------------------------------- short runs
/** Facts he needs most come first: missed last time, then never seen, then shaky, then mastered (oldest first). */
export function prioritize(ids: string[], progress: Map<string, FactProgress>, missedFirst: string[] = []) {
  const rank = (id: string): [number, number] => {
    if (missedFirst.includes(id)) return [0, 0];
    const p = progress.get(id);
    if (!p || p.correct_count + p.wrong_count === 0) return [1, 0];
    if (!p.mastered_at) return [2, p.correct_count - p.wrong_count];
    return [3, p.last_seen_at ? Date.parse(p.last_seen_at) : 0];
  };
  return shuffle(ids).sort((a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1]; });
}
/** Keep the first questions of a priority-ordered queue, then mix them, with group questions never first. */
export function trimQueue(queue: QueueItem[], questions: StudyQuestion[], max: number) {
  const isGroup = (i: QueueItem) => { const q = questions.find(x => x.id === i.questionId); return !!q && (q.qtype === 'matching' || q.qtype === 'order'); };
  const kept = queue.slice(0, max);
  const singles = shuffle(kept.filter(i => !isGroup(i))); const groups = kept.filter(isGroup);
  const out = [...singles];
  groups.forEach((g, i) => out.splice(Math.min(out.length, 2 + i * 4), 0, g));
  return out;
}
