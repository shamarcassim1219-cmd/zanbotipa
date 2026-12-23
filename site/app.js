(function () {
  'use strict';
  if (window.top !== window.self) return;   // never run inside another site's frame
  // opened as http:// the server refuses the page and a password would not be safe: go to https first
  if (location.protocol === 'http:') { location.replace('https://' + location.host + location.pathname + location.search); return; }
  // Google login of the iPhone app ends on this page: hand the answer to the app, which checks it
  if (/[#&]state=ios-[0-9a-f]{32}(&|$)/.test(location.hash)) { location.replace('zanebot://google?' + location.hash.slice(1)); return; }
  var API = 'https://bot.zanebot.online', D = window.ZANEBOT;
  var store = {
    get: function (k) { try { return localStorage.getItem('zb_' + k) || ''; } catch (e) { return ''; } },
    set: function (k, v) { try { localStorage.setItem('zb_' + k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem('zb_' + k); } catch (e) {} },
    json: function (k) { try { return JSON.parse(store.get(k)) || null; } catch (e) { return null; } }
  };
  // what was seen last is drawn at once when the app opens, so nothing has to be waited for
  var number = store.get('number'), token = store.get('token'), account = store.get('account');
  var tg = store.json('tg'), status = store.json('status'), tools = store.json('tools'), info = store.json('info') || {}, boxes = store.json('boxes') || {}, me = store.json('me') || {}, purse = store.get('purse'), tgu = store.get('tgu'), plan = store.json('plan') || {}, synced = 0;
  // this browser's own name for "one email, one device": random, says nothing about the person
  var bid = store.get('bid');
  if (!/^[a-f0-9]{32}$/.test(bid)) { bid = Array.from(crypto.getRandomValues(new Uint8Array(16)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); store.set('bid', bid); }
  function me1(b) { return Object.assign({ ask: 1, browser: bid }, b); }
  var paused = false, asked = '';
  var tab = 'bots', page = 0, pairing = '', toastTimer = 0, stack = [], unread = 0;
  var lang = store.get('lang') || (/^(si|ta)/.exec(navigator.language || '') || ['en'])[0];
  var view = document.getElementById('view'), nav = document.getElementById('nav'), toast = document.getElementById('toast');
  document.documentElement.lang = lang;
  // iPhone / iPad get the glass look, Windows and other computers the desktop look
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  document.documentElement.classList.add(ios ? 'ios' : 'win');
  document.documentElement.classList.toggle('dark', store.get('dark') !== '0');   // black unless light was chosen
  D.icons.PhoneAndroid = ['M16 1H8C6.34 1 5 2.34 5 4v16c0 1.66 1.34 3 3 3h8c1.66 0 3-1.34 3-3V4c0-1.66-1.34-3-3-3zm-2 20h-4v-1h4v1zm3.25-3H6.75V4h10.5v14z'];
  Object.assign(D.words, {
    '{t} remaining': ['{t} ඉතිරියි', '{t} மீதம்'],
    'Free trial: {t} remaining': ['නොමිලේ කාලය: {t} ඉතිරියි', 'இலவச காலம்: {t} மீதம்'],
    'Your plan has ended': ['ඔබේ පැකේජය ඉවරයි', 'உங்கள் திட்டம் முடிந்தது'],
    '{d} days {h} h': ['දින {d} පැය {h}', '{d} நாட்கள் {h} மணி'],
    '{h} h {m} min': ['පැය {h} විනාඩි {m}', '{h} மணி {m} நிமிடம்'],
    'Do you want to log out? Pro, the wallet and your linked number stay with {email}. Log in with it again to get them back.': ['ඉවත් වෙන්න අවශ්‍යද? Pro, wallet එක සහ සම්බන්ධ කළ අංකය {email} එක්ක තියෙනවා. ආයෙත් ඒකෙන්ම ඇතුළු වුණාම ඒ ඔක්කොම ලැබෙනවා.', 'வெளியேறவா? Pro, wallet, இணைத்த எண் ஆகியவை {email} உடன் இருக்கும். மீண்டும் அதில் உள்நுழைந்தால் அனைத்தும் கிடைக்கும்.'],
    'On an iPhone: open this page in Safari, tap Share, then "Add to Home Screen".': ['අයිෆෝන් එකේ: මේ පිටුව Safari එකෙන් අරිලා, Share ඔබලා, "Add to Home Screen" තෝරන්න.', 'iPhone-இல்: இந்தப் பக்கத்தை Safari-இல் திறந்து, Share தட்டி, "Add to Home Screen" தேர்ந்தெடுக்கவும்.'],
    'Another device is logging in': ['තව උපාංගයක් ලොග් වෙනවා', 'மற்றொரு சாதனம் உள்நுழைகிறது'],
    'Accept': ['ඉඩ දෙන්න', 'அனுமதி'],
    'Decline': ['එපා', 'மறு'],
    'If you accept, you are logged out here.': ['ඉඩ දුන්නොත් මෙතනින් ලොග් අවුට් වෙනවා.', 'அனுமதித்தால் இங்கிருந்து வெளியேறுவீர்கள்.'],
    'Waiting for your other device': ['ඔබේ අනිත් උපාංගය එනකම් ඉන්නවා', 'உங்கள் மற்ற சாதனத்துக்குக் காத்திருக்கிறது'],
    'Press Accept on the device that is logged in.': ['දැනට ලොග් වෙලා ඉන්න උපාංගයේ "ඉඩ දෙන්න" ඔබන්න.', 'உள்நுழைந்துள்ள சாதனத்தில் "அனுமதி" அழுத்தவும்.'],
    'Check your email': ['ඔබේ ඊමේල් එක බලන්න', 'உங்கள் மின்னஞ்சலைப் பாருங்கள்'],
    'We sent a link to {email}. Open it and press Verify.': ['{email} එකට ලින්ක් එකක් යැව්වා. ඒක අරිලා Verify ඔබන්න.', '{email}-க்கு இணைப்பு அனுப்பினோம். அதைத் திறந்து Verify அழுத்தவும்.'],
    'The email could not be sent. Press Send again.': ['ඊමේල් එක යවන්න බැරි වුණා. නැවත යවන්න ඔබන්න.', 'மின்னஞ்சல் அனுப்ப முடியவில்லை. மீண்டும் அனுப்பு அழுத்தவும்.'],
    'Send again': ['නැවත යවන්න', 'மீண்டும் அனுப்பு'],
    'Send again ({t})': ['නැවත යවන්න ({t})', 'மீண்டும் அனுப்பு ({t})'],
    'The other device declined.': ['අනිත් උපාංගයෙන් එපා කිව්වා.', 'மற்ற சாதனம் மறுத்தது.'],
    'Logging in was declined 3 times today. Try again tomorrow.': ['අද 3 පාරක් එපා කිව්වා. හෙට උත්සාහ කරන්න.', 'இன்று 3 முறை மறுக்கப்பட்டது. நாளை முயலவும்.'],
    'Too many log in requests for this account. Try again in an hour.': ['මේ ගිණුමට ලොග් වෙන්න වැඩි වාර ගණනක් උත්සාහ කළා. පැයකින් උත්සාහ කරන්න.', 'அதிக முயற்சிகள். ஒரு மணி நேரத்தில் முயலவும்.'],
    'This took too long. Log in again.': ['වෙලාව ඉවරයි. ආයෙත් ලොග් වෙන්න.', 'நேரம் முடிந்தது. மீண்டும் உள்நுழையவும்.'],
    'You were logged out: this account is in use on another device.': ['ලොග් අවුට් වුණා: මේ ගිණුම තව උපාංගයක පාවිච්චි වෙනවා.', 'வெளியேற்றப்பட்டீர்கள்: இந்தக் கணக்கு மற்றொரு சாதனத்தில் பயன்பாட்டில் உள்ளது.'],
    'Paused': ['නවත්තලා', 'நிறுத்தப்பட்டுள்ளது'],
    'Your WhatsApp number (if you have a bot)': ['ඔබේ WhatsApp අංකය (බොට් එකක් තියෙනවා නම්)', 'உங்கள் WhatsApp எண் (bot இருந்தால்)']
  });

  // ---------- small helpers (text always goes in as text, never as HTML) ----------
  /** The app's own translations; {name} parts are filled in. */
  function t(en, a) {
    var w = lang !== 'en' && D.words[en], s = w ? w[lang === 'si' ? 0 : 1] || en : en;
    Object.keys(a || {}).forEach(function (k) { s = s.split('{' + k + '}').join(a[k]); });
    return s;
  }
  function h(tag, props) {
    var e = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) { if (k === 'class') e.className = props[k]; else e[k] = props[k]; });
    for (var i = 2; i < arguments.length; i++) [arguments[i]].flat(9).forEach(function (c) { if (c || c === 0) e.append(c); });
    return e;
  }
  function icon(name) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    (D.icons[name] || D.icons.SmartToy).forEach(function (d) { var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); });
    return s;
  }
  function chip(name, color) { var e = h('span', { class: 'ic' }, icon(name)); if (/^#[0-9a-f]{6}$/i.test(color || '')) e.style.background = color; return e; }
  function say(m) { clearTimeout(toastTimer); toast.textContent = m || ''; toast.hidden = !m; if (m) toastTimer = setTimeout(function () { toast.hidden = true; }, 4500); }
  function safe(u) { return /^https:\/\//i.test(u || '') ? u : ''; }   // only real web addresses become links or pictures
  function oops(e) { say(t(e && e.message || 'Something went wrong. Try again.')); }
  function time(ms) { return ms ? new Date(ms).toLocaleString(lang === 'en' ? [] : lang, { dateStyle: 'medium', timeStyle: 'short' }) : ''; }
  function fix(v) { v = String(v || '').replace(/\D/g, ''); return /^0\d{9}$/.test(v) ? '94' + v.slice(1) : v; }
  function card(title) { return h.apply(null, ['section', { class: 'card' }, title ? h('h2', {}, title) : null].concat([].slice.call(arguments, 1))); }
  function half(n) { n.classList.add('half'); return n; }
  function label(x) { return h('div', { class: 'label' }, x); }
  function field(name, input) { return h('label', {}, h('small', {}, name), input); }
  function btn(text, fn, cls) {
    var b = h('button', { type: 'button', class: 'btn ' + (cls || '') }, text);
    b.onclick = function () { var r = fn(b); if (r && r.then) { b.disabled = true; r.catch(oops).then(function () { b.disabled = false; }); } };
    return b;
  }
  /** A box with a question, like the app's own dialogs: gives true or false. */
  function ask(title, text, ok, red) {
    return new Promise(function (done) {
      var d = h('dialog', {}), end = function (v) { return function () { d.close(); d.remove(); done(v); }; };
      d.append(h('h2', {}, title), h('p', { class: 'sub' }, text), h('div', { class: 'acts' }, ok ? h('button', { type: 'button', onclick: end(false) }, t('Cancel')) : null, h('button', { type: 'button', class: red ? 'red' : '', onclick: end(true) }, ok || t('Done'))));
      d.oncancel = function () { d.remove(); done(false); };
      document.body.append(d); d.showModal();
    });
  }
  function copy(x) { return navigator.clipboard ? navigator.clipboard.writeText(x).then(function () { say(t('Copied')); }, oops) : Promise.resolve(); }
  function row(ic, color, title, sub, fn, extra) {
    return h('button', { type: 'button', class: 'row', onclick: fn }, chip(ic, color), h('span', { class: 'grow' }, title, sub ? h('small', {}, sub) : null), extra || null, icon('ChevronRight'));
  }
  function group(rows) { return h('div', { class: 'group' }, rows); }
  function hero(cls, ic, title, sub, right, more) { return h('section', { class: 'hero ' + cls }, h('div', { class: 'head' }, chip(ic), h('div', { class: 'grow' }, h('b', {}, title), sub ? h('small', {}, sub) : null), right || null), more || null); }
  function fold(ic, color, title, sub, body, open) { return h('details', { open: !!open }, h('summary', {}, chip(ic, color), h('span', { class: 'grow' }, title, sub ? h('small', {}, sub) : null), icon('KeyboardArrowDown')), h('div', {}, body)); }
  function request(path, body, query, plain, extra) {
    var head = { 'content-type': 'application/json' }, url = API + path, opt = { headers: head };
    if (token && !plain) { head['x-number'] = number; head['x-token'] = token; }
    if (account) head['x-account-token'] = account;
    if (tgu && path.indexOf('/api/tgu/') === 0) head['x-tgu'] = tgu;
    Object.assign(head, extra);
    if (body) { opt.method = 'POST'; opt.body = JSON.stringify(body); }
    if (query) url += '?' + new URLSearchParams(query);
    return fetch(url, opt).catch(function () { throw new Error('The server cannot be reached. Try again.'); });
  }
  function api(path, body, query, plain) {
    var mine = account;
    return request(path, body, query, plain).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (j.error === 'paused') pausePage(j.message); else if (paused) { paused = false; stack = []; render(); }
        if (r.ok && !j.error) return j;
        if (j.out && mine && mine === account) { loggedOut(); history.replaceState({ d: 0 }, ''); stack = []; auth(false, '', j.message); }
        var e = new Error(j.message || 'Something went wrong. Try again.'); e.status = r.status; e.code = j.error; e.wait = +j.wait || 0; throw e;
      });
    });
  }
  function blob(path, query, extra) { return request(path, null, query, !!extra, extra).then(function (r) { if (!r.ok) throw new Error('This file is not available.'); return r.blob(); }).then(function (b) { return { url: URL.createObjectURL(b), type: b.type }; }); }
  function base64(file) {
    return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = function () { no(new Error('Could not read that file.')); }; r.readAsDataURL(file); });
  }
  function photo(file, side) {   // smaller JPEG: quick to send, and always under the server's limit
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(file), i = new Image();
      i.onload = function () {
        var k = Math.min(1, side / Math.max(i.width, i.height)), c = document.createElement('canvas');
        c.width = Math.round(i.width * k); c.height = Math.round(i.height * k);
        c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        ok(c.toDataURL('image/jpeg', 0.85).split(',')[1]);
      };
      i.onerror = function () { no(new Error('Could not read that photo.')); };
      i.src = u;
    });
  }
  // ---------- one chat screen for WhatsApp, the Telegram bot and the person's own Telegram ----------
  /** A list of choices in a box: gives the chosen value, or null. */
  function choose(title, options) {
    return new Promise(function (done) {
      var d = h('dialog', { class: 'menu' }), end = function (v) { d.close(); d.remove(); done(v); };
      d.append(title ? h('h2', {}, title) : '', h('div', {}, options.map(function (o) { return o && h('button', { type: 'button', class: 'row' + (o.red ? ' red' : ''), onclick: function () { end(o.v); } }, o.icon ? icon(o.icon) : null, h('span', { class: 'grow' }, o.t, o.s ? h('small', {}, o.s) : null)); })));
      d.oncancel = function () { d.remove(); done(null); };
      d.onclick = function (e) { if (e.target === d) end(null); };
      document.body.append(d); d.showModal();
    });
  }
  function pick(accept) { return new Promise(function (done) { var i = h('input', { type: 'file', accept: accept }); i.onchange = function () { done(i.files[0] || null); }; i.oncancel = function () { done(null); }; i.click(); }); }
  function sticker(file) {   // any picture becomes a 512 x 512 sticker
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(file), i = new Image();
      i.onload = function () {
        var k = Math.min(512 / i.width, 512 / i.height), c = h('canvas', { width: 512, height: 512 }), w = i.width * k, y = i.height * k;
        c.getContext('2d').drawImage(i, (512 - w) / 2, (512 - y) / 2, w, y); URL.revokeObjectURL(u);
        var s = c.toDataURL('image/webp', 0.85);
        if (s.indexOf('data:image/webp') !== 0) return no(new Error('This browser cannot make stickers.'));
        ok(s.split(',')[1]);
      };
      i.onerror = function () { no(new Error('Could not read that photo.')); };
      i.src = u;
    });
  }
  var clock = function (s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); };
  var seenFiles = {}, seenOrder = [];   // pictures that were loaded once stay for a while
  function keepFile(id, get) {
    if (seenFiles[id]) return seenFiles[id];
    seenOrder.push(id);
    if (seenOrder.length > 80) { var old = seenOrder.shift(); (seenFiles[old] || Promise.resolve()).then(function (f) { if (f) URL.revokeObjectURL(f.url); }, function () {}); delete seenFiles[old]; }
    return seenFiles[id] = get().catch(function (e) { delete seenFiles[id]; throw e; });
  }
  /** o: { title, load(), send(text, reply), media(kind, data, extra), file(m), edit, del, more(oldest), once, kinds, menu }
   *  A message: { id, me, who, text, at, kind, secs, name, q: {text, mine}, edited, del, once, ticks, own } */
  function chatPage(o) {
    var list = h('div', { class: 'messages' }), text = h('textarea', { rows: 1, placeholder: t('Message'), enterKeyHint: 'send' }), over = h('div', { class: 'over', hidden: true }), last = '', msgs = [], older = [], mode = null, rec = null;
    var send = h('button', { type: 'button', class: 'rnd go', ariaLabel: t('Send'), onclick: go1 }), clip = h('button', { type: 'button', class: 'rnd', ariaLabel: t('Attach'), onclick: attach }, icon('AttachFile'));
    var bar = h('div', { class: 'composer' }, clip, text, send);
    var at = draw(o.title, [list, over, bar], o.menu ? h('button', { type: 'button', class: 'back', ariaLabel: t('More'), onclick: o.menu }, icon('MoreVert')) : null);
    document.body.className = 'chatting';
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && e.target.show) { var f = e.target.show; e.target.show = null; f(); } }); }, { root: list, rootMargin: '300px' });
    function grow() { text.style.height = 'auto'; text.style.height = Math.min(140, text.scrollHeight) + 'px'; face1(); }
    function face1() { send.replaceChildren(icon(rec || text.value.trim() || mode && mode.edit || !o.voice ? 'Send' : 'Mic')); send.ariaLabel = t(rec || text.value.trim() ? 'Send' : 'Voice message'); }
    text.oninput = grow;
    text.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && !/Android/i.test(navigator.userAgent)) { e.preventDefault(); go1(); } };
    function set(m) {   // reply or edit: shown above the text box
      mode = m; over.hidden = !m; over.replaceChildren();
      if (m) over.append(icon(m.edit ? 'Edit' : 'Reply'), h('span', { class: 'grow' }, h('b', {}, m.edit ? t('Editing message') : m.m.me ? t('Replying to yourself') : t('Replying to {name}', { name: m.m.who || o.title })), h('small', {}, m.m.text || '')), h('button', { type: 'button', class: 'back', ariaLabel: t('Cancel'), onclick: function () { if (m.edit) text.value = ''; set(null); grow(); } }, icon('Close')));
      if (m && m.edit) text.value = m.m.text;
      if (m) text.focus();
      grow();
    }
    function busy(p, back) { send.disabled = clip.disabled = true; bar.classList.add('busy'); return p.then(function (r) { if (r) show(r, true); }, function (e) { if (back) back(); oops(e); }).then(function () { send.disabled = clip.disabled = false; bar.classList.remove('busy'); }); }
    function go1() {
      if (rec) return rec.stop(true);
      var x = text.value.trim(), m = mode;
      if (!x) return o.voice ? record() : say(t('Write a message first.'));
      text.value = ''; set(null);
      busy(m && m.edit ? o.edit(m.m, x) : o.send(x, m && m.m), function () { text.value = x; if (m) set(m); text.value = x; grow(); });
    }
    function record() {
      if (!navigator.mediaDevices || !window.MediaRecorder) return say(t('This browser cannot record voice.'));
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        if (at !== page) return stream.getTracks().forEach(function (x) { x.stop(); });
        var parts = [], t0 = Date.now(), r = new MediaRecorder(stream, { audioBitsPerSecond: 32000 }), count = h('b', {}, '0:00'), want = false;
        var tick = setInterval(function () { count.textContent = clock((Date.now() - t0) / 1000); if (Date.now() - t0 > 600000 || at !== page) rec && rec.stop(false); }, 300);
        r.ondataavailable = function (e) { if (e.data.size) parts.push(e.data); };
        r.onstop = function () {
          clearInterval(tick); stream.getTracks().forEach(function (x) { x.stop(); });
          var secs = Math.round((Date.now() - t0) / 1000); rec = null; bar.classList.remove('recording'); bar.replaceChildren(clip, text, send); face1();
          if (want && secs < 1) return say(t('Too short.'));
          if (want) busy(base64(new Blob(parts, { type: r.mimeType })).then(function (d) { return o.media('audio', d, { secs: secs }); }));
        };
        rec = { stop: function (ok) { want = ok; r.stop(); } };
        bar.classList.add('recording');
        bar.replaceChildren(h('button', { type: 'button', class: 'rnd red', ariaLabel: t('Cancel'), onclick: function () { rec.stop(false); } }, icon('Delete')), h('span', { class: 'live' }, h('i', {}), count, ' ', t('Recording...')), send);
        face1(); r.start(1000);
      }, function () { say(t('Allow the microphone to send voice messages.')); });
    }
    function attach() {
      choose('', [{ v: 'image', t: t('Photo'), icon: 'Photo' }, o.kinds.indexOf('video') >= 0 && { v: 'video', t: t('Video'), icon: 'Videocam' }, o.kinds.indexOf('sticker') >= 0 && { v: 'sticker', t: t('Sticker'), icon: 'EmojiEmotions' }]).then(function (kind) {
        if (!kind) return;
        pick(kind === 'video' ? 'video/mp4,video/*' : 'image/*').then(function (f) {
          if (!f || at !== page) return;
          if (kind === 'video' && f.size > 5900000) return say(t('This file is too big (up to 6 MB).'));
          if (kind === 'sticker') return busy(sticker(f).then(function (d) { return o.media('sticker', d, {}); }));
          preview(kind, f);
        });
      });
    }
    function preview(kind, f) {
      var url = URL.createObjectURL(f), cap = h('input', { placeholder: t('Caption (optional)'), value: text.value }), once = h('input', { type: 'checkbox' }), d = h('dialog', { class: 'send' });
      var end = function () { d.close(); d.remove(); URL.revokeObjectURL(url); };
      d.append(mediaView({ url: url, type: kind + '/x' }), cap, o.once ? h('label', { class: 'row plain' }, h('span', { class: 'grow' }, t('Send once'), h('small', {}, t('The receiver can open it one time only'))), once) : '', h('div', { class: 'acts' }, h('button', { type: 'button', onclick: end }, t('Cancel')), h('button', { type: 'button', onclick: function () {
        var c = cap.value.trim(); end(); text.value = ''; grow();
        busy((kind === 'image' ? photo(f, 1600) : base64(f)).then(function (x) { return o.media(kind, x, { caption: c, once: once.checked }); }));
      } }, t('Send'))));
      d.oncancel = function () { d.remove(); URL.revokeObjectURL(url); };
      document.body.append(d); d.showModal();
    }
    function menu(m) {
      if (m.del) return;
      choose('', [{ v: 'reply', t: t('Reply'), icon: 'Reply' }, m.text && { v: 'copy', t: t('Copy'), icon: 'ContentCopy' }, m.kind && o.file && !m.once && { v: 'save', t: t('Save to this device'), icon: 'Download' },
        o.edit && m.me && !m.kind && Date.now() - m.at < 900000 && { v: 'edit', t: t('Edit'), icon: 'Edit' }, o.del && m.me && { v: 'del', t: t('Delete for everyone'), icon: 'Delete', red: true }].filter(function (x) { return x && (x.v !== 'reply' || o.reply); })).then(function (v) {
        if (v === 'reply') set({ m: m });
        if (v === 'edit') set({ m: m, edit: true });
        if (v === 'copy') copy(m.text);
        if (v === 'save') keepFile(m.id, function () { return o.file(m); }).then(function (f) { h('a', { href: f.url, download: m.name || 'zanebot-' + String(m.id).slice(-6) + '.' + ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3' }[f.type.split(';')[0]] || 'bin') }).click(); }).catch(oops);
        if (v === 'del') ask(t('Delete for everyone?'), m.text || '', t('Delete'), true).then(function (y) { if (y) busy(o.del(m)); });
      });
    }
    function media(m) {
      var box = h('div', { class: 'file' }), open = function () { return keepFile(m.id, function () { return o.file(m); }).then(function (f) { var v = mediaView(f); if (v.tagName === 'IMG') v.onclick = function (e) { e.stopPropagation(); big(f.url); }; else v.onclick = function (e) { e.stopPropagation(); }; box.replaceChildren(v); return v; }); };
      if (m.once) return h('small', {}, '① ' + t('View once'));
      if (!o.file || m.big) return h('small', {}, t('This file is too big to open here.'));
      if (m.kind === 'image' || m.kind === 'sticker') { box.classList.add(m.kind); box.show = function () { open().catch(function () { box.replaceChildren(h('small', {}, t('This file is not available.'))); }); }; io.observe(box); return box; }
      box.append(h('button', { type: 'button', class: 'play', onclick: function (e) { e.stopPropagation(); var b = e.currentTarget; b.disabled = true; open().then(function (v) { if (v.play) v.play().catch(function () {}); }).catch(function (x) { b.disabled = false; oops(x); }); } }, icon(m.kind === 'audio' ? 'PlayArrow' : m.kind === 'video' ? 'Videocam' : 'InsertDriveFile'), h('span', {}, m.name || t(m.kind === 'audio' ? 'Voice message' : m.kind === 'video' ? 'Video' : 'File'), m.secs ? ' · ' + clock(m.secs) : '')));
      return box;
    }
    function big(url) { var d = h('dialog', { class: 'full', onclick: function () { d.close(); d.remove(); } }, h('img', { src: url, alt: '' })); document.body.append(d); d.showModal(); }
    function show(r, end) {
      if (at !== page) return;
      msgs = r.msgs;
      var have = {}; msgs.forEach(function (m) { have[m.id] = 1; });
      var all = older.filter(function (m) { return !have[m.id]; }).concat(msgs), sig = JSON.stringify(all);
      if (sig === last) return;
      var low = end || list.scrollHeight - list.scrollTop - list.clientHeight < 120, was = list.scrollHeight - list.scrollTop;
      last = sig; io.disconnect(); list.textContent = '';
      if (o.more) list.append(btn(t('Load older messages'), function () { return o.more(all[0]).then(function (x) { if (x) { older = x.concat(older); last = ''; show(r); if (!x.length) say(t('No older messages.')); } }); }, 'ghost small mid'));
      var day = '';
      all.forEach(function (m) {
        var d = new Date(m.at).toDateString();
        if (m.at && d !== day) { day = d; list.append(h('div', { class: 'day' }, new Date(m.at).toLocaleDateString(lang === 'en' ? [] : lang, { day: 'numeric', month: 'short', year: 'numeric' }))); }
        var hm = m.at ? new Date(m.at).toLocaleTimeString(lang === 'en' ? [] : lang, { hour: 'numeric', minute: '2-digit' }) : '';
        list.append(h('div', { class: 'bubble' + (m.me ? ' me' : '') + (m.kind === 'sticker' ? ' bare' : ''), onclick: function () { if (!String(getSelection())) menu(m); } }, m.who && !m.me ? h('small', { class: 'who' }, m.who) : null, m.q ? h('div', { class: 'quote' }, m.q.text) : null, m.kind ? media(m) : null, m.text ? h('span', {}, m.text) : null,
          h('small', { class: 'meta' }, m.del ? t('Deleted') + ' · ' : '', m.edited ? t('Edited') + ' · ' : '', hm, m.me && m.ticks ? h('i', { class: m.ticks > 3 ? 'read' : '' }, m.ticks > 2 ? ' ✓✓' : ' ✓') : null)));
      });
      if (!all.length) list.append(h('p', { class: 'sub center gap' }, t('No messages here yet.')));
      list.scrollTop = low ? list.scrollHeight : list.scrollHeight - was;
    }
    grow();
    (function loop(first) {
      if (at !== page) { io.disconnect(); return; }
      (document.hidden && !first ? Promise.resolve() : o.load().then(function (r) { show(r, first); }, function (e) { if (first) oops(e); })).then(function () { setTimeout(loop, 4500); });
    })(true);
  }
  function chatRows(all, open) {   // the list of chats, with a search box
    var find = h('input', { type: 'search', placeholder: t('Search') }), rows = h('div', { class: 'group' });
    var paint = function () {
      var q = find.value.toLowerCase(); rows.textContent = '';
      all.filter(function (c) { return (c.name + ' ' + (c.number || '')).toLowerCase().indexOf(q) >= 0; }).slice(0, 300).forEach(function (c) {
        rows.append(h('button', { type: 'button', class: 'row', onclick: function () { open(c); } }, face(c), h('span', { class: 'grow' }, c.name, h('small', { class: 'one' }, (c.fromMe ? t('You') + ': ' : '') + (c.last || '')), c.at ? h('small', {}, time(c.at)) : null), c.unread ? h('span', { class: 'badge' }, c.unread) : null));
      });
      if (!rows.firstChild) rows.append(h('p', { class: 'sub pad' }, t('No chats yet.')));
    };
    find.oninput = paint; paint();
    return { node: h('div', {}, find, rows), set: function (x) { all = x; paint(); } };
  }
  function live(at, every, fn) { setTimeout(function () { if (at !== page) return; (document.hidden ? Promise.resolve() : fn().catch(function () {})).then(function () { live(at, every, fn); }); }, every); }

  // ---------- WhatsApp chats ----------
  function chatList(locked) {
    var at = page, rows = chatRows([], function (c) { go(function () { thread(c); }); }), get = function () { return api('/api/chats', null, locked ? { locked: '1' } : null).then(function (r) { if (at === page) rows.set(r.chats); }); };
    view.append(rows.node); get().catch(oops); live(at, 10000, get);
  }
  function thread(c) {
    var norm = function (r) { return { msgs: r.msgs.map(function (m) { var k = m.kind && m.kind !== 'text' ? m.kind : ''; return { id: m.id, me: !!m.fromMe, who: m.who, text: k ? m.caption || (['image', 'video', 'audio', 'sticker', 'document'].indexOf(k) < 0 ? m.text : '') : m.text, at: m.at, kind: k === 'document' ? 'doc' : ['image', 'video', 'audio', 'sticker'].indexOf(k) >= 0 ? k : '', name: m.file, secs: m.secs, q: m.q, edited: m.edited, del: m.del, once: m.vo, ticks: m.st }; }) }; };
    chatPage({ title: c.name, reply: true, voice: true, once: true, kinds: ['video', 'sticker'],
      load: function () { return api('/api/chat', { jid: c.jid, read: true }).then(norm); },
      send: function (x, m) { return api('/api/chat/send', { jid: c.jid, text: x, reply: m ? m.id : undefined }).then(norm); },
      media: function (kind, d, e) { return api('/api/chat/send-media', { jid: c.jid, kind: kind, data: d, caption: e.caption || undefined, once: e.once || undefined, secs: e.secs || undefined }).then(norm); },
      edit: function (m, x) { return api('/api/chat/edit', { jid: c.jid, id: m.id, text: x }).then(norm); },
      del: function (m) { return api('/api/chat/delete', { jid: c.jid, id: m.id }).then(norm); },
      file: function (m) { return blob('/api/media', { id: m.id }); },
      more: function () { return api('/api/chat/older', { jid: c.jid }).then(function () { say(t('Asked your phone. They arrive in a few seconds.')); }); },
      menu: function () {
        choose(t('Disappearing messages'), [[0, 'Off'], [86400, '24 hours'], [604800, '7 days'], [7776000, '90 days']].map(function (x) { return { v: String(x[0]), t: t(x[1]), icon: x[0] ? 'Timer' : 'TimerOff' }; })).then(function (v) { if (v !== null) return api('/api/chat/disappear', { jid: c.jid, secs: +v }).then(function () { say(t('Saved')); }); }).catch(oops);
      } });
  }

  // ---------- Telegram chats: `call` talks to the bot's or to the own account's routes ----------
  function tgPage(c, call, file, more) {
    var norm = function (r) { return { msgs: ((r.chat && r.chat.msgs) || r.msgs || []).map(one) }; }, one = function (m) { var f = m.f || {}, k = { photo: 'image', sticker: 'sticker', video: 'video', audio: 'audio', doc: 'doc' }[f.k] || ''; return { id: (f.id || '') + ':' + m.m, n: m.m, f: f.id, me: !!m.o, who: m.n, text: k ? String(m.t).replace(/^(📷 Photo|🎬 Video|🎥 Video|🎵 Audio|🎤 Voice|🖼 Sticker|📎 .*?)( |$)/, '') : m.t, at: m.at, kind: k, secs: f.dur, name: f.name, big: f.big }; };
    chatPage({ title: c.title, kinds: [], load: function () { return call('chat', { chat: c.id, read: true }).then(norm); }, send: function (x) { return call('send', { chat: c.id, text: x }).then(norm); },
      media: function (kind, d, e) { return call(more ? 'send' : 'send-media', { chat: c.id, data: d, text: e.caption || '', caption: e.caption || '' }).then(norm); },
      file: function (m) { return file(m.f); }, more: more && function (first) { return first ? call('chat', { chat: c.id, before: first.n }).then(function (r) { return norm(r).msgs; }) : Promise.resolve([]); } });
  }
  function tgList(at, call, file, more) {
    var name = function (r) { return r.chats.map(function (c) { return { id: c.id, title: c.title, name: c.title, last: c.last, at: c.at, unread: c.unread }; }); };
    var rows = chatRows([], function (c) { go(function () { tgPage(c, call, file, more); }); }), get = function () { return call('chats', { limit: 200 }).then(function (r) { if (at === page) rows.set(name(r)); return r; }); };
    view.append(rows.node); live(at, 15000, get);
    return get();
  }
  // the person's own Telegram account (all chats), not the bot
  function myTelegram() {
    var at = page, box = h('div', {});
    var call = function (p, b) { return api('/api/tgu/' + p, b || {}).catch(function (e) { if (e.code === 'need_pro') go(buy); if (e.code === 'bad_token' && tgu) { tgu = ''; store.del('tgu'); if (at === page) swap(telegram); } throw e; }); };
    var keep = function (r) { if (r.token) { tgu = r.token; store.set('tgu', tgu); } return r; };
    view.append(box);
    var step = function (s, note) {
      if (at !== page) return;
      if (s === 'done') return chats();
      var i = h('input', { type: s === 'password' ? 'password' : 'tel', inputMode: s === 'password' ? 'text' : 'numeric', autocomplete: s === 'code' ? 'one-time-code' : 'off', placeholder: s === 'phone' ? '94771234567' : '' }), ok = h('input', { type: 'checkbox' }), err = h('div', {});
      box.replaceChildren(card(t('Log in to Telegram'), note ? h('p', { class: 'sub' }, t(note)) : null, field(t(s === 'phone' ? 'Phone number of your Telegram account' : s === 'code' ? 'The code Telegram sent you' : 'Your Telegram password (two-step)'), i), err,
        s === 'phone' ? [h('p', { class: 'sub' }, t('Only for your own account. To show your chats, the bot server keeps a login key of your account, encrypted. Your code and password are not saved. You can log out here, or in Telegram > Settings > Devices.')), h('label', { class: 'row plain' }, h('span', { class: 'grow' }, t('I understand and this is my own account')), ok)] : null,
        btn(t('Continue'), function () {
          var v = s === 'password' ? i.value : i.value.trim(), b = {};
          if (!v) return say(t('{name} is missing.', { name: t('Text') }));
          if (s === 'phone' && !ok.checked) return say(t('Tick the box first.'));
          b[s] = s === 'phone' ? fix(v) : v; err.textContent = '';
          return call(s === 'phone' ? 'start' : s, b).then(keep).then(function (r) { step(r.step, r.message); }, function (e) { if (s !== 'phone' && ['login', 'step', 'bad_token', 'slow'].indexOf(e.code) >= 0) { tgu = ''; store.del('tgu'); step('phone'); } else err.replaceChildren(errorBox(t(e.message))); });
        })));
      i.focus();
    };
    var chats = function () {
      box.remove();
      tgList(at, call, function (f) { return blob('/api/tgu/file', { f: f }); }, true).then(function () {
        if (at === page) view.append(btn(t('Log out of Telegram here'), function () { return ask(t('Log out of Telegram here?'), t('The app forgets your account. Telegram on your phone is not changed.'), t('Log out'), true).then(function (y) { if (y) return call('logout').then(function () { tgu = ''; store.del('tgu'); swap(telegram); }); }); }, 'red'));
      }).catch(oops);
    };
    api('/api/tgu/status').then(function (s) { if (at !== page) return; if (s.linked) return chats(); if (!s.ready) return box.append(card('', h('p', {}, t('This is not ready yet. Please try again later.')))); step('phone'); }).catch(oops);
  }

  // ---------- on the home screen like an app, and notifications ----------
  var installer = null, standalone = matchMedia('(display-mode: standalone)').matches;
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installer = e; if (!stack.length && account) render(); });
  addEventListener('appinstalled', function () { installer = null; standalone = true; say(t('Installed')); if (!stack.length) render(); });
  function install() {
    if (!installer) return ask(t('Install the app'), ios ? t('On an iPhone: open this page in Safari, tap Share, then "Add to Home Screen".') : t('Open the menu of your browser and choose "Install app" or "Add to Home screen".'));
    var e = installer; installer = null;
    e.prompt(); e.userChoice.then(function () { if (!stack.length) render(); });
  }
  var canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  function worker() {
    if (!('serviceWorker' in navigator)) return Promise.reject(new Error('no'));
    var url = '/sw.js';
    if (window.trustedTypes) url = trustedTypes.createPolicy('zanebot-sw', { createScriptURL: function () { return '/sw.js'; } }).createScriptURL('');
    return navigator.serviceWorker.register(url, { scope: '/app' });
  }
  var sw = worker(); sw.catch(function () {});
  function pushOn() { return sw.then(function (r) { return r.pushManager.getSubscription(); }); }
  function setPush(on) {
    if (!canPush) return Promise.reject(new Error('This browser cannot get notifications.'));
    if (!account) return Promise.reject(new Error('Log in'));
    if (!on) return pushOn().then(function (s) { if (s) return api('/api/push/web', { off: s.endpoint }).then(function () { return s.unsubscribe(); }); });
    return Notification.requestPermission().then(function (p) {
      if (p !== 'granted') throw new Error('Notifications are blocked. Allow them in the settings of your browser.');
      return Promise.all([sw, api('/api/push/web')]);
    }).then(function (x) {
      var k = atob(x[1].key.replace(/-/g, '+').replace(/_/g, '/')), key = new Uint8Array(k.length);
      for (var i = 0; i < k.length; i++) key[i] = k.charCodeAt(i);
      return navigator.serviceWorker.ready.then(function (r) { return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); });
    }).then(function (s) { return api('/api/push/web', { sub: s.toJSON() }); });
  }
  function mediaView(m) { return m.type.indexOf('video') === 0 ? h('video', { class: 'media', src: m.url, controls: true, playsInline: true }) : m.type.indexOf('audio') === 0 ? h('audio', { src: m.url, controls: true }) : h('img', { class: 'media', src: m.url, alt: '' }); }

  // ---------- pages ----------
  function draw(title, nodes, right) {
    document.body.className = ''; view.textContent = '';
    view.append(h('header', { class: stack.length ? 'inner' : '' }, stack.length ? h('button', { class: 'back', type: 'button', ariaLabel: t('Back'), onclick: function () { history.back(); } }, icon('ArrowBack')) : null, h('h1', {}, title), right || null));
    [nodes].flat(9).forEach(function (n) { if (n) view.append(n); });
    drawNav(); page++; window.scrollTo(0, 0);
    return page;
  }
  function drawNav() {
    nav.hidden = !account;
    nav.textContent = ''; nav.append(h('div', { class: 'brand' }, 'Zanebot'));
    [['bots', 'SmartToy', 'OutlineSmartToy', t('Bots')], ['settings', 'Settings', 'OutlineSettings', t('Settings')]].forEach(function (x) {
      nav.append(h('button', { type: 'button', class: tab === x[0] ? 'on' : '', ariaLabel: x[3], onclick: function () { open(x[0]); } }, icon(tab === x[0] ? x[1] : x[2]), h('span', {}, x[3]), x[0] === 'settings' && unread ? h('i', {}) : null));
    });
  }
  function render() { if (paused) return; (stack[stack.length - 1] || (!account ? auth : tab === 'bots' ? bots : settings))(); }
  /** Stopped in Shamar. The server refuses everything meanwhile; this only says so, and goes on by itself. */
  function pausePage(text) {
    if (paused === text) return;
    paused = text; page++; nav.hidden = true; document.body.className = ''; view.textContent = '';
    document.querySelectorAll('dialog').forEach(function (d) { d.close(); d.remove(); });
    view.append(h('div', { class: 'pause' }, h('span', { class: 'z' }, 'Z'), h('h1', {}, t('Paused')), h('p', { class: 'sub' }, text)));
  }
  function go(fn) { stack.push(fn); history.pushState({ d: stack.length }, ''); fn(); }        // open a page on top
  function swap(fn) { if (stack.length) stack[stack.length - 1] = fn; fn(); }                    // same place, other content
  function open(x) { tab = x; stack = []; history.replaceState({ d: 0 }, ''); render(); }
  window.addEventListener('popstate', function (e) { stack.length = Math.min(stack.length, e.state && e.state.d || 0); render(); });
  function forget() { token = ''; status = tools = null; ['token', 'status', 'tools'].forEach(store.del); }
  function needLink() { return card(t('Link your WhatsApp'), h('p', { class: 'sub' }, t('Link a WhatsApp number first.')), btn(t('Link your WhatsApp'), function () { swap(linkPage); })); }
  function pro() { return !!plan.pro || !!(status && status.pro) || !!me.tier; }
  /** The plan, the wallet, the number and the bots belong to the email account: a browser that logs in has them all at once. */
  function sync() {
    if (!account) return;
    var mine = account, look = function () { return JSON.stringify([plan.pro, plan.type, !!token, !!tg]); };
    api('/api/device/plan', tgu ? {} : { tgu: 1 }).then(function (r) {
      if (mine !== account || !r.account) return;
      var p = r.plan || {}, now = p.now || Date.now(), until = p.until || 0, was = look();
      if (!r.pro) Object.keys(r.packages || {}).forEach(function (k) { until = Math.max(until, r.packages[k]); });
      plan = { pro: !!r.pro, type: p.type || '', until: until ? Date.now() + until - now : 0 }; store.set('plan', JSON.stringify(plan));
      var b = r.bots || {};
      if (b.wa && !token && !pairing) { number = b.wa.number; token = b.wa.token; store.set('number', number); store.set('token', token); refresh(); }
      if (b.tgu && !tgu) { tgu = b.tgu; store.set('tgu', tgu); }
      if (b.tg && !tg) { tg = { id: b.tg.id, token: b.tg.token }; store.set('tg', JSON.stringify(tg)); }
      if (!stack.length && was !== look()) return render();
      var l = document.getElementById('left'); if (l) l.textContent = left();
    }).catch(function () {});
  }
  /** "16 days 4 h remaining" */
  function left() {
    if (!plan.until || plan.type === 'free') return '';
    var ms = plan.until - Date.now(), m = Math.floor(ms / 6e4), hr = Math.floor(m / 60), d = Math.floor(hr / 24);
    if (ms <= 0 || plan.type === 'expired') return t('Your plan has ended');
    return t(plan.type === 'trial' ? 'Free trial: {t} remaining' : '{t} remaining', { t: d ? t('{d} days {h} h', { d: d, h: hr % 24 }) : t('{h} h {m} min', { h: hr, m: m % 60 }) });
  }

  // ---------- Bots ----------
  function themeSwitch() {
    var root = document.documentElement;
    return h('div', { class: 'theme' }, [['☀️', false, 'Light'], ['🌙', true, 'Dark']].map(function (x) {
      return h('button', { type: 'button', ariaLabel: x[2], class: root.classList.contains('dark') === x[1] ? 'on' : '', onclick: function () { root.classList.toggle('dark', x[1]); store.set('dark', x[1] ? '1' : '0'); render(); } }, x[0]);
    }));
  }
  function hat() {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '-14 0 114 96'); s.setAttribute('class', 'hat'); s.setAttribute('aria-hidden', 'true');
    [['#D62F2F', 'M94 76C96 38 84 2 50 3Q2 4-14.500 63L-4 65Q16 32 33 32Q14 49 10 76Z'], ['#A81F1F', 'M33 32Q44 23 60 25Q42 32 24 53Q27 40 33 32Z'], ['#fff', 'M12 68H88A13 13 0 0 1 88 94H12A13 13 0 0 1 12 68Z'], ['#fff', 'M-10 54a13 13 0 1 0 .1 0Z']].forEach(function (x) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('fill', x[0]); p.setAttribute('d', x[1]); s.append(p);
    });
    return s;
  }
  function bots() {
    if (pairing || (token && status && status.status === 'pairing')) return codePage();
    var ended = token && status && (status.status === 'need_key' || (status.plan && status.plan.active === false));
    var tile = function (key, cls, ic, name, sub, fn, mark) {
      var b = boxes[key] || {}, off = b.on === false, logo = b.logo > 0 ? API + '/api/platforms/logo?k=' + key + '&v=' + (+b.logo) : '';
      return h('button', { type: 'button', class: 'tile ' + cls + (off ? ' off' : ''), onclick: function () { if (off) ask(name, t('Not available right now.')); else go(fn); } },
        icon(ic), h('span', { class: 'top' }, h('span', { class: 'round' }, logo ? h('img', { src: logo, alt: '' }) : icon(ic)), mark || null), h('b', {}, name), h('span', { class: 's' }, off ? t('Not available right now.') : sub));
    };
    draw(t('Bots'), [
      ended ? card(t('Your plan has ended'), h('p', { class: 'sub' }, t('Buy a plan to turn the bot on again.')), btn(t('Buy package'), function () { go(buy); })) : null,
      installer && !standalone ? h('button', { type: 'button', class: 'card install', onclick: install }, icon('InstallMobile'), h('span', { class: 'grow' }, h('b', {}, t('Install the app')), h('small', {}, t('On your home screen, like any other app'))), h('span', { class: 'pill' }, t('Install'))) : null,
      h('div', { class: 'tiles' },
        tile('wa', 'wa', 'Chat', 'WhatsApp', token ? t('Settings, chats, commands and tools') : t('Link your WhatsApp'), token ? whatsapp : linkPage, pro() ? null : h('em', {}, 'PRO')),
        tile('tg', 'tg', 'Send', 'Telegram', t('Chats and commands'), telegram))
    ], themeSwitch());
    if (new Date().getMonth() === 11) view.querySelector('h1').append(hat());
  }
  function errorBox(m) { return h('p', { class: 'error', role: 'alert' }, m); }
  function linkPage() {
    var n = h('input', { type: 'tel', inputMode: 'numeric', placeholder: '94771234567', value: number, autocomplete: 'tel' }), a = h('input', { type: 'checkbox', className: 'tick' }), err = h('div', {}), free = h('span', { class: 'free', hidden: true }), timer = 0;
    var go2 = btn(t('Get pairing code'), function () {
      var v = fix(n.value);
      err.textContent = '';
      if (!/^\d{9,15}$/.test(v)) return say(t('WhatsApp number with country code'));
      if (!a.checked) return say(t('Tick "I agree" first'));
      return api('/api/pair', { number: v, agreed: true, agreedAt: Date.now() }, null, true).then(function (r) {
        number = v; token = r.token; store.set('number', v); store.set('token', token); pairing = r.code || ''; status = null; history.back(); setTimeout(refresh, 300);
      }, function (e) {
        if (e.code === 'need_key') { number = v; store.set('number', v); swap(buy); return oops(e); }
        err.append(errorBox(t(e.message)));
        if (e.code === 'banned' || e.code === 'disabled') err.append(h('p', { class: 'sub' }, t('Message the Local Team') + ': ', h('a', { href: 'https://wa.me/94703327225', target: '_blank', rel: 'noopener' }, 'WhatsApp')));
      });
    });
    // is the free trial still open for this number? (asked a moment after the typing stops)
    function check() {
      var v = fix(n.value), at = page;
      if (!/^\d{9,15}$/.test(v)) return;
      api('/api/link/check', null, { number: v }, true).then(function (c) {
        if (at !== page || fix(n.value) !== v) return;
        var d = Math.floor((c.trialHours || 48) / 24);
        free.hidden = !c.trial; free.textContent = t('{d} DAYS FREE', { d: d });
        go2.textContent = c.trial ? '🎁 ' + t('Start {d}-day free trial', { d: d }) : t('Get pairing code');
      }).catch(function () {});
    }
    n.oninput = function () { clearTimeout(timer); timer = setTimeout(check, 600); };
    draw(t('Bots'), h('section', { class: 'linkbox' },
      h('div', { class: 'linkhead' }, h('span', { class: 'ic' }, icon('Chat')), h('div', { class: 'grow' }, h('b', {}, t('Link your WhatsApp')), h('small', {}, t('Your own bot on your WhatsApp number'))), free),
      h('div', { class: 'pad' },
        h('div', { class: 'steps' }, [t('Enter your number'), t('Get a code'), t('WhatsApp › Linked devices')].map(function (x, i) { return h('div', {}, h('b', {}, i + 1), x); })),
        withIcon('Phone', t('WhatsApp number with country code'), n),
        h('label', { class: 'agree' }, a, t('I agree')),
        h('button', { type: 'button', class: 'link', onclick: function () { go(terms); } }, icon('Description'), t('Terms & Conditions')),
        err, go2)));
    check();
  }
  function codePage() {
    var c = pairing || (status && status.code) || '';
    draw(t('Bots'), card('', h('h2', { class: 'center' }, t('Enter this code in WhatsApp')), h('button', { type: 'button', class: 'code', onclick: function () { copy(c.replace(/-/g, '')); } }, c, icon('ContentCopy')),
      h('p', { class: 'sub center' }, ios ? t('WhatsApp → Settings → Linked devices → Link a device → Link with phone number instead.') : D.codeSteps[lang]), h('p', { class: 'sub center' }, t('Waiting for WhatsApp…')),
      btn(t('Cancel'), function () { return api('/api/logout', {}).then(function () { forget(); pairing = ''; render(); }); }, 'red')), themeSwitch());
  }
  function refresh() {
    if (!account) return;
    if (Date.now() - synced > 14000) { synced = Date.now(); sync(); }
    api('/api/platforms', null, null, true).then(function (r) {
      var s = JSON.stringify(r.platforms);
      if (s === JSON.stringify(boxes)) return;
      boxes = r.platforms; store.set('boxes', s); if (tab === 'bots' && !stack.length) render();
    }).catch(function () {});
    if (!token) return;
    var mine = token;
    api('/api/status').then(function (s) {
      if (mine !== token) return;
      var top = tab === 'bots' && !stack.length, look = function (x) { return x && JSON.stringify([x.status, x.code, x.plan && x.plan.active, x.pro]); };
      if (s.status === 'not_linked' || s.status === 'expired') { forget(); pairing = ''; if (top) render(); if (s.status === 'expired') say(t('The code has expired. Get a new one.')); return; }
      var old = look(status);
      if (s.status === 'connected' && (!status || status.status !== 'connected')) setTimeout(offers, 1200);
      if (s.status !== 'pairing') pairing = ''; else if (s.code) pairing = s.code;
      status = s; store.set('status', JSON.stringify(s));
      if (top && old !== look(s)) render();
    }).catch(function (e) { if (e.status === 401 && mine === token) { forget(); pairing = ''; stack = []; history.replaceState({ d: 0 }, ''); render(); } });
  }

  // ---------- WhatsApp bot ----------
  function flip(k, value) { return api('/api/settings', { key: k, value: value }).then(function (r) { if (status && r.settings) { status.settings = r.settings; store.set('status', JSON.stringify(status)); } }); }
  function switchRow(title, sub, on, set) {
    var c = h('input', { type: 'checkbox', checked: !!on });
    c.onchange = function () { c.disabled = true; set(c.checked).catch(function (e) { c.checked = !c.checked; oops(e); }).then(function () { c.disabled = false; }); };
    return h('label', { class: 'row plain' }, h('span', { class: 'grow' }, title, sub ? h('small', {}, sub) : null), c);
  }
  function whatsapp(part) {
    var s = status || {}, x = s.stats || {}, on = s.status === 'connected', sw = s.settings || {};
    var tabs = h('div', { class: 'tabs' }, [['', t('Settings')], ['chats', t('Chats')], ['commands', t('Commands')]].map(function (y) { return h('button', { type: 'button', class: (part || '') === y[0] ? 'on' : '', onclick: function () { swap(function () { whatsapp(y[0]); }); } }, y[1]); }));
    if (part === 'chats') { draw(t('WhatsApp bot'), tabs); return chatList(false); }
    if (part === 'commands') {
      return draw(t('WhatsApp bot'), [tabs, (info.groups || []).map(function (g) {
        return half(fold('Terminal', '#0A78D6', g.title, g.desc, (g.items || []).map(function (c) { return h('button', { type: 'button', class: 'row plain', onclick: function () { copy(c.cmd); } }, h('span', { class: 'grow' }, c.cmd, h('small', {}, c.desc)), icon('ContentCopy')); })));
      })]);
    }
    var section = function (ic, color, title, key) {
      var list = (info.auto || []).filter(function (a) { return (a.section || 'general') === key; });
      return list.length ? half(fold(ic, color, title, t('{n} of {t} on', { n: list.filter(function (a) { return sw[a.key]; }).length, t: list.length }), list.map(function (a) { return switchRow(a.title, a.desc, sw[a.key], function (v) { return flip(a.key, v); }); }))) : null;
    };
    var tx = s.texts || {}, w = h('textarea', { value: tx.welcome || '', maxLength: 600 }), g = h('textarea', { value: tx.goodbye || '', maxLength: 600 }), r = h('textarea', { value: tx.rules || '', maxLength: 1200 });
    draw(t('WhatsApp bot'), [tabs,
      hero('green', 'Chat', 'WhatsApp', '+' + number + (s.name ? '  ·  ' + s.name : ''), h('span', { class: 'pill' + (on ? '' : ' no') }, on ? t('Online') : t('Offline')),
        h('div', { class: 'stats' }, [[t('Chats'), x.chats], [t('Groups'), x.groups], [t('Commands'), x.commands], [t('Downloads'), x.downloads]].map(function (y) { return h('div', {}, h('b', {}, y[1] || 0), y[0]); }))),
      group([row('Handyman', '#1B7F5A', t('Tools'), t('Busy mode, auto replies, scheduled messages, last seen and more'), function () { go(toolsPage); }), row('Translate', '#0A84FF', t('Bot language'), t('The language of the bot menu'), function () { go(botLanguage); })]),
      h('div', { class: 'gap' }),
      section('Tune', '#1B7F5A', t('General'), 'general'), section('DonutLarge', '#1C93A8', t('Status'), 'status'), section('Shield', '#5E5CE6', t('Group protection (all groups)'), 'protect'), section('NotificationsActive', '#C77700', t('Alerts to you'), 'alerts'),
      half(fold('Terminal', '#0A78D6', t('Command groups'), '', (info.groups || []).map(function (y) { return switchRow(y.title, y.desc, sw[y.key] !== false, function (v) { return flip(y.key, v); }); }))),
      half(fold('WavingHand', '#B03A8C', t('Welcome, goodbye and rules'), '', h('div', { class: 'pad' }, field(t('Welcome message'), w), field(t('Goodbye message'), g), field(t('Group rules (.rules)'), r), btn(t('Save texts'), function () { return api('/api/wa/texts', { welcome: w.value, goodbye: g.value, rules: r.value }).then(function () { say(t('Saved')); }); })))),
      label(t('Danger zone')),
      group(h('button', { type: 'button', class: 'row', onclick: function () {
        ask(t('Unlink this number?'), t('The bot stops and is removed from your linked devices.'), t('Unlink'), true).then(function (y) { if (y) return api('/api/logout', {}).then(function () { forget(); open('bots'); say(t('Unlinked.')); }); }).catch(oops);
      } }, chip('LinkOff', '#C9362B'), h('span', { class: 'grow' }, t('Unlink this WhatsApp number from the bot'))))]);
  }
  function botLanguage() {
    var at = draw(t('Bot language'), []);
    api('/api/language').then(function (r) {
      if (at === page) view.append(group((r.langs || []).map(function (l) { return h('button', { type: 'button', class: 'row plain', onclick: function () { api('/api/language', { lang: l }).then(function () { swap(botLanguage); say(t('Saved')); }).catch(oops); } }, h('span', { class: 'grow' }, (r.labels || {})[l] || l), r.lang === l ? icon('CheckCircle') : null); })));
    }).catch(oops);
  }

  // ---------- tools: drawn from what the server sends, so new tools show up by themselves ----------
  function toolsPage() {
    paintTools();
    var at = page;
    api('/api/web/tools').then(function (r) {
      var s = JSON.stringify(r.tools);
      if (s === JSON.stringify(tools)) return;
      tools = r.tools; store.set('tools', s);
      if (at === page) paintTools();
    }).catch(function (e) { if (at === page && !tools) oops(e); });
  }
  function paintTools() {
    var names = [], by = {};
    (tools || []).forEach(function (x) { if (!by[x.group]) { by[x.group] = []; names.push(x.group); } by[x.group].push(x); });
    draw(t('Tools'), names.map(function (g) {
      return [label(t(g)), h('div', { class: 'grid' }, by[g].map(function (x) {
        var mark = x.state === 'locked' ? h('span', { class: 'mark' }, icon('Lock')) : x.state === 'android' ? h('span', { class: 'mark note' }, 'Android') : x.state === 'off' ? h('span', { class: 'mark note' }, t('Off')) : null;
        return h('button', { type: 'button', class: 'tool' + (x.state === 'open' ? '' : ' dim'), onclick: function () { tool(x); } }, chip(x.icon, x.color), t(x.title), mark);
      }))];
    }));
  }
  function tool(x) {
    if (x.state === 'android') return say(t('This tool works only in the Android app.'));
    if (x.state === 'off') return say(t('The Local Team turned this tool off.'));
    if (x.state === 'locked') { go(buy); return say(t('This is not in your package. Buy a package that has it.')); }
    go(function () {
      if (x.screen === 'chats' || x.screen === 'locked') { draw(t(x.title), []); return chatList(x.screen === 'locked'); }
      if (x.screen === 'password') return password();
      if (x.screen === 'report') return report('day');
      draw(t(x.title), x.parts.map(function (p) { return half(p.list ? listPart(p) : formPart(p)); }));
    });
  }
  function control(f) {   // one form field: { node, get() -> value or promise, set(v) }
    var i, c = {};
    if (f.type === 'area' || f.type === 'pairs') i = h('textarea', {});
    else if (f.type === 'bool') i = h('input', { type: 'checkbox' });
    else if (f.type === 'select' || f.type === 'person') {
      i = h('select', {}, (f.options || [['', f.need ? t('Choose') : t('None')]]).map(function (o) { return h('option', { value: o[0] }, t(o[1])); }));
    } else if (f.type === 'window') {
      var a = h('input', { type: 'time' }), b = h('input', { type: 'time' }), mins = function (v) { return +v.slice(0, 2) * 60 + +v.slice(3); }, back = function (m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); };
      return { node: h('div', {}, h('small', {}, t(f.label)), a, b), get: function () { return a.value && b.value ? { from: mins(a.value), to: mins(b.value) } : null; }, set: function (v) { if (v) { a.value = back(v.from); b.value = back(v.to); } } };
    } else if (f.type === 'people') {
      var box = h('div', {}), picked = function () { return [].map.call(box.querySelectorAll('input:checked'), function (x) { return x.value; }); };
      api(f.source).then(function (r) { (r.people || []).forEach(function (p) { box.append(h('label', { class: 'row plain' }, h('span', { class: 'grow' }, p.name), h('input', { type: 'checkbox', value: p.jid }))); }); }).catch(oops);
      return { node: h('div', {}, h('small', {}, t(f.label)), box), get: picked, empty: function () { return !picked().length; } };
    } else i = h('input', { type: { tel: 'tel', password: 'password', datetime: 'datetime-local', file: 'file', photo: 'file', media: 'file' }[f.type] || 'text', accept: f.type === 'photo' ? 'image/*' : f.accept || '' });
    if (f.source) api(f.source).then(function (r) {
      (r[f.sourceKey || 'people'] || []).forEach(function (o) { i.append(h('option', { value: o.jid || o.id }, (o.cat ? o.cat + ': ' : '') + o.name)); });
    }).catch(oops);
    c.node = f.type === 'bool' ? h('label', { class: 'row plain' }, h('span', { class: 'grow' }, t(f.label)), i) : field(t(f.label), i);
    c.empty = function () { return i.type === 'file' ? !i.files.length : f.type !== 'bool' && !i.value.trim(); };
    c.set = function (v) { if (f.type === 'bool') i.checked = !!v; else if (f.type === 'pairs') i.value = (v || []).map(function (x) { return x.k + ' = ' + String(x.r).replace(/\n/g, '\\n'); }).join('\n'); else i.value = v == null ? '' : v; };
    c.get = function () {
      if (f.type === 'bool') return i.checked;
      if (f.type === 'tel') return fix(i.value);
      if (f.type === 'datetime') return i.value ? new Date(i.value).getTime() : undefined;
      if (f.type === 'pairs') return i.value.split('\n').map(function (l) { var k = l.indexOf('='); return k > 0 ? { k: l.slice(0, k).trim(), r: l.slice(k + 1).trim().replace(/\\n/g, '\n') } : null; }).filter(Boolean);
      if (i.type !== 'file') return i.value;
      var file = i.files[0];
      if (!file) return undefined;
      if (f.max && file.size > f.max * 1048576) throw new Error('That file is too big. The limit is ' + f.max + ' MB.');
      if (f.type === 'photo') return photo(file, 1280);
      return base64(file);
    };
    c.kind = function () { return i.files && i.files[0] && i.files[0].type.indexOf('video') === 0 ? 'video' : 'image'; };
    return c;
  }
  function formPart(p) {
    var out = h('div', {}), cs = p.fields.map(function (f) { return { f: f, c: control(f) }; });
    var box = card(t(p.title || ''), cs.map(function (x) { return x.c.node; }), btn(t(p.button), function () {
      out.textContent = '';
      var body = Object.assign({}, p.fixed);
      for (var k = 0; k < cs.length; k++) if (cs[k].f.need && cs[k].c.empty && cs[k].c.empty()) { say(t('{name} is missing.', { name: t(cs[k].f.label) })); return; }
      return cs.reduce(function (wait, x) {
        return wait.then(function () { return x.c.get(); }).then(function (v) { if (v === undefined || (v === '' && !p.load)) return; body[x.f.name] = v; if (x.f.type === 'media') body.kind = x.c.kind(); });
      }, Promise.resolve()).then(function () { return api(p.form, body); }).then(function (r) { result(p, r, out, body); });
    }, p.fields.length ? '' : 'ghost'), out, p.note ? h('p', { class: 'sub gap' }, t(p.note)) : null);
    if (p.load) api(p.load).then(function (r) { cs.forEach(function (x) { if (x.c.set) x.c.set(r[x.f.name]); }); }).catch(oops);
    return box;
  }
  function result(p, r, out, body) {
    if (p.result === 'text') {
      var s = r.locked ? t('It has a password. Type it and try again.') : r.text || '';
      out.append(h('div', { class: 'out' }, s));
      if (!r.locked) out.append(btn(t('Copy'), function () { return copy(s); }, 'ghost gap'));
    } else if (p.result === 'photo') {
      var src = 'data:image/png;base64,' + r.photo;
      out.append(h('img', { src: src, alt: '', class: 'media gap' }), h('p', { class: 'gap' }, h('a', { href: src, download: 'photo.png' }, t('Save the photo'))));
      var who = h('select', {}, h('option', { value: '' }, t('Choose')));
      api('/api/stego/send').then(function (x) { (x.people || []).forEach(function (q) { who.append(h('option', { value: q.jid }, q.name)); }); }).catch(function () {});
      out.append(field(t('Chat'), who), btn(t('Send in WhatsApp'), function () { if (!who.value) return say(t('{name} is missing.', { name: t('Chat') })); return api('/api/stego/send', { jid: who.value, photo: r.photo }).then(function () { say(t('Sent.')); }); }));
    } else if (p.result === 'number') {
      var w = r.whatsapp || {}, lines = r.valid === false ? [t('This is not a valid number.')] : [r.e164, r.country && r.country.name, w.onWa === true ? t('On WhatsApp') : w.onWa === false ? t('Not on WhatsApp') : t('WhatsApp could not be checked'), w.business ? t('Business account') : '', t('Scam reports: {n}', { n: r.scam && r.scam.reports || 0 })];
      out.append(h('div', { class: 'out' }, lines.filter(Boolean).join('\n')));
    } else say(t(body && body.at ? 'Scheduled.' : p.done || 'Done'));
  }
  function listPart(p) {
    var box = card(t(p.title)), rows = h('div', {});
    box.append(rows);
    function load() {
      return api(p.list, p.body).then(function (r) {
        rows.textContent = '';
        var items = r[p.key] || [];
        if (!items.length) rows.append(h('p', { class: 'sub' }, t('Nothing here yet.')));
        items.slice(0, 200).forEach(function (x) {
          var line = h('div', { class: 'row plain' }, h('div', { class: 'grow' }, String(x[p.head] || 'Unknown'), p.sub && x[p.sub] ? h('small', {}, String(x[p.sub])) : null, p.at && x[p.at] ? h('small', {}, time(x[p.at])) : null));
          if (p.media && p.media.indexOf(x.kind) >= 0) line.append(btn(t('Open'), function (b) { return blob('/api/media', { id: x.id }).then(function (m) { b.remove(); line.after(mediaView(m)); }); }, 'ghost small'));
          if (p.remove) line.append(btn(t(p.remove.label || 'Delete'), function () { var b = {}; b[p.remove.name] = x[p.remove.value]; return api(p.remove.path, b).then(load); }, 'ghost small'));
          rows.append(line);
        });
      });
    }
    load().catch(oops);
    return box;
  }
  function password() {
    var out = h('div', { class: 'out' }), len = h('input', { type: 'number', value: 16, min: 8, max: 64 });
    draw(t('Password toolkit'), card(t('Make a strong password'), field(t('Length'), len), btn(t('Make'), function () {
      var set = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#%&*+-=?', n = Math.max(8, Math.min(64, +len.value || 16)), s = '', b = new Uint8Array(1);
      while (s.length < n) { crypto.getRandomValues(b); if (b[0] < 256 - 256 % set.length) s += set[b[0] % set.length]; }
      out.textContent = s;
    }), out));
  }
  function report(period) {
    var at = draw(t('Reports'), h('div', { class: 'tabs' }, [['day', t('24 hours')], ['week', t('7 days')]].map(function (x) { return h('button', { type: 'button', class: x[0] === period ? 'on' : '', onclick: function () { swap(function () { report(x[0]); }); } }, x[1]); })));
    api('/api/report', null, { period: period }).then(function (r) {
      if (at !== page) return;
      var x = r.report, m = x.msgs, c = x.calls, line = function (a, b) { return h('div', { class: 'row plain' }, h('span', { class: 'grow' }, a), h('b', {}, b)); };
      [card(t('Messages'), line(t('Sent'), m.sent), line(t('Received'), m.received), line(t('Chats'), m.chats), m.busyHour >= 0 ? line(t('Busiest hour'), m.busyHour + ':00') : null),
        card(t('Calls'), line(t('Total'), c.total), line(t('Missed'), c.missed), line(t('Answered'), c.answered)),
        card(t('Top chats'), (x.top || []).map(function (y) { return line(y.name, y.count); }))].forEach(function (n) { view.append(half(n)); });
    }).catch(oops);
  }

  // ---------- chats ----------
  function face(c) {
    var f = h('span', { class: 'face' }, String(c.name || '?').replace(/^\+/, '').charAt(0).toUpperCase());
    if (safe(c.pic)) { var i = h('img', { src: c.pic, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' }); i.onload = function () { f.replaceChildren(i); }; i.onerror = function () { i.remove(); }; i.loading = 'eager'; }
    return f;
  }
  // ---------- Settings, in the order of the app ----------
  function mask(e) { var i = e.indexOf('@'); if (i <= 0) return e; var keep = i <= 3 ? 1 : 3; return e.slice(0, keep) + '•'.repeat(Math.max(3, Math.min(8, i - keep))) + e.slice(i); }
  function settings() {
    var email = store.get('email'), gold = pro(), seenMoney = purse, seenNews = unread, names = { en: 'English', si: 'සිංහල', ta: 'தமிழ்' };
    var out = [h('button', { type: 'button', class: 'account' + (gold ? ' pro' : ''), onclick: function () {  } }, h('span', { class: 'face' }, gold ? icon('WorkspacePremium') : email ? email.charAt(0).toUpperCase() : icon('Login')),
      h('span', { class: 'grow' }, h('b', {}, account ? mask(email) : t('Log in')), h('small', {}, gold ? 'Pro' : account ? t('Free') : t('Use the same account as in the Android app')), account ? h('small', { id: 'left' }, left()) : null)),
    label(t('Wallet')), group([row('AccountBalanceWallet', '#1B7F5A', t('Wallet'), purse ? t('Wallet balance') + ': ' + purse : '', function () { go(wallet); }), row('WorkspacePremium', '#E08A00', t('Buy package'), t('WhatsApp, Telegram and tools'), function () { go(buy); })]),
    label(t('General')), group([row('Translate', '#0A84FF', t('Language'), names[lang], function () { go(language); }), bell(), standalone ? null : row('InstallMobile', '#5E5CE6', t('Install the app'), t('On your home screen, like any other app'), install), row('PrivacyTip', '#5E5CE6', t('Who can see my chats'), t('Nobody'), function () { go(privacy); }), row('CardGiftcard', '#229ED9', t('Invite friends'), t('Get a free Telegram bot reward'), function () { go(invite); })]),
    label(t('Help')), group([row('SupportAgent', '#1B7F5A', t('Help chat'), t('Message the Local Team'), function () { go(helpChat); }, unread ? h('span', { class: 'badge' }, unread) : null), row('ReportProblem', '#E08A00', t('Report a problem'), t('Tell us what went wrong'), function () { go(reportPage); }), row('Forum', '#5E5CE6', t('My messages'), '', function () { go(messages); })]),
    label(t('About')), group([row('Policy', '#E5484D', t('Refund policy'), '', function () { go(refund); }), row('Info', '#203429', t('About Zanebot'), '', function () { go(about); })])];
    if (account) out.push(label(t('Account')), group([me.provider === 'google' ? null : row('LockReset', '#0A84FF', t('Change password'), '', function () { go(changePassword); }), row('DeleteForever', '#C9362B', t('Delete account'), '', function () { go(deleteAccount); }), row('Logout', '#FF9500', t('Log out'), '', function () {
      if (pairing) return ask(t('Unlink your bot first'), t('A WhatsApp / Telegram bot is still linked. Unlink it in the Bots tab, then log out.'));
      ask(t('Log out?'), t('Do you want to log out? Pro, the wallet and your linked number stay with {email}. Log in with it again to get them back.', { email: mask(email) }), t('Log out')).then(function (y) { if (y) return api('/api/account/logout', {}).then(function () { loggedOut(); open('bots'); }); }).catch(oops);
    })]));
    var at = draw(t('Settings'), out);
    if (account) api('/api/account/me', {}).then(function (r) { var s = JSON.stringify(r.account), was = JSON.stringify(me); me = r.account; store.set('me', s); if (at === page && s !== was) settings(); }).catch(function (e) { if (e.status === 401) { loggedOut(); open('bots'); } });
    if (account) {
      sync();
      api('/api/support/list').then(function (r) { var n = r.threads.reduce(function (a, x) { return a + (x.unread || 0); }, 0); unread = n; if (n !== seenNews && at === page) settings(); }).catch(function () {});
      api('/api/wallet').then(function (w) { var s = w.currency + ' ' + w.balance; purse = s; store.set('purse', s); if (s !== seenMoney && at === page) settings(); }).catch(function () {});
    }
  }
  function bell() {
    var on = store.get('push') === '1', r = switchRow(t('Notifications'), t('Payments, replies and plan reminders'), on, function (v) { return setPush(v).then(function () { store.set('push', v ? '1' : ''); }); });
    r.prepend(chip('Notifications', '#FF9500')); r.classList.remove('plain');
    return r;
  }
  function loggedOut() {   // nothing of the account stays in this browser
    if (store.get('push') === '1') pushOn().then(function (s) { return s && s.unsubscribe(); }).catch(function () {});
    account = number = purse = tgu = pairing = ''; me = {}; plan = {}; tg = null; unread = 0; synced = 0; forget();
    ['account', 'email', 'me', 'number', 'purse', 'tgu', 'plan', 'tg', 'push'].forEach(store.del);
  }
  function language() {
    draw(t('Language'), group([['en', 'English', 'English'], ['si', 'සිංහල', 'Sinhala'], ['ta', 'தமிழ்', 'Tamil']].map(function (x) {
      return h('button', { type: 'button', class: 'row plain', onclick: function () { lang = x[0]; store.set('lang', lang); document.documentElement.lang = lang; language(); } }, h('span', { class: 'grow' }, x[1], h('small', {}, x[2])), lang === x[0] ? icon('CheckCircle') : null);
    })));
  }
  function privacy() { draw(t('Who can see my chats'), card('', h('p', {}, t('Only you. When a number is linked from this web app, the Local Team cannot open its chats.')))); }
  function numbered(list) { return card('', list.map(function (x, i) { return h('div', { class: 'row plain' }, h('span', { class: 'badge' }, i + 1), h('span', { class: 'grow' }, x)); })); }
  function refund() { draw(t('Refund policy'), numbered(D.refund[lang])); }
  function terms() { draw(t('Terms & Conditions'), D.terms[lang].map(function (x) { return half(card(x[0], h('p', { class: 'sub' }, x[1]))); })); }
  function about() {
    draw(t('About Zanebot'), [h('div', { class: 'center' }, h('img', { src: '/icon-192.png', alt: '', width: 88, height: 88 }), h('h2', {}, 'Zanebot'), h('p', { class: 'sub' }, 'Web')), card('', D.story[lang].map(function (x) { return h('p', {}, x); })), group(row('Description', '#6D736F', t('Terms & Conditions'), '', function () { go(terms); }))]);
  }
  function invite() {
    if (!token) return draw(t('Invite friends'), needLink());
    var at = draw(t('Invite friends'), []);
    api('/api/invite/me').then(function (r) {
      if (at !== page) return;
      if (!r.enabled) return view.append(card('', h('p', {}, t('Invites are closed right now.'))));
      var msg = 'Zanebot: ' + r.link, wa = r.type === 'whatsapp';
      view.append(hero('ink', wa ? 'Chat' : 'Send', wa ? t('Get more WhatsApp bot time') : t('Get a free Telegram bot reward'), t('For every friend who links a bot.'), null, h('div', {}, h('div', { class: 'out' }, r.link), btn(t('Copy'), function () { return copy(r.link); }, 'white'),
        btn('WhatsApp', function () { window.open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener'); }))),
      half(card('', h('div', { class: 'row plain' }, h('span', { class: 'grow' }, t('Friends joined')), h('b', {}, r.joined)), h('div', { class: 'row plain' }, h('span', { class: 'grow' }, t('Linked a bot')), h('b', {}, r.linked)))),
      half(card(t('Your keys'), r.keys.length ? r.keys.map(function (k) { return h('div', { class: 'row plain' }, h('span', { class: 'grow' }, k.kind === 'wa' ? '+' + k.hours + 'h WhatsApp' : k.key, h('small', {}, k.used ? t('Used') : k.hours + 'h')), k.kind !== 'wa' && !k.used ? btn(t('Copy'), function () { return copy(k.key); }, 'ghost small') : null); }) : h('p', { class: 'sub' }, t('Nothing here yet.')))));
    }).catch(oops);
  }

  // ---------- wallet and packages ----------
  function payPicker(methods) {   // the accounts to pay into, and the slip
    var how = h('select', {}, methods.map(function (m) { return h('option', { value: m.id }, m.name); })), det = h('div', {}), file = h('input', { type: 'file', accept: 'image/*' });
    var now = function () { return methods.filter(function (x) { return x.id === how.value; })[0]; };
    how.onchange = function () {
      var m = now(); det.textContent = '';
      if (m) det.append(h('div', {}, m.fields.map(function (f) { return h('button', { type: 'button', class: 'row plain', onclick: function () { copy(f.value); } }, h('span', { class: 'grow' }, h('small', {}, f.label), f.value), icon('ContentCopy')); }), m.note ? h('p', { class: 'sub' }, m.note) : null));
    };
    how.onchange();
    return { top: [field(t('Payment method'), how), det], slipField: field(t('Photo of the payment slip'), file), id: function () { return how.value; },
      slip: function () {
        if (file.files[0]) return photo(file.files[0], 1600);
        return now() && now().needSlip === false ? Promise.resolve('') : Promise.reject(new Error('Add a clear photo of your payment slip.'));
      } };
  }
  function wallet() {
    var at = draw(t('Wallet'), []);
    api('/api/wallet').then(function (w) { if (at === page) paintWallet(w); }).catch(function (e) { if (at === page) view.append(card('', h('p', {}, e.code === 'no_device' ? t('Finish linking your WhatsApp first.') : t(e.message)))); });
  }
  function paintWallet(w) {
    purse = w.currency + ' ' + w.balance; store.set('purse', purse);
    draw(t('Wallet'), [
      hero('green', 'AccountBalanceWallet', t('Wallet balance'), '', null, h('div', {}, h('div', { class: 'money' }, w.currency + ' ' + w.balance), btn(t('Top up'), function () { go(function () { topUp(w); }); }, 'white'))),
      w.pendingTopup ? card('', h('p', {}, t('Your last top-up is still being checked.'))) : null,
      label(t('History')), group(w.history.length ? w.history.slice(0, 100).map(function (x) {
        return h('div', { class: 'row plain' }, h('div', { class: 'grow' }, t(x.title), h('small', {}, time(x.at) + (x.status === 'pending' ? ' · ' + t('Checking') : x.status === 'rejected' ? ' · ' + t('Rejected') : '')), x.reason ? h('small', {}, x.reason) : null), x.amount ? h('b', { class: x.amount < 0 ? 'minus' : '' }, (x.amount > 0 ? '+' : '') + x.amount) : x.days ? h('b', {}, '+' + t('{n} days', { n: x.days })) : null);
      }) : h('p', { class: 'sub pad' }, t('Nothing here yet.')))]);
  }
  function topUp(w) {
    if (w.pendingTopup) return draw(t('Top up'), card('', h('p', {}, t('Your last top-up is still being checked.'))));
    if (!w.methods.length) return draw(t('Top up'), card('', h('p', {}, t('Payments are not open right now. Please try again later.'))));
    var amount = h('input', { type: 'number', inputMode: 'decimal', min: w.minTopup }), ref = h('input', {}), pay = payPicker(w.methods);
    draw(t('Top up'), [half(card(t('Pay to'), pay.top)), half(card('', field(t('Amount') + ' (' + w.currency + ')', amount), field(t('Reference number'), ref), pay.slipField, btn(t('Send for checking'), function () {
      return pay.slip().then(function (d) { return api('/api/wallet/topup', { amount: +amount.value, ref: ref.value, slip: d, method: pay.id() }); }).then(function () { history.back(); say(t('Sent. The Local Team will check it.')); });
    })))]);
  }
  function buy() {
    var at = draw(t('Buy package'), []), linked = !!account;
    Promise.all([api('/api/pay/info'), linked ? api('/api/wallet').catch(function () { return null; }) : null, linked ? api('/api/pay/status').catch(function () { return {}; }) : {}]).then(function (r) {
      if (at !== page) return;
      var p = r[0], w = r[1], last = r[2].last;
      if (last && last.status === 'pending') view.append(card(t('Your payment is being checked'), h('p', { class: 'sub' }, last.offer + ' · ' + t('{n} days', { n: last.days }) + ' · ' + last.ref)));
      if (!p.offers.length) return view.append(card('', h('p', {}, t('Payments are not open right now. Please try again later.'))));
      var promo = p.promo && !p.promo.pending ? p.promo : null, use = h('input', { type: 'checkbox', checked: true });
      if (promo) view.append(h('label', { class: 'promobar' }, h('span', { class: 'emoji' }, '🎁'), h('span', { class: 'grow' }, h('b', {}, t('You have a promo code')), h('small', {}, promo.code + '  ·  -' + promo.percent + '%')), use));
      view.append(label(t('Choose a package')));
      p.offers.forEach(function (o, i) {
        var has = function (k) { return !o.feats || o.feats.indexOf(k) >= 0; };
        view.append(half(h('button', { type: 'button', class: 'card offer' + (o.feats ? '' : ' all'), onclick: function () { var c = promo && use.checked && o.amount > 0 ? promo : null; go(function () { payFor(p, w, o, i, c); }); } },
          h('span', { class: 'split' }, h('span', { class: 'grow' }, h('b', {}, o.name), h('small', {}, t('{n} days', { n: o.days }))), o.feats ? null : h('span', { class: 'tag' }, o.tier === 'premium' ? 'PREMIUM' : 'PRO'), h('span', { class: 'price' }, o.price)),
          h('small', {}, o.feats ? [['wa', 'WhatsApp'], ['tg', 'Telegram']].filter(function (x) { return has(x[0]); }).map(function (x) { return x[1]; }).concat((tools || []).filter(function (x) { return o.feats.indexOf(x.key) >= 0; }).map(function (x) { return t(x.title); })).join(', ') : t('Everything: WhatsApp, Telegram and all tools')))));
      });
    }).catch(oops);
  }
  function payFor(p, w, o, i, promo) {
    // the same rounding as on the server, which works the price out by itself
    var cut = o.amount * (100 - (promo ? promo.percent : 0)) / 100, cost = !promo ? o.amount : o.amount >= 100 ? Math.max(1, Math.round(cut)) : Math.max(0.01, Math.round(cut * 100) / 100);
    var price = promo ? String(o.price).replace(/\d[\d,]*(?:\.\d+)?/, String(cost)) : o.price, code = promo ? promo.code : '';
    var n = h('input', { type: 'tel', inputMode: 'numeric', placeholder: '94771234567', value: number }), ref = h('input', {}), pay = p.methods.length ? payPicker(p.methods) : null;
    draw(t('Buy package'), [card('', h('div', { class: 'split' }, h('div', {}, h('b', {}, o.name), h('small', {}, ' ' + t('{n} days', { n: o.days }))), h('b', {}, price))),
      w && o.amount > 0 ? half(card(t('Pay from the wallet'), h('p', { class: 'sub' }, t('Wallet balance') + ': ' + w.currency + ' ' + w.balance), w.balance >= cost ? btn(t('Buy now'), function () {
        return ask(o.name, price + ' · ' + t('{n} days', { n: o.days }), t('Buy now')).then(function (y) { if (y) return api('/api/wallet/buy', { offer: i, offerId: o.id || '', promo: code }).then(function () { refresh(); open('bots'); say(t('Your package is on')); }); });
      }) : btn(t('Top up'), function () { go(function () { topUp(w); }); }, 'ghost'))) : null,
      pay ? half(card(t('Pay with a slip'), pay.top, token ? null : field(t('Your WhatsApp number (if you have a bot)'), n), field(t('Reference number'), ref), pay.slipField, btn(t('Send for checking'), function () {
        var v = token ? number : fix(n.value);
        if (v && !/^\d{9,15}$/.test(v)) return say(t('Enter the number with its country code, like 94711234567.'));
        return pay.slip().then(function (d) { return api('/api/pay/submit', { number: v, token: token, offer: i, offerId: o.id || '', promo: code, ref: ref.value, slip: d, method: pay.id() }); }).then(function () {
          if (v) { number = v; store.set('number', v); } open('bots'); ask(t('Payment sent'), t('The Local Team will check it. When it is approved, your bot can be linked and used.'));
        });
      }))) : null]);
  }

  // ---------- help ----------
  function helpChat() {
    var at = draw(t('Help chat'), []);
    api('/api/support/list').then(function (r) {
      if (at !== page) return;
      var x = r.threads.filter(function (y) { return y.type === 'help' && y.status === 'open'; })[0];
      if (x) return api('/api/support/thread', null, { id: x.id }).then(function (y) { if (at === page) talk(y.thread); });
      writeTo('help');
    }).catch(oops);
  }
  function writeTo(type) {
    var s = h('select', {}, ['Bot not working', 'Payment or plan', 'App problem', 'Other'].map(function (x) { return h('option', { value: x }, t(x)); })), m = h('textarea', { placeholder: t('Message') });
    view.append(card('', type === 'help' ? null : field(t('What is it about?'), s), m, btn(t('Send'), function () {
      return api('/api/support/new', { type: type, subject: s.value, text: m.value, info: 'Web app', number: number }).then(function (r) { swap(function () { talk(r.thread); }); });
    })));
  }
  function reportPage() { draw(t('Report a problem'), []); writeTo('report'); }
  function messages() {
    var at = draw(t('My messages'), []);
    api('/api/support/list').then(function (r) {
      if (at !== page) return;
      view.append(r.threads.length ? group(r.threads.map(function (x) { return row(x.type === 'help' ? 'SupportAgent' : 'ReportProblem', x.type === 'help' ? '#1B7F5A' : '#E08A00', t(x.subject), x.last ? x.last.text : '', function () { go(function () { var a2 = draw(t(x.subject), []); api('/api/support/thread', null, { id: x.id }).then(function (y) { if (a2 === page) talk(y.thread); }).catch(oops); }); }, x.unread ? h('span', { class: 'badge' }, x.unread) : null); })) : card('', h('p', { class: 'sub' }, t('Nothing here yet.'))));
    }).catch(oops);
  }
  function talk(x) {
    var m = h('textarea', { placeholder: t('Message') });
    draw(t(x.subject), [h('div', { class: 'messages' }, x.messages.map(function (y) { return h('div', { class: 'bubble' + (y.from === 'user' ? ' me' : '') }, y.text || '📷', h('small', {}, time(y.at))); })),
      x.status === 'closed' ? h('p', { class: 'sub' }, t('This chat is closed.')) : card('', m, btn(t('Send'), function () { if (!m.value.trim()) return say(t('Write a message first.')); return api('/api/support/send', { id: x.id, text: m.value }).then(function (r) { talk(r.thread); }); }))]);
  }

  // ---------- account ----------
  /** Another device is logged in with this email: it has to accept. Without an answer a link goes to the email. */
  function waitPage(email, r) {
    var poll = r.poll, until = 0, again = 0, state = '', at, box = h('div', { class: 'narrow waits' }), clockBox = h('div', { class: 'clock' }), more = btn('', function () { more.disabled = true; return ask1(true); }, 'ghost');
    store.set('wait', JSON.stringify({ poll: poll, email: email, at: Date.now() }));
    var time1 = function (ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); };
    function stop(problem) { store.del('wait'); page++; stack = []; history.replaceState({ d: 0 }, ''); if (problem) auth(false, email, problem); else render(); }
    function show(x) {
      until = Date.now() + x.left * 1000; again = Date.now() + (x.againIn || 0) * 1000;
      var s = x.wait + (x.emailFailed ? '!' : '');
      if (s === state) return;
      state = s;
      box.replaceChildren(x.wait === 'email' ? icon('Email') : icon('PhoneAndroid'), h('b', {}, x.wait === 'email' ? t('Check your email') : t('Waiting for your other device')),
        h('p', { class: 'sub' }, x.emailFailed ? t('The email could not be sent. Press Send again.') : x.wait === 'email' ? t('We sent a link to {email}. Open it and press Verify.', { email: x.email }) : t('Press Accept on the device that is logged in.')), clockBox);
      if (x.wait === 'email') box.append(more);
      box.append(h('button', { type: 'button', class: 'link mid', onclick: function () { api('/api/account/login/cancel', { poll: poll }, null, true).catch(function () {}); stop(); } }, t('Cancel')));
    }
    function ask1(more1) {
      return api('/api/account/login/wait', { poll: poll, again: more1 === true }, null, true).then(function (x) {
        if (at !== page) return;
        if (x.accountToken) { store.del('wait'); return signedIn(email, x); }
        show(x);
      }, function (e) { if (at === page && ['declined', 'denied_today', 'gone'].indexOf(e.code) >= 0) stop(e.message); });
    }
    draw(t('Log in'), box); at = page; show(r);
    (function tick() {
      if (at !== page) return;
      clockBox.textContent = time1(until - Date.now());
      var w = again - Date.now(); more.disabled = w > 0; more.textContent = w > 0 ? t('Send again ({t})', { t: time1(w) }) : t('Send again');
      setTimeout(tick, 500);
    })();
    (function loop() { if (at !== page) return; setTimeout(function () { if (at === page) ask1().then(loop); }, 3000); })();
  }
  /** Asked while the app is open: does another device want to log in with this account? */
  function asks() {
    if (!account || paused) return;
    var mine = account;
    api('/api/account/asks', me1(), null, true).then(function (r) {
      if (mine !== account) return;
      var old = document.querySelector('dialog.asks');
      if (old && (!r.ask || old.dataset.id !== r.ask.id)) { old.close(); old.remove(); }
      if (!r.ask || r.ask.id === asked || document.querySelector('dialog.asks')) return;
      var id = r.ask.id, hint = h('p', { class: 'sub hint', hidden: true }, t('If you accept, you are logged out here.')), d;
      var answer = function (yes) { return function () { asked = id; d.close(); d.remove(); api('/api/account/answer', me1({ id: id, yes: yes }), null, true).then(function () { if (yes) [1500, 3000, 4500, 6500].forEach(function (ms) { setTimeout(asks, ms); }); }, function (e) { if (account) oops(e); }); }; };
      d = h('dialog', { class: 'asks' }, h('h2', {}, t('Another device is logging in'), h('button', { type: 'button', class: 'q', ariaLabel: t('If you accept, you are logged out here.'), onclick: function () { hint.hidden = !hint.hidden; } }, '?')),
        h('p', { class: 'sub' }, r.ask.label), hint, h('div', { class: 'acts two' }, h('button', { type: 'button', class: 'no', onclick: answer(false) }, t('Decline')), h('button', { type: 'button', class: 'yes', onclick: answer(true) }, t('Accept'))));
      d.dataset.id = id; d.oncancel = function (e) { e.preventDefault(); };
      document.body.append(d); d.showModal();
    }).catch(function () {});
  }
  function signedIn(email, r) {
    if (r.wait) { stack = [function () { waitPage(email, r); }]; history.replaceState({ d: 1 }, ''); return render(); }
    account = r.accountToken; me = r.account || {}; store.set('account', account); store.set('email', me.email || email); store.set('me', JSON.stringify(me)); open('bots'); refresh(); asks(); setTimeout(offers, 1200); }
  function withIcon(ic, name, input, extra) { return h('label', { class: 'iconfield' }, icon(ic), h('span', { class: 'grow' }, h('small', {}, name), input), extra || null); }
  function auth(creating, keep, problem) {
    creating = creating === true;
    var email = h('input', { type: 'email', autocomplete: 'email', value: keep || '' }), pw = h('input', { type: 'password', autocomplete: creating ? 'new-password' : 'current-password' }), err = h('div', {}, problem ? errorBox(t(problem)) : null);
    var eye = h('button', { type: 'button', class: 'eye', ariaLabel: t('Password'), onclick: function (e) { e.preventDefault(); var on = pw.type === 'password'; pw.type = on ? 'text' : 'password'; eye.replaceChildren(icon(on ? 'VisibilityOff' : 'Visibility')); } }, icon('Visibility'));
    var send = btn(creating ? t('Create account') : t('Log in'), function () {
      var e = email.value.trim(), kind = creating ? 'signup' : 'login';
      err.textContent = '';
      if (!e || !pw.value) return say(t('Enter your email and password.'));
      return api('/api/account/' + kind + '/start', me1({ email: e, password: pw.value }), null, true).then(function (r) { if (r.emailFailed) throw new Error(r.message); go(function () { codeStep(kind, e); }); }).catch(function (x) { err.replaceChildren(errorBox(t(x.message))); });
    }, 'pill');
    pw.onkeydown = email.onkeydown = function (e) { if (e.key === 'Enter') send.click(); };
    drawNav(); page++; document.body.className = 'auth'; view.textContent = '';
    view.append(h('div', { class: 'authhead' }, h('span', { class: 'z' }, 'Z'), h('b', {}, 'Zanebot'), h('span', {}, creating ? t('Create your account') : t('Log in to continue'))),
      h('section', { class: 'sheet' }, h('div', { class: 'right' }, themeSwitch()), withIcon('Email', t('Email'), email), withIcon('Lock', t('Password'), pw, eye),
        creating ? null : h('button', { type: 'button', class: 'link right', onclick: function () { go(function () { forgot(email.value.trim()); }); } }, t('Forgot password?')), err, send,
        h('div', { class: 'or' }, t('or')), h('button', { type: 'button', class: 'google', ariaLabel: t('Continue with Google'), onclick: google }, h('img', { src: '/google-g.png', alt: '', width: 26, height: 26 })),
        h('button', { type: 'button', class: 'link mid', onclick: function () { auth(!creating, email.value.trim()); } }, creating ? t('Already have an account? Log in') : t("Don't have an account? Create one"))));
    window.scrollTo(0, 0);
  }
  // Google: the person goes to Google's own page and comes back with a signed ticket, which the server checks.
  function random() { return Array.from(crypto.getRandomValues(new Uint8Array(20)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function google() {
    var x = { state: random(), nonce: random() };
    store.set('google', JSON.stringify(x));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: D.googleId, redirect_uri: location.origin + '/app', response_type: 'id_token', scope: 'openid email', prompt: 'select_account', state: x.state, nonce: x.nonce }));
  }
  function fromGoogle() {
    var q = new URLSearchParams(location.hash.slice(1)), x = store.json('google') || {}, ticket = q.get('id_token');
    if (!ticket && !q.get('error')) return;
    history.replaceState({ d: 0 }, '', '/app'); store.del('google');
    if (account) return;
    var bad = function (m) { auth(false, '', m || 'Google sign-in failed'); };
    if (!ticket) return q.get('error') === 'access_denied' ? null : bad();
    try {
      var body = JSON.parse(atob(ticket.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (!x.state || q.get('state') !== x.state || body.nonce !== x.nonce) return bad();   // not the log in that was started here
    } catch (e) { return bad(); }
    api('/api/account/google', me1({ idToken: ticket }), null, true).then(function (r) { signedIn('', r); }).catch(function (e) { bad(e.message); });
  }
  /** Six boxes; the code is checked by itself when the sixth digit is in. After too many wrong codes only a new code helps. */
  function otpBoxes(email, name, verify, resend) {
    var i = h('input', { inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 6, ariaLabel: t('6-digit code') }), cells = [0, 1, 2, 3, 4, 5].map(function () { return h('span', {}); }), err = h('div', {}), at = page + 1, until = Date.now() + 60000, locked = false, busy = false;
    var clock = function () { var s = Math.max(0, Math.ceil((until - Date.now()) / 1000)); return s < 60 ? s + 's' : Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); };
    var again = h('button', { type: 'button', class: 'link mid' });
    function paint() { cells.forEach(function (c, k) { c.textContent = i.value[k] || ''; c.className = !locked && document.activeElement === i && k === Math.min(5, i.value.length) ? 'on' : ''; }); }
    function tick() {
      if (at !== page) return;
      var wait = until > Date.now();
      again.disabled = wait || busy; again.textContent = wait ? t('Resend code ({t})', { t: clock() }) : locked ? t('Get a new code') : t('Resend code');
      if (locked) err.replaceChildren(errorBox(wait ? t('Too many wrong codes. You can get a new code in {t}.', { t: clock() }) : t('You can get a new code now.')));
      setTimeout(tick, 1000);
    }
    function fail(e) {
      if (e.code === 'locked') { locked = true; i.readOnly = true; }
      if (e.code === 'locked' || e.code === 'wait') until = Date.now() + e.wait * 1000;
      if (['locked', 'bad_code', 'expired'].indexOf(e.code) >= 0) i.value = '';
      err.replaceChildren(errorBox(t(e.message))); paint();
    }
    var b = btn(name, function () {
      if (busy || locked) return;
      err.textContent = '';
      if (i.value.length !== 6) return err.append(errorBox(t('Enter all 6 digits.')));
      busy = true;
      return verify(i.value).catch(fail).then(function () { busy = false; });
    });
    again.onclick = function () { busy = true; again.disabled = true; resend().then(function () { locked = false; i.readOnly = false; i.value = ''; until = Date.now() + 60000; err.textContent = ''; paint(); say(t('A new code was sent.')); }).catch(fail).then(function () { busy = false; }); };
    i.oninput = function () { i.value = i.value.replace(/\D/g, '').slice(0, 6); err.textContent = ''; paint(); if (i.value.length === 6) b.click(); };
    i.onfocus = i.onblur = paint; paint(); setTimeout(function () { tick(); i.focus(); }, 0);
    return [h('p', { class: 'sub' }, t('Enter the 6-digit code sent to {email}.', { email: email })), h('div', { class: 'otp' }, cells, i), err, b, again];
  }
  function codeStep(kind, email) {
    var signup = kind === 'signup';
    draw(t('Verify your email'), h('div', { class: 'narrow' }, otpBoxes(email, signup ? t('Verify & create account') : t('Verify & log in'),
      function (code) { return api('/api/account/' + kind + '/verify', me1({ email: email, code: code }), null, true).then(function (r) { signedIn(email, r); }); },
      function () { return api('/api/account/' + kind + '/resend', { email: email }, null, true); })));
  }
  function forgot(start) {
    var email = h('input', { type: 'email', autocomplete: 'email', value: start || '' }), box = h('div', { class: 'narrow' }), address = '';
    var ask6 = function () { return api('/api/account/forgot/start', { email: address }, null, true); };
    draw(t('Reset password'), box);
    box.append(h('p', { class: 'sub' }, t('Enter the email on your account. We will send a 6-digit code to it.')), withIcon('Email', t('Email'), email), btn(t('Send code'), function () {
      address = email.value.trim();
      if (!address) return say(t('Enter your email.'));
      return ask6().then(function () {
        swap(function () {
          draw(t('Reset password'), h('div', { class: 'narrow' }, otpBoxes(address, t('Verify code'), function (code) {
            return api('/api/account/forgot/verify', { email: address, code: code }, null, true).then(function (r) {
              swap(function () {
                var pw = h('input', { type: 'password', autocomplete: 'new-password' });
                draw(t('Reset password'), h('div', { class: 'narrow' }, h('p', { class: 'sub' }, t('Choose a new password.')), withIcon('Lock', t('New password'), pw), btn(t('Reset password'), function () {
                  if (pw.value.length < 6) return say(t('New password must be at least 6 characters.'));
                  return api('/api/account/forgot/reset', me1({ email: address, resetToken: r.resetToken, newPassword: pw.value }), null, true).then(function (z) { signedIn(address, z); say(t('You are logged in with your new password.')); });
                })));
              });
            });
          }, ask6)));
        });
      });
    }));
  }

  // ---------- the December offer and the present, shown a moment after the app opens ----------
  var offering = false;
  function modal(cls, nodes) { var d = h('dialog', { class: cls }, nodes); d.oncancel = function (e) { e.preventDefault(); }; document.body.append(d); d.showModal(); return d; }
  function offers() {
    if (!account || offering || document.querySelector('dialog') || pairing) return;
    offering = true;
    var end = function () { offering = false; };
    (new Date().getMonth() === 11 ? api('/api/gift/status').catch(function () { return {}; }) : Promise.resolve({})).then(function (g) {
      var day = String(Math.floor(Date.now() / 72e6));
      if (g.available && !(g.needLink && store.get('giftSeen') === day)) { store.set('giftSeen', day); return giftCard(g); }
      if (token) return api('/api/promo/status').then(function (p) { if (p.present && Date.now() - (+store.get('presentAt') || 0) > 72e6) { store.set('presentAt', String(Date.now())); return present(); } });
    }).catch(function () {}).then(end);
  }
  function giftCard(g) {
    return new Promise(function (done) {
      var n = g.days || 30, text = h('p', { class: 'giftsub' }, t('Open until 31 December. After that the offer is gone.')), err = h('div', {}), big = h('div', { class: 'giftnum' }, h('b', {}, n), h('span', {}, t('days of Pro'))), claimed = false;
      var close = function () { d.close(); d.remove(); done(); };
      var later = h('button', { type: 'button', class: 'link mid', onclick: close }, t('Not now'));
      var claim = btn(t('Claim offer'), function () {
        if (claimed) return close();
        if (g.needLink) { close(); go(linkPage); return say(t('Link a WhatsApp number first.')); }
        err.textContent = '';
        return api('/api/gift/claim', {}).then(function () {
          claimed = true; later.hidden = true; claim.textContent = t('Continue'); text.textContent = t('{n} days of Pro have been added.', { n: n });
          var s = h('i', {}, 'CLAIMED'); big.append(s); s.animate([{ opacity: 0, transform: 'rotate(-10deg) scale(1.5)' }, { opacity: 1, transform: 'rotate(-10deg) scale(1)' }], { duration: 380, easing: 'ease-out' }); refresh();
        }, function (e) { if (e.code === 'already_claimed' || e.code === 'season_over') return close(); err.replaceChildren(errorBox(t(e.message))); });
      }, 'pine');
      var d = modal('gift', [h('div', { class: 'giftband' }, h('span', {}, t('December Season Offer')), h('span', {}, new Date().getFullYear())), h('div', { class: 'giftbody' }, big, text), h('div', { class: 'giftfoot' }, err, claim, later)]);
    });
  }
  function giftBox() {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('class', 'box');
    [['#D62F2F', 'M14 42H86V91a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5Z'], ['#A81F1F', 'M14 42H86V49H14Z'], ['#F2C14E', 'M43 42H57V96H43Z'], ['#E64545', 'M11 30H89a3 3 0 0 1 3 3V41a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3V33a3 3 0 0 1 3-3Z'], ['#F2C14E', 'M42 30H58V44H42Z'], ['#F2C14E', 'M50 29C60 2 90 4 81 20C77 28 62 30 50 29ZM50 29C40 2 10 4 19 20C23 28 38 30 50 29Z'], ['#D39A1E', 'M56 26C63 11 79 10 75 19C72 24 63 26 56 26ZM44 26C37 11 21 10 25 19C28 24 37 26 44 26Z'], ['#FFD773', 'M44 21.500H56V31.500H44Z']].forEach(function (x, i) {
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('fill', x[0]); p.setAttribute('d', x[1]); if (i > 2) p.setAttribute('class', 'lid'); s.append(p);
    });
    return s;
  }
  function present() {
    return new Promise(function (done) {
      var close = function () { d.close(); d.remove(); done(); }, note = h('p', {}, t('Tap the box to open it')), words = h('div', {}, h('b', {}, t('A present for you!')), note), got = false;
      var box = h('button', { type: 'button', class: 'boxbtn', ariaLabel: t('Tap the box to open it') }, giftBox()), top = h('div', {});
      box.onclick = function () {
        if (got) return;
        got = true;
        api('/api/promo/claim', {}).then(function (r) {
          var p = r.promo, left = Math.max(1, Math.round((p.until - Date.now()) / 36e5));
          words.remove(); box.classList.add('open');
          top.append(h('div', { class: 'promo' }, h('small', {}, t('Your discount')), h('b', {}, p.percent + '%'), h('span', {}, t('off your first package')), h('button', { type: 'button', class: 'promocode', onclick: function () { copy(p.code); } }, p.code, icon('ContentCopy')),
            h('small', {}, t('Works once, for') + ' ' + (left >= 24 ? t('{n} days', { n: Math.ceil(left / 24) }) : left + 'h')), btn(t('Use it now'), function () { close(); go(buy); }), h('button', { type: 'button', class: 'link mid', onclick: close }, t('Later'))));
          ['#F2C14E', '#E64545', '#2FB07C', '#37B3EB', '#FFFFFF'].forEach(function (c, k) { for (var j = 0; j < 7; j++) { var bit = h('i', { class: 'bit' }), a = Math.random() * 6.28, far = 90 + Math.random() * 170; bit.style.background = c; d.append(bit); bit.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: 'translate(' + Math.cos(a) * far + 'px,' + (Math.sin(a) * far + 60) + 'px) rotate(' + (200 + k * 90) + 'deg)', opacity: 0 }], { duration: 1300, easing: 'ease-out' }).onfinish = function (e) { e.target.effect.target.remove(); }; } });
        }, function (e) { got = false; note.textContent = t(e.message); });
      };
      var d = modal('present', [h('button', { type: 'button', class: 'x', ariaLabel: t('Close'), onclick: close }, '✕'), top, box, words]);
    });
  }
  function changePassword() {
    var a = h('input', { type: 'password', autocomplete: 'current-password' }), b = h('input', { type: 'password', autocomplete: 'new-password' });
    draw(t('Change password'), card('', field(t('Current password'), a), field(t('New password'), b), btn(t('Save'), function () { return api('/api/account/change-password', { oldPassword: a.value, newPassword: b.value }).then(function () { history.back(); say(t('Password changed.')); }); })));
  }
  function deleteAccount() {
    var google = me.provider === 'google', a = h('input', { type: google ? 'text' : 'password', autocomplete: 'off' });
    draw(t('Delete account'), card('', h('p', {}, t('This deletes your account for good. It cannot be undone.')), field(google ? t('Type DELETE to confirm') : t('Password'), a), btn(t('Delete account'), function () {
      return ask(t('Delete account'), t('This deletes your account for good. It cannot be undone.'), t('Delete account'), true).then(function (y) { if (y) return api('/api/account/delete', google ? { confirm: a.value } : { password: a.value }).then(function (r) { if (!r.deleted) throw new Error(); loggedOut(); open('bots'); say(t('Your account was deleted.')); }); });
    }, 'red')));
  }

  // ---------- Telegram ----------
  function telegram(mine) {
    if (!token) return draw('Telegram', needLink());
    var tabs = h('div', { class: 'tabs' }, [[false, 'My bot'], [true, 'My Telegram']].map(function (x) { return h('button', { type: 'button', class: x[0] === (mine === true) ? 'on' : '', onclick: function () { swap(function () { telegram(x[0]); }); } }, t(x[1])); }));
    if (mine === true) { draw('Telegram', tabs); return myTelegram(); }
    if (!tg) {
      var k = h('input', { placeholder: '123456:ABC...', autocomplete: 'off' });
      return draw('Telegram', [tabs, hero('tg', 'Send', 'Telegram', t('Chats and commands')), card(t('Add your bot'), h('p', { class: 'sub' }, t('Open @BotFather in Telegram, make a bot and copy its token here.')), field('Bot token', k), btn(t('Link'), function () {
        return api('/api/tg/link', { botToken: k.value.trim() }).then(function (r) { tg = { id: r.id, token: r.token }; store.set('tg', JSON.stringify(tg)); swap(telegram); }, function (e) { if (e.code === 'need_pro') go(buy); throw e; });
      }))]);
    }
    var call = function (p, b) { return api('/api/tg/' + p, Object.assign({ id: tg.id, token: tg.token }, b), null, true); };
    var gone = function () { tg = null; store.del('tg'); };
    var at = draw('Telegram', tabs);
    call('status').then(function (s) {
      if (at !== page) return;
      var x = s.texts || {}, w = h('textarea', { value: x.welcome || '' }), r = h('textarea', { value: x.rules || '' }), b = h('textarea', {}), sw = s.settings || {}, on = s.status === 'online' || s.status === 'connected' || s.status === 'running';
      var list = (s.auto || []).concat(s.groups || []).filter(function (a) { return a.key in sw; });
      view.append(hero('tg', 'Send', '@' + (s.username || ''), s.name || '', h('span', { class: 'pill' + (on ? '' : ' no') }, on ? t('Online') : t(s.status || 'Offline'))));
      if (safe(s.claimLink)) view.append(card('', h('a', { href: s.claimLink, target: '_blank', rel: 'noopener' }, t('Open the bot and press Start to become its owner'))));
      view.append(group([row('Chat', '#1B78B5', t('Chats'), t('Read and answer as your bot'), function () { go(function () {
        draw('@' + (s.username || 'bot'), []);
        tgList(page, function (p, b) { return call(p, b); }, function (f) { return blob('/api/tg/file', { f: f }, { 'x-id': tg.id, 'x-token': tg.token }); }).then(function (r) { if (r && r.enabled === false) say(t('Turn on "Save chats" in the settings of your bot to see messages here.')); }).catch(oops);
      }); })]));
      view.append(half(fold('Tune', '#1B78B5', t('Settings'), '', list.map(function (a) { return switchRow(a.title, a.desc || '', sw[a.key], function (v) { return call('settings', { key: a.key, value: v }); }); }), true)),
        half(fold('WavingHand', '#B03A8C', t('Welcome and rules'), '', h('div', { class: 'pad' }, field(t('Welcome message'), w), field(t('Rules'), r), btn(t('Save texts'), function () { return call('texts', { welcome: w.value, rules: r.value }).then(function () { say(t('Saved')); }); })))),
        half(fold('Campaign', '#0E8A66', t('Broadcast'), '', h('div', { class: 'pad' }, field(t('Message to everyone who uses your bot'), b), btn(t('Send'), function () { if (!b.value.trim()) return say(t('Write a message first.')); return ask(t('Broadcast'), b.value, t('Send')).then(function (y) { if (y) return call('broadcast', { text: b.value, target: 'all' }).then(function () { b.value = ''; say(t('Sending...')); }); }); })))),
        btn(t('Unlink'), function () { return ask('Telegram', t('Unlink this Telegram bot?'), t('Unlink'), true).then(function (y) { if (y) return call('logout').then(function () { gone(); swap(telegram); }); }); }, 'red'));
    }).catch(function (e) { if (e.status === 401) { gone(); if (at === page) swap(telegram); } else oops(e); });
  }

  // ---------- December snow, like in the app: gone by itself after the 31st ----------
  function snow() {
    if (new Date().getMonth() !== 11 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var c = h('canvas', { id: 'snow' }), g = c.getContext('2d'), k = 1, all = [];
    for (var i = 0; i < 26; i++) all.push({ x: Math.random(), p: Math.random(), fall: 1 + i % 3, sway: 1 + i % 2, px: 6 + Math.random() * 12, star: i % 4 === 0, r: i % 4 === 0 ? 4.5 + Math.random() * 2.5 : 1.2 + Math.random() * 2.2, a: 0.47 + Math.random() * 0.47 });
    function size() { k = Math.min(2, devicePixelRatio || 1); c.width = innerWidth * k; c.height = innerHeight * k; }
    document.body.append(c); size(); addEventListener('resize', size);
    var last = 0;
    (function frame(ms) {
      requestAnimationFrame(frame);
      if (document.hidden || ms - last < 32) return;
      last = ms;
      var time = (ms / 18000) % 1, w = innerWidth, y0 = innerHeight + 20, color = getComputedStyle(document.documentElement).getPropertyValue('--snow');
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, y0); g.fillStyle = g.strokeStyle = color; g.lineWidth = 1.1; g.lineCap = 'round';
      all.slice(0, tab === 'bots' && !stack.length ? 14 : 26).forEach(function (f) {
        var y = ((f.p + time * f.fall) % 1) * y0 - 10, x = f.x * w + Math.sin((time * f.sway + f.p) * 2 * Math.PI) * f.px, spin = (time * f.fall + f.p) * Math.PI;
        g.globalAlpha = f.a; g.beginPath();
        if (f.star) for (var j = 0; j < 3; j++) { var a = spin + j * Math.PI / 3, dx = Math.cos(a) * f.r, dy = Math.sin(a) * f.r; g.moveTo(x - dx, y - dy); g.lineTo(x + dx, y + dy); }
        else g.arc(x, y, f.r, 0, 2 * Math.PI);
        if (f.star) g.stroke(); else g.fill();
      });
    })(0);
  }

  // ---------- start ----------
  open('bots');
  fromGoogle();
  // opened the link in the email app and came back to a fresh page: go on waiting
  (function () { var w = store.json('wait'); if (!account && w && w.poll && Date.now() - w.at < 18 * 60000 && !/id_token=/.test(location.hash)) signedIn(w.email, { wait: 'email', poll: w.poll, left: 900, email: w.email || '…', againIn: 60 }); else store.del('wait'); })();
  refresh(); asks();
  snow();
  setTimeout(offers, 1200);
  setInterval(function () { if (!document.hidden) refresh(); }, 6000);
  setInterval(function () { if (!document.hidden) asks(); }, 8000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { refresh(); asks(); } });
  api('/api/info', null, null, true).then(function (i) { info = { auto: i.auto || [], groups: i.groups || [] }; store.set('info', JSON.stringify(info)); }).catch(function () {});
})();
