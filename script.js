// Scroll reveal
const reveals = document.querySelectorAll('.reveal');
const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
    }
  });
}, { threshold: 0.08, rootMargin: '0px 0px -32px 0px' });

reveals.forEach(el => revealObserver.observe(el));

// Nav border on scroll
const nav = document.querySelector('.nav');
window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 40);
}, { passive: true });

// Chat Widget
(function () {
  const widget    = document.getElementById('chatWidget');
  const toggle    = document.getElementById('chatToggle');
  const msgList   = document.getElementById('chatMessages');
  const input     = document.getElementById('chatInput');
  const sendBtn   = document.getElementById('chatSend');
  const typing    = document.getElementById('chatTyping');
  const stepLabel = document.getElementById('chatStepLabel');
  const inputRow  = document.querySelector('.chat-input-row');

  const OPENING = "Hi! I help connect you with Ragu directly. To point you to the right service, let me start with a quick question — what's your current team size?";

  // Seed history so AI knows step 1 was already asked
  let history = [
    { role: 'assistant', content: OPENING + ' <INTAKE_STEP>1</INTAKE_STEP>' }
  ];

  toggle.addEventListener('click', () => {
    widget.classList.toggle('open');
    if (widget.classList.contains('open')) input.focus();
  });

  function parseMarker(raw) {
    const stepMatch     = raw.match(/<INTAKE_STEP>(\d+)<\/INTAKE_STEP>/);
    const completeMatch = raw.match(/<INTAKE_COMPLETE>([\s\S]*?)<\/INTAKE_COMPLETE>/);
    const clean = raw
      .replace(/<INTAKE_STEP>\d+<\/INTAKE_STEP>/g, '')
      .replace(/<INTAKE_COMPLETE>[\s\S]*?<\/INTAKE_COMPLETE>/g, '')
      .trim();

    if (completeMatch) return { type: 'complete', data: completeMatch[1], text: clean };
    if (stepMatch)     return { type: 'step', step: parseInt(stepMatch[1]), text: clean };
    return { type: 'unknown', text: clean };
  }

  function updateStep(n) {
    if (stepLabel) stepLabel.textContent = 'Step ' + n + ' of 6';
  }

  function showComplete() {
    if (stepLabel) stepLabel.textContent = 'All done';
    inputRow.innerHTML =
      '<a href="https://calendly.com/ragu" target="_blank" rel="noopener" class="chat-book-btn">Book a call with Ragu →</a>';
  }

  async function send() {
    const text = input.value.trim();
    if (!text) return;

    input.value = '';
    setDisabled(true);
    history.push({ role: 'user', content: text });
    appendMsg('user', text);
    typing.classList.add('visible');
    scrollDown();

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history })
      });
      const data = await res.json();
      typing.classList.remove('visible');

      const raw = data.reply || "Sorry, something went wrong. Please email hr.ragupathy@gmail.com directly.";
      history.push({ role: 'assistant', content: raw });

      const parsed = parseMarker(raw);

      if (parsed.type === 'complete') {
        appendMsg('assistant', parsed.text || 'All set — Ragu will be in touch with you shortly.');
        showComplete();
        triggerProposal(history);
      } else {
        if (parsed.type === 'step') updateStep(parsed.step);
        appendMsg('assistant', parsed.text || raw);
        setDisabled(false);
        input.focus();
      }
    } catch {
      typing.classList.remove('visible');
      appendMsg('assistant', "I'm having trouble connecting. You can reach Ragu at hr.ragupathy@gmail.com.");
      setDisabled(false);
      input.focus();
    }

    scrollDown();
  }

  function appendMsg(role, text) {
    const div = document.createElement('div');
    div.className = 'chat-message ' + role;
    const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    div.innerHTML = '<p>' + safe + '</p>';
    msgList.appendChild(div);
    scrollDown();
  }

  function scrollDown() { msgList.scrollTop = msgList.scrollHeight; }

  function setDisabled(on) {
    input.disabled   = on;
    sendBtn.disabled = on;
  }

  async function triggerProposal(conversation) {
    try {
      await fetch('/api/generate-proposal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversation }),
      });
    } catch (e) {
      console.error('Proposal trigger failed:', e);
    }
  }

  sendBtn.addEventListener('click', send);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  });
}());
