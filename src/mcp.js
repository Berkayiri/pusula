const http = require('node:http');
const { timingSafeEqual, createHash } = require('node:crypto');
const { dateKey, addDays } = require('./repeat');
const { noteText, noteMarkdown } = require('./notes');
const { totals, savedBetween, sharedList, walletList, recurringList, assetList, netWorth } = require('./money');
const routines = require('./routines');

// Yapay zekâ araçları (Claude, Codex, Gemini) için yerel bağlantı. Yalnızca bu bilgisayardan, yalnızca anahtarla
// ve Pusula'nın kilidi açıkken çalışır. Şifre kasasına dokunan hiçbir araç yoktur.
const text = (type, description, extra = {}) => ({ type, description, ...extra });
const schema = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const DATE = text('string', 'Tarih, YYYY-AA-GG biçiminde. Örnek: 2027-01-15');

function createTools(host) {
  const data = () => host.read();
  const day = () => dateKey(new Date());
  const taskView = task => ({ id: task.id, title: task.title, date: task.date, time: task.time || null, description: task.description || '', repeat: task.repeat?.type || 'none' });
  const todoView = todo => ({ id: todo.id, title: todo.title, priority: todo.priority || null, due: todo.due || null,
    steps: (todo.steps || []).map(step => ({ title: step.title, done: Boolean(step.done) })) });
  const list = [
    ['get_today', 'Bugünün özetini verir: bugünkü ve gecikmiş takvim görevleri, bekleyen yapılacaklar ve açık hedefler.', schema(), () => {
      const now = day();
      return { date: now, tasks: data().tasks.filter(task => task.date <= now).map(taskView), todos: (data().todos || []).map(todoView),
        goals: (data().goals || []).filter(goal => !goal.done).map(goal => ({ id: goal.id, title: goal.title })) };
    }],
    ['list_tasks', 'Takvim görevlerini tarih aralığına göre listeler. Aralık verilmezse bugünden sonraki 30 günü getirir.',
      schema({ from: DATE, to: DATE }), ({ from = day(), to = addDays(from, 30) }) =>
        data().tasks.filter(task => task.date >= from && task.date <= to).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(taskView)],
    ['add_task', 'Takvime belirli bir güne görev ekler.', schema({ title: text('string', 'Görev başlığı'), date: DATE,
      time: text('string', 'İsteğe bağlı saat, SS:DD biçiminde'), description: text('string', 'İsteğe bağlı açıklama') }, ['title', 'date']),
      input => { host.run('taskSave', input); return 'Görev eklendi: ' + input.title + ' (' + input.date + ')'; }],
    ['complete_task', 'Bir takvim görevini tamamlandı olarak işaretler.', schema({ id: text('string', 'Görevin kimliği') }, ['id']),
      ({ id }) => { host.run('taskComplete', id); return 'Görev tamamlandı.'; }],
    ['list_todos', 'Tarihsiz yapılacaklar listesini getirir.', schema(), () => (data().todos || []).map(todoView)],
    ['add_todo', 'Yapılacaklar listesine madde ekler.', schema({ title: text('string', 'Madde başlığı'), due: DATE }, ['title']),
      ({ title, due }) => { const todo = host.run('todoSave', { title, due }); return { id: todo.id, title: todo.title }; }],
    ['complete_todo', 'Bir yapılacak maddesini tamamlandı olarak işaretler.', schema({ id: text('string', 'Maddenin kimliği') }, ['id']),
      ({ id }) => { host.run('todoComplete', id); return 'Madde tamamlandı.'; }],
    ['search_notes', 'Not sayfalarında başlık, etiket ve içerik arar. Boş sorgu en son düzenlenen notları getirir.',
      schema({ query: text('string', 'Aranacak metin') }), ({ query = '' }) => {
        const wanted = String(query).toLocaleLowerCase('tr-TR').trim();
        return (data().notes || []).map(note => ({ note, body: noteText(note.body || []) }))
          .filter(({ note, body }) => !wanted || [note.title, (note.tags || []).join(' '), body].join(' ').toLocaleLowerCase('tr-TR').includes(wanted))
          .sort((a, b) => (b.note.updatedAt || 0) - (a.note.updatedAt || 0)).slice(0, 25)
          .map(({ note, body }) => ({ id: note.id, title: note.title, tags: note.tags || [], excerpt: body.replace(/\s+/g, ' ').trim().slice(0, 200) }));
      }],
    ['read_note', 'Bir not sayfasının tamamını Markdown olarak getirir.', schema({ id: text('string', 'Notun kimliği') }, ['id']), ({ id }) => {
      const note = (data().notes || []).find(item => item.id === id);
      if (!note) throw new Error('Not bulunamadı.');
      return noteMarkdown(note);
    }],
    ['add_note', 'Yeni bir not sayfası oluşturur. Metnin her satırı ayrı bir paragraf olur.',
      schema({ title: text('string', 'Sayfa başlığı'), text: text('string', 'Düz metin içerik') }, ['title', 'text']), input => {
        const body = String(input.text).slice(0, 100000).split(/\r?\n/).map(line => ({ tag: 'div', children: line ? [line] : [{ tag: 'br' }] }));
        const note = host.run('noteSave', { title: input.title, body, tags: '', images: {} });
        return { id: note.id, title: note.title };
      }],
    ['list_goals', 'Hedefleri, ilerlemeleri ve alt adımlarıyla listeler.', schema(), () => (data().goals || []).map(goal => ({
      id: goal.id, title: goal.title, done: Boolean(goal.done), target: goal.target || null, current: goal.current || 0, unit: goal.unit || '',
      steps: (goal.steps || []).map(step => ({ title: step.title, done: Boolean(step.done) })) }))],
    ['add_money_entry', 'Finans bölümüne gelir ya da gider kaydı ekler. Cüzdan adı verilmezse ilk cüzdana yazılır.', schema({ type: text('string', 'income (gelir) veya expense (gider)', { enum: ['income', 'expense'] }),
      amount: text('number', 'Tutar, TL'), category: text('string', 'Kategori, örnek: Market'), date: DATE, note: text('string', 'İsteğe bağlı açıklama'),
      wallet: text('string', 'İsteğe bağlı cüzdan adı. Adlar get_money_summary ile görülür.') },
      ['type', 'amount', 'category']), ({ wallet: name, ...input }) => {
        const wallets = walletList(data());
        const wanted = String(name ?? '').trim().toLocaleLowerCase('tr-TR');
        const wallet = wanted ? wallets.find(item => item.title.toLocaleLowerCase('tr-TR') === wanted) : wallets[0];
        if (!wallet) throw new Error('Bu adla bir cüzdan yok. Cüzdanlar: ' + wallets.map(item => item.title).join(', '));
        host.run('moneySave', { ...input, date: input.date || day(), walletId: wallet.id });
        return 'Kayıt eklendi: ' + wallet.title;
      }],
    ['get_money_summary', 'Bir ayın gelir, gider, net (gelir eksi gider) ve kategori dökümünü cüzdan cüzdan ve toplam olarak; o ay birikime ayrılan tutarı (savedThisMonth; cüzdanda kalan = net eksi bu tutar), cüzdanların kendi birikim hedeflerini ve ortak hedefleri (sharedSavings), düzenli ödemeleri (abonelik, fatura) ve net varlığı verir.',
      schema({ month: text('string', 'Ay, YYYY-AA biçiminde. Verilmezse bu ay.') }), ({ month = day().slice(0, 7) }) => {
        if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Ay YYYY-AA biçiminde olmalı.');
        const wallets = walletList(data());
        const sum = entries => totals(entries, month + '-01', month + '-31');
        return { month, total: sum(wallets.flatMap(wallet => wallet.entries)),
          wallets: wallets.map(wallet => ({ name: wallet.title, ...sum(wallet.entries), savedThisMonth: savedBetween(data(), wallet.id, month + '-01', month + '-31'),
            savings: wallet.savings.map(({ title, target, saved }) => ({ title, target, saved })) })),
          sharedSavings: sharedList(data()).map(({ title, target, saved }) => ({ title, target, saved })),
          recurring: recurringList(data()).map(({ title, kind, amount, period, next }) => ({ title, kind, amount, period, next })),
          netWorth: netWorth(assetList(data())) };
      }],
    ['get_routines', 'Günlük rutinleri bir günün durumu, serisi ve son 30 günün tutma oranıyla listeler.',
      schema({ date: text('string', 'Gün, YYYY-AA-GG biçiminde. Verilmezse bugün.') }), ({ date = day() }) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Gün YYYY-AA-GG biçiminde olmalı.');
        return routines.list(data()).map(routine => ({
          id: routine.id, title: routine.title, kind: routine.kind, target: routine.kind === 'check' ? null : routine.target, unit: routine.unit,
          due: routines.isDue(routine, date), value: routines.valueOf(routine, date), done: routines.isDone(routine, date),
          streak: routines.streakOf(routine, day()).current, rate30: routines.rateOf(routine, addDays(day(), -29), day(), day()).percent }));
      }],
    ['log_routine', 'Bir rutinin bir güne ait kaydını yazar. İşaretlenen rutinde done, sayılan ya da sınırlanan rutinde value kullanılır.',
      schema({ id: text('string', 'Rutinin kimliği (get_routines ile görülür)'), date: DATE, done: text('boolean', 'İşaretlenen rutin için: yapıldı mı'),
        value: text('number', 'Sayılan ya da sınırlanan rutin için o günün toplam değeri') }, ['id']), input => {
        if (input.done === undefined && input.value === undefined) throw new Error('done ya da value ver.');
        const routine = host.run('routineLog', { id: input.id, date: input.date || day(), ...(input.value !== undefined ? { value: input.value } : { done: input.done }) });
        return 'Kaydedildi: ' + routine.title;
      }]
  ];
  return new Map(list.map(([name, description, inputSchema, run]) => [name, { name, description, inputSchema, run }]));
}

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
// Tek bir JSON-RPC iletisini yanıtlar. Bildirimler (id'siz) için undefined döner.
function respond(message, tools, host) {
  const { id, method, params } = message || {};
  const fail = (code, text) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message: text } });
  if (message?.jsonrpc !== '2.0' || typeof method !== 'string') return fail(-32600, 'Geçersiz istek.');
  if (id === undefined) return undefined;
  const ok = result => ({ jsonrpc: '2.0', id, result });
  if (method === 'initialize') {
    return ok({ protocolVersion: VERSIONS.includes(params?.protocolVersion) ? params.protocolVersion : VERSIONS[0],
      capabilities: { tools: {} }, serverInfo: { name: 'pusula', version: host.version },
      instructions: 'Pusula, kullanıcının kişisel planlama uygulamasıdır: takvim görevleri, yapılacaklar, notlar, hedefler, günlük rutinler ve finans (gelir-gider, düzenli ödemeler). Şifre kasasına erişim yoktur. Tarihler YYYY-AA-GG biçimindedir.' });
  }
  if (method === 'ping') return ok({});
  if (method === 'tools/list') return ok({ tools: [...tools.values()].map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
  if (method === 'tools/call') {
    const tool = tools.get(params?.name);
    if (!tool) return fail(-32602, 'Bilinmeyen araç: ' + params?.name);
    const reply = (value, isError = false) => ok({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 1) }], isError });
    if (!host.unlocked()) return reply('Pusula kilitli. Kullanıcıdan Pusula’yı açıp PIN’ini girmesini iste.', true);
    try {
      const input = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      for (const key of tool.inputSchema.required) if (input[key] === undefined || input[key] === '') throw new Error('Eksik bilgi: ' + key);
      const result = tool.run(input);
      host.changed();
      return reply(result);
    } catch (error) { return reply(String(error.message || error), true); }
  }
  return fail(-32601, 'Desteklenmeyen yöntem: ' + method);
}
const digest = value => createHash('sha256').update(String(value)).digest();
function createServer({ port, token, host }) {
  const tools = createTools(host);
  const allowed = new Set(['127.0.0.1:' + port, 'localhost:' + port]);
  const server = http.createServer((request, response) => {
    const send = (status, body) => {
      response.writeHead(status, body === undefined ? {} : { 'Content-Type': 'application/json; charset=utf-8' });
      response.end(body === undefined ? undefined : JSON.stringify(body));
    };
    // Tarayıcıdaki bir sayfanın bu adrese ulaşmasını engeller: Origin başlığı olan istekler ve yabancı Host reddedilir.
    if (!allowed.has(request.headers.host) || request.headers.origin) return send(403, { error: 'Yalnızca bu bilgisayardan erişilebilir.' });
    if (request.url !== '/mcp') return send(404, { error: 'Bulunamadı.' });
    const given = /^Bearer (.+)$/.exec(request.headers.authorization || '')?.[1] || '';
    if (!timingSafeEqual(digest(given), digest(token))) return send(401, { error: 'Bağlantı anahtarı geçersiz.' });
    if (request.method !== 'POST') return send(405, { error: 'Yalnızca POST desteklenir.' });
    const chunks = [];
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size > 1048576) request.destroy();
      else chunks.push(chunk);
    });
    request.on('end', () => {
      let message;
      try { message = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { return send(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON okunamadı.' } }); }
      const replies = (Array.isArray(message) ? message : [message]).map(item => respond(item, tools, host)).filter(Boolean);
      if (!replies.length) return send(202);
      send(200, Array.isArray(message) ? replies : replies[0]);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}
module.exports = { createTools, respond, createServer };
