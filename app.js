const $ = id => document.getElementById(id);
const video = $('video');

// [English, Hindi, Marathi]
const NAMES = {
  person:['person','व्यक्ति','व्यक्ती'], bicycle:['bicycle','साइकिल','सायकल'], car:['car','कार','कार'],
  motorcycle:['motorcycle','मोटरसाइकिल','मोटारसायकल'], bus:['bus','बस','बस'], truck:['truck','ट्रक','ट्रक'],
  dog:['dog','कुत्ता','कुत्रा'], cow:['cow','गाय','गाय'], cat:['cat','बिल्ली','मांजर'],
  chair:['chair','कुर्सी','खुर्ची'], bench:['bench','बेंच','बाक'], couch:['sofa','सोफ़ा','सोफा'],
  bed:['bed','बिस्तर','पलंग'], 'dining table':['table','मेज़','टेबल'], bottle:['bottle','बोतल','बाटली'],
  cup:['cup','कप','कप'], 'cell phone':['phone','फ़ोन','फोन'], backpack:['bag','बैग','बॅग'],
  'traffic light':['traffic light','ट्रैफ़िक बत्ती','वाहतूक दिवा']
};
const TEXT = {
  en:{object:'object', left:'on your left', ahead:'ahead', right:'on your right', near:'very near',
      none:'I cannot recognise anything. Please still be careful.', start:'Started', stop:'Stopped',
      loc:'Finding your location', send:'WhatsApp is opening. Press send.', noNum:'Add a WhatsApp number in settings',
      noLoc:'Could not get location', help:'I need help. My location:'},
  hi:{object:'वस्तु', left:'बाईं ओर', ahead:'सामने', right:'दाईं ओर', near:'बहुत पास',
      none:'मैं कुछ पहचान नहीं पा रहा। फिर भी सावधान रहें।', start:'शुरू हो गया', stop:'बंद हो गया',
      loc:'आपकी लोकेशन ढूँढ रहा हूँ', send:'व्हाट्सऐप खुल रहा है। सेंड दबाएँ।', noNum:'सेटिंग में व्हाट्सऐप नंबर डालें',
      noLoc:'लोकेशन नहीं मिली', help:'मुझे मदद चाहिए। मेरी लोकेशन:'},
  mr:{object:'वस्तू', left:'डावीकडे', ahead:'समोर', right:'उजवीकडे', near:'खूप जवळ',
      none:'मला काही ओळखता येत नाही. तरीही सावध राहा.', start:'सुरू झाले', stop:'बंद झाले',
      loc:'तुमचे ठिकाण शोधत आहे', send:'व्हॉट्सॲप उघडत आहे. सेंड दाबा.', noNum:'सेटिंगमध्ये व्हॉट्सॲप नंबर टाका',
      noLoc:'ठिकाण मिळाले नाही', help:'मला मदत हवी आहे. माझे ठिकाण:'}
};

let model, stream, running = false, lastSeen = [], lastShake = 0, rec = null;
const spoken = {};
const t = key => TEXT[$('lang').value][key];
const status = msg => { $('status').textContent = msg; };

function say(msg, urgent) {
  status(msg);
  if (urgent) speechSynthesis.cancel();
  else if (speechSynthesis.speaking) return false;
  const u = new SpeechSynthesisUtterance(msg);
  const code = {en:'en-IN', hi:'hi-IN', mr:'mr-IN'}[$('lang').value];
  const voices = speechSynthesis.getVoices();
  const find = c => voices.find(v => v.lang.replace('_','-') === c);
  // Many phones have no Marathi voice; the Hindi voice can read the same script.
  const voice = find(code) || (code === 'mr-IN' && find('hi-IN'));
  if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = code;
  u.rate = +$('rate').value;
  speechSynthesis.speak(u);
  return true;
}

function describe(p) {
  const i = {en:0, hi:1, mr:2}[$('lang').value];
  const name = NAMES[p.class] ? NAMES[p.class][i] : t('object');
  const [x, , w, h] = p.bbox;
  const centre = (x + w / 2) / video.videoWidth;
  const side = centre < 0.33 ? 'left' : centre > 0.66 ? 'right' : 'ahead';
  const near = h / video.videoHeight > 0.7; // rough guess from size, not real distance
  return { key: p.class + side + near, near, size: w * h, text: `${name} ${t(side)}${near ? ', ' + t('near') : ''}` };
}

async function loop() {
  if (!running) return;
  try {
    const found = await model.detect(video, 6, 0.55);
    if (!running) return;
    const want = $('find').value;
    lastSeen = found.filter(p => !want || p.class === want).map(describe).sort((a, b) => b.near - a.near || b.size - a.size);
    const top = lastSeen[0];
    if (rec) {
      if (top && top.near && $('vibrate').checked && navigator.vibrate) navigator.vibrate([200, 100, 200]);
    } else if (top && Date.now() - (spoken[top.key] || 0) > $('gap').value * 1000) {
      if (say(top.text, top.near)) {
        spoken[top.key] = Date.now();
        if (top.near && $('vibrate').checked && navigator.vibrate) navigator.vibrate([200, 100, 200]);
      }
    }
  } catch (e) { console.error(e); }
  setTimeout(loop, 500);
}

async function start() {
  if (running) return stop();
  $('start').disabled = true;
  say('Second Sense', true); // unlocks sound on first tap
  try {
    status('Opening camera...');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = stream;
    await video.play();
    status('Loading detector (needs internet the first time)...');
    model = model || await cocoSsd.load();
    running = true;
    $('start').textContent = 'Stop';
    say(t('start'), true);
    if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
    loop();
  } catch (e) {
    stop(true);
    say('Cannot start. Allow camera and check internet.', true);
  }
  $('start').disabled = false;
}

function stop(quiet) {
  running = false; lastSeen = [];
  if (stream) stream.getTracks().forEach(tr => tr.stop());
  $('start').textContent = 'Start';
  if (quiet !== true) say(t('stop'), true);
}

function shareLocation() {
  const number = $('phone').value.replace(/\D/g, '');
  if (!number) return say(t('noNum'), true);
  say(t('loc'), true);
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude, longitude } = pos.coords;
    const msg = `${t('help')} https://maps.google.com/?q=${latitude},${longitude}`;
    say(t('send'), true);
    location.href = `https://wa.me/${number}?text=${encodeURIComponent(msg)}`;
  }, () => say(t('noLoc'), true), { enableHighAccuracy: true, timeout: 15000 });
}

window.addEventListener('devicemotion', e => {
  const a = e.acceleration;
  if (!running || !$('shake').checked || !a || Math.hypot(a.x, a.y, a.z) < 25) return;
  if (Date.now() - lastShake < 10000) return;
  lastShake = Date.now();
  shareLocation();
});

for (const id of ['lang', 'phone', 'rate', 'gap', 'vibrate', 'shake']) {
  const el = $(id), prop = el.type === 'checkbox' ? 'checked' : 'value';
  const saved = localStorage.getItem(id);
  if (saved !== null) el[prop] = prop === 'checked' ? saved === 'true' : saved;
  el.addEventListener('change', () => localStorage.setItem(id, el[prop]));
}

function showLang() {
  document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === $('lang').value));
}
document.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => {
  $('lang').value = b.dataset.lang;
  $('lang').dispatchEvent(new Event('change'));
  showLang();
  say(b.textContent, true);
});
showLang();

async function timeAndBattery() {
  const l = $('lang').value;
  const time = new Date().toLocaleTimeString(l + '-IN', { hour: 'numeric', minute: '2-digit' });
  const b = navigator.getBattery ? Math.round((await navigator.getBattery()).level * 100) : null;
  const word = {en:['Time', 'Battery', 'percent'], hi:['समय', 'बैटरी', 'प्रतिशत'], mr:['वेळ', 'बॅटरी', 'टक्के']}[l];
  say(`${word[0]} ${time}.` + (b === null ? '' : ` ${word[1]} ${b} ${word[2]}.`), true);
}

function callHelper() {
  const number = $('phone').value.replace(/\D/g, '');
  if (!number) return say(t('noNum'), true);
  location.href = `tel:+${number}`;
}

function whatIsAhead() {
  say(!running ? 'Press Start first' : lastSeen.length ? lastSeen.slice(0, 3).map(p => p.text).join('. ') : t('none'), true);
}

// Words for each command. Order matters: "call helper" must call, not send location.
const COMMANDS = [
  ['stop',  ['stop', 'स्टॉप', 'बंद', 'रुको', 'थांब']],
  ['start', ['start', 'स्टार्ट', 'शुरू', 'सुरू', 'सुरु', 'चालू']],
  ['call',  ['call', 'कॉल']],
  ['send',  ['location', 'help', 'लोकेशन', 'हेल्प', 'मदद', 'मदत', 'ठिकाण']],
  ['time',  ['time', 'battery', 'टाइम', 'टाईम', 'समय', 'बजे', 'वेळ', 'वाजले', 'बैटरी', 'बॅटरी']],
  ['what',  ['what', 'ahead', 'front', 'क्या', 'सामने', 'आगे', 'काय', 'समोर', 'पुढे']]
];
// [English, Hindi, Marathi]
const VOICE = {
  listening:['Listening...', 'सुन रहा हूँ...', 'ऐकत आहे...'],
  unknown:['Say start, stop, what, time, call or location', 'बोलिए: स्टार्ट, स्टॉप, क्या, समय, कॉल या लोकेशन', 'बोला: स्टार्ट, स्टॉप, काय, वेळ, कॉल किंवा लोकेशन'],
  silent:['I did not hear you. Tap and try again.', 'सुनाई नहीं दिया। बटन दबाकर फिर बोलें।', 'ऐकू आले नाही. बटण दाबून पुन्हा बोला.'],
  blocked:['Please allow the microphone', 'माइक्रोफ़ोन की अनुमति दें', 'मायक्रोफोनला परवानगी द्या'],
  network:['Voice command needs internet', 'वॉइस कमांड के लिए इंटरनेट चाहिए', 'व्हॉइस कमांडसाठी इंटरनेट हवे'],
  unsupported:['Voice command does not work in this browser. Use Chrome.', 'इस ब्राउज़र में वॉइस कमांड नहीं चलती। क्रोम इस्तेमाल करें।', 'या ब्राउझरमध्ये व्हॉइस कमांड चालत नाही. क्रोम वापरा.']
};
const voiceText = key => VOICE[key][{en:0, hi:1, mr:2}[$('lang').value]];

function runCommand(heard) {
  // Check every guess from the phone, best guess first.
  let command;
  for (const said of heard) {
    const match = COMMANDS.find(([, words]) => words.some(w => said.toLowerCase().includes(w)));
    if (match) { command = match[0]; break; }
  }
  if (command === 'stop') { if (running) stop(); }
  else if (command === 'start') { if (!running && !$('start').disabled) start(); }
  else if (command === 'call') callHelper();
  else if (command === 'send') shareLocation();
  else if (command === 'time') timeAndBattery();
  else if (command === 'what') whatIsAhead();
  else say(voiceText('unknown'), true);
}

function listen() {
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) return say(voiceText('unsupported'), true);
  if (rec) return rec.abort(); // second tap cancels
  speechSynthesis.cancel(); // so the mic does not hear the app itself
  const r = new Rec();
  let heard = null, error = null;
  r.lang = $('lang').value + '-IN';
  r.maxAlternatives = 5;
  r.onresult = e => { heard = Array.from(e.results[0], a => a.transcript); };
  r.onerror = e => { error = e.error; };
  const timer = setTimeout(() => r.stop(), 8000); // never keep alerts silent for long
  r.onend = () => {
    clearTimeout(timer);
    rec = null;
    if (heard) return runCommand(heard);
    if (error === 'aborted') return status('');
    const key = error === 'not-allowed' || error === 'service-not-allowed' ? 'blocked' : error === 'network' ? 'network' : 'silent';
    say(voiceText(key), true);
  };
  rec = r;
  status(voiceText('listening'));
  if (navigator.vibrate) navigator.vibrate(80); // tells the user to speak now
  r.start();
}

$('mic').onclick = listen;
$('time').onclick = timeAndBattery;
$('call').onclick = callHelper;
$('start').onclick = start;
$('share').onclick = shareLocation;
$('what').onclick = whatIsAhead;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
