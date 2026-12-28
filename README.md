# nebulix3d.github.io

Site da Nebulix, impressão 3D. HTML, CSS e JavaScript estáticos, publicados pelo GitHub Pages a partir da branch `main`.

## Trocar um modelo 3D por foto

1. Salve a foto em `img/` (900×600; a do vaso é 900×1100).
2. Em `index.html`, na seção `id="pecas"`, mude o `src` e o `alt` da peça e apague `srcset` e `sizes`.
3. Ajuste nome e descrição. O texto em `data-msg` é a mensagem que chega no WhatsApp.

## Mandar uma prévia pronta

`https://nebulix3d.github.io/?nome=Luna&base=azul&letras=brancas` abre o site já imprimindo esse chaveiro. Bases: preta, branca, roxa, azul. Letras: pretas, brancas, roxas, azuis.

## Mudar a impressora do topo

O código fica em `src/`. `slicer.js` calcula a trajetória do bico, `keychain.js` desenha o chaveiro, `printer.js` monta a cena.

```sh
npm install
npm run dev     # servidor local
npm run build   # gera js/, que é o que o site usa; faça commit dele
```

O número do WhatsApp está em `src/site.js` (constante `PHONE`) e nos links de `index.html`.
