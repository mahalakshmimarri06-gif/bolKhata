// BolKhata front end: voice flow (listen, confirm, save), spoken replies and the khata list.
// Uses the browser's built-in speech recognition and speech synthesis, so no API key is needed.
(function () {
  const $ = (id) => document.getElementById(id);
  const els = {
    mic: $('mic'), status: $('status'), heard: $('heard'), reply: $('reply'),
    choices: $('choices'), confirm: $('confirm'), manual: $('manual'), list: $('list'),
    empty: $('empty'), lang: $('lang'),
  };
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  // What the app says back, in each language.
  const TEXT = {
    'en-IN': {
      confirm: (n, a, t) => `${n}, ${a} rupees ${t === 'udhaar' ? 'udhaar' : 'payment received'}. Correct?`,
      saved: (n, a, t, tot) => `${n}, ${a} rupees ${t === 'udhaar' ? 'added' : 'received'}. Total pending ${tot} rupees.`,
      balance: (n, tot) => `${n} owes ${tot} rupees.`,
      clear: (n) => `${n} has nothing pending.`,
      advance: (n, a) => `${n} has paid ${a} rupees in advance.`,
      note: (b) => b > 0 ? `Only ${b} rupees is pending.` : 'No udhaar is recorded for this customer.',
      noCustomer: (n) => `I could not find ${n}.`,
      askAmount: () => 'How many rupees?',
      askName: () => 'Whose name?',
      again: () => 'Please say it again.',
      which: (a, b) => `${a} or ${b}?`,
      cancelled: () => 'Cancelled. Say it again.',
      giveUp: () => 'I could not hear that clearly. Please tap and enter it.',
      noVoice: 'Voice input is not supported in this browser. Use Chrome, or type below.',
      listening: 'Listening… speak now',
    },
    'te-IN': {
      confirm: (n, a, t) => t === 'udhaar'
        ? `${n}కి ${a} రూపాయలు అప్పు. సరైనదేనా?` : `${n} నుండి ${a} రూపాయలు చెల్లింపు. సరైనదేనా?`,
      saved: (n, a, t, tot) => t === 'udhaar'
        ? `${n}, ${a} రూపాయలు జోడించాను. మొత్తం బాకీ ${tot} రూపాయలు.`
        : `${n}, ${a} రూపాయల చెల్లింపు నమోదు చేశాను. మిగిలిన బాకీ ${tot} రూపాయలు.`,
      balance: (n, tot) => `${n} బాకీ ${tot} రూపాయలు.`,
      clear: (n) => `${n} బాకీ ఏమీ లేదు.`,
      advance: (n, a) => `${n} ${a} రూపాయలు ముందే చెల్లించారు.`,
      note: (b) => b > 0 ? `బాకీ ${b} రూపాయలు మాత్రమే.` : 'ఈ కస్టమర్‌కు అప్పు నమోదు లేదు.',
      noCustomer: (n) => `${n} పేరుతో ఎవరూ కనపడలేదు.`,
      askAmount: () => 'ఎన్ని రూపాయలు?',
      askName: () => 'ఎవరి పేరు?',
      again: () => 'మళ్లీ చెప్పండి.',
      which: (a, b) => `${a} నా, ${b} నా?`,
      cancelled: () => 'రద్దు చేశాను. మళ్లీ చెప్పండి.',
      giveUp: () => 'సరిగ్గా వినపడలేదు. దయచేసి ఇక్కడ నొక్కి నమోదు చేయండి.',
      noVoice: 'ఈ బ్రౌజర్‌లో వాయిస్ పనిచేయదు. Chrome వాడండి లేదా కింద టైప్ చేయండి.',
      listening: 'వింటున్నాను… చెప్పండి',
    },
    'hi-IN': {
      confirm: (n, a, t) => t === 'udhaar'
        ? `${n} को ${a} रुपये उधार। सही है?` : `${n} से ${a} रुपये जमा। सही है?`,
      saved: (n, a, t, tot) => t === 'udhaar'
        ? `${n}, ${a} रुपये जोड़ दिए। कुल बाकी ${tot} रुपये।`
        : `${n}, ${a} रुपये जमा हो गए। बाकी ${tot} रुपये।`,
      balance: (n, tot) => `${n} का बाकी ${tot} रुपये है।`,
      clear: (n) => `${n} का कुछ बाकी नहीं है।`,
      advance: (n, a) => `${n} ने ${a} रुपये पहले से जमा किए हैं।`,
      note: (b) => b > 0 ? `सिर्फ ${b} रुपये बाकी हैं।` : 'इस ग्राहक का कोई उधार दर्ज नहीं है।',
      noCustomer: (n) => `${n} नाम का कोई नहीं मिला।`,
      askAmount: () => 'कितने रुपये?',
      askName: () => 'किसका नाम?',
      again: () => 'फिर से बताइए।',
      which: (a, b) => `${a} या ${b}?`,
      cancelled: () => 'रद्द किया। फिर से बताइए।',
      giveUp: () => 'ठीक से सुनाई नहीं दिया। कृपया यहाँ टैप करके लिखिए।',
      noVoice: 'इस ब्राउज़र में आवाज़ काम नहीं करती। Chrome इस्तेमाल करें या नीचे लिखें।',
      listening: 'सुन रहा हूँ… बोलिए',
    },
  };

  const state = { mode: 'idle', pending: null, fails: 0, ledger: [], rec: null };
  const lang = () => els.lang.value;
  const t = () => TEXT[lang()];
  const rupees = (n) => '₹' + Number(n).toLocaleString('en-IN');

  // ---------- speaking and listening ----------
  function speak(text, done) {
    let finished = false;
    const finish = () => { if (!finished) { finished = true; if (done) done(); } };
    if (!('speechSynthesis' in window)) return setTimeout(finish, 500);
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang();
    u.rate = 0.9;
    u.onend = finish;
    u.onerror = finish;
    window.speechSynthesis.speak(u);
    setTimeout(finish, 12000); // some browsers never fire onend
  }

  function stopListening() {
    if (state.rec) { state.rec.cancelled = true; try { state.rec.abort(); } catch (e) {} }
    state.rec = null;
    els.mic.classList.remove('listening');
  }

  function listen() {
    if (!SR) { els.status.textContent = t().noVoice; return; }
    stopListening();
    const rec = new SR();
    state.rec = rec;
    rec.lang = lang();
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let text = '';
    let error = '';
    rec.onstart = () => { els.mic.classList.add('listening'); els.status.textContent = t().listening; };
    rec.onresult = (e) => {
      text = Array.from(e.results).map((r) => r[0].transcript).join(' ');
      els.heard.textContent = '“' + text + '”';
    };
    rec.onerror = (e) => { error = e.error; };
    rec.onend = () => {
      els.mic.classList.remove('listening');
      if (rec.cancelled) return;
      els.status.textContent = '';
      state.rec = null;
      if (error === 'not-allowed' || error === 'service-not-allowed') {
        els.status.textContent = 'Microphone is blocked. Allow it in the browser, or type below.';
        return showManual();
      }
      if (text.trim()) handleHeard(text); else misunderstood();
    };
    try { rec.start(); } catch (e) { els.status.textContent = t().noVoice; }
  }

  function say(text, next) { speak(text, next); }

  // ---------- showing things ----------
  function showReply(text, kind, small) {
    els.reply.hidden = false;
    els.reply.className = 'reply ' + (kind || '');
    els.reply.textContent = text;
    if (small) { const s = document.createElement('small'); s.textContent = small; els.reply.appendChild(s); }
  }

  function hidePanels() {
    els.choices.hidden = true; els.confirm.hidden = true; els.manual.hidden = true;
  }

  function showChoices(labels, onPick) {
    els.choices.innerHTML = '';
    labels.forEach((label) => {
      const b = document.createElement('button');
      b.className = 'btn'; b.textContent = label;
      b.onclick = () => { stopListening(); onPick(label); };
      els.choices.appendChild(b);
    });
    els.choices.hidden = false;
  }

  function showManual() {
    state.mode = 'idle';
    hidePanels();
    els.manual.hidden = false;
    if (state.pending) {
      $('mName').value = state.pending.name || '';
      $('mAmount').value = state.pending.amount || '';
    }
  }

  // ---------- the conversation ----------
  function misunderstood() {
    state.fails += 1;
    if (state.fails >= 2) {
      state.fails = 0;
      showReply(t().giveUp());
      say(t().giveUp());
      return showManual();
    }
    showReply(t().again());
    say(t().again(), listen);
  }

  function handleHeard(text) {
    els.heard.textContent = '“' + text + '”';
    const mode = state.mode;
    if (mode === 'confirm') {
      const a = Parser.answer(text);
      if (a === 'yes') return commit();
      if (a === 'no') return cancel();
      // The user said the whole sentence again to correct it: replace the entry and confirm again.
      const again = Parser.parse(text);
      if (again.intent === 'entry' && again.amount && again.name) {
        state.fails = 0;
        state.pending = { intent: again.intent, type: again.type, amount: again.amount, name: again.name, unclear: again.unclear, options: again.options };
        return proceed();
      }
      return misunderstood();
    }
    if (mode === 'amount') {
      const amount = Parser.amountOnly(text);
      if (!amount) return misunderstood();
      state.pending.amount = amount; state.pending.unclear = false;
      return proceed();
    }
    if (mode === 'name') {
      const p = Parser.parse(text);
      const name = p.name || text.trim();
      if (!name) return misunderstood();
      state.pending.name = name;
      return proceed();
    }
    if (mode === 'choose') {
      const opts = Array.from(els.choices.children).map((b) => b.textContent);
      const hit = Parser.findMatches(Parser.parse(text).name || text, opts)[0];
      if (!hit) return misunderstood();
      return pickName(hit);
    }
    command(text);
  }

  function command(text) {
    const p = Parser.parse(text);
    if (p.intent === 'none' || p.intent === 'unknown') return misunderstood();
    state.fails = 0;
    state.pending = { intent: p.intent, type: p.type, amount: p.amount, name: p.name, unclear: p.unclear, options: p.options };
    proceed();
  }

  // Works out what is still missing and asks for exactly that.
  function proceed() {
    const p = state.pending;
    hidePanels();
    if (!p.name) {
      state.mode = 'name';
      showReply(t().askName());
      return say(t().askName(), listen);
    }
    if (p.intent === 'entry' && p.unclear) {
      state.mode = 'amount';
      const q = t().which(p.options[0], p.options[1]);
      showReply(q);
      showChoices(p.options.map(String), (v) => { p.amount = Number(v); p.unclear = false; proceed(); });
      return say(q, listen);
    }
    if (p.intent === 'entry' && !p.amount) {
      state.mode = 'amount';
      showReply(t().askAmount());
      return say(t().askAmount(), listen);
    }
    resolveName();
  }

  // Matches the heard name with saved customers. Asks if two are close.
  function resolveName() {
    const p = state.pending;
    const matches = Parser.findMatches(p.name, state.ledger.map((c) => c.name));
    if (matches.length > 1) {
      state.mode = 'choose';
      const q = t().which(matches[0], matches[1]);
      showReply(q);
      showChoices(matches.slice(0, 4), pickName);
      return say(q, listen);
    }
    if (matches.length === 1) p.name = matches[0];
    if (p.intent === 'balance') return answerBalance(matches.length === 1);
    confirmPending();
  }

  function pickName(name) {
    state.pending.name = name;
    hidePanels();
    if (state.pending.intent === 'balance') return answerBalance(true);
    confirmPending();
  }

  function answerBalance(found) {
    const p = state.pending;
    state.mode = 'idle';
    hidePanels();
    const c = state.ledger.find((x) => x.name === p.name);
    if (!found || !c) {
      showReply(t().noCustomer(p.name));
      return say(t().noCustomer(p.name));
    }
    const text = c.balance > 0 ? t().balance(c.name, c.balance)
      : c.balance < 0 ? t().advance(c.name, -c.balance) : t().clear(c.name);
    showReply(text, c.balance > 0 ? 'udhaar' : 'payment',
      c.balance < 0 ? 'Advance ' + rupees(-c.balance) : 'Total pending ' + rupees(c.balance));
    els.status.textContent = 'Tap the mic for the next entry.';
    say(text);
    state.pending = null;
  }

  function confirmPending() {
    const p = state.pending;
    state.mode = 'confirm';
    const q = t().confirm(p.name, p.amount, p.type);
    let small = rupees(p.amount) + (p.type === 'udhaar' ? ' udhaar' : ' payment');
    if (p.type === 'payment') {
      const c = state.ledger.find((x) => x.name === p.name);
      const pending = c ? c.balance : 0;
      if (p.amount > pending) small += ' · ' + t().note(Math.max(pending, 0));
    }
    showReply(q, p.type, small);
    els.confirm.hidden = false;
    say(q, listen);
  }

  async function commit() {
    stopListening();
    const p = state.pending;
    if (!p) return;
    try {
      const res = await fetch('/api/entry', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: p.name, amount: p.amount, type: p.type }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const text = data.balance < 0 ? t().advance(data.name, -data.balance)
        : t().saved(data.name, p.amount, p.type, data.balance);
      showReply(text, p.type, data.balance < 0 ? 'Advance ' + rupees(-data.balance) : 'Total pending ' + rupees(data.balance));
      say(text);
    } catch (e) {
      showReply('Could not save: ' + e.message);
    }
    state.mode = 'idle'; state.pending = null; state.fails = 0;
    hidePanels();
    els.status.textContent = 'Saved. Tap the mic for the next entry.';
    loadLedger();
  }

  function cancel() {
    stopListening();
    state.pending = null; state.mode = 'idle';
    hidePanels();
    showReply(t().cancelled());
    say(t().cancelled());
  }

  // ---------- the khata list ----------
  async function loadLedger() {
    try {
      const res = await fetch('/api/ledger');
      state.ledger = await res.json();
    } catch (e) { state.ledger = []; }
    renderLedger();
  }

  function renderLedger() {
    els.list.innerHTML = '';
    els.empty.hidden = state.ledger.length > 0;
    state.ledger.forEach((c) => {
      const li = document.createElement('li');
      const last = c.entries[0];
      const when = last ? new Date(last.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
      const who = document.createElement('span');
      who.className = 'who';
      who.textContent = c.name;
      if (last) {
        const sub = document.createElement('span');
        sub.className = 'last';
        sub.textContent = (last.type === 'udhaar' ? 'Udhaar ' : 'Paid ') + rupees(last.amount) + ' · ' + when;
        who.appendChild(sub);
      }
      const amt = document.createElement('span');
      amt.className = 'amt ' + (c.balance > 0 ? 'owes' : 'clear');
      amt.textContent = c.balance < 0 ? 'Advance ' + rupees(-c.balance) : rupees(c.balance);
      li.append(who, amt);
      els.list.appendChild(li);
    });
  }

  // ---------- wiring ----------
  els.mic.addEventListener('click', () => {
    window.speechSynthesis && window.speechSynthesis.cancel();
    if (state.rec) return stopListening();
    if (state.mode === 'idle') { state.fails = 0; els.heard.textContent = ''; state.mode = 'command'; }
    listen();
  });
  $('yes').addEventListener('click', commit);
  $('no').addEventListener('click', cancel);
  $('typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const box = $('typeText');
    const text = box.value.trim();
    if (!text) return;
    box.value = '';
    stopListening();
    if (state.mode === 'idle') state.mode = 'command';
    handleHeard(text);
  });
  $('manualForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    state.pending = {
      name: $('mName').value.trim(), amount: Number($('mAmount').value),
      type: document.querySelector('input[name="mType"]:checked').value,
    };
    await commit();
    $('manualForm').reset();
  });
  $('resetBtn').addEventListener('click', async () => {
    await fetch('/api/reset', { method: 'POST' });
    showReply('Demo data cleared.');
    loadLedger();
  });
  els.lang.addEventListener('change', () => {
    document.documentElement.lang = lang().slice(0, 2);
    stopListening();
    state.mode = 'idle';
  });

  loadLedger();
})();