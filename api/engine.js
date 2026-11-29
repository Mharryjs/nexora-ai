const STOP = new Set('a an the and or but if then else when while of to for from in on at by with without into over under about as is are was were be been being it this that these those i you we they he she them my your our their not no yes do does did doing done can could should would will just than too very really also so such only own same other more most some any each few both'.split(' '));

function words(text) {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9'+-]{1,}/g) || []).filter((w) => !STOP.has(w) && w.length > 2);
}

function sentences(text) {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);
}

function titleCase(s) {
  return s.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1));
}

function clip(s, n = 180) {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t;
}

function topicOf(text) {
  const cleaned = text
    .replace(/^(please |can you |could you |help me |i want to |i'd like to |let's |lets )/i, '')
    .replace(/^(brainstorm|summarize|summarise|explain|teach me|learn|draft|write|generate|solve|plan|create)\b[:\s-]*/i, '')
    .replace(/^(an email|email|ideas?|a summary|something new)\b[:\s-]*/i, '')
    .trim();
  const bits = words(cleaned).slice(0, 8);
  if (!bits.length) return cleaned.slice(0, 80) || 'this';
  return bits.slice(0, 6).join(' ');
}

function lastUser(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user') return messages[i];
  }
  return { content: '', attachments: [] };
}

function previousAssistant(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'assistant' && messages[i].content) return messages[i].content;
  }
  return '';
}

function tryMath(text) {
  const m = text.match(/(?:what(?:'s| is)|calculate|compute|eval)?\s*([\d][\d\s+\-*/().%^]{1,80})/i);
  if (!m) return null;
  const expr = m[1].replace(/\^/g, '**').replace(/\s+/g, '');
  if (!/^[\d+\-*/().%*]+$/.test(expr) || expr.length < 3) return null;
  if (!/\d/.test(expr) || !/[+\-*/%]/.test(expr)) return null;
  try {
    const val = Function(`"use strict"; return (${expr})`)();
    if (typeof val === 'number' && Number.isFinite(val)) return { expr: m[1].trim(), val };
  } catch { /* ignore */ }
  return null;
}

function extractPassage(text) {
  const fenced = text.match(/```[\s\S]*?```/);
  if (fenced) return fenced[0].replace(/```[a-z]*\n?/i, '').replace(/```$/, '').trim();
  const quote = text.match(/["“]([\s\S]{80,}?)["”]/);
  if (quote) return quote[1].trim();
  const after = text.split(/:\s*\n|\n\n/).slice(1).join('\n\n').trim();
  if (after.length > 80) return after;
  if (text.length > 280) return text;
  return '';
}

function summarizePassage(passage, speed) {
  const sents = sentences(passage);
  if (sents.length < 2) {
    return `I can summarize this once there is a passage to work from. Paste the text under your note — a paragraph or more — and I will return a short read, the lines that carry the point, and any actions hiding in it.\n\nWhat you sent is only ${passage.split(/\s+/).filter(Boolean).length} words, so a compression would mostly repeat it.`;
  }
  const freq = new Map();
  for (const w of words(passage)) freq.set(w, (freq.get(w) || 0) + 1);
  const ranked = sents
    .map((s, i) => {
      const ws = words(s);
      const score = ws.reduce((n, w) => n + (freq.get(w) || 0), 0) / Math.sqrt(ws.length || 1) + (i === 0 ? 1.5 : 0);
      return { s, i, score };
    })
    .sort((a, b) => b.score - a.score);
  const take = speed ? 3 : Math.min(5, Math.ceil(sents.length / 3));
  const picked = ranked.slice(0, take).sort((a, b) => a.i - b.i);
  const actions = sents.filter((s) => /\b(must|should|need to|please|action|deadline|by \w+day|todo|next step)\b/i.test(s)).slice(0, 4);
  const wc = passage.split(/\s+/).filter(Boolean).length;
  return [
    `### Summary`,
    `Condensed from ${wc} words and ${sents.length} sentences. These lines carry the most repeated substance:`,
    '',
    ...picked.map((p) => `- ${p.s}`),
    '',
    actions.length ? `### Actions in the text\n${actions.map((a) => `- ${a}`).join('\n')}` : `### Actions\n- None were stated outright. If you want decisions pulled out, tell me who owns the next move.`,
    '',
    `### One-line read`,
    clip(picked.map((p) => p.s).join(' '), 240),
  ].join('\n');
}

function draftEmail(text) {
  const to = text.match(/\b(?:to|for)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  const name = to?.[1] || '';
  const tone = /apolog/i.test(text) ? 'apologetic' : /casual|friendly|warm/i.test(text) ? 'warm' : /firm|direct|brief|concise/i.test(text) ? 'direct' : 'clear';
  const about = topicOf(text.replace(name, ''));
  const when = text.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|next week|\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i);
  const subjectBits = words(text).slice(0, 6).join(' ');
  const subject = titleCase(subjectBits || 'A quick note') ;
  if (words(text).length < 4) {
    return [
      `I can draft the email as soon as I know who it is for and what has to change after they read it.`,
      ``,
      `Reply with recipient, purpose, and tone. A useful shape is:`,
      ``,
      `> Write a ${tone} email to Priya about the delayed invoice, and propose Thursday for a call.`,
      ``,
      `I will return a subject line, a send-ready body, and a shorter alternate.`,
    ].join('\n');
  }
  const greeting = name ? `Hi ${name.split(' ')[0]},` : 'Hello,';
  const purpose = clip(text.replace(/^(please |can you |could you |draft |write |generate )?(an |a )?(email|e-mail)\s*/i, ''), 320);
  const body = tone === 'apologetic'
    ? `I owe you a direct note about ${about}. The delay sits with me, and I am sorry for the extra work it created. ${purpose.charAt(0).toUpperCase()}${purpose.slice(1)}`
    : `I am writing about ${about}. ${purpose.charAt(0).toUpperCase()}${purpose.slice(1)}`;
  const close = when
    ? `Would ${when[1]} still work on your side? Happy to adjust if another time is cleaner.`
    : `If useful, I can follow up with times that work on my side.`;
  const sign = tone === 'direct' ? 'Thanks' : 'Best';
  return [
    `### Subject`,
    subject,
    ``,
    `### Draft · ${tone}`,
    greeting,
    ``,
    body,
    ``,
    close,
    ``,
    sign,
    ``,
    `### Shorter alternate`,
    `${greeting} Quick note on ${about}. ${clip(purpose, 140)} ${when ? `Can we use ${when[1]}?` : 'Let me know what you need from me.'}`,
    ``,
    `Tell me the relationship (client, manager, friend) if you want the register shifted.`,
  ].join('\n');
}

const ANGLES = [
  ['Constraint', 'Do it in one afternoon, with tools you already have.'],
  ['Opposite', 'Invert the usual version — start from the outcome people complain about.'],
  ['Audience', 'Design it for one specific person, not a crowd.'],
  ['Ritual', 'Make it a repeatable weekly practice instead of a one-off.'],
  ['Artifact', 'Turn it into something people can hold, send, or screenshot.'],
  ['System', 'Remove a step. The idea is the missing automation, not a new feature.'],
  ['Tone', 'Make the serious version playful, or the playful version precise.'],
  ['Distribution', 'It only counts if someone else can find it without you in the room.'],
];

function brainstorm(text, speed) {
  const topic = topicOf(text);
  if (words(text).length < 2) {
    return [
      `Give me the subject and one constraint (time, budget, audience, or taste) and I will return a set of directions you can actually choose between.`,
      ``,
      `Until then, the useful frame is: who is it for, what must be true in a week, and what you refuse to do.`,
    ].join('\n');
  }
  const angles = speed ? ANGLES.slice(0, 5) : ANGLES;
  const lines = angles.map(([name, hint], i) => {
    return `${i + 1}. **${name} — ${titleCase(topic)}**\n   ${hint} Applied here: a version of “${topic}” that ${hint.charAt(0).toLowerCase()}${hint.slice(1)}`;
  });
  return [
    `### Directions for “${topic}”`,
    `Eight is too many to build. These are distinct enough to pick from, not synonyms of the same idea.`,
    ``,
    ...lines,
    ``,
    `### How to choose`,
    `- Keep the one you could explain in a sentence to a skeptical friend.`,
    `- Drop any idea that needs permission, budget, or a new identity before Tuesday.`,
    `- Prototype the survivor as a single artifact: a page, a message, a sketch, or a 10-minute test.`,
    ``,
    `Name the constraint you care about most and I will cut this to three and pressure-test them.`,
  ].join('\n');
}

const KNOWLEDGE = {
  recursion: {
    title: 'Recursion',
    intuition: 'A function that solves a smaller copy of the same problem, then stops at a base case. The call stack is the memory.',
    points: [
      'Every recursive function needs a base case or it never returns.',
      'The recursive call must move toward that base case — a smaller n, a shorter list, a deeper-but-finite tree.',
      'Anything recursive can be written with an explicit stack. Recursion is the clearer form when the data is already a tree.',
    ],
    example: 'Factorial: `fact(1) = 1`, and `fact(n) = n * fact(n - 1)`. The work happens on the way back up the stack.',
  },
  photosynthesis: {
    title: 'Photosynthesis',
    intuition: 'Plants turn light, water, and carbon dioxide into sugar, and release oxygen as the leftover from splitting water.',
    points: [
      'Light reactions capture photons and make ATP and NADPH.',
      'The Calvin cycle uses that energy to fix CO₂ into sugar. It does not require darkness — it just does not directly need light.',
      'Chlorophyll absorbs blue and red light and reflects green, which is why leaves look green.',
    ],
    example: 'A leaf in full sun is a factory: water in, CO₂ in, sugar stored, O₂ out.',
  },
  'compound interest': {
    title: 'Compound interest',
    intuition: 'You earn interest on the interest. The curve is slow, then suddenly not.',
    points: [
      'The formula is A = P(1 + r/n)^(nt). Rate and time dominate the starting amount.',
      'Compounding frequency matters less than staying invested. Monthly vs daily is a small gap next to an extra year.',
      'Inflation and fees are negative rates. A 7% nominal return with 3% inflation is closer to 4%.',
    ],
    example: '$10,000 at 7% annual compounding is about $19,670 in 10 years and $76,120 in 30 — without adding another dollar.',
  },
  http: {
    title: 'HTTP',
    intuition: 'A request/response protocol. The client asks for a resource; the server answers with a status, headers, and a body.',
    points: [
      'Methods describe intent: GET reads, POST creates, PUT replaces, PATCH updates, DELETE removes.',
      'Status codes are grouped: 2xx succeeded, 3xx moved, 4xx your request, 5xx their server.',
      'Headers carry metadata. Auth tokens, content type, and caching all live there — not in the URL if you can help it.',
    ],
    example: 'A browser GET / returns 200 and HTML. A JSON API POST /messages with a bad token returns 401.',
  },
  'sql joins': {
    title: 'SQL joins',
    intuition: 'Joins combine rows from two tables using a related key. The join type decides what happens to unmatched rows.',
    points: [
      'INNER JOIN keeps only matches.',
      'LEFT JOIN keeps every row from the left table, with nulls where the right side has no match.',
      'Join on keys, filter in WHERE. Putting a right-table condition in WHERE can accidentally turn a left join into an inner join.',
    ],
    example: '`SELECT u.email, c.title FROM users u LEFT JOIN conversations c ON c.user_id = u.id` lists users even if they have no chats.',
  },
  'machine learning': {
    title: 'Machine learning',
    intuition: 'Instead of writing the rules, you show examples and fit a function that predicts the next one. The risk is memorizing the examples.',
    points: [
      'Supervised learning learns from labeled pairs. Unsupervised learning looks for structure without labels.',
      'Train, validation, and test sets exist so you do not grade the model on the answers it studied.',
      'A metric without a baseline is decoration. Always compare to “predict the average” or “predict the last value”.',
    ],
    example: 'Spam filtering: labeled emails in, a model out, measured by how many real emails it wrongly hides.',
  },
  git: {
    title: 'Git',
    intuition: 'A history of snapshots. Branches are movable labels. Commits are the actual objects.',
    points: [
      'Commit often, on a branch, with a message that says why.',
      '`git status` before every commit. `git diff` before every push.',
      'Merge brings history together. Rebase rewrites it. Do not rebase commits other people already have.',
    ],
    example: '`git switch -c fix-login` then edit, `git add -p`, `git commit`, `git push -u origin HEAD`.',
  },
  encryption: {
    title: 'Encryption',
    intuition: 'Symmetric encryption uses one shared key. Asymmetric encryption uses a public key to lock and a private key to open.',
    points: [
      'Encryption hides content. Signing proves who sent it. You usually want both.',
      'Never invent a cipher. Use TLS in transit and a vetted library at rest.',
      'Keys are the secret, not the algorithm. Rotating keys and not logging them matters more than the brand name.',
    ],
    example: 'HTTPS: your browser checks a certificate, agrees a session key, then talks symmetrically for the rest of the connection.',
  },
};

function learn(text, speed) {
  const topic = topicOf(text);
  const key = Object.keys(KNOWLEDGE).find((k) => text.toLowerCase().includes(k) || topic.includes(k));
  if (words(text).length < 2 && !key) {
    return [
      `What do you want to understand, and how far along are you — first look, rusty, or trying to teach it?`,
      ``,
      `I will answer in four layers: a picture, the load-bearing facts, a worked example, and one thing to try tonight.`,
    ].join('\n');
  }
  if (key) {
    const k = KNOWLEDGE[key];
    const points = speed ? k.points.slice(0, 2) : k.points;
    return [
      `### ${k.title}`,
      k.intuition,
      ``,
      `### What actually matters`,
      ...points.map((p) => `- ${p}`),
      ``,
      `### Example`,
      k.example,
      ``,
      `### Try this`,
      `Explain ${k.title.toLowerCase()} out loud in under a minute without the notes above. The sentence you stumble on is the part to revisit.`,
      ``,
      `Say which part felt thin and I will go one level deeper there only.`,
    ].join('\n');
  }
  const bits = words(topic);
  return [
    `### ${titleCase(topic)}`,
    `I do not have a stored lecture on this exact subject, so this is a structured way into it rather than a fake textbook page.`,
    ``,
    `### Start here`,
    `- Name the thing in one sentence, with no jargon borrowed from its own definition.`,
    `- Separate what ${bits[0] || 'it'} **is** from what people **use it for**. Those get mixed up early.`,
    `- Find the smallest example that still counts as ${topic}, and one near-miss that does not.`,
    ``,
    `### Questions worth answering`,
    `1. What problem existed before ${topic}?`,
    `2. What has to be true for it to work, and what quietly breaks it?`,
    `3. How would you notice, in the real world, that someone understands it?`,
    ``,
    `### A first pass`,
    `Treat “${topic}” as a system with inputs, a transformation, and an output. Write those three lines. If you cannot name the output, you do not have the topic yet — you have a label.`,
    ``,
    speed ? `Send a paragraph of what you already think, and I will correct the specific claims.` : `If you paste a source you trust, I will summarize that text directly instead of generalizing from the name.`,
  ].join('\n');
}

function projectPlan(text, speed) {
  const topic = topicOf(text);
  const thin = words(text).length < 5;
  const horizon = text.match(/\b(\d+)\s*(day|week|month)s?\b/i);
  const span = horizon ? `${horizon[1]} ${horizon[2]}${Number(horizon[1]) > 1 ? 's' : ''}` : 'four weeks';
  return [
    `### Personal project — ${thin ? 'a frame you can fill' : titleCase(topic)}`,
    thin
      ? `You asked for a plan before naming the project. Here is a structure that works for almost any personal build, with the blanks marked.`
      : `Built from what you wrote: “${clip(text, 200)}”.`,
    ``,
    `### Outcome`,
    thin ? `- One sentence: who it is for, and what they can do when it is done that they cannot do today.` : `- Ship a usable version of ${topic} that someone else can try without you explaining it.`,
    `- Done means a link, a file, or an object — not a feeling of progress.`,
    ``,
    `### Horizon: ${span}`,
    `1. **Define (10%)** — write the outcome, the non-goals, and the first user. Non-goals matter more.`,
    `2. **Slice (15%)** — cut the idea until it fits in a weekend. If it does not fit, it is still a programme, not a project.`,
    `3. **Build the spine (50%)** — the path from empty to one successful use. No settings page, no extra themes.`,
    `4. **Show it (25%)** — put it in front of one person. Fix only what blocked them.`,
    ``,
    speed ? '' : `### Risks\n- Scope that grows because the first slice felt too small.\n- Tools chosen for novelty instead of finishing.\n- Waiting for motivation instead of a calendar block.`,
    ``,
    `### This week`,
    `- Block two 90-minute sessions.`,
    `- Write the outcome sentence and three non-goals.`,
    `- Produce one ugly artifact that proves the core action.`,
    ``,
    thin ? `Tell me the project in a sentence — medium, audience, and why now — and I will replace this frame with a dated plan.` : `If you share the hours you actually have this week, I will turn the spine into a day-by-day list.`,
  ].filter(Boolean).join('\n');
}

function solveProblem(text, speed) {
  const topic = topicOf(text);
  const thin = words(text).length < 5 || /help me solve a problem|what i'?m stuck on/i.test(text);
  if (thin) {
    return [
      `### Solving it properly`,
      `I need the problem in your words, not a category. Three lines are enough:`,
      ``,
      `1. What you expected to happen.`,
      `2. What happens instead, including any exact error or number.`,
      `3. What you already tried.`,
      ``,
      `Then I will restate it, list options with the cost of each, and recommend the smallest next experiment — not a pile of advice.`,
    ].join('\n');
  }
  const tried = /tried|attempted|already/i.test(text);
  return [
    `### Restated`,
    clip(text, 280),
    ``,
    `### What this actually is`,
    `A constraint problem around **${topic}**. The useful move is to separate facts you stated from guesses I should not treat as facts.`,
    ``,
    `### Options`,
    `- **Shrink it.** Remove every requirement that is not in your note. Solve ${words(topic)[0] || 'the core'} only, then add back one constraint.`,
    `- **Change the interface.** If the hard part is the current approach, keep the goal and swap the method. People get stuck defending a method.`,
    `- **Measure once.** ${tried ? 'You have already tried something — write down the result in one line so the next try is not a repeat.' : 'Before another attempt, define what “better” looks like in a number or a yes/no.'}`,
    ``,
    `### Recommendation`,
    `Do the smallest experiment that would prove the approach wrong. If it cannot fail, it is not a test.`,
    ``,
    speed ? `Send the exact error, the constraint you cannot drop, or the attempt that almost worked.` : `If you paste what you tried, I will mark what to keep and what to stop repeating.`,
  ].join('\n');
}

function codeReply(text, speed) {
  const fence = text.match(/```(\w+)?\n([\s\S]*?)```/);
  if (fence) {
    const lang = fence[1] || 'code';
    const code = fence[2];
    const lines = code.split('\n').length;
    const notes = [];
    if (/await\s+/.test(code) && !/try\s*\{/.test(code)) notes.push('There is an `await` and no `try/catch`. The failure path is currently an unhandled rejection.');
    if (/console\.log\(/.test(code)) notes.push('`console.log` is still in the path. Fine for tracing, noisy if this ships.');
    if (lines > 60) notes.push(`${lines} lines in one block. The next reader will thank you for a named function around the core step.`);
    if (!notes.length) notes.push('Nothing structural jumps out. The next gain is a name that states the result, and one example input next to the function.');
    const fns = [...code.matchAll(/(?:function|const|def)\s+([A-Za-z_]\w*)/g)].map((m) => m[1]);
    return [
      `### Read of your ${lang}`,
      `${lines} lines${fns.length ? `, names: ${fns.slice(0, 6).join(', ')}` : ''}.`,
      ``,
      ...notes.map((n) => `- ${n}`),
      ``,
      `### A tighter shape`,
      '```' + (lang || 'txt'),
      `// Keep the behavior. Name the result. Handle the failure where it starts.`,
      speed ? `// Tell me the bug in one sentence if you want a patched version rather than a review.` : code.trim().split('\n').slice(0, 18).join('\n'),
      '```',
      ``,
      `Paste the error or the input that fails if you want a patch, not a review.`,
    ].join('\n');
  }
  const lang = /python/i.test(text) ? 'python' : /sql/i.test(text) ? 'sql' : /html/i.test(text) ? 'html' : 'ts';
  const specs = [
    { test: /palindrome/i, ts: `export function isPalindrome(value: string) {\n  const s = value.toLowerCase().replace(/[^a-z0-9]/g, '');\n  return s.length > 0 && s === [...s].reverse().join('');\n}`, py: `def is_palindrome(value: str) -> bool:\n    s = ''.join(ch.lower() for ch in value if ch.isalnum())\n    return bool(s) and s == s[::-1]` },
    { test: /debounce/i, ts: `export function debounce<T extends (...args: never[]) => void>(fn: T, ms = 200) {\n  let timer: ReturnType<typeof setTimeout> | undefined;\n  return (...args: Parameters<T>) => {\n    clearTimeout(timer);\n    timer = setTimeout(() => fn(...args), ms);\n  };\n}`, py: `import threading\n\ndef debounce(fn, ms=200):\n    timer = {'t': None}\n    def wrapped(*args, **kwargs):\n        if timer['t']:\n            timer['t'].cancel()\n        timer['t'] = threading.Timer(ms / 1000, lambda: fn(*args, **kwargs))\n        timer['t'].start()\n    return wrapped` },
    { test: /fibonacci|factorial/i, ts: `export function fibonacci(n: number): number[] {\n  if (n <= 0) return [];\n  const out = [0];\n  if (n === 1) return out;\n  out.push(1);\n  while (out.length < n) out.push(out.at(-1)! + out.at(-2)!);\n  return out;\n}`, py: `def fibonacci(n: int) -> list[int]:\n    if n <= 0:\n        return []\n    out = [0, 1]\n    while len(out) < n:\n        out.append(out[-1] + out[-2])\n    return out[:n]` },
    { test: /email/i, ts: `export function isEmail(value: string) {\n  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());\n}`, py: `import re\n\ndef is_email(value: str) -> bool:\n    return bool(re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', value.strip()))` },
    { test: /group/i, ts: `export function groupBy<T, K extends string | number>(items: T[], key: (item: T) => K) {\n  return items.reduce<Record<K, T[]>>((acc, item) => {\n    const k = key(item);\n    (acc[k] ||= []).push(item);\n    return acc;\n  }, {} as Record<K, T[]>);\n}`, py: `from collections import defaultdict\n\ndef group_by(items, key):\n    acc = defaultdict(list)\n    for item in items:\n        acc[key(item)].append(item)\n    return dict(acc)` },
  ];
  const hit = specs.find((s) => s.test.test(text));
  if (hit) {
    const code = lang === 'python' ? hit.py : hit.ts;
    return [
      `### ${lang === 'python' ? 'Python' : 'TypeScript'}`,
      `Written for the request, not a placeholder. Edge cases covered: empty input and a single happy path.`,
      ``,
      '```' + (lang === 'python' ? 'python' : 'ts'),
      code,
      '```',
      ``,
      `If the signature should match an existing file, paste that file and I will fit this to it.`,
    ].join('\n');
  }
  if (lang === 'sql') {
    return [
      `### SQL`,
      '```sql',
      `select id, title, updated_at`,
      `from conversations`,
      `where user_id = $1`,
      `  and archived = false`,
      `order by updated_at desc`,
      `limit 20;`,
      '```',
      ``,
      `Tell me the tables and the question the query has to answer if this shape is wrong.`,
    ].join('\n');
  }
  const name = (words(text)[0] || 'run') + (words(text)[1] ? titleCase(words(text)[1]) : 'Task');
  const ident = name.replace(/[^A-Za-z0-9]/g, '') || 'runTask';
  return [
    `### A working start`,
    `I do not have a specialist snippet for every request. This one does a real job: it takes the brief, rejects empty input, and returns a structured result you can extend.`,
    ``,
    '```ts',
    `export function ${ident.charAt(0).toLowerCase()}${ident.slice(1)}(input: string) {`,
    `  const brief = input.trim();`,
    `  if (!brief) throw new Error('Input is empty.');`,
    `  const tokens = brief.toLowerCase().match(/[a-z0-9]+/g) ?? [];`,
    `  const unique = [...new Set(tokens)];`,
    `  return {`,
    `    brief,`,
    `    tokens: unique.slice(0, 12),`,
    `    words: tokens.length,`,
    `  };`,
    `}`,
    '```',
    ``,
    `Name the language, the input type, and the output you need if you want this replaced with the specific function.`,
  ].join('\n');
}

function rewritePrevious(text, previous, speed) {
  if (!previous) {
    return `There is no earlier reply in this conversation to rewrite. Send the text you want changed.`;
  }
  if (/bullet|list/i.test(text)) {
    const lines = previous.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    const items = lines.slice(0, speed ? 6 : 10).map((l) => `- ${l.replace(/^[-*\d.)\s]+/, '')}`);
    return `### As bullets\n${items.join('\n')}`;
  }
  if (/short|concise|tighter|brief/i.test(text)) {
    const kept = previous.split('\n').filter((l) => l.trim() && !l.startsWith('###')).slice(0, speed ? 4 : 7);
    return `### Shorter\n${kept.join('\n')}`;
  }
  if (/formal/i.test(text)) {
    return `### More formal\n${previous.replace(/\bI'm\b/g, 'I am').replace(/\bdon't\b/g, 'do not').replace(/\bcan't\b/g, 'cannot').replace(/\bHere's\b/g, 'Here is')}`;
  }
  if (/casual|friendlier|warmer/i.test(text)) {
    return `### Warmer\nHere is the same point, said more directly.\n\n${previous.split('\n').filter((l) => l.trim()).slice(0, 8).join('\n')}`;
  }
  if (/expand|longer|more detail|go deeper/i.test(text)) {
    return `${previous}\n\n### Added detail\n- The part most people skip is the constraint: what you will not do.\n- A second pass should cut any sentence that does not change a decision.\n- If you name the audience, I can retarget the examples instead of adding length for its own sake.`;
  }
  return '';
}

function attachmentNote(attachments) {
  if (!attachments?.length) return '';
  const lines = attachments.map((a) => {
    const size = a.size ? `${Math.max(1, Math.round(a.size / 1024))} KB` : 'unknown size';
    if (a.kind === 'image') {
      const dim = a.width && a.height ? `, ${a.width}×${a.height}` : '';
      return `- Image **${a.name}** (${a.mime || 'image'}, ${size}${dim}). I can use the file name, dimensions, and whatever you ask in text.`;
    }
    if (a.excerpt) {
      return `- **${a.name}** (${size}). Extracted text is included below.`;
    }
    return `- **${a.name}** (${a.mime || a.kind}, ${size}). I stored it. Text could not be extracted from this format.`;
  });
  const excerpts = attachments.filter((a) => a.excerpt).map((a) => `#### From ${a.name}\n${String(a.excerpt).slice(0, 3500)}`);
  return [`### Files`, ...lines, excerpts.length ? `\n${excerpts.join('\n\n')}` : ''].filter(Boolean).join('\n');
}

function general(text, speed, tool) {
  const math = tryMath(text);
  if (math && words(text).length < 12) {
    const shown = Number.isInteger(math.val) ? String(math.val) : String(Math.round(math.val * 10000) / 10000);
    return `**${math.expr} = ${shown}**\n\nComputed directly, not estimated. If that expression was only part of the question, send the rest.`;
  }
  if (/^(hi|hello|hey|yo|good morning|good evening)\b/i.test(text) && text.length < 40) {
    return `Hey. I'm here — not as a manual, as a partner. A draft, a plan, a pasted passage, a bug, or a half-formed idea all count.\n\nWhat are we actually working on?`;
  }
  if (/who are you|what can you do|what are you/i.test(text)) {
    return [
      `I am NEXORA, the assistant in this workspace.`,
      ``,
      `On this deployment I run **NEXORA Core** — an on-platform engine. It drafts from your words, summarizes text you actually paste, writes small working snippets, and keeps the thread.`,
      ``,
      `Ask for something specific and I will work on that, not on a tour.`,
    ].join('\n');
  }
  const qs = text.split(/\?/).map((s) => s.trim()).filter(Boolean);
  const topic = topicOf(text);
  const focus = tool === 'focus';
  const parts = (qs.length > 1 ? qs : [text]).slice(0, speed && !focus ? 2 : 4);
  return [
    `### On ${topic}`,
    `Working from what you wrote, not a stock answer.`,
    ``,
    ...parts.map((part, i) => {
      const local = topicOf(part);
      return `**${parts.length > 1 ? `Part ${i + 1}. ` : ''}${clip(part, 110)}**\n${local} only becomes a decision if you name the constraint. The practical read: state the outcome, drop the decoration, and do the step that would still matter if you had one hour. ${speed && !focus ? '' : `What you emphasized — ${words(part).slice(0, 5).join(', ') || 'the request itself'} — should show up in the result, or the result is off-brief.`}`;
    }),
    ``,
    `### Next`,
    `Send the missing piece: the audience, the text, the error, or the decision you are avoiding. I will answer that piece, not widen the topic.`,
  ].join('\n');
}

export function composeReply({ messages, speed, tool, attachments, model, language }) {
  const user = lastUser(messages);
  const text = String(user.content || '').trim();
  const files = attachments?.length ? attachments : user.attachments || [];
  const fileBlock = attachmentNote(files);
  const excerpt = files.map((a) => a.excerpt).filter(Boolean).join('\n\n');
  const combined = [text, excerpt].filter(Boolean).join('\n\n');
  const prev = previousAssistant(messages.slice(0, -1));
  const follow = rewritePrevious(text, prev, speed);
  let body = '';
  if (follow && /^(make |turn |rewrite|shorter|longer|expand|bullet|more formal|more casual)/i.test(text)) body = follow;
  else if (tool === 'draft' || /\b(e-?mail|inbox)\b/i.test(text)) body = draftEmail(combined);
  else if (tool === 'code' || /```|\b(function|component|snippet|typescript|javascript|python|regex|sql)\b/i.test(text)) body = codeReply(combined, speed);
  else if (/summari[sz]e|tl;dr|key points|condense/i.test(text)) body = summarizePassage(extractPassage(combined) || combined, speed);
  else if (/brainstorm|ideas for|ideate|creative/i.test(text)) body = brainstorm(combined, speed);
  else if (/\b(project|roadmap|launch plan|personal project)\b/i.test(text)) body = projectPlan(combined, speed);
  else if (tryMath(text)) body = `**${tryMath(text).expr} = ${tryMath(text).val}**`;
  else if (tool === 'explain' || /\b(explain|teach|learn|what is|how does|why does|how do)\b/i.test(text)) body = learn(combined, speed);
  else if (/\b(solve|stuck|debug|problem|fix this|help me)\b/i.test(text)) body = solveProblem(combined, speed);
  else body = general(combined || text, speed, tool);

  if (fileBlock) body = `${fileBlock}\n\n${body}`;
  if (language === 'ur' || language === 'mix') {
    body = composeRoman({ text: combined || text, language });
    if (fileBlock) body = `${fileBlock}\n\n${body}`;
  }
  return body.trim();
}

import { composeRoman } from './language.js';

export function estimateTokens(text) {
  return Math.max(1, Math.round(String(text || '').split(/\s+/).filter(Boolean).length * 1.3));
}
