// Full agent loop test: simulates a visitor going through intake then triggers proposal agent
require('dotenv').config();

const BASE = 'http://localhost:3000';
const EMAIL = 'hr.ragupathy@gmail.com'; // Resend free tier only sends to verified address

const OPENING = "Hi! I help connect you with Ragu directly. To point you to the right service, let me start with a quick question — what's your current team size? <INTAKE_STEP>1</INTAKE_STEP>";

// Realistic prospect persona — answers match the scripted step questions
const VISITOR_ANSWERS = [
  "We're about 75 people",                                    // Step 1 → triggers step 2
  "India and the US, planning EU expansion next year",        // Step 2 (countries) → triggers step 3
  "Our main challenge is senior hiring — we keep losing candidates at offer stage",  // Step 3 (challenge) → triggers step 4
  "Ongoing support is what we need, not a one-off project",  // Step 4 → triggers step 5
  EMAIL,                                                      // Step 5 (email ask) → INTAKE_COMPLETE
];

async function callChat(history) {
  const res = await fetch(`${BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: history }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Chat API error: ${JSON.stringify(data)}`);
  return data.reply;
}

async function callProposal(conversation) {
  const res = await fetch(`${BASE}/api/generate-proposal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversation }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Proposal API error: ${JSON.stringify(data)}`);
  return data;
}

function parseMarker(raw) {
  const completeMatch = raw.match(/<INTAKE_COMPLETE>([\s\S]*?)<\/INTAKE_COMPLETE>/);
  const stepMatch = raw.match(/<INTAKE_STEP>(\d+)<\/INTAKE_STEP>/);
  const clean = raw
    .replace(/<INTAKE_STEP>\d+<\/INTAKE_STEP>/g, '')
    .replace(/<INTAKE_COMPLETE>[\s\S]*?<\/INTAKE_COMPLETE>/g, '')
    .trim();
  if (completeMatch) return { type: 'complete', data: JSON.parse(completeMatch[1]), text: clean };
  if (stepMatch) return { type: 'step', step: parseInt(stepMatch[1]), text: clean };
  return { type: 'unknown', text: clean };
}

async function run() {
  console.log('\n=== FULL AGENT LOOP TEST ===\n');

  // Seed history with step 1 already sent (matches widget behaviour)
  const history = [
    { role: 'assistant', content: OPENING }
  ];

  let intakeComplete = false;
  let intakeData = null;

  for (let i = 0; i < VISITOR_ANSWERS.length; i++) {
    const userMsg = VISITOR_ANSWERS[i];
    console.log(`[VISITOR] ${userMsg}`);

    history.push({ role: 'user', content: userMsg });

    const reply = await callChat(history);
    const parsed = parseMarker(reply);
    history.push({ role: 'assistant', content: reply });

    console.log(`[RAGU BOT] ${parsed.text}`);

    if (parsed.type === 'complete') {
      intakeData = parsed.data;
      intakeComplete = true;
      console.log('\n✅ Intake complete:', intakeData);
      break;
    }

    console.log(`   (step ${parsed.step}/6)\n`);
  }

  if (!intakeComplete) {
    console.log('❌ Intake did not complete after all answers');
    process.exit(1);
  }

  // Build conversation transcript for the proposal agent
  const conversationTranscript = history.map(m => ({
    role: m.role,
    content: m.content
      .replace(/<INTAKE_STEP>\d+<\/INTAKE_STEP>/g, '')
      .replace(/<INTAKE_COMPLETE>[\s\S]*?<\/INTAKE_COMPLETE>/g, '')
      .trim(),
  }));

  console.log('\n--- Triggering proposal agent ---');
  console.log('(This calls OpenRouter → renders PDF → emails you → Telegrams you)\n');

  const result = await callProposal(conversationTranscript);

  console.log('=== AGENT PIPELINE RESULTS ===');
  console.log(`  PDF rendered:      ${result.results.proposal ? '✅' : '❌'}`);
  console.log(`  Email sent:        ${result.results.email   ? '✅' : '❌'}`);
  console.log(`  Lead stored (DB):  ${result.results.stored  ? '✅' : '❌ (no Supabase configured)'}`);
  console.log(`  Telegram alert:    ${result.results.alerted ? '✅' : '❌'}`);
  console.log('\nDone. Check your inbox and Telegram.');
}

run().catch(err => {
  console.error('\n❌ Test failed:', err.message);
  process.exit(1);
});
