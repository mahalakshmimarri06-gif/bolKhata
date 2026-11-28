// BolKhata parser: turns what the shopkeeper said (English, Hindi, Telugu or a mix)
// into { intent, type, amount, name }. Runs in the browser and in Node (for tests).
// No AI service and no API key is needed.
(function (root) {
  const NUM = {
    // English
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
    sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000,
    // Hindi (Roman and Devanagari)
    ek: 1, do: 2, teen: 3, char: 4, paanch: 5, dus: 10, bees: 20, tees: 30, chalis: 40,
    pachas: 50, saath: 60, sau: 100, hazaar: 1000, hajar: 1000,
    'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'दस': 10, 'बीस': 20,
    'तीस': 30, 'चालीस': 40, 'पचास': 50, 'सौ': 100, 'हज़ार': 1000, 'हजार': 1000,
    // Telugu (Roman and Telugu script)
    okati: 1, rendu: 2, moodu: 3, naalugu: 4, aidu: 5, padi: 10, iravai: 20, muppai: 30,
    nalabhai: 40, yabhai: 50, vanda: 100, veyyi: 1000,
    'ఒకటి': 1, 'రెండు': 2, 'మూడు': 3, 'నాలుగు': 4, 'ఐదు': 5, 'పది': 10, 'ఇరవై': 20,
    'ముప్పై': 30, 'యాభై': 50, 'వంద': 100, 'వెయ్యి': 1000,
  };

  const set = (s) => new Set(s.split(/\s+/));

  const PAY = set('paid pay payment echaru echharu eccharu received returned repaid cleared jama wapas diye diya chukaye ' +
    'icharu icchaaru ichharu ichaaru ichadu ichindi kattaru kattadu chellinchaaru chellinchadu ' +
    'जमा दिए दिये दिया वापस चुकाए चुकाया ఇచ్చారు ఇచ్చాడు ఇచ్చింది కట్టారు కట్టాడు చెల్లించారు జమ');

  const BAL = set('balance baki baaki bakaya kitna kitne kitni entha enta pending owe owes total ' +
    'बाकी बकाया कितना कितने कितनी बैलेंस ఎంత బాకీ మిగిలింది ఎంతుంది');

  const FILLER = set('ki ko ka ke ku to for of in the a an and from rs rupees rupee rupaye rupaya ' +
    'rupayalu ruppai rupai rupayi udhaar udhar udar udaar uddar udhari credit add write chey cheyi cheyyi likho ' +
    'likh enter note put today please kitna hai undi ledi raayi rayi ' +
    'को का के की रुपये रुपया रूपये उधार लिखो लिख जोड़ो है ' +
    'కి కు రూపాయలు రూపాయి రూపాయల అప్పు రాయి రాయండి రాసుకో ఉంది');

  const HONORIFIC = set('anna annaya annayya akka bhai bhaiya ji garu sir madam uncle aunty amma nanna ' +
    'అన్న అక్క గారు అమ్మ भाई भैया जी');

  const UDHAAR_WORDS = set('udhaar udhar udar udaar uddar udhari credit उधार అప్పు');

  const YES = set('yes yeah yep ok okay correct right save confirm haan han ha sahi theek thik ' +
    'avunu avnu sare ahaa हाँ हां सही ठीक अवును అవును సరే సరైనదే ఓకే');
  const NO = set('no nope nahi nahin kaadu kadu galat wrong cancel vaddu leedu ' +
    'नहीं नही गलत కాదు వద్దు లేదు');

  function tokenize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/(\d),(\d)/g, '$1$2')
      .replace(/[\u200c\u200d]/g, '')
      .replace(/[.,?!।]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
  }

  // Remove attached endings like "annaki" or "అన్నకి" so the honorific/name is found.
  function stripSuffix(tok) {
    return tok.replace(/(కి|కు|కీ)$/, '').replace(/^([a-z]{3,})(ki|ku)$/, '$1');
  }

  function extractAmount(tokens) {
    let total = 0, cur = 0, found = false, unclear = false;
    const used = new Set();
    const digitValues = [];
    tokens.forEach((t, i) => {
      if (/^\d+$/.test(t)) {
        digitValues.push(Number(t));
        if (found && digitValues.length > 1) { unclear = true; used.add(i); return; }
        cur = Number(t); found = true; used.add(i);
      } else if (NUM[t] !== undefined) {
        const v = NUM[t];
        if (v === 100) cur = (cur || 1) * 100;
        else if (v === 1000) { total += (cur || 1) * 1000; cur = 0; }
        else cur += v;
        found = true; used.add(i);
      }
    });
    return { amount: total + cur, found, unclear, used, options: digitValues };
  }

    // True if the word is in the set, or is one letter off a longer word in it
  // (speech recognition often writes "echaru" for "icharu", "rupess" for "rupees").
  function inSet(S, t) {
    if (S.has(t)) return true;
    if (t.length < 5 || !/^[a-z]+$/.test(t)) return false;
    for (const w of S) {
      if (w.length >= 5 && /^[a-z]+$/.test(w) && Math.abs(w.length - t.length) <= 1 && distance(w, t) <= 1) return true;
    }
    return false;
  }

  function parse(text) {
    const tokens = tokenize(text);
    if (!tokens.length) return { intent: 'none' };

    const a = extractAmount(tokens);
    const isPay = tokens.some((t) => inSet(PAY, t));
    const isBal = tokens.some((t) => inSet(BAL, t));
    const isUdhaar = tokens.some((t) => inSet(UDHAAR_WORDS, t));

    const nameParts = [];
    tokens.forEach((t, i) => {
      if (a.used.has(i)) return;
      const s = stripSuffix(t);
      if (!s || inSet(FILLER, t) || inSet(FILLER, s) || inSet(PAY, t) || inSet(BAL, t) || inSet(HONORIFIC, s)) return;
      nameParts.push(s);
    });
    const name = nameParts.map((w) => (/^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');

    if (isBal && !a.found) return { intent: 'balance', name };
    if (!a.found && !name) return { intent: 'unknown' };
    return {
      intent: 'entry',
      type: isPay && !isUdhaar ? 'payment' : 'udhaar',
      amount: a.found && !a.unclear ? a.amount : 0,
      unclear: a.unclear,
      options: a.options,
      name,
    };
  }

  function answer(text) {
    const tokens = tokenize(text);
    if (tokens.some((t) => NO.has(t))) return 'no';
    if (tokens.some((t) => YES.has(t))) return 'yes';
    return 'unknown';
  }

  function amountOnly(text) {
    const a = extractAmount(tokenize(text));
    return a.found && !a.unclear ? a.amount : 0;
  }

  // Edit distance, used to match a name that was heard slightly differently.
  function distance(a, b) {
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return dp[a.length][b.length];
  }

  // Returns every saved customer whose name is close to the heard name.
  function findMatches(name, customers) {
    const q = name.toLowerCase();
    const limit = Math.max(1, Math.floor(q.length / 4));
    const exact = customers.filter((c) => c.toLowerCase() === q);
    if (exact.length) return exact;
    return customers.filter((c) => {
      const k = c.toLowerCase();
      return k.startsWith(q) || q.startsWith(k) || distance(k, q) <= limit;
    });
  }

  const api = { parse, answer, amountOnly, findMatches, distance };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Parser = api;
})(typeof window !== 'undefined' ? window : globalThis);