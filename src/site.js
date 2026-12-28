const PHONE = '5519978000130';
const wa = (msg) => `https://wa.me/${PHONE}?text=${encodeURIComponent(msg)}`;

for (const a of document.querySelectorAll('a[data-msg]')) a.href = wa(a.dataset.msg);

const form = document.querySelector('#monte');
const input = form.elements.nome;
const order = document.querySelector('#pedir');
const status = document.querySelector('#camada');
const toggle = document.querySelector('#pausar');
const again = document.querySelector('#repetir');
const stage = document.querySelector('#mesa');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const clean = (s) => s.replace(/[^\p{Script=Latin}\p{N} .&!?'-]/gu, '').replace(/\s+/g, ' ').trim();
const name = () => clean(input.value) || 'Nebulix';
const picked = (group) => form.querySelector(`input[name="${group}"]:checked`);

// ?nome=Luna&base=azul&letras=brancas abre a prévia pronta: serve para o cliente e para a loja.
const params = new URLSearchParams(location.search);
if (params.has('nome')) input.value = clean(params.get('nome')).slice(0, input.maxLength).trim();
for (const group of ['base', 'letras']) {
  for (const radio of form.elements[group]) if (radio.dataset.nome === params.get(group)) radio.checked = true;
}

function previewUrl(typed) {
  const url = new URL(location.origin + location.pathname);
  if (typed) url.searchParams.set('nome', typed);
  url.searchParams.set('base', picked('base').dataset.nome);
  url.searchParams.set('letras', picked('letras').dataset.nome);
  return url.href;
}

function refreshOrder() {
  const typed = clean(input.value);
  const cores = `base ${picked('base').dataset.nome}, letras ${picked('letras').dataset.nome}`;
  order.href = wa(typed
    ? `Oi! Quero um chaveiro com o nome "${typed}" (${cores}). Pode me passar o orçamento? Prévia: ${previewUrl(typed)}`
    : `Oi! Quero um chaveiro personalizado (${cores}). Pode me passar o orçamento?`);
}

function edited() {
  refreshOrder();
  history.replaceState(null, '', previewUrl(clean(input.value)) + location.hash);
}
refreshOrder();

let printer, playing = !reduced;
function setPlaying(p) {
  playing = p;
  toggle.textContent = p ? 'Pausar' : 'Continuar';
  printer?.setPlaying(p);
}

let timer;
input.addEventListener('input', () => {
  clearTimeout(timer);
  refreshOrder();
  timer = setTimeout(() => {
    edited();
    if (printer) { if (!reduced) setPlaying(true); printer.print(name()); }
  }, 450);
});
form.addEventListener('change', () => {
  edited();
  printer?.paint([picked('base').value, picked('letras').value]);
});
form.addEventListener('submit', (e) => { e.preventDefault(); input.blur(); });
toggle.addEventListener('click', () => setPlaying(!playing));
again.addEventListener('click', () => { setPlaying(true); printer?.print(name()); });

async function start() {
  try {
    const [{ createPrinter }] = await Promise.all([
      import('./printer.js'),
      document.fonts.load('800 expanded 20px "Anybody"', 'Nebulix'),
    ]);
    printer = createPrinter(stage, {
      onLost() {
        printer = null;
        stage.classList.add('parada');
        document.querySelector('.painel').hidden = true;
      },
      text: name(),
      colors: [picked('base').value, picked('letras').value],
      reduced,
      onProgress({ layer, layers, done }) {
        status.textContent = done ? `Pronto, ${layers} camadas` : `Camada ${layer} de ${layers}`;
        const focused = document.activeElement;
        toggle.hidden = done || reduced;
        again.hidden = !done || reduced;
        // O botão com foco some ao trocar de estado; o foco passa para o que entrou.
        if (focused === toggle && toggle.hidden) again.focus({ preventScroll: true });
        if (focused === again && again.hidden) toggle.focus({ preventScroll: true });
      },
    });
  } catch (err) {
    // Sem WebGL fica a imagem estática; o pedido pelo WhatsApp continua funcionando.
    stage.classList.add('parada');
    console.warn(err);
  }
}
start();
