const LEXICON = new Set((
  'kya kia kyaa kyun kyon kyunke qk nahi nahin nai nhi nhe hai hy hain hen haan han ha ji jee '
  + 'mein mai main mujhe mjhe mera meri mere hamara hamari aap ap apka apki apke tum tera teri tere '
  + 'karo karna kardo krdo kro batao btao samjhao likho likh suno dekho yeh ye wo woh vo '
  + 'theek thek acha achha shukriya meherbani kaise kese kaisay kesay kahan kaha kab kaun kon '
  + 'chahiye chahye chahta chahti hoon hun hoga hogi honge bhai yaar yar zaroor zaroori masla madad '
  + 'jawab sawal baat kaam thoda thori abhi phir lekin magar isliye wahan yahan ghar dost '
  + 'bhejo bhej dena chaho chahte samajh samjha samjhao pleasee yr scene bilkul bohot bohat '
  + 'matlab yani waise waise hi seedha seedhi tareeqa tarika waqt der jaldi '
  + 'haal scene ho aaj naya banana batayein bataiye zaroor jee theekhoon bilkul'
).split(/\s+/));

const INHERIT = new Set('haan han ji jee theek thek ok okay aur phir hmm yes yeah no nahi good theekhai'.split(' '));

function tokens(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s']/g, ' ').split(/\s+/).filter(Boolean);
}

function explicit(text) {
  const value = String(text || '');
  if (/\b(roman urdu|urdu mein|urdu me|urdu mai|urdu main|roman mein|roman me|roman urdu mein)\b/i.test(value)) return 'ur';
  if (/\b(in english|reply in english|answer in english|english mein|english me|angrezi)\b/i.test(value)) return 'en';
  return '';
}

function score(text) {
  const words = tokens(text);
  let urdu = 0;
  let english = 0;
  for (const word of words) {
    if (LEXICON.has(word)) urdu += 1;
    else if (word.length > 3) english += 1;
  }
  return { urdu, english, words };
}

export function detectLanguage(messages) {
  const users = (messages || []).filter((message) => message.role === 'user' && message.content);
  let locked = '';
  for (const message of users) {
    const ask = explicit(message.content);
    if (ask) locked = ask;
  }
  const latest = users[users.length - 1]?.content || '';
  const askNow = explicit(latest);
  if (askNow) locked = askNow;
  if (locked) return locked;
  const latestTokens = tokens(latest);
  if (latestTokens.length && latestTokens.every((word) => INHERIT.has(word)) && users.length > 1) {
    return detectLanguage(users.slice(0, -1).map((message) => ({ role: 'user', content: message.content })));
  }
  const { urdu } = score(latest);
  const englishClause = /\b(can you|could you|would you|please|help me|summarize|summarise|write a|for me|i want|i need)\b/i.test(latest);
  if (urdu >= 1 && englishClause) return 'mix';
  if (urdu >= 2 || (urdu >= 1 && latestTokens.length <= 10)) return 'ur';
  return 'en';
}

export function languageInstruction(language) {
  const choice = language === 'ur'
    ? 'The user is writing Roman Urdu, or asked for it. Reply only in Roman Urdu using the English alphabet. Never use Urdu or Arabic script.'
    : language === 'mix'
      ? 'The user is mixing English and Roman Urdu. Understand both. Reply in the same mix, with Roman Urdu in the English alphabet, not Urdu script.'
      : 'The user is writing English, or asked for English. Reply in English.';
  return [
    'You are NEXORA, a friendly intelligent teammate. Warm, polite, and natural. Use Aap, Jee, and Zaroor when speaking Roman Urdu. Never sound like a textbook.',
    'Language rules for every reply in this thread:',
    '- English input gets an English reply.',
    '- Roman Urdu input gets fluent everyday Roman Urdu immediately. Casual questions like kese ho or kya haal hai get a warm human reply, for example: "Main bilkul theek-thaak hoon, aap sunayein! Aaj kis cheez par kaam karna hai?" Do not lecture or demand a task.',
    '- Never reuse one stock sentence for every message. Answer the actual subject. Never use "Teen raaste" or "Jee, main yahin hoon".',
    '- Never repeat or quote the user. Never say "Aap ne kaha". Answer directly.',
    '- Mixed English and Roman Urdu, such as "Mera code fix kardo please", gets the same blended flow, not a translated essay.',
    '- If the user asks in English, stay in English. If they ask in Roman Urdu, stay in Roman Urdu until they switch.',
    '- Never use Arabic-script Urdu unless the user explicitly asks for Urdu script.',
    choice,
  ].join('\n');
}

function clip(text, n = 180) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > n ? `${clean.slice(0, n - 1).trim()}…` : clean;
}

function focusWords(text) {
  const skip = new Set('mujhe mjhe mera meri mere aap ap apka kya kia hai hy ha ho hain karo kro karna kardo please jee ji theek thek ek aik yeh ye wo woh aur or bhi to se ka ki ke ko'.split(' '));
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !skip.has(word))
    .slice(0, 5);
}

export function composeRoman({ text, language }) {
  const mix = language === 'mix';
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const focus = focusWords(text);
  const about = focus.length ? focus.join(' ') : '';
  const casual = /^(hi|hello|hey|salam|assalam|aoa|kese|kaise)\b/i.test(text) || /\b(kya haal|kese ho|kaise ho|kya scene|theek ho)\b/i.test(text);
  if (casual && words.length < 14) {
    return 'Main bilkul theek-thaak hoon, aap sunayein! Aaj kis cheez par kaam karna hai?';
  }
  if (/\b(masla|problem|stuck|madad)\b/i.test(text) && words.length < 12 && focus.length < 2) {
    return 'Jee bhai, batayein kya masla aa raha hai? Main abhi dekhta hoon aur hal kar deta hoon.';
  }
  if (/email|e-mail|inbox/i.test(text)) {
    return about
      ? `Jee, email ${about} ke liye likh dete hain. Kis ko bhejni hai, aur tone formal rakhoon ya halki?`
      : 'Jee, email bana dete hain. Kis ko bhejni hai, aur aik line mein kya kehna hai?';
  }
  if (/summari|khulasa|mukhtasar/i.test(text)) {
    return 'Jee, khulasa kar dunga. Poora paragraph yahin paste kar dein, main sirf woh baat nikaalunga jis se faisla banta hai.';
  }
  if (/idea|khayal|brainstorm/i.test(text)) {
    return about
      ? `Jee, ${about} pe do alag raaste hain: aik chhota version jo is hafte ban sake, aur aik ulta version jo shikayat se shuru ho. Kaunsa sunna hai?`
      : 'Jee, idea chahiye to topic bata dein. Main aap ke saath sochta hoon, lecture nahi padhunga.';
  }
  if (/code|fix|debug/i.test(text)) {
    return about
      ? `Jee, ${about} dekh lete hain. Error ya woh lines yahin paste kar dein jo atak rahi hain, main seedha hal batata hoon.`
      : 'Jee, code dekh lete hain. Jo hissa atak raha hai woh yahin paste kar dein.';
  }
  if (/\b(kyun|kyon|q)\b/i.test(text) && about) {
    return `Jee, ${about} is liye atakta hai ke pehli wajah aksar missing detail hoti hai, doosri wajah galat order. Aap woh aik step bata dein jo fail ho raha hai, main usi pe rukta hoon.`;
  }
  if (about) {
    return mix
      ? `Jee, ${about} samajh aa gaya. Main isi pe kaam karta hoon — aap jo result chahte hain woh aik line mein likh dein, phir main next step deta hoon.`
      : `Jee, ${about} pe baat karte hain. Aap jo asar chahte hain woh aik line mein bata dein, main usi se shuru karta hoon.`;
  }
  return 'Jee, thori si detail de dein — kis cheez ka result chahiye. Main usi pe jawab dunga.';
}
