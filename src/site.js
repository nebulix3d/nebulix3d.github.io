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

function refreshOrder() {
  const typed = clean(input.value);
  const cores = `base ${picked('base').dataset.nome}, letras ${picked('letras').dataset.nome}`;
  order.href = wa(typed
    ? `Oi! Quero um chaveiro com o nome "${typed}" (${cores}). Pode me passar o orçamento?`
    : `Oi! Quero um chaveiro personalizado (${cores}). Pode me passar o orçamento?`);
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
  refreshOrder();
  clearTimeout(timer);
  timer = setTimeout(() => { if (printer) { if (!reduced) setPlaying(true); printer.print(name()); } }, 450);
});
form.addEventListener('change', () => {
  refreshOrder();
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
      text: name(),
      colors: [picked('base').value, picked('letras').value],
      reduced,
      onProgress({ layer, layers, done }) {
        status.textContent = done ? `Pronto, ${layers} camadas` : `Camada ${layer} de ${layers}`;
        toggle.hidden = done || reduced;
        again.hidden = !done || reduced;
      },
    });
  } catch (err) {
    // Sem WebGL fica a imagem estática; o pedido pelo WhatsApp continua funcionando.
    stage.classList.add('parada');
    console.warn(err);
  }
}
start();
