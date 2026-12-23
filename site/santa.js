// Santa flies over the page at random times with his bells, says hi, and says bye before he leaves. December only, gone by itself after that.
// He never gets in the way: nothing of him can be tapped, he stops while the tab is hidden, and stays away when the visitor turned motion off.
(function () {
  // until midnight of 31 December, Sri Lanka time (1 January 00:00)
  function season() { return new Date(Date.now() + 330 * 6e4).getUTCMonth() === 11; }
  if (!season() || matchMedia('(prefers-reduced-motion: reduce)').matches || !document.body.animate) return;
  var words = { si: ['හායි! 👋', 'බායි බායි! 👋', 'සුබ නත්තලක්! 🎄'], ta: ['ஹாய்! 👋', 'பை பை! 👋', 'கிறிஸ்துமஸ் வாழ்த்துக்கள்! 🎄'] }[document.documentElement.lang] || ['Hi! 👋', 'Bye bye! 👋', 'Merry Christmas! 🎄'];
  var rnd = function (a, b) { return a + Math.random() * (b - a); };

  function leg(x, y, c, k) { return '<g class="lg" data-k="' + k + '" style="transform-origin:' + x + 'px ' + y + 'px"><path d="M' + x + ' ' + y + 'l-3 13l4 12" fill="none" stroke="' + c + '" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M' + (x + 1) + ' ' + (y + 25) + 'l.5 2.500" stroke="#3B2413" stroke-width="5" stroke-linecap="round"/></g>'; }
  function deer(x, y, nose, coat, dark) {
    return '<g transform="translate(' + x + ' ' + y + ')"><g class="dr">' + leg(24, 47, dark, 1) + leg(51, 47, dark, 0) +
      '<path d="M13 34q-7-5-6-10q6 1 10 7z" fill="#F3E3CC"/>' +
      '<path d="M12 40C12 29 24 28 36 30C46 31 50 26 54 17L70 23C68 38 62 53 46 53C30 55 12 54 12 40Z" fill="' + coat + '"/><path d="M18 48q18 7 34 1q-6 5-17 5q-12 0-17-6z" fill="#E9CDA8" opacity=".75"/>' +
      '<path d="M61 9C57 4 53 5 50 2M57 6l1-7M64 8C65 2 70 1 71-4M66 4l6 1" fill="none" stroke="#6A4423" stroke-width="2.600" stroke-linecap="round"/>' +
      '<path d="M57 13q-8-1-10 4q6 3 11 0z" fill="' + dark + '"/><path d="M55 15C56 7 66 6 72 10L83 17C87 20 84 26 79 26L66 26C58 26 54 22 55 15Z" fill="' + coat + '"/><path d="M75 19q8-3 10 2q0 5-6 5q-5-1-4-7z" fill="#E9CDA8"/>' +
      '<circle cx="69" cy="15" r="2" fill="#1C120A"/><circle cx="69.700" cy="14.300" r=".7" fill="#fff"/><circle class="' + (nose ? 'ns' : '') + '" cx="84.500" cy="19.500" r="' + (nose ? 4 : 2.800) + '" fill="' + (nose ? '#FF3B30' : '#3B2413') + '"/>' +
      '<path d="M53 29q8 5 14 3" stroke="#D62F2F" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="62" cy="35" r="2.800" fill="#F2C14E"/><path d="M37 29.500q3 13-1 24" stroke="#D62F2F" stroke-width="4" fill="none"/>' +
      leg(20, 48, coat, 0) + leg(47, 48, coat, 1) + '</g></g>';
  }
  var svg = '<svg viewBox="0 0 372 142" width="100%" style="display:block;overflow:visible" aria-hidden="true">' +
    '<path d="M112 92Q150 84 190 82Q240 74 286 74" fill="none" stroke="#8A5A1E" stroke-width="2.200"/><path d="M112 98Q150 96 188 88" fill="none" stroke="#8A5A1E" stroke-width="2.200"/>' +
    deer(270, 28, true, '#A86B3C', '#8A5430') + deer(172, 40, false, '#98602F', '#7A4A24') +
    // the sack with presents
    '<path d="M18 74C6 50 18 34 34 36C54 32 66 52 58 78Z" fill="#8B5E34"/><path d="M26 38q10 6 20-1l-3-8q-8 3-14 0z" fill="#73492A"/><path d="M27 38q9 5 18 0" stroke="#F2C14E" stroke-width="3" fill="none" stroke-linecap="round"/>' +
    '<g transform="rotate(-14 20 30)"><rect x="9" y="22" width="17" height="15" rx="2" fill="#2FB07C"/><path d="M17.500 22v15M9 29h17" stroke="#fff" stroke-width="2.600"/></g><g transform="rotate(12 48 28)"><rect x="41" y="19" width="15" height="17" rx="2" fill="#37B3EB"/><path d="M48.500 19v17M41 27h15" stroke="#FFE08A" stroke-width="2.600"/></g>' +
    // Santa
    '<path d="M52 92C50 68 62 58 76 58C92 58 100 72 98 94Z" fill="#D62F2F"/><path d="M70 60q6 16 4 34" stroke="#fff" stroke-width="5" fill="none"/><path d="M52 84h46v7H52z" fill="#2A1B12"/><rect x="68" y="82.500" width="12" height="10" rx="2" fill="none" stroke="#F2C14E" stroke-width="3"/>' +
    '<circle cx="78" cy="42" r="14.500" fill="#F7C9A3"/><path d="M63 42C60 62 72 70 82 68C95 66 97 52 92.500 42Q88 50 79 48Q69 50 63 42Z" fill="#fff"/><path d="M73 48q6-5 11 0q-5 4-11 0z" fill="#fff" stroke="#E6E0D8" stroke-width=".8"/><path d="M76 52.500q3.500 3 7 0" stroke="#B5433A" stroke-width="2" fill="none" stroke-linecap="round"/>' +
    '<circle cx="75" cy="39.500" r="1.900" fill="#22150C"/><circle cx="85" cy="39.500" r="1.900" fill="#22150C"/><circle cx="80.500" cy="44" r="3" fill="#F09A80"/><circle cx="71" cy="45" r="2.800" fill="#F3A48C" opacity=".6"/><circle cx="89" cy="45" r="2.800" fill="#F3A48C" opacity=".6"/>' +
    '<path d="M62 33C62 14 78 8 92 18C82 16 80 22 95 32Z" fill="#D62F2F"/><path d="M92 18C98 20 92 28 98 31L93 32Q84 20 80 19Z" fill="#A81F1F" transform="translate(-34 0) scale(.96 1)" opacity="0"/><path d="M64 14Q50 16 48 28" stroke="#D62F2F" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M66 17Q80 6 92 24" fill="#D62F2F"/><circle cx="47" cy="31" r="6" fill="#fff"/><rect x="60" y="28" width="37" height="8.500" rx="4.200" fill="#fff"/>' +
    '<g class="arm" style="transform-origin:92px 68px"><path d="M91 68Q106 62 112 44" stroke="#D62F2F" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M109.500 50l5 2" stroke="#fff" stroke-width="8" stroke-linecap="round"/><g class="hand" style="transform-origin:112px 45px"><path d="M107 35l-4-10M111.5 33l-.5-13M116 33.500l3.500-12M119.500 37l7-8M107 41l-9-3" stroke="#8A4B22" stroke-width="7.600" stroke-linecap="round" fill="none"/><ellipse cx="112.500" cy="39" rx="9.700" ry="9.100" fill="#8A4B22"/><path d="M107 35l-4-10M111.5 33l-.5-13M116 33.500l3.500-12M119.500 37l7-8M107 41l-9-3" stroke="#FFD9B8" stroke-width="5.200" stroke-linecap="round" fill="none"/><ellipse cx="112.500" cy="39" rx="8.500" ry="7.900" fill="#FFD9B8"/><path d="M108.500 40q4 3 8 0" stroke="#D99B6C" stroke-width="1.600" fill="none" stroke-linecap="round"/></g></g>' +
    // the sleigh
    '<path d="M8 66C2 66 2 76 8 78C12 100 24 108 44 108H96C116 108 124 96 122 78C121 70 112 70 112 78C112 88 104 90 92 88C70 84 40 90 22 74C18 70 14 66 8 66Z" fill="#B3202A"/><path d="M10 79C22 96 60 92 92 94C108 95 117 89 119 80" stroke="#F2C14E" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M50 101l3 3l4-6l4 6l3-3" fill="none" stroke="#F2C14E" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<path d="M36 108v12M92 108v12" stroke="#C9922B" stroke-width="4"/><path d="M10 121H112C128 121 134 110 127 103C122 99 116 104 120 108" fill="none" stroke="#F2C14E" stroke-width="5" stroke-linecap="round"/></svg>';

  // ---------- sleigh bells, made here (no sound file) ----------
  /** Bells in the trot of the reindeer: they come nearer, pass by from one side to the other, and fade away. */
  function bells(ctx, out, t0, secs, right) {
    var near = ctx.createGain(), side = ctx.createStereoPanner ? ctx.createStereoPanner() : null, tone = [2093, 2637, 3136, 3520, 4186, 5274];
    near.gain.setValueAtTime(.0001, t0); near.gain.linearRampToValueAtTime(1, t0 + secs * .42); near.gain.setValueAtTime(1, t0 + secs * .58); near.gain.linearRampToValueAtTime(.0001, t0 + secs);
    if (side) { side.pan.setValueAtTime(right ? -.85 : .85, t0); side.pan.linearRampToValueAtTime(right ? .85 : -.85, t0 + secs); near.connect(side); side.connect(out); } else near.connect(out);
    function ding(at, f, loud, long) {
      [[1, 1], [2.76, .5], [5.4, .22]].forEach(function (q) {
        var hz = f * q[0]; if (hz > 15000) return;
        var o = ctx.createOscillator(), g = ctx.createGain(), len = long / Math.sqrt(q[0]);
        o.frequency.value = hz; g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(loud * q[1], at + .003); g.gain.exponentialRampToValueAtTime(.0001, at + len);
        o.connect(g); g.connect(near); o.start(at); o.stop(at + len + .02);
      });
    }
    for (var t = 0, n = 0; t < secs - .3; t += .3, n++) {
      var strong = n % 2 === 0;
      for (var k = 0; k < (strong ? 4 : 2); k++) ding(t0 + t + Math.random() * .035 + k * .012, tone[Math.floor(Math.random() * tone.length)] * (.985 + Math.random() * .03), (strong ? .075 : .042) * (.7 + Math.random() * .5), strong ? .34 : .2);
    }
    return near;
  }
  // Browsers let a page make sounds only after the visitor touched it once. The small button turns the bells off, and that is remembered.
  var air = null, still = false, AC = window.AudioContext || window.webkitAudioContext;
  try { still = localStorage.getItem('santa_quiet') === '1'; } catch (e) {}
  function wake() { if (AC && !still) { air = air || new AC(); if (air.state === 'suspended') air.resume(); } }
  ['pointerup', 'touchend', 'keydown'].forEach(function (x) { addEventListener(x, wake, { passive: true }); });
  var live = null, sw = document.createElement('button');
  function face() { sw.textContent = still ? '🔕' : '🔔'; sw.setAttribute('aria-label', still ? 'Turn the Christmas bells on' : 'Turn the Christmas bells off'); }
  sw.type = 'button'; sw.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:58;width:40px;height:40px;padding:0;border-radius:50%;border:1px solid rgba(24,35,31,.14);background:#fff;font-size:18px;line-height:1;cursor:pointer;box-shadow:0 6px 16px rgba(24,35,31,.14)';
  sw.onclick = function () { still = !still; try { localStorage.setItem('santa_quiet', still ? '1' : '0'); } catch (e) {} face(); if (still) hush(.2); else { wake(); setTimeout(function () { sing(1.6, true, 1.2); }, 350); } };
  face(); if (AC) document.body.append(sw);
  function sing(secs, right, loud) {
    if (still || !air || air.state !== 'running') return;
    hush(.1);
    var out = air.createGain(); out.gain.value = loud; out.connect(air.destination); bells(air, out, air.currentTime + .05, secs, right); live = out;
  }
  // The words in the bubble are read out by the phone's own voice: in the page's language if the phone has one, else in English.
  var talker = window.speechSynthesis, plain = ['Hi!', 'Bye bye!', 'Merry Christmas!'];
  if (talker) talker.getVoices();   // some browsers fill the list only after the first ask
  function speak(i) {
    if (still || !talker || !air || air.state !== 'running' || document.hidden) return;
    var all = talker.getVoices(), lang = document.documentElement.lang || 'en';
    function find(l) { return all.filter(function (v) { return v.lang.toLowerCase().replace('_', '-').indexOf(l) === 0; }); }
    var own = lang === 'en' ? [] : find(lang), en = find('en'), v = own[0] || en.filter(function (x) { return /\bmale|daniel|david|george|guy|arthur/i.test(x.name) && !/female/i.test(x.name); })[0] || en[0];
    var u = new SpeechSynthesisUtterance(own[0] ? words[i].replace(/[^\p{L}\p{M}\s!\u200d]/gu, '').trim() : plain[i]);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
    u.pitch = .6; u.rate = .92; u.volume = 1; talker.cancel(); talker.speak(u);
  }
  function hush(secs) { if (talker) talker.cancel(); if (!live) return; var g = live; live = null; g.gain.setTargetAtTime(0, air.currentTime, secs / 3); setTimeout(function () { g.disconnect(); }, secs * 1000 + 300); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) hush(.2); });

  function fly() {
    if (!season()) { sw.remove(); hush(.2); return; }
    if (document.hidden) return plan(8);
    var W = innerWidth, H = innerHeight, size = Math.max(188, Math.min(310, W * .29)), tall = size * .382, d = Math.random() < .5 ? 1 : -1, ms = rnd(16500, 19000);
    var box = document.createElement('div'), say = document.createElement('div');
    [box, say].forEach(function (e) { e.setAttribute('aria-hidden', 'true'); });
    box.style.cssText = 'position:fixed;left:0;top:0;width:' + size + 'px;pointer-events:none;z-index:60;will-change:transform';
    say.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:61;background:#fff;color:#18231F;border:2px solid #D62F2F;border-radius:16px;padding:7px 13px;font-weight:800;font-size:' + (W < 600 ? 15 : 18) + 'px;line-height:1.25;font-family:inherit;white-space:nowrap;box-shadow:0 8px 20px rgba(24,35,31,.18);scale:0;transition:scale .3s cubic-bezier(.34,1.56,.64,1);transform-origin:50% 100%';
    box.innerHTML = svg; document.body.append(box, say);
    // The way: in from one side, once around the whole screen, a stop in the middle to wave, and out on the other side.
    var cx = W / 2, cy = H * .47, rx = Math.max(W / 2 - size * .52, W * .2), ry = H * .27, mid = [cx, H * rnd(.36, .5)], way = [];
    way.push([0, cx - d * (W / 2 + size * .7), cy + ry * rnd(.2, .9)]);
    for (var i = 0; i <= 14; i++) { var a = Math.PI * (.62 - 2.1 * i / 14); way.push([.13 + .43 * i / 14, cx + d * Math.cos(a) * rx, cy + Math.sin(a) * ry]); }
    way.push([.63, mid[0], mid[1]], [.78, mid[0], mid[1]], [.86, cx + d * W * .22, mid[1] - H * .06], [1, cx + d * (W / 2 + size * .75), H * rnd(.1, .25)]);
    way.forEach(function (p) { p[2] = Math.max(tall * .5 + 52, p[2]); });
    function at(t) {   // a smooth line through the points
      var k = 0; while (k < way.length - 2 && t > way[k + 1][0]) k++;
      var p1 = way[k], p2 = way[k + 1], p0 = way[k - 1] || p1, p3 = way[k + 2] || p2, w = p2[0] - p1[0], u = Math.min(1, Math.max(0, (t - p1[0]) / w));
      return [1, 2].map(function (c) {
        if (p1[c] === p2[c] && p1[0] === .63) return p1[c];
        var m1 = p1[0] === .78 ? 0 : (p2[c] - p0[c]) / (p2[0] - p0[0] || 1) * w, m2 = p2[0] === .63 ? 0 : (p3[c] - p1[c]) / (p3[0] - p1[0] || 1) * w, q = u * u, z = q * u;
        return (2 * z - 3 * q + 1) * p1[c] + (z - 2 * q + u) * m1 + (3 * q - 2 * z) * p2[c] + (z - q) * m2;
      });
    }
    var run = [].map.call(box.querySelectorAll('.lg'), function (l) { var k = l.dataset.k === '1'; return l.animate([{ transform: 'rotate(' + (k ? 30 : -30) + 'deg)' }, { transform: 'rotate(' + (k ? -30 : 30) + 'deg)' }], { duration: 300, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); });
    box.querySelectorAll('.dr').forEach(function (e, i) { e.animate([{ transform: 'translateY(-2.5px)' }, { transform: 'translateY(2.5px)' }], { duration: 300, delay: i * -150, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); });
    box.querySelector('.ns').animate([{ fill: '#FF3B30' }, { fill: '#FF9A8F' }], { duration: 500, iterations: Infinity, direction: 'alternate' });
    var arm = box.querySelector('.arm'), hand = box.querySelector('.hand'), t0 = 0, look = d, tilt = 0, big = 0, sparks = 0, said = {}, till = 0;
    hand.style.transition = 'transform .35s cubic-bezier(.34,1.56,.64,1)';
    function talk(name, i, secs) { if (said[name]) return; said[name] = true; say.textContent = words[i]; say.style.scale = 1; till = performance.now() + secs * 1000; speak(i); }
    sing(ms / 1000, d > 0, 1.6);
    requestAnimationFrame(function step(n) {
      t0 = t0 || n; var t = (n - t0) / ms;
      if (t >= 1 || document.hidden) { hush(.3); box.remove(); say.remove(); return plan(rnd(12, 40)); }
      var p = at(t), q = at(Math.min(1, t + .004)), vx = q[0] - p[0], vy = q[1] - p[1], stop = t > .62 && t < .785;
      if (!stop && Math.abs(vx) > .25) look += ((vx > 0 ? 1 : -1) - look) * .12; else if (stop) look += (d - look) * .12;
      tilt += ((stop ? Math.sin(n / 260) * 2 : Math.max(-17, Math.min(17, Math.atan2(vy, Math.abs(vx) + .6) * 40))) - tilt) * .1;
      big += ((stop ? 1 : 0) - big) * .08;
      var face = Math.abs(look) < .06 ? .06 * (look < 0 ? -1 : 1) : look, grow = 1 + big * (W < 600 ? .34 : .28), y = p[1] + Math.sin(n / 330) * 3;
      box.style.transform = 'translate(' + (p[0] - size / 2).toFixed(1) + 'px,' + (y - tall / 2).toFixed(1) + 'px) rotate(' + (tilt * (look < 0 ? -1 : 1)).toFixed(2) + 'deg) scale(' + (face * grow).toFixed(3) + ',' + grow.toFixed(3) + ')';
      arm.style.transform = 'rotate(' + (Math.sin(n / (stop ? 105 : 150)) * (13 + big * 15) - big * 6).toFixed(1) + 'deg)';
      hand.style.transform = stop ? 'scale(1.7)' : ''; run.forEach(function (r) { r.playbackRate = stop ? .45 : 1; });
      if (t > .17) talk('a', 0, 3); if (t > .64) talk('b', 2, 3.300); if (t > .82) talk('c', 1, 3);
      if (till && n > till) { till = 0; say.style.scale = 0; }
      // the words stand above his hat and stay on the screen
      var hx = p[0] + (78 / 372 - .5) * size * look * grow, w = say.offsetWidth, sx = Math.max(8, Math.min(W - w - 8, hx - w / 2));
      say.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + Math.max(6, y - tall * .62 * grow - say.offsetHeight - 2).toFixed(1) + 'px)';
      if (n - sparks > 90) { sparks = n; spark(p[0] - look * size * .44 * grow, y + tall * rnd(.05, .4), look > 0 ? 1 : -1, stop); }
      requestAnimationFrame(step);
    });
    function spark(x, y, look, stop) {   // star dust behind the sleigh
      var s = document.createElement('i'), z = rnd(4, 9);
      if (x < 0 || x > W) return;
      s.style.cssText = 'position:fixed;left:' + x + 'px;top:' + y + 'px;width:' + z + 'px;height:' + z + 'px;border-radius:50%;pointer-events:none;z-index:59;background:' + (Math.random() < .7 ? '#F2C14E' : '#D62F2F');
      document.body.append(s);
      s.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: 'translate(' + -look * rnd(20, stop ? 90 : 60) + 'px,' + rnd(stop ? -40 : 10, 60) + 'px) scale(.2)', opacity: 0 }], { duration: rnd(900, 1600), easing: 'ease-out' }).onfinish = function () { s.remove(); };
    }
  }
  function plan(s) { setTimeout(fly, s * 1000); }
  plan(rnd(2.5, 6));
  // a page that is still open at midnight: the button goes too
  var end = setInterval(function () { if (!season()) { clearInterval(end); sw.remove(); hush(.5); } }, 30000);
})();
