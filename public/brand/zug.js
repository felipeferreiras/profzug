/*!
 * PROF. ZUG — identidade visual em código (SVG puro, sem imagens)
 * Uso (browser):  incluir zug.js com uma tag script  ->  window.Zug
 * Uso (Node):     const Zug = require('./zug.js')
 *
 * Tudo retorna STRING SVG (grupos <g>); Zug.render(tipo, opts) devolve o <svg> completo.
 *
 * API
 *   Zug.T / Zug.FONT            tokens de cor e tipografia
 *   Zug.head({expr})            cabeça 3/4            expr: confiante | bemHumorado | pensativo | surpreso
 *   Zug.bust({expr, arms})      busto (pose herói)          | impaciente | entusiasmado | neutro | piscando
 *                               arms: crossed | point | chin | none
 *   Zug.figure({view, expr})    corpo inteiro, view: '3q' | 'back'
 *   Zug.logo({tagline, mono})   logo (340x340)        Zug.knight() emblema (100x120)   Zug.badge() medalhão
 *   Zug.board({fen, highlight, arrows, flip})  tabuleiro 800x800   Zug.piece('N','w')  peça 100x100
 *   Zug.background({plain, lamp})  cenário 1920x1080   Zug.books() Zug.lamp() Zug.glassesProp()
 *   Zug.mount(el, tipo, opts)   (browser) monta e devolve .set(opts) para trocar expressão/pose
 *   override: Zug.head({expr:'confiante', override:{jaw:12, look:[-.5,0]}})  ajusta qualquer parâmetro
 *
 * CLASSES PARA ANIMAR (GSAP / CSS, use transform-box: fill-box)
 *   .zug-head  .zug-jaw (rotate em torno de 310,520)  .zug-lid (translateY = piscar)  .zug-iris
 *   .zug-brow-N/.zug-brow-F  .zug-ear-N/.zug-ear-F  .zug-mane-back  .zug-forelock  .zug-tuft  .zug-glasses
 *   .zug-arm-L  .zug-arm-R  .zug-hand-R  .zug-pin  .zug-tail  .zug-pc[data-sq]  .zug-hl  .zug-arrow
 *   Espelhar (olhar p/ a esquerda): <g transform="scale(-1 1)"> em volta do personagem.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Zug = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ───────────────────────── 1. TOKENS ───────────────────────── */
  const T = {
    // paleta principal (exatamente a da prancha)
    roxo: '#59358B', verde: '#19372F', creme: '#E9DFC8',
    caramelo: '#A96B3C', ouro: '#BD995B', carvao: '#292929',
    // pelagem
    coat: '#BF5F27', coatLit: '#D27A38', coatShade: '#93441A', coatDeep: '#6A2C10',
    rim: '#F0AE55', line: '#34140A', brow: '#1F0D08',
    // crina
    mane: '#5B2A80', maneLit: '#8A45B8', manePink: '#C860B4', maneDark: '#3A1850', maneDeep: '#2A1038',
    // roupa
    vest: '#1A342A', vestLit: '#24483A', vestDark: '#0F211B',
    shirt: '#E9D4B6', shirtLit: '#F5E7CE', shirtShade: '#CBA07E', shirtDeep: '#A57358',
    glove: '#5A2B14', gloveLit: '#7C421F', gloveDark: '#3A190B',
    pants: '#2E2A2E', pantsLit: '#423C42', pantsDark: '#1C191C', shoe: '#2A1710',
    // ouro
    gold: '#E9B866', goldLit: '#FBE3A6', goldMid: '#C9954A', goldDark: '#8F6226',
    logo: '#F0D49C', logoDark: '#C99F5E',
    // olhos / boca
    eye: '#F6E9DC', iris: '#3A1C12', pupil: '#120608', mouth: '#4A1420', tongue: '#D9636B', teeth: '#FBF3E4',
    // cenário
    bg: '#0E261E', bgDeep: '#071A16', bgLit: '#17382D', paper: '#D9C4AA', paperLit: '#E7D7C0',
    wood: '#6B3A1E', woodDark: '#3C1E10', burg: '#5A1E2B', burgDark: '#38101A', lamp: '#FFD98A',
    board: '#2F4A38', boardLit: '#E9DFC8',
  };
  const FONT = {
    display: "'Playfair Display', 'DM Serif Display', Georgia, serif",
    text: "'Montserrat', 'Poppins', 'Segoe UI', Arial, sans-serif",
  };

  /* ───────────────────────── helpers ───────────────────────── */
  let _uid = 0;
  const uid = (p) => `${p}${++_uid}`;
  const r1 = (n) => Math.round(n * 10) / 10;
  const rot = (x, y, cx, cy, deg) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return [r1(cx + (x - cx) * c - (y - cy) * s), r1(cy + (x - cx) * s + (y - cy) * c)];
  };
  const LS = `stroke="${T.line}" stroke-linecap="round" stroke-linejoin="round"`;

  /* ───────────────────────── 2. EXPRESSÕES ─────────────────────────
   * up   = abertura da pálpebra superior (0 = aberto total, 1 = fechado)
   * low  = pálpebra inferior subindo (0..1)
   * tilt = inclinação da linha da pálpebra (graus, + = cai p/ o focinho)
   * look = [x,y] direção do olhar (-1..1)
   * brow = [altura, rotação] por sobrancelha;  jaw = abertura da boca (graus)
   */
  const EXPR = {
    confiante:    { up: .46, low: .0, tilt: 8,  look: [-.1, .0], pupil: 1,   browN: [0, 0],    browF: [0, 0],    jaw: 0,  mouth: 'smirk', ear: 0 },
    bemHumorado:  { closed: 'happy',                              browN: [-22, -12], browF: [-16, -8], jaw: 15, mouth: 'open',  ear: 4 },
    pensativo:    { up: .16, low: .0,  tilt: -4, look: [-.45, -.7], pupil: .95, browN: [-30, -16], browF: [-4, 6],  jaw: 0,  mouth: 'purse', ear: -2 },
    surpreso:     { up: -.12, low: -.1, tilt: 0, look: [.1, 0],   pupil: .62,  browN: [-46, -20], browF: [-36, -10], jaw: 0, mouth: 'o',     ear: 8, spark: true, wide: 1.14 },
    impaciente:   { up: .46, low: .12, tilt: 16, look: [.3, .1],  pupil: .95,  browN: [20, 14],   browF: [14, 10],   jaw: 0,  mouth: 'frown', ear: -10 },
    entusiasmado: { up: -.05, low: .1, tilt: 0,  look: [.15, 0],  pupil: .9,   browN: [-40, -18], browF: [-30, -8], jaw: 19, mouth: 'open',  ear: 10, wide: 1.08 },
    neutro:       { up: .2, low: 0, tilt: 4, look: [.15, 0], pupil: 1, browN: [-8, -6], browF: [-6, -2], jaw: 0, mouth: 'soft', ear: 0 },
    piscando:     { closed: 'blink', browN: [0, 0], browF: [0, 0], jaw: 0, mouth: 'smirk', ear: 0 },
  };

  /* ───────────────────────── 3. CABEÇA ─────────────────────────
   * Espaço local da cabeça: ~ (-330,-200) a (800,1000). Vista 3/4 olhando p/ a direita.
   */
  function eye(o, cx, cy, rx, ry, ang, side) {
    const id = uid('eye');
    const far = side === 'F';
    const w = o.wide || 1;
    rx *= w; ry *= w;
    let s = `<g class="zug-eye zug-eye-${side}" transform="translate(${cx} ${cy}) rotate(${ang})">`;
    if (o.closed) {
      const d = o.closed === 'happy'
        ? `M ${-rx} ${ry * .25} Q 0 ${-ry * 1.05} ${rx} ${ry * .3}`
        : `M ${-rx} ${-ry * .1} Q 0 ${ry * .75} ${rx} ${ry * .1}`;
      s += `<path d="${d}" fill="none" ${LS} stroke-width="${far ? 8 : 11}"/>`;
      if (!far) s += `<path d="M ${-rx} ${o.closed === 'happy' ? ry * .25 : -ry * .1} l -16 -10" fill="none" ${LS} stroke-width="7"/>`;
      return s + '</g>';
    }
    const up = -ry + 2 * ry * Math.max(-.2, o.up);      // y da pálpebra sup.
    const lo = ry - 2 * ry * Math.max(0, o.low);         // y da pálpebra inf.
    const t = Math.tan((o.tilt * Math.PI) / 180) * rx;
    const ir = (far ? .52 : .5) * ry * 1.25 * (o.pupil || 1) / Math.sqrt(w);
    const ix = o.look[0] * (rx - ir) * .6, iy = o.look[1] * (ry - ir * .6) * .6 + (o.up > .3 ? ry * .1 : 0);
    s += `<clipPath id="${id}"><ellipse rx="${rx}" ry="${ry}"/></clipPath>`;
    s += `<ellipse rx="${rx}" ry="${ry}" fill="${T.eye}"/>`;
    s += `<g clip-path="url(#${id})">`;
    s += `<ellipse cx="0" cy="${-ry * .9}" rx="${rx * 1.1}" ry="${ry * .7}" fill="#C9B3B0" opacity=".55"/>`;
    s += `<g class="zug-iris"><circle cx="${r1(ix)}" cy="${r1(iy)}" r="${r1(ir)}" fill="${T.iris}"/>`;
    s += `<circle cx="${r1(ix)}" cy="${r1(iy)}" r="${r1(ir * .68)}" fill="${T.pupil}"/>`;
    s += `<circle cx="${r1(ix - ir * .38)}" cy="${r1(iy - ir * .4)}" r="${r1(ir * .26)}" fill="#fff"/></g>`;
    // pálpebra superior (classe zug-lid: animar translateY para piscar)
    s += `<g class="zug-lid"><path d="M ${-rx - 12} ${-ry - 400} H ${rx + 12} V ${r1(up + t)} L ${-rx - 12} ${r1(up - t)} Z" fill="${T.coat}"/>`;
    if (o.up > .02) s += `<path d="M ${-rx - 12} ${r1(up - t)} L ${rx + 12} ${r1(up + t)}" ${LS} stroke-width="${far ? 9 : 13}"/>`;
    s += `</g>`;
    if (o.low > 0) s += `<path d="M ${-rx - 12} ${ry + 40} H ${rx + 12} V ${r1(lo)} Q 0 ${r1(lo - ry * .35)} ${-rx - 12} ${r1(lo)} Z" fill="${T.coat}"/><path d="M ${-rx} ${r1(lo)} Q 0 ${r1(lo - ry * .35)} ${rx} ${r1(lo)}" fill="none" ${LS} stroke-width="4"/>`;
    s += `</g>`;
    // contornos
    s += `<path d="M ${-rx} 0 A ${rx} ${ry} 0 0 0 ${rx} 0" fill="none" ${LS} stroke-width="${far ? 3 : 3.5}" opacity=".8"/>`;
    if (o.up <= .02) s += `<path d="M ${-rx} 0 A ${rx} ${ry} 0 0 1 ${rx} 0" fill="none" ${LS} stroke-width="${far ? 8 : 11}"/>`;
    if (!far) {                                  // cílio / "delineado"
      const yl = o.up > .02 ? up - t : -ry * .25, xl = o.up > .02 ? -rx * .97 : -rx * .93;
      s += `<path d="M ${r1(xl + 8)} ${r1(yl + 2)} l -26 -13" fill="none" ${LS} stroke-width="8"/>`;
    }
    return s + '</g>';
  }

  function brow(side, dy, dr) {
    if (side === 'N') {
      return `<g class="zug-brow zug-brow-N" transform="translate(0 ${dy}) rotate(${dr} 400 190)">
        <path d="M 238 204 C 278 152 344 116 402 136 C 446 152 476 196 492 236 L 480 268 C 452 228 420 196 384 184 C 338 170 288 180 238 204 Z" fill="${T.brow}"/></g>`;
    }
    return `<g class="zug-brow zug-brow-F" transform="translate(0 ${dy}) rotate(${dr} 560 270)">
      <path d="M 536 246 C 572 246 612 262 644 292 L 632 322 C 602 302 570 290 538 292 Z" fill="${T.brow}"/></g>`;
  }

  // linha da boca (lábio superior), do canto até a frente
  const LIP = 'C 378 560 424 644 504 690 C 556 716 622 722 676 700';

  function head(opts) {
    opts = opts || {};
    const o = Object.assign({}, EXPR[opts.expr] || EXPR.confiante, opts.override || {});
    const glasses = opts.glasses !== false;
    const J = [310, 520];                           // articulação da mandíbula
    const id = uid('h');
    let s = `<g class="zug-head" id="${opts.id || 'zug-head'}">`;

    /* crina de trás */
    if (opts.maneBack !== false) s += maneBack();

    /* mecha + orelha de trás */
    s += tuft();
    s += `<g class="zug-ear zug-ear-F" transform="rotate(${o.ear * .6} 610 100)">
      <path d="M 548 110 C 572 30 608 -50 652 -98 C 676 -40 680 40 660 124 Z" fill="${T.coat}" ${LS} stroke-width="4"/>
      <path d="M 572 100 C 590 36 614 -24 644 -66 C 648 -10 640 50 622 108 Z" fill="${T.coatDeep}"/>
      <path d="M 652 -98 C 676 -40 680 40 660 124" fill="none" stroke="${T.rim}" stroke-width="5" stroke-linecap="round" opacity=".7"/></g>`;

    /* pescoço */
    s += `<g class="zug-neck">
      <path d="M 150 170 C 84 300 22 480 2 640 C -12 760 -16 900 -8 1010 L 548 1010 C 524 900 452 800 400 716 C 368 664 340 620 318 574 Z" fill="#AE5422" ${LS} stroke-width="4"/>
      <clipPath id="${id}n"><path d="M 150 170 C 84 300 22 480 2 640 C -12 760 -16 900 -8 1010 L 548 1010 C 524 900 452 800 400 716 C 368 664 340 620 318 574 Z"/></clipPath>
      <g clip-path="url(#${id}n)">
        <path d="M 100 380 C 140 520 210 600 330 600 C 400 720 470 830 560 1010 L 250 1010 C 200 860 150 700 150 560 C 140 500 110 440 100 380 Z" fill="${T.coatShade}"/>
        <path d="M 170 560 C 230 620 300 640 350 640 C 380 700 400 740 430 790 C 340 760 240 690 170 560 Z" fill="${T.coatDeep}" opacity=".85"/>
        <path d="M 60 400 C 24 520 8 660 4 820" fill="none" stroke="${T.rim}" stroke-width="12" stroke-linecap="round" opacity=".8"/>
      </g></g>`;

    /* mandíbula (gira em J) + interior da boca */
    const open = o.jaw > 1;
    const jawD = `M 300 470 L 355 490 ${LIP} C 684 724 672 752 640 768 C 596 788 540 782 500 758 C 430 716 350 640 300 575 Z`;
    const R = (x, y) => rot(x, y, J[0], J[1], o.jaw).join(' ');
    const IN = `M 355 490 ${LIP} L ${R(676, 700)} C ${R(622, 722)} ${R(556, 716)} ${R(504, 690)} C ${R(424, 644)} ${R(378, 560)} ${R(355, 490)} Z`;
    if (open) {
      s += `<clipPath id="${id}i"><path d="${IN}"/></clipPath>
        <g class="zug-mouth-in"><path d="${IN}" fill="${T.mouth}" ${LS} stroke-width="4"/>
        <g clip-path="url(#${id}i)">
          <g transform="rotate(${o.jaw} ${J[0]} ${J[1]})"><path d="M 400 560 C 440 600 520 640 660 668 L 690 720 L 480 720 Z" fill="${T.tongue}"/>
          <path d="M 450 618 C 510 650 580 668 640 676" fill="none" stroke="#B94A55" stroke-width="4" stroke-linecap="round"/></g>
          <path d="M 440 640 C 470 672 490 684 504 692 C 556 718 622 724 680 702 L 676 740 C 622 760 548 754 496 728 C 470 714 446 690 428 652 Z" fill="${T.teeth}"/>
        </g></g>`;
    }
    s += `<g class="zug-jaw" transform="rotate(${o.jaw} ${J[0]} ${J[1]})">
      <path d="${jawD}" fill="${T.coat}" ${LS} stroke-width="4"/>
      <path d="M 500 758 C 540 782 596 788 640 768 C 610 770 560 764 520 742 C 470 716 400 660 340 590 C 380 660 440 720 500 758 Z" fill="${T.coatShade}"/>
      </g>`;

    /* crânio + focinho */
    const SK = `M 150 172 C 118 250 104 330 120 410 C 132 482 172 544 232 576 C 272 592 322 572 346 530 L 355 490 ${LIP}
      C 706 684 730 640 728 580 C 726 540 712 512 688 494 C 662 476 640 452 632 414 C 626 372 638 330 642 296
      C 636 240 620 190 602 150 C 590 110 574 80 556 56 L 300 86 C 240 98 180 128 150 172 Z`;
    s += `<g class="zug-skull"><path d="${SK}" fill="${T.coat}" ${LS} stroke-width="4"/>
      <clipPath id="${id}s"><path d="${SK}"/></clipPath><g clip-path="url(#${id}s)">
        <path d="M 236 214 C 300 150 420 130 500 250 C 520 290 480 300 440 290 C 380 240 300 230 250 262 Z" fill="${T.coatLit}" opacity=".8"/>
        <path d="M 640 440 C 660 474 700 486 726 520 C 690 506 650 500 620 470 Z" fill="${T.coatLit}"/>
        <path d="M 120 380 C 150 470 200 540 262 566 C 300 572 330 552 346 520 L 356 492 C 330 500 300 500 270 480 C 210 440 170 380 150 300 Z" fill="${T.coatShade}"/>
        <path d="M 440 650 C 500 700 600 716 690 690 L 720 650 C 650 690 540 690 470 640 Z" fill="${T.coatShade}" opacity=".7"/>
        <path d="M 118 240 C 106 330 124 440 196 520" fill="none" stroke="${T.rim}" stroke-width="10" stroke-linecap="round"/>
        <path d="M 714 524 C 728 548 732 584 726 612" fill="none" stroke="${T.rim}" stroke-width="5" stroke-linecap="round" opacity=".6"/>
      </g>
      <!-- narina -->
      <path d="M 524 530 C 536 506 566 498 588 510 C 600 518 606 532 604 546" fill="none" ${LS} stroke-width="3.5"/>
      <path d="M 552 528 C 566 518 582 530 580 554 C 578 582 564 606 550 606 C 538 596 536 550 552 528 Z" fill="${T.coatDeep}"/>
      <path d="M 552 528 C 540 548 540 590 550 606" fill="none" stroke="#2A0E06" stroke-width="5" stroke-linecap="round"/>
      <path d="M 698 566 C 708 576 712 594 706 608" fill="none" ${LS} stroke-width="4"/>
      </g>`;

    /* boca */
    s += `<g class="zug-mouth">`;
    if (!open) {
      const m = {
        smirk: `M 334 474 C 340 486 348 490 356 492 ${LIP.replace('C 556 716 622 722 676 700', 'C 548 712 600 720 640 714')}`,
        soft:  `M 344 486 C 350 490 352 490 356 492 ${LIP.replace('C 556 716 622 722 676 700', 'C 548 712 600 720 640 714')}`,
        frown: `M 336 520 C 340 504 348 494 356 492 ${LIP.replace('C 556 716 622 722 676 700', 'C 548 712 600 720 640 714')}`,
        purse: `M 350 500 C 352 494 354 492 356 492 ${LIP.replace('C 556 716 622 722 676 700', 'C 548 712 590 718 620 716')}`,
        o:     `M 350 496 C 352 494 354 492 356 492 ${LIP.replace('C 556 716 622 722 676 700', 'C 548 712 590 718 620 716')}`,
      }[o.mouth] || '';
      s += `<path d="${m}" fill="none" ${LS} stroke-width="5"/>`;
      if (o.mouth === 'o') s += `<ellipse cx="640" cy="716" rx="20" ry="11" transform="rotate(-8 640 716)" fill="${T.mouth}" ${LS} stroke-width="4"/>`;
      if (o.mouth === 'smirk') s += `<path d="M 318 462 C 322 480 332 492 344 498" fill="none" ${LS} stroke-width="4" opacity=".8"/>`;
    } else {
      s += `<path d="M 334 474 C 340 486 348 490 356 492 ${LIP}" fill="none" ${LS} stroke-width="5"/>`;
    }
    s += `</g>`;

    /* orelha da frente */
    s += `<g class="zug-ear zug-ear-N" transform="rotate(${-o.ear} 220 160)">
      <path d="M 146 190 C 124 80 160 -70 256 -168 C 304 -80 326 30 304 124 C 260 130 190 150 146 190 Z" fill="${T.coat}" ${LS} stroke-width="4"/>
      <path d="M 196 150 C 180 60 204 -50 252 -120 C 282 -50 296 30 284 112 C 262 80 244 60 236 20 C 228 70 216 120 196 150 Z" fill="${T.coatDeep}"/>
      <path d="M 236 20 C 238 60 250 96 268 122" fill="none" stroke="${T.coatShade}" stroke-width="6" stroke-linecap="round"/>
      <path d="M 150 170 C 132 70 166 -60 250 -152" fill="none" stroke="${T.rim}" stroke-width="8" stroke-linecap="round"/></g>`;

    /* olhos */
    s += `<g class="zug-eyes">` + eye(o, 580, 372, 50, 38, 22, 'F') + eye(o, 346, 326, 106, 70, 15, 'N');
    if (!o.closed) s += `<path d="M 250 262 C 300 222 380 226 446 296" fill="none" ${LS} stroke-width="3.5" opacity=".75" class="zug-crease"/>`;
    s += `</g>`;

    /* sobrancelhas */
    s += brow('N', o.browN[0], o.browN[1]) + brow('F', o.browF[0], o.browF[1]);

    /* óculos */
    if (glasses) s += glassesOnFace();

    /* topete */
    s += forelock();

    if (o.spark) s += `<g class="zug-spark" fill="${T.gold}"><path d="M 700 -40 l 60 -34 l -22 46 z"/><path d="M 730 40 l 70 6 l -52 30 z"/><path d="M 660 -110 l 28 -62 l 10 56 z"/></g>`;
    return s + '</g>';
  }

  function glassesOnFace() {
    const id = uid('g');
    return `<g class="zug-glasses" fill="none" stroke-linecap="round">
      <clipPath id="${id}a"><ellipse cx="456" cy="448" rx="68" ry="46" transform="rotate(6 456 448)"/></clipPath>
      <clipPath id="${id}b"><ellipse cx="680" cy="458" rx="48" ry="40" transform="rotate(8 680 458)"/></clipPath>
      <ellipse cx="456" cy="448" rx="68" ry="46" transform="rotate(6 456 448)" fill="#fff" fill-opacity=".16"/>
      <ellipse cx="680" cy="458" rx="48" ry="40" transform="rotate(8 680 458)" fill="#CFE6E0" fill-opacity=".22"/>
      <g clip-path="url(#${id}a)" stroke="#fff" opacity=".55"><path d="M 420 500 L 500 396" stroke-width="16"/><path d="M 452 506 L 524 414" stroke-width="6"/></g>
      <g clip-path="url(#${id}b)" stroke="#fff" opacity=".55"><path d="M 654 506 L 716 410" stroke-width="12"/></g>
      <path d="M 392 436 C 360 410 330 392 300 378" stroke="${T.goldDark}" stroke-width="8"/>
      <path d="M 392 436 C 360 410 330 392 300 378" stroke="${T.gold}" stroke-width="5"/>
      <g stroke="${T.goldDark}" stroke-width="9"><ellipse cx="456" cy="448" rx="68" ry="46" transform="rotate(6 456 448)"/><ellipse cx="680" cy="458" rx="48" ry="40" transform="rotate(8 680 458)"/><path d="M 522 440 C 550 414 606 416 634 446"/></g>
      <g stroke="${T.gold}" stroke-width="5.5"><ellipse cx="456" cy="448" rx="68" ry="46" transform="rotate(6 456 448)"/><ellipse cx="680" cy="458" rx="48" ry="40" transform="rotate(8 680 458)"/><path d="M 522 440 C 550 414 606 416 634 446"/></g>
      <path d="M 404 420 C 430 402 470 398 500 410" stroke="${T.goldLit}" stroke-width="2.5"/>
      <circle cx="728" cy="452" r="5" fill="${T.gold}" stroke="${T.goldDark}" stroke-width="2"/>
    </g>`;
  }

  function maneBack() {
    const id = uid('mb');
    const D = `M 300 -70 C 180 -130 20 -110 -90 -10 C -190 80 -236 200 -222 318 C -262 380 -300 470 -282 560
      C -330 620 -352 720 -322 810 C -350 850 -352 920 -310 968 C -286 996 -240 1006 -206 992 C -236 960 -238 910 -204 866
      C -180 930 -124 984 -50 990 C -90 930 -90 850 -40 790 C 10 720 60 600 80 480 C 110 360 150 260 200 180 Z`;
    return `<g class="zug-mane zug-mane-back"><path d="${D}" fill="${T.mane}" ${LS} stroke-width="4"/>
      <clipPath id="${id}"><path d="${D}"/></clipPath><g clip-path="url(#${id})">
        <path d="M 80 480 C 60 600 10 720 -40 790 C -90 850 -90 930 -50 990 L -130 980 C -170 900 -150 800 -90 720 C -30 640 20 520 30 380 C 60 280 110 200 200 140 L 200 180 C 150 260 110 360 80 480 Z" fill="${T.maneDeep}"/>
        <path d="M -90 -10 C -190 80 -230 220 -215 340 C -250 420 -290 520 -270 640 C -240 540 -190 470 -150 400 C -160 270 -110 130 0 40 C 90 -30 200 -50 300 -40 L 300 -70 C 180 -130 20 -110 -90 -10 Z" fill="${T.maneLit}"/>
        <path d="M -282 560 C -330 620 -352 720 -322 810 C -350 850 -352 920 -310 968 C -286 996 -240 1006 -206 992 C -236 960 -238 910 -204 866 C -250 800 -262 700 -230 600 Z" fill="${T.manePink}"/>
        <g fill="none" stroke="${T.maneDark}" stroke-width="6" stroke-linecap="round">
          <path d="M 240 -20 C 100 -30 -40 60 -90 220 C -120 320 -110 420 -150 520"/>
          <path d="M 220 60 C 100 90 20 200 -10 340 C -30 460 -80 560 -130 660"/>
          <path d="M -150 520 C -200 620 -230 720 -196 852"/>
          <path d="M 60 420 C 30 560 -30 680 -90 760"/>
        </g>
        <g fill="none" stroke="${T.manePink}" stroke-width="7" stroke-linecap="round" opacity=".9">
          <path d="M 160 -84 C 40 -90 -80 -30 -150 80"/>
          <path d="M -30 250 C -60 360 -70 440 -110 520"/>
        </g>
      </g></g>`;
  }

  function forelock() {
    const id = uid('fl');
    const D = `M 284 108 C 284 20 330 -84 430 -128 C 510 -156 600 -130 650 -70 C 640 -20 610 40 566 104
      C 544 124 516 150 492 182 C 470 124 440 84 400 66 C 360 62 318 80 284 108 Z`;
    return `<g class="zug-mane zug-forelock"><path d="${D}" fill="${T.mane}" ${LS} stroke-width="4"/>
      <clipPath id="${id}"><path d="${D}"/></clipPath><g clip-path="url(#${id})">
        <path d="M 292 96 C 290 20 330 -84 430 -128 C 380 -70 350 0 350 72 Z" fill="${T.maneDeep}"/>
        <path d="M 520 -146 C 580 -140 630 -110 650 -70 C 640 -30 620 20 590 70 C 600 0 580 -80 520 -146 Z" fill="${T.maneLit}"/>
        <g fill="none" stroke="${T.maneDark}" stroke-width="6" stroke-linecap="round">
          <path d="M 440 -110 C 400 -50 400 10 420 66"/><path d="M 520 -130 C 470 -70 470 60 492 166"/>
          <path d="M 600 -100 C 560 -40 540 40 548 104"/>
        </g>
      </g></g>`;
  }

  function tuft() {   // mecha que cai à direita, por trás da orelha de trás
    const id = uid('tf');
    const D = `M 540 -40 C 620 -70 720 -30 768 60 C 800 130 800 250 720 340 C 742 270 730 204 690 168 C 650 140 600 140 550 160 Z`;
    return `<g class="zug-mane zug-tuft"><path d="${D}" fill="${T.mane}" ${LS} stroke-width="4"/>
      <clipPath id="${id}"><path d="${D}"/></clipPath><g clip-path="url(#${id})">
        <path d="M 600 -50 C 690 -40 760 20 780 110 C 794 190 780 270 720 340 C 760 250 750 150 700 90 C 670 50 630 30 580 30 Z" fill="${T.maneLit}"/>
        <path d="M 780 110 C 794 190 780 270 720 340 C 764 262 770 180 758 110 Z" fill="${T.manePink}"/>
        <path d="M 600 60 C 660 80 706 130 718 220" fill="none" stroke="${T.maneDark}" stroke-width="6" stroke-linecap="round"/>
      </g></g>`;
  }

  /* ───────────────────────── 4. EMBLEMA (cavalo de xadrez) ─────────────────────────
   * caixa 100 x 120, olhando p/ a direita. flip:true espelha.
   */
  function knight(opts) {
    opts = opts || {};
    const c = opts.color || T.gold, d = opts.dark || T.goldDark, l = opts.lit || T.goldLit;
    const flat = opts.flat;
    const id = uid('k');
    const BODY = `M 22 98 C 8 70 10 38 34 16 L 40 2 L 50 12 L 58 0 L 64 14 C 82 24 94 42 98 60 C 100 68 94 74 86 72 C 80 70 78 66 74 66 C 66 68 58 64 54 58 C 52 70 64 84 78 98 Z`;
    let s = `<g class="zug-knight" ${opts.flip ? 'transform="translate(100 0) scale(-1 1)"' : ''}>`;
    s += `<path d="${BODY}" fill="${c}"/><path d="M 12 112 L 16 100 H 84 L 88 112 Z" fill="${c}"/>`;
    if (!flat) {
      s += `<clipPath id="${id}"><path d="${BODY}"/></clipPath><g clip-path="url(#${id})">
        <path d="M 54 58 C 52 70 64 84 78 98 L 60 98 C 44 84 40 66 46 50 Z" fill="${d}" opacity=".55"/>
        <path d="M 64 14 C 82 24 94 42 98 60 C 90 46 78 34 62 30 Z" fill="${l}" opacity=".7"/>
        <g fill="none" stroke="${opts.bg || T.bg}" stroke-width="2.6" stroke-linecap="round">
          <path d="M 30 18 L 40 26"/><path d="M 20 30 L 34 36"/><path d="M 13 44 L 30 47"/><path d="M 10 58 L 28 59"/><path d="M 11 72 L 29 70"/><path d="M 15 86 L 32 82"/>
          <path d="M 34 16 C 28 40 28 70 40 98" stroke-width="2"/>
        </g></g>
        <path d="M 12 112 L 13.500 107.500 H 86.500 L 88 112 Z" fill="${d}" opacity=".6"/>`;
    }
    s += `<path d="M 66 32 C 71 30 76 32 78 36 C 73 37 69 36 66 32 Z" fill="${opts.bg || T.bg}"/>
      <path d="M 92 62 l 3 3" stroke="${opts.bg || T.bg}" stroke-width="2" stroke-linecap="round"/>`;
    return s + '</g>';
  }

  /* ───────────────────────── 5. CORPO — BUSTO (pose herói, braços cruzados) ─────────────────────────
   * Desenhado em "px da prancha" (540x700) e levado ao espaço da cabeça por BT.
   */
  const BT = 'translate(-360 -180) scale(3)';
  const S = (w) => `stroke="${T.line}" stroke-width="${w || 1.4}" stroke-linecap="round" stroke-linejoin="round"`;

  function torso(id) {
    const V = `M 112 366 C 84 380 52 404 38 446 C 20 520 14 640 22 780 L 486 780 C 462 668 414 566 400 504 C 404 462 398 428 384 406 C 364 390 344 380 322 372 L 280 384 L 200 372 Z`;
    return `<g class="zug-torso">
      <path d="${V}" fill="${T.vest}" ${S()}/>
      <clipPath id="${id}v"><path d="${V}"/></clipPath><g clip-path="url(#${id}v)">
        <path d="M 338 496 C 350 560 366 660 380 780 L 486 780 C 462 668 414 566 400 504 C 404 462 398 428 384 406 C 364 390 344 380 322 372 Z" fill="${T.vestDark}"/>
        <path d="M 112 366 C 150 372 200 380 240 392 C 200 400 160 420 130 450 C 120 420 114 392 112 366 Z" fill="${T.vestLit}" opacity=".8"/>
        <path d="M 30 560 C 90 640 170 690 260 706 L 260 780 L 10 780 Z" fill="${T.vestDark}"/>
      </g>
      <!-- camisa no decote -->
      <path d="M 232 388 L 338 498 L 328 382 L 290 370 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 270 396 L 338 498 L 332 420 Z" fill="${T.shirtShade}"/>
      <path d="M 304 398 L 334 484" fill="none" ${S(1.1)}/>
      <path d="M 338 498 C 350 560 364 650 378 780" fill="none" stroke="${T.vestDark}" stroke-width="2.200" stroke-linecap="round"/>
      <!-- botões -->
      <g class="zug-buttons">${[[340, 508], [348, 552], [357, 596]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6.500" fill="${T.gold}" ${S(1.2)}/><circle cx="${x - 1.8}" cy="${y - 1.8}" r="2.200" fill="${T.goldLit}"/>`).join('')}</g>
      <!-- broche -->
      <g class="zug-pin" transform="translate(218 428) scale(.42)">${knight({ bg: T.vest })}</g>
    </g>`;
  }

  function collar() {
    return `<g class="zug-collar">
      <path d="M 84 348 C 128 328 190 320 234 328 L 242 352 C 234 372 224 388 214 400 C 180 384 138 380 98 392 C 88 380 84 364 84 348 Z" fill="${T.shirtLit}" ${S()}/>
      <path d="M 98 392 C 138 380 180 384 214 400 L 220 390 C 184 372 140 368 94 380 Z" fill="${T.shirtShade}"/>
      <path d="M 234 328 L 242 352 C 234 372 224 388 214 400" fill="none" ${S()}/>
      <path d="M 262 350 C 284 352 306 358 322 368 L 330 408 C 314 396 298 390 282 388 C 272 378 264 364 262 350 Z" fill="${T.shirtLit}" ${S()}/>
      <path d="M 282 388 C 298 390 314 396 330 408 L 328 396 C 314 386 298 380 280 378 Z" fill="${T.shirtShade}"/>
    </g>`;
  }

  function armLCross() {
    return `<g class="zug-arm-L">
      <path d="M 60 398 C 28 420 12 480 14 530 C 16 560 28 576 46 590 L 236 704 L 300 600 C 276 580 250 568 232 566 C 216 532 198 498 176 468 C 160 440 140 410 110 388 C 92 384 74 388 60 398 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 14 530 C 16 560 28 576 46 590 L 236 704 L 250 680 C 180 650 110 610 60 560 C 40 540 34 500 40 450 C 24 476 14 504 14 530 Z" fill="${T.shirtShade}"/>
      <path d="M 150 450 C 140 490 150 530 176 560 M 70 440 C 70 490 90 530 130 560 M 200 520 C 190 560 196 600 214 630" fill="none" stroke="${T.shirtDeep}" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M 60 398 C 40 414 24 450 18 500" fill="none" stroke="${T.shirtLit}" stroke-width="5" stroke-linecap="round"/>
      <path d="M 228 566 C 262 554 304 566 326 592 L 322 706 C 292 720 258 718 236 704 C 226 660 222 610 228 566 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 228 566 C 262 554 304 566 326 592 L 325 612 C 300 590 262 580 227 590 Z" fill="${T.shirtLit}"/>
      <path d="M 250 580 C 244 620 248 664 258 710 M 296 588 C 292 630 294 674 300 714" fill="none" stroke="${T.shirtShade}" stroke-width="1.6" stroke-linecap="round"/>
      </g>`;
  }
  function armRCross() {
    return `<g class="zug-arm-R">
      <path d="M 290 530 C 350 522 410 540 450 562 L 452 660 C 400 664 340 640 290 598 Z" fill="${T.coat}" ${S()}/>
      <path d="M 290 598 C 340 640 400 664 452 660 L 452 628 C 400 630 340 608 296 570 Z" fill="${T.coatShade}"/>
      <path d="M 310 536 C 350 532 400 544 440 562" fill="none" stroke="${T.coatLit}" stroke-width="4" stroke-linecap="round"/>
      <path d="M 384 406 C 440 416 492 478 514 558 C 524 600 514 644 484 662 C 462 646 442 606 434 562 C 412 540 400 504 400 462 C 400 440 394 420 384 406 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 400 462 C 400 504 412 540 434 562 C 442 606 462 646 484 662 C 470 620 462 580 462 540 C 440 520 420 490 410 450 Z" fill="${T.shirtShade}"/>
      <path d="M 440 470 C 450 510 466 540 490 556" fill="none" stroke="${T.shirtDeep}" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M 430 556 C 462 538 502 548 520 580 L 512 664 C 484 680 452 676 436 656 C 428 624 426 588 430 556 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 430 556 C 462 538 502 548 520 580 L 518 600 C 500 572 462 562 429 578 Z" fill="${T.shirtLit}"/>
      <path d="M 456 566 C 450 600 452 634 462 670 M 492 572 C 488 600 490 634 496 668" fill="none" stroke="${T.shirtShade}" stroke-width="1.6" stroke-linecap="round"/>
      <!-- luva -->
      <path d="M 206 530 C 214 512 240 504 262 508 C 284 502 308 512 318 530 C 328 548 320 568 300 576 C 268 584 232 578 212 562 C 200 552 200 540 206 530 Z" fill="${T.glove}" ${S()}/>
      <path d="M 214 524 C 230 510 250 508 262 512 C 284 506 304 514 314 528 C 290 520 250 520 222 534 Z" fill="${T.gloveLit}"/>
      <path d="M 262 510 C 256 520 256 530 262 538 M 214 546 C 240 536 270 538 296 548 M 226 564 C 248 556 272 556 292 564" fill="none" stroke="${T.gloveDark}" stroke-width="1.6" stroke-linecap="round"/>
      </g>`;
  }
  function armLDown() {
    return `<g class="zug-arm-L"><path d="M 60 398 C 28 420 10 500 14 600 C 16 680 20 740 24 790 L 156 790 C 152 700 160 600 176 468 C 160 440 140 410 110 388 C 92 384 74 388 60 398 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 14 600 C 16 680 20 740 24 790 L 70 790 C 56 700 44 600 40 450 C 22 500 12 550 14 600 Z" fill="${T.shirtShade}"/>
      <path d="M 150 460 C 136 520 134 580 140 640 M 80 470 C 76 540 84 600 100 660" fill="none" stroke="${T.shirtDeep}" stroke-width="1.5" stroke-linecap="round"/></g>`;
  }
  function armRPoint() {   // indicador para cima ("anote aí!")
    return `<g class="zug-arm-R zug-arm-point">
      <path d="M 384 406 C 440 404 500 440 532 500 C 548 536 544 566 520 580 C 484 590 446 572 424 540 C 404 500 398 450 384 406 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 400 462 C 404 500 412 524 424 540 C 446 572 484 590 520 580 C 486 570 456 540 440 500 Z" fill="${T.shirtShade}"/>
      <path d="M 470 548 C 462 480 458 420 462 372 L 512 366 C 518 420 528 480 540 536 Z" fill="${T.coat}" ${S()}/>
      <path d="M 498 368 L 512 366 C 518 420 528 480 540 536 L 520 540 C 510 480 502 420 498 368 Z" fill="${T.coatShade}"/>
      <path d="M 462 520 C 488 504 526 506 546 524 L 552 572 C 524 588 490 586 468 568 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 490 512 C 488 540 490 560 496 582 M 520 512 C 520 540 524 560 530 580" fill="none" stroke="${T.shirtShade}" stroke-width="1.6" stroke-linecap="round"/>
      <g class="zug-hand-R"><path d="M 468 312 V 250 C 468 234 492 234 492 250 V 312 Z" fill="${T.glove}" ${S()}/>
      <path d="M 452 334 C 450 308 470 296 494 298 C 518 300 530 318 526 344 C 522 366 506 380 486 380 C 466 380 454 360 452 334 Z" fill="${T.glove}" ${S()}/>
      <path d="M 494 300 C 510 304 520 316 520 332 M 496 326 C 508 328 516 334 520 344 M 470 250 C 474 244 484 244 488 250" fill="none" stroke="${T.gloveLit}" stroke-width="2.400" stroke-linecap="round"/>
      <path d="M 492 318 C 480 320 472 330 474 344 M 492 340 C 484 342 478 350 480 360" fill="none" stroke="${T.gloveDark}" stroke-width="1.6" stroke-linecap="round"/></g>
    </g>`;
  }
  function armRChin() {    // mão no queixo (pensativo)
    return `<g class="zug-arm-R zug-arm-chin">
      <path d="M 384 406 C 430 412 468 460 484 530 C 492 580 480 624 452 640 C 430 630 414 596 408 556 C 398 520 398 460 384 406 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 400 462 C 400 510 404 540 408 556 C 414 596 430 630 452 640 C 440 600 436 560 436 520 Z" fill="${T.shirtShade}"/>
      <path d="M 420 590 C 380 520 344 440 318 372 L 360 350 C 392 420 432 490 470 556 Z" fill="${T.coat}" ${S()}/>
      <path d="M 420 590 C 380 520 344 440 318 372 L 334 364 C 362 436 398 510 440 578 Z" fill="${T.coatShade}"/>
      <path d="M 402 568 C 420 540 456 530 482 546 L 492 610 C 470 636 436 640 412 622 Z" fill="${T.shirt}" ${S()}/>
      <g class="zug-hand-R"><path d="M 286 340 C 290 316 316 306 340 314 C 362 322 372 344 362 366 C 352 386 326 392 304 382 C 290 374 284 358 286 340 Z" fill="${T.glove}" ${S()}/>
      <path d="M 296 322 C 286 300 286 280 296 270 C 306 264 316 270 316 284 C 316 296 318 308 324 316 Z" fill="${T.glove}" ${S()}/>
      <path d="M 300 330 C 316 318 340 320 354 336 M 300 350 C 318 344 338 346 352 356" fill="none" stroke="${T.gloveDark}" stroke-width="1.6" stroke-linecap="round"/></g>
    </g>`;
  }
  const ARMS = {
    crossed: () => `<g class="zug-arms">${armLCross()}${armRCross()}</g>`,
    point:   () => `<g class="zug-arms">${armLDown()}${armRPoint()}</g>`,
    chin:    () => `<g class="zug-arms">${armLCross()}${armRChin()}</g>`,
    none:    () => '',
  };

  /** Busto completo. opts: expr, glasses, arms ('crossed' | 'none') */
  function bust(opts) {
    opts = opts || {};
    const id = uid('b');
    let s = `<g class="zug-bust" id="${opts.id || 'zug'}">`;
    s += maneBack();
    s += `<g transform="${BT}">` + torso(id) + `</g>`;
    s += head(Object.assign({}, opts, { maneBack: false, id: (opts.id || 'zug') + '-head' }));
    s += `<g transform="${BT}"><path d="M 92 384 L 240 392 L 244 412 L 92 412 Z" fill="${T.vest}"/>` + collar() + (ARMS[opts.arms] || ARMS.crossed)() + `</g>`;
    return s + '</g>';
  }
  bust.viewBox = '-420 -230 1700 2230';

  const GLYPH = {"prof": {"g": {"P": "M3.1-68.8L3.1-70.8Q5.8-70.7 10.3-70.6Q14.8-70.5 19.3-70.5Q24.2-70.5 28.8-70.6Q33.3-70.7 35.2-70.7Q49.8-70.7 57-65.2Q64.1-59.7 64.1-51Q64.1-47.4 62.7-43.5Q61.2-39.5 57.8-36.1Q54.3-32.8 48.3-30.7Q42.2-28.6 33-28.6L28.5-28.6L28.5-11.4Q28.5-7.4 29.3-5.5Q30.1-3.5 32.5-2.9Q34.9-2.3 39.4-2.2L39.4 0Q36.1-0.1 30.9-0.2Q25.7-0.3 20-0.3Q15.5-0.3 11.2-0.2Q6.8-0.1 3.1 0L3.1-2Q6.2-2.2 7.8-2.8Q9.3-3.4 9.9-5.2Q10.4-7 10.4-10.6L10.4-60.2Q10.4-63.9 9.9-65.7Q9.3-67.4 7.8-68Q6.2-68.7 3.1-68.8M28.5-60.2L28.5-30.6L32-30.6Q37.5-30.6 40.4-33.3Q43.2-36 44.3-40.4Q45.3-44.8 45.3-49.9Q45.3-59.4 42.8-64.1Q40.3-68.8 34.3-68.8Q30.6-68.8 29.6-67.1Q28.5-65.4 28.5-60.2", "r": "M37.7-53.2Q41.1-53.2 43.1-51.7Q45.1-50.3 46-48.1Q46.9-45.8 46.9-43.6Q46.9-39.5 44.6-37Q42.2-34.5 38.4-34.5Q34.4-34.5 32.3-36.4Q30.2-38.2 30.2-41.3Q30.2-44.4 31.6-46.4Q32.9-48.4 34.9-49.8Q33.4-50 32-49.4Q30.4-49 29-47.9Q27.6-46.8 26.6-45.3Q25.6-43.8 25.1-42.1Q24.5-40.3 24.5-38.5L24.5-10.3Q24.5-5.5 26.7-3.8Q28.8-2.1 33.5-2.1L33.5 0Q31.2-0.1 26.7-0.2Q22.2-0.4 17.4-0.4Q13.1-0.4 8.8-0.2Q4.4-0.1 2.3 0L2.3-2.1Q5.6-2.1 7-3.6Q8.3-5.1 8.3-9.3L8.3-40.9Q8.3-45.4 7-47.6Q5.7-49.7 2.3-49.7L2.3-51.8Q5.5-51.5 8.5-51.5Q13-51.5 17.1-51.9Q21.1-52.2 24.5-52.9L24.5-44.7Q25.7-47.3 27.7-49.2Q29.6-51.1 32.1-52.2Q34.7-53.2 37.7-53.2", "o": "M28.5-53.2Q36-53.2 41.7-50.6Q47.3-47.9 50.5-41.9Q53.6-35.9 53.6-25.9Q53.6-15.9 50.5-9.9Q47.3-3.9 41.7-1.2Q36 1.4 28.5 1.4Q21.1 1.4 15.5-1.2Q9.8-3.9 6.6-9.9Q3.4-15.9 3.4-25.9Q3.4-35.9 6.6-41.9Q9.8-47.9 15.5-50.6Q21.1-53.2 28.5-53.2M28.5-51.2Q25-51.2 22.7-45.2Q20.3-39.3 20.3-25.9Q20.3-12.5 22.7-6.6Q25-0.6 28.5-0.6Q32.1-0.6 34.4-6.6Q36.7-12.5 36.7-25.9Q36.7-39.3 34.4-45.2Q32.1-51.2 28.5-51.2", "f": "M29.2-78.2Q33-78.2 35.8-77.2Q38.5-76.3 40.5-74.7Q42-73.6 43.1-71.5Q44.1-69.5 44.1-66.8Q44.1-63.9 42-61.6Q39.8-59.3 36.4-59.3Q32.7-59.3 30.4-61.4Q28.1-63.4 28.1-67Q28.1-69.7 29.7-72Q31.3-74.2 34.5-75.1Q34.2-75.6 33.4-76Q32.6-76.3 31.3-76.3Q29.5-76.3 28.3-75.7Q27.1-75.1 26.3-74Q25.3-72.7 24.9-70.3Q24.4-67.9 24.4-63L24.4-51.7L35.1-51.7L35.1-49.7L24.4-49.7L24.4-10.3Q24.4-5.4 26.8-3.7Q29.2-2.1 33.4-2.1L33.4 0Q30.7-0.1 25.9-0.2Q21-0.4 15.6-0.4Q11.7-0.4 7.9-0.2Q4.1-0.1 2.2 0L2.2-2.1Q5.5-2.1 6.9-3.6Q8.2-5.1 8.2-9.3L8.2-49.7L1.8-49.7L1.8-51.7L8.2-51.7Q8.2-57.6 8.8-61.6Q9.5-65.5 11-68.2Q12.4-71 14.9-73.2Q17.1-75.3 21-76.7Q24.8-78.2 29.2-78.2", ".": "M13.8-14.9Q18.1-14.9 20.6-12.8Q23-10.7 23-6.8Q23-2.8 20.6-0.7Q18.1 1.4 13.8 1.4Q9.4 1.4 7-0.7Q4.6-2.8 4.6-6.8Q4.6-10.7 7-12.8Q9.4-14.9 13.8-14.9"}, "seq": [["P", 0], ["r", 65.9], ["o", 113.3], ["f", 170.3], [".", 206.1]], "w": 233.7}, "zug": {"g": {"Z": "M55.9-70.8L55.9-68.8L23.7-2.3L30.9-2.3Q34-2.3 37.6-3.5Q41.1-4.6 44.5-7.2Q47.9-9.8 50.4-14.2Q52.9-18.5 53.6-25L55.9-25Q55.6-21.5 55.6-16Q55.6-13.6 55.7-9.2Q55.8-4.8 56.3 0Q52.6-0.2 48.2-0.2Q43.8-0.3 39.5-0.3L31.4-0.3Q24.8-0.3 17.5-0.2Q10.2-0.2 3.8 0L3.8-2L36.1-68.5L28.2-68.5Q24.8-68.5 21.4-67.5Q18-66.5 15-64.1Q12-61.7 9.9-57.7Q7.8-53.6 7-47.4L4.7-47.4Q4.9-48.8 5-50.7Q5-52.6 5-54.8Q5-57.2 4.9-61.6Q4.7-66 4.3-70.8Q7.5-70.7 11.4-70.6Q15.2-70.5 19.1-70.5L26-70.5Q33.1-70.5 41-70.5Q48.9-70.6 55.9-70.8", "u": "M53.5-52.9L53.5-10.9Q53.5-6.4 54.9-4.2Q56.2-2.1 59.5-2.1L59.5 0Q56.4-0.3 53.3-0.3Q48.7-0.3 44.8 0Q40.8 0.3 37.3 1.1L37.3-7Q34.9-2.5 30.8-0.5Q26.6 1.4 21.3 1.4Q16.9 1.4 14.3 0.3Q11.6-0.8 10.2-2.6Q8.6-4.4 7.9-7.5Q7.2-10.5 7.2-15.5L7.2-40.9Q7.2-45.4 5.9-47.6Q4.6-49.7 1.2-49.7L1.2-51.8Q4.4-51.5 7.4-51.5Q12-51.5 16-51.9Q20-52.2 23.4-52.9L23.4-10.7Q23.4-8.4 23.9-6.8Q24.4-5.2 25.6-4.3Q26.8-3.4 28.8-3.4Q31.1-3.4 33-4.6Q34.9-5.8 36.1-8Q37.3-10.1 37.3-12.8L37.3-40.9Q37.3-45.4 36-47.6Q34.7-49.7 31.3-49.7L31.3-51.8Q34.5-51.5 37.5-51.5Q42.1-51.5 46.1-51.9Q50.1-52.2 53.5-52.9", "g": "M21.9 18.8Q15.4 18.8 10.5 17.8Q5.6 16.7 2.9 14.7Q0.2 12.6 0.2 9.7Q0.2 6.7 3 4.3Q5.8 1.8 11.6 0.4L12.5 2Q10.8 3.7 10.1 5.4Q9.4 7 9.4 8.6Q9.4 12.7 13.1 14.9Q16.8 17.1 23.3 17.1Q27.8 17.1 31.1 15.9Q34.4 14.6 36.2 12.3Q38 10 38 6.9Q38 4 35.9 2Q33.7 0 27.2 0L21.4 0Q17.1 0 14-1.1Q10.9-2.2 9.3-4.2Q7.6-6.2 7.6-9.2Q7.6-13.7 11.1-16.9Q13.9-19.4 18.4-21.6Q15.3-22 12.6-23Q7.9-24.7 5.2-28.2Q2.5-31.8 2.5-37.3Q2.5-42.8 5.2-46.3Q7.9-49.8 12.6-51.5Q17.2-53.2 23.2-53.2Q29.1-53.2 33.8-51.5Q36.7-50.4 38.9-48.7Q40.2-50.5 42-51.9Q45.3-54.4 49.3-54.4Q52.6-54.4 54.3-52.6Q55.9-50.8 55.9-47.9Q55.9-45 54.4-43.5Q52.8-41.9 50.7-41.9Q48.9-41.9 47.4-43.2Q45.9-44.4 45.7-47Q45.5-49.2 47-52.4Q44.1-51.2 42.5-49.6Q41.4-48.6 40.5-47.1Q40.9-46.7 41.2-46.3Q43.9-42.8 43.9-37.3Q43.9-31.8 41.2-28.2Q38.5-24.7 33.8-23Q29.1-21.3 23.2-21.3Q22-21.3 20.9-21.4Q19.8-20.7 18.9-19.8Q17.5-18.6 17.5-16.6Q17.5-13.4 21.3-13.4L31.6-13.4Q37.6-13.4 42.2-12.1Q46.8-10.7 49.5-7.7Q52.1-4.6 52.1 0.3Q52.1 5.3 48.9 9.5Q45.7 13.7 39.1 16.3Q32.4 18.8 21.9 18.8M23.2-23.1Q25.4-23.1 26.8-26.2Q28.1-29.3 28.1-37.3Q28.1-45.3 26.8-48.4Q25.4-51.4 23.2-51.4Q20.9-51.4 19.6-48.4Q18.3-45.3 18.3-37.3Q18.3-29.3 19.6-26.2Q20.9-23.1 23.2-23.1"}, "seq": [["Z", 0], ["u", 57.4], ["g", 115.8]], "w": 172}, "tag": {"g": {"X": "M15.7 0L0.9 0L26.9-35.7L2.3-70L17-70L34.9-45.1L52.6-70L66.7-70L42.2-36.2L68.5 0L53.5 0L34.5-26.6", "A": "M12.9 0L-0.5 0L31-70L43.8-70L75.4 0L61.8 0L54.8-16.2L19.8-16.2L12.9 0M24.2-26.4L50.5-26.4L37.3-57", "D": "M40 0L9.4 0L9.4-70L40-70Q51.4-70 60-65.6Q68.6-61.2 73.4-53.4Q78.2-45.6 78.2-35Q78.2-24.5 73.4-16.7Q68.6-8.8 60-4.4Q51.4 0 40 0M22.4-59L22.4-11L39.4-11Q47.2-11 53-14Q58.8-17 62-22.4Q65.1-27.8 65.1-35Q65.1-42.3 62-47.7Q58.8-53 53-56Q47.2-59 39.4-59", "R": "M22.4 0L9.4 0L9.4-70L38.1-70Q52.1-70 60.1-63.4Q68-56.8 68-45.1Q68-37.4 64.4-31.9Q60.8-26.3 54.2-23.4Q53.7-23.1 53.1-22.9L69.2 0L55.2 0L40.9-20.5Q39.6-20.4 38.2-20.4L22.4-20.4L22.4 0M22.4-59L22.4-31.1L37.6-31.1Q46.2-31.1 50.6-34.8Q54.9-38.5 54.9-45.1Q54.9-51.8 50.6-55.4Q46.2-59 37.6-59", "E": "M61.9 0L9.4 0L9.4-70L60.5-70L60.5-59.1L22.4-59.1L22.4-40.9L56.2-40.9L56.2-30.2L22.4-30.2L22.4-10.9L61.9-10.9", "Z": "M63.8 0L4.1 0L4.1-8.7L45.3-59L4.8-59L4.8-70L62.5-70L62.5-61.3L21.3-11L63.8-11", "•": "M16.7-16.9Q13.9-16.9 11.4-18.3Q8.9-19.7 7.5-22.2Q6-24.6 6-27.8Q6-30.9 7.5-33.4Q8.9-35.8 11.4-37.2Q13.9-38.6 16.7-38.6Q19.7-38.6 22.2-37.2Q24.6-35.8 26.1-33.4Q27.5-30.9 27.5-27.8Q27.5-24.6 26.1-22.2Q24.6-19.7 22.2-18.3Q19.7-16.9 16.7-16.9", "S": "M31.1 1Q22.9 1 15.4-1.4Q7.9-3.7 3.5-7.4L8-17.5Q12.2-14.2 18.4-12Q24.6-9.8 31.1-9.8Q36.6-9.8 40-11Q43.4-12.2 45-14.2Q46.6-16.3 46.6-18.9Q46.6-22.1 44.3-24.1Q42-26 38.4-27.2Q34.7-28.3 30.3-29.3Q25.8-30.3 21.4-31.7Q16.9-33 13.3-35.1Q9.6-37.3 7.3-40.9Q5-44.5 5-50.1Q5-55.8 8.1-60.6Q11.1-65.3 17.4-68.2Q23.6-71 33.2-71Q39.5-71 45.7-69.4Q51.9-67.8 56.5-64.8L52.4-54.7Q47.7-57.5 42.7-58.9Q37.7-60.2 33.1-60.2Q27.7-60.2 24.4-58.9Q21-57.6 19.5-55.5Q17.9-53.4 17.9-50.7Q17.9-47.5 20.2-45.6Q22.4-43.6 26.1-42.5Q29.7-41.4 34.2-40.4Q38.7-39.3 43.2-38Q47.6-36.7 51.3-34.6Q54.9-32.5 57.2-28.9Q59.4-25.3 59.4-19.8Q59.4-14.2 56.4-9.5Q53.3-4.7 47-1.9Q40.7 1 31.1 1", "T": "M36.6 0L23.6 0L23.6-59L0.4-59L0.4-70L59.8-70L59.8-59L36.6-59", "'": "M34 -77L47 -93L61 -93L44 -77Z", "G": "M42.1 1Q33.9 1 27.1-1.7Q20.2-4.3 15.1-9.2Q10-14 7.2-20.6Q4.4-27.2 4.4-35Q4.4-42.8 7.2-49.4Q10-56 15.2-60.9Q20.3-65.7 27.2-68.4Q34.1-71 42.3-71Q51.2-71 58.4-68.1Q65.5-65.2 70.4-59.6L62.2-51.6Q58.1-55.7 53.4-57.7Q48.6-59.6 42.9-59.6Q37.4-59.6 32.7-57.8Q28-56 24.6-52.7Q21.2-49.4 19.4-44.9Q17.5-40.4 17.5-35Q17.5-29.7 19.4-25.2Q21.2-20.7 24.6-17.4Q28-14 32.6-12.2Q37.2-10.4 42.8-10.4Q48-10.4 52.9-12.1Q55.1-12.8 57.2-14L57.2-35.8L69.5-35.8L69.5-7.9Q64-3.5 56.8-1.2Q49.5 1 42.1 1", "I": "M22.4 0L9.4 0L9.4-70L22.4-70", "P": "M22.4 0L9.4 0L9.4-70L38.2-70Q47.5-70 54.2-67Q60.8-64 64.4-58.4Q68-52.8 68-45.1Q68-37.4 64.4-31.8Q60.8-26.2 54.2-23.2Q47.5-20.2 38.2-20.2L22.4-20.2L22.4 0M22.4-59L22.4-31.2L37.6-31.2Q46.2-31.2 50.6-34.9Q54.9-38.5 54.9-45.1Q54.9-51.8 50.6-55.4Q46.2-59 37.6-59", "N": "M22.3 0L9.4 0L9.4-70L20.1-70L58.7-22.6L58.7-70L71.6-70L71.6 0L60.9 0L22.3-47.4", "O": "M42.2 1Q34 1 27.1-1.7Q20.2-4.4 15.1-9.2Q10-14.1 7.2-20.7Q4.4-27.2 4.4-35Q4.4-42.8 7.2-49.4Q10-55.9 15.1-60.7Q20.2-65.6 27.1-68.3Q34-71 42.1-71Q50.3-71 57.2-68.3Q64-65.6 69.1-60.7Q74.2-55.9 77-49.4Q79.8-42.8 79.8-35Q79.8-27.2 77-20.6Q74.2-14 69.1-9.2Q64-4.4 57.2-1.7Q50.3 1 42.2 1M42.1-10.4Q47.4-10.4 51.9-12.2Q56.4-14 59.7-17.4Q63-20.7 64.9-25.2Q66.7-29.6 66.7-35Q66.7-40.4 64.9-44.9Q63-49.3 59.7-52.7Q56.4-56 51.9-57.8Q47.4-59.6 42.1-59.6Q36.8-59.6 32.4-57.8Q27.9-56 24.6-52.7Q21.2-49.3 19.4-44.9Q17.5-40.4 17.5-35Q17.5-29.7 19.4-25.2Q21.2-20.7 24.5-17.4Q27.8-14 32.3-12.2Q36.8-10.4 42.1-10.4"}, "seq": [["X", 0], ["A", 91.3], ["D", 188.2], ["R", 292.8], ["E", 387.9], ["Z", 476.9], ["•", 664.4], ["E", 819.1], ["S", 908.1], ["T", 993], ["R", 1075.2], ["A", 1170.3], ["T", 1267.2], ["E", 1349.4], ["'", 1349.4], ["G", 1438.4], ["I", 1537.6], ["A", 1591.5], ["•", 1787.6], ["A", 1942.3], ["P", 2039.2], ["R", 2133.8], ["E", 2228.9], ["N", 2317.9], ["D", 2420.9], ["I", 2525.5], ["Z", 2579.4], ["A", 2667.7], ["D", 2764.6], ["O", 2869.2]], "w": 2953.4}};
  const word = (k, tf, fill, cls) => `<g class="${cls}" transform="${tf}" fill="${fill}">${GLYPH[k].seq.map(([c, x]) => `<path transform="translate(${x} 0)" d="${GLYPH[k].g[c]}"/>`).join('')}</g>`;

  /* ───────────────────────── 6. LOGO ───────────────────────── caixa 340 x 340 */
  function logo(opts) {
    opts = opts || {};
    const id = uid('lg');
    const fill = opts.mono ? opts.mono : `url(#${id})`;
    let s = `<g class="zug-logo"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#F8E7BC"/><stop offset=".55" stop-color="#EBCB90"/><stop offset="1" stop-color="#C99A58"/></linearGradient></defs>`;
    if (opts.knight !== false) s += `<g class="zug-logo-knight" transform="translate(166 4) scale(.8)">${knight({ color: '#EBCB90', lit: '#FBEFCB', dark: '#B5803F', bg: opts.bg || T.bg })}</g>`;
    s += word('prof', 'translate(120 150) scale(0.625)', fill, 'zug-logo-prof');
    s += word('zug', 'translate(22 264) scale(1.663)', fill, 'zug-logo-zug');
    s += `<path class="zug-logo-swoosh" d="M 12 298 C 58 276 128 271 190 279 C 232 285 264 293 296 288 C 254 304 200 305 150 296 C 100 288 52 288 12 298 Z" fill="${opts.mono || '#6A2E8E'}"/>`;
    if (opts.tagline !== false) s += word('tag', 'translate(6 324) scale(0.1111)', opts.mono || '#E6D9BE', 'zug-logo-tag');
    return s + '</g>';
  }

  /* ───────────────────────── 7. ELEMENTOS DE IDENTIDADE ───────────────────────── */
  function badge(size) {           // medalhão do cavalo (100x100)
    return `<g class="zug-badge"><circle cx="50" cy="50" r="50" fill="#3A1A34"/><circle cx="50" cy="50" r="46" fill="none" stroke="${T.goldMid}" stroke-width="1.2" opacity=".6"/>
      <g transform="translate(22 14) scale(.58)">${knight({ flip: true, bg: '#3A1A34' })}</g></g>`;
  }
  function glassesProp() {         // óculos soltos (220 x 110)
    const id = uid('gp');
    const lens = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="36" fill="#fff" fill-opacity=".28"/><clipPath id="${id}${cx}"><circle cx="${cx}" cy="${cy}" r="36"/></clipPath>
      <g clip-path="url(#${id}${cx})" stroke="#fff" opacity=".6"><path d="M ${cx - 30} ${cy + 26} L ${cx + 16} ${cy - 36}" stroke-width="10"/><path d="M ${cx - 10} ${cy + 34} L ${cx + 30} ${cy - 20}" stroke-width="4"/></g>
      <circle cx="${cx}" cy="${cy}" r="36" fill="none" stroke="${T.goldDark}" stroke-width="7"/><circle cx="${cx}" cy="${cy}" r="36" fill="none" stroke="${T.gold}" stroke-width="4.500"/>
      <path d="M ${cx - 26} ${cy - 24} A 36 36 0 0 1 ${cx + 10} ${cy - 35}" fill="none" stroke="${T.goldLit}" stroke-width="2"/>`;
    return `<g class="zug-glasses-prop" stroke-linecap="round">
      <path d="M 16 50 C 60 20 130 6 190 22" fill="none" stroke="${T.goldMid}" stroke-width="5"/>
      ${lens(44, 62)}${lens(142, 70)}
      <path d="M 78 56 C 88 44 100 46 108 60" fill="none" stroke="${T.gold}" stroke-width="5"/>
      <path d="M 176 60 C 196 50 208 46 218 44" fill="none" stroke="${T.gold}" stroke-width="5"/></g>`;
  }
  function book(w, h, color, dark) {
    color = color || T.burg; dark = dark || T.burgDark;
    const sp = w * .62;
    return `<g class="zug-book"><path d="M 0 0 H ${sp} L ${w} ${-h * .12} V ${h * .88} L ${sp} ${h} H 0 Z" fill="${color}" ${S(1.5)}/>
      <path d="M ${sp + 4} ${h * .1} L ${w - 3} ${-h * .02} V ${h * .8} L ${sp + 4} ${h * .9} Z" fill="#E6CFA6"/>
      <g stroke="#B99A6B" stroke-width="1">${[.25, .4, .55, .7].map(k => `<path d="M ${sp + 4} ${h * (.1 + k * .8)} L ${w - 3} ${h * (-.02 + k * .82)}"/>`).join('')}</g>
      <path d="M 0 ${h * .82} H ${sp} V ${h} H 0 Z" fill="${dark}" opacity=".6"/>
      <g fill="${T.goldMid}">${[.1, .18, .5, .58].map(k => `<rect x="${sp * k}" y="1" width="${sp * .035}" height="${h - 2}"/>`).join('')}</g></g>`;
  }
  function books() {               // pilha de dois livros (240 x 110)
    return `<g class="zug-books"><g transform="translate(0 52)">${book(240, 56)}</g><g transform="translate(14 8)">${book(196, 42, '#4A1E3A', '#2C1024')}</g></g>`;
  }
  function lamp() {                // abajur (160 x 240) com brilho
    const id = uid('lp');
    return `<g class="zug-lamp"><defs><radialGradient id="${id}"><stop offset="0" stop-color="${T.lamp}" stop-opacity=".55"/><stop offset="1" stop-color="${T.lamp}" stop-opacity="0"/></radialGradient></defs>
      <circle class="zug-lamp-glow" cx="80" cy="70" r="170" fill="url(#${id})"/>
      <path d="M 40 20 H 120 L 150 110 H 10 Z" fill="${T.lamp}"/><path d="M 40 20 H 120 L 150 110 H 10 Z" fill="none" stroke="${T.goldDark}" stroke-width="3"/>
      <path d="M 52 30 H 108 L 128 100 H 32 Z" fill="#FFF3C8" opacity=".7"/>
      <path d="M 72 110 H 88 V 150 C 104 160 104 180 88 190 V 214 H 72 V 190 C 56 180 56 160 72 150 Z" fill="${T.goldMid}" stroke="${T.goldDark}" stroke-width="2"/>
      <path d="M 44 214 H 116 L 124 236 H 36 Z" fill="${T.goldMid}" stroke="${T.goldDark}" stroke-width="2"/></g>`;
  }

  /* ───────────────────────── 8. PEÇAS + TABULEIRO (diagramas 2D) ─────────────────────────
   * piece('K'|'Q'|'R'|'B'|'N'|'P', 'w'|'b') -> caixa 100x100
   */
  const BASE = 'M 20 90 H 80 V 82 C 80 77 76 74 70 74 H 30 C 24 74 20 77 20 82 Z';
  const PIECE = {
    P: `<circle cx="50" cy="30" r="14"/><rect x="35" y="42" width="30" height="7" rx="3"/><path d="M 32 74 C 41 63 44 54 43 48 H 57 C 56 54 59 63 68 74 Z"/>`,
    R: `<path d="M 27 42 V 18 H 38 V 26 H 45 V 18 H 55 V 26 H 62 V 18 H 73 V 42 Z"/><path d="M 31 74 L 35 42 H 65 L 69 74 Z"/>`,
    B: `<circle cx="50" cy="10" r="5"/><path d="M 50 14 C 64 24 66 36 58 46 H 42 C 34 36 36 24 50 14 Z"/><rect x="35" y="45" width="30" height="6" rx="3"/><path d="M 32 74 C 42 64 45 57 44 51 H 56 C 55 57 58 64 68 74 Z"/>`,
    Q: `<path d="M 30 44 L 22 18 L 37 30 L 43 10 L 50 28 L 57 10 L 63 30 L 78 18 L 70 44 Z"/><circle cx="22" cy="16" r="4.500"/><circle cx="43" cy="8" r="4.500"/><circle cx="57" cy="8" r="4.500"/><circle cx="78" cy="16" r="4.500"/><path d="M 30 74 C 40 62 42 52 40 44 H 60 C 58 52 60 62 70 74 Z"/>`,
    K: `<rect x="46.500" y="2" width="7" height="22" rx="1.500"/><rect x="40" y="7" width="20" height="7" rx="1.500"/><path d="M 32 44 L 26 26 C 34 20 44 20 50 27 C 56 20 66 20 74 26 L 68 44 Z"/><path d="M 30 74 C 40 62 42 52 40 44 H 60 C 58 52 60 62 70 74 Z"/>`,
  };
  function piece(type, color) {
    type = (type || 'P').toUpperCase();
    const w = color !== 'b';
    const fill = w ? '#F3E6CB' : '#2A1F24', st = w ? '#4A2C1A' : '#0B0709', hi = w ? '#FFFFFF' : '#6B5560';
    let inner;
    if (type === 'N') inner = `<g transform="translate(14 6) scale(.72 .7)">${knight({ color: fill, flat: true, bg: st })}</g><path d="M 26 74 H 74 L 70 66 H 30 Z"/>`;
    else inner = PIECE[type];
    return `<g class="zug-piece zug-piece-${w ? 'w' : 'b'}" fill="${fill}" stroke="${st}" stroke-width="3" stroke-linejoin="round">
      ${inner}<path d="${BASE}"/><path d="M 30 80 H 62" stroke="${hi}" stroke-width="2.500" stroke-linecap="round" opacity=".6" fill="none"/></g>`;
  }
  const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
  /** Tabuleiro 2D. opts: fen, size(=800), coords, flip, highlight:['e4','e5'], arrows:[['e2','e4']] */
  function board(opts) {
    opts = opts || {};
    const N = 100, light = opts.light || T.boardLit, dark = opts.dark || '#2F5A47';
    const sq = (name) => { const f = name.charCodeAt(0) - 97, r = +name[1]; return opts.flip ? [(7 - f) * N, (r - 1) * N] : [f * N, (8 - r) * N]; };
    let s = `<g class="zug-board"><rect x="-26" y="-26" width="852" height="852" rx="10" fill="${T.woodDark}"/><rect x="-14" y="-14" width="828" height="828" rx="4" fill="none" stroke="${T.goldMid}" stroke-width="3"/>`;
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++)
      s += `<rect x="${f * N}" y="${r * N}" width="${N}" height="${N}" fill="${(r + f) % 2 ? dark : light}"/>`;
    (opts.highlight || []).forEach(n => { const [x, y] = sq(n); s += `<rect class="zug-hl" data-sq="${n}" x="${x}" y="${y}" width="${N}" height="${N}" fill="#E8C24E" opacity=".72"/>`; });
    if (opts.coords !== false) for (let i = 0; i < 8; i++) {
      const fl = String.fromCharCode(97 + (opts.flip ? 7 - i : i)), rk = opts.flip ? i + 1 : 8 - i;
      s += `<text x="${i * N + 90}" y="792" font-family="${FONT.text}" font-weight="700" font-size="17" text-anchor="middle" fill="${i % 2 ? dark : light}">${fl}</text>`;
      s += `<text x="8" y="${i * N + 22}" font-family="${FONT.text}" font-weight="700" font-size="17" fill="${i % 2 ? light : dark}">${rk}</text>`;
    }
    const rows = (opts.fen || START_FEN).split(' ')[0].split('/');
    s += '<g class="zug-pieces">';
    rows.forEach((row, r) => { let f = 0; for (const ch of row) {
      if (/\d/.test(ch)) { f += +ch; continue; }
      const name = String.fromCharCode(97 + f) + (8 - r), [x, y] = sq(name);
      s += `<g class="zug-pc" data-sq="${name}" data-piece="${ch}" transform="translate(${x + 6} ${y + 4}) scale(.88)">${piece(ch, ch === ch.toUpperCase() ? 'w' : 'b')}</g>`; f++;
    } });
    s += '</g>';
    (opts.arrows || []).forEach(([a, b]) => { const [x1, y1] = sq(a), [x2, y2] = sq(b);
      const ax = x1 + 50, ay = y1 + 50, bx = x2 + 50, by = y2 + 50, L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
      const ex = bx - ux * 34, ey = by - uy * 34;
      s += `<g class="zug-arrow" opacity=".9"><path d="M ${r1(ax + ux * 20)} ${r1(ay + uy * 20)} L ${r1(ex)} ${r1(ey)}" stroke="${T.roxo}" stroke-width="18" stroke-linecap="round"/>
        <path d="M ${r1(bx - ux * 6)} ${r1(by - uy * 6)} L ${r1(ex - uy * 26)} ${r1(ey + ux * 26)} L ${r1(ex + uy * 26)} ${r1(ey - ux * 26)} Z" fill="${T.roxo}"/></g>`; });
    return s + '</g>';
  }
  board.sq = (name, flip) => { const f = name.charCodeAt(0) - 97, r = +name[1]; return flip ? [(7 - f) * 100, (r - 1) * 100] : [f * 100, (8 - r) * 100]; };

  /* ───────────────────────── 9. CENÁRIO (biblioteca) ───────────────────────── 1920 x 1080 */
  function background(opts) {
    opts = opts || {};
    const id = uid('bg');
    const cols = [T.burg, '#3E2A52', T.vest, '#5C3A1E', '#2C3E50', '#6A2E3A', '#4A3B22'];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const shelf = (x, y, w, h, rowsN) => { let g = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#1A1210"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${T.woodDark}" stroke-width="14"/>`;
      const rh = h / rowsN; for (let r = 0; r < rowsN; r++) { let bx = x + 14; const by = y + (r + 1) * rh;
        while (bx < x + w - 40) { const bw = 16 + rnd() * 22, bh = rh * (.55 + rnd() * .3); g += `<rect x="${r1(bx)}" y="${r1(by - bh - 8)}" width="${r1(bw)}" height="${r1(bh)}" fill="${cols[Math.floor(rnd() * cols.length)]}" opacity="${r1(.55 + rnd() * .35)}"/>`;
          if (rnd() > .6) g += `<rect x="${r1(bx + 2)}" y="${r1(by - bh * .8)}" width="${r1(bw - 4)}" height="3" fill="${T.goldMid}" opacity=".5"/>`; bx += bw + 2; }
        g += `<rect x="${x}" y="${r1(by - 8)}" width="${w}" height="12" fill="${T.wood}"/>`; } return g; };
    let s = `<g class="zug-bg"><defs><radialGradient id="${id}" cx=".55" cy=".4" r=".8"><stop offset="0" stop-color="${T.bgLit}"/><stop offset=".55" stop-color="${T.bg}"/><stop offset="1" stop-color="${T.bgDeep}"/></radialGradient>
      <linearGradient id="${id}v" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1B0F24" stop-opacity=".85"/><stop offset=".45" stop-color="#1B0F24" stop-opacity="0"/></linearGradient></defs>
      <rect width="1920" height="1080" fill="url(#${id})"/>`;
    if (opts.plain) return s + '</g>';
    s += `<g opacity=".9">${shelf(-20, -20, 430, 1120, 6)}${shelf(1640, 120, 320, 980, 5)}</g>`;
    s += `<path d="M 980 1080 V 420 C 980 240 1100 150 1210 150 C 1320 150 1440 240 1440 420 V 1080 Z" fill="${T.bgDeep}" opacity=".55"/><path d="M 980 1080 V 420 C 980 240 1100 150 1210 150 C 1320 150 1440 240 1440 420 V 1080" fill="none" stroke="${T.vestLit}" stroke-width="10" opacity=".5"/>`;
    s += `<rect width="1920" height="1080" fill="url(#${id}v)"/><rect width="1920" height="1080" fill="${T.bgDeep}" opacity=".35"/>`;
    if (opts.lamp !== false) s += `<g transform="translate(40 330) scale(1.5)">${lamp()}</g>`;
    return s + '</g>';
  }

  /* ───────────────────────── 10. CORPO INTEIRO ─────────────────────────
   * figure({view:'3q'|'back', expr}) — mãos na cintura. Use flip p/ olhar à esquerda.
   */
  function tail(front) {
    const D = front
      ? 'M 226 716 C 280 760 330 860 336 980 C 342 1090 372 1180 420 1230 C 350 1240 290 1200 268 1120 C 248 1040 250 940 220 860 C 204 810 200 760 226 716 Z'
      : 'M 150 740 C 90 790 50 900 60 1020 C 66 1120 40 1200 -6 1250 C 60 1256 116 1212 134 1140 C 152 1060 150 960 184 880 Z';
    const id = uid('tl');
    return `<g class="zug-tail"><path d="${D}" fill="${T.mane}" ${S()}/><clipPath id="${id}"><path d="${D}"/></clipPath><g clip-path="url(#${id})">
      ${front ? `<path d="M 300 800 C 340 900 340 1000 360 1100 C 372 1160 392 1200 420 1230 L 440 1180 C 380 1100 370 900 320 780 Z" fill="${T.maneLit}"/><path d="M 250 800 C 280 900 280 1040 300 1140" fill="none" stroke="${T.maneDark}" stroke-width="2" stroke-linecap="round"/>`
        : `<path d="M 150 740 C 90 790 50 900 60 1020 C 66 1120 40 1200 -6 1250 L 30 1250 C 80 1180 96 1100 90 1000 C 86 900 110 820 160 770 Z" fill="${T.maneLit}"/><path d="M 20 1180 C 0 1210 -6 1240 -6 1250 C 40 1256 80 1236 104 1200 Z" fill="${T.manePink}"/><path d="M 140 820 C 110 900 110 1020 100 1120" fill="none" stroke="${T.maneDark}" stroke-width="2" stroke-linecap="round"/>`}
      </g></g>`;
  }
  function legs() {
    return `<g class="zug-legs">
      <path d="M 126 684 L 354 684 C 368 760 374 840 368 930 C 364 1100 358 1300 352 1484 L 262 1484 C 262 1300 258 1100 244 900 C 236 1100 224 1300 214 1484 L 122 1484 C 120 1300 112 1100 110 930 C 106 840 112 760 126 684 Z" fill="${T.pants}" ${S()}/>
      <path d="M 300 700 C 330 800 336 1000 326 1484 L 352 1484 C 358 1300 364 1100 368 930 C 374 840 368 760 354 684 Z" fill="${T.pantsDark}"/>
      <path d="M 126 684 C 112 760 106 840 110 930 C 112 1100 120 1300 122 1484 L 146 1484 C 140 1200 134 900 150 700 Z" fill="${T.pantsLit}"/>
      <path d="M 244 900 C 240 840 238 790 240 740 M 180 720 C 176 900 170 1200 168 1470 M 300 720 C 304 900 306 1200 304 1470" fill="none" stroke="${T.pantsDark}" stroke-width="2" stroke-linecap="round"/>
      <path d="M 114 1474 H 216 C 224 1500 224 1526 216 1544 H 92 C 82 1522 94 1490 114 1474 Z" fill="${T.shoe}" ${S()}/>
      <path d="M 258 1474 H 356 C 384 1486 404 1512 404 1544 H 258 C 252 1522 252 1496 258 1474 Z" fill="${T.shoe}" ${S()}/>
      <path d="M 92 1536 H 216 V 1548 H 92 Z M 258 1536 H 404 V 1548 H 258 Z" fill="#120906"/>
    </g>`;
  }
  function armHip() {
    return `<g class="zug-arm-hip">
      <path d="M 86 396 C 44 406 16 450 6 520 C -2 570 0 614 12 644 L 74 652 C 80 600 94 540 114 480 C 120 440 112 408 86 396 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 6 520 C -2 570 0 614 12 644 L 40 648 C 30 600 32 520 50 440 C 26 460 12 490 6 520 Z" fill="${T.shirtShade}"/>
      <path d="M 10 672 C 32 664 56 668 72 678 C 92 700 110 714 132 722 L 118 762 C 80 752 32 724 10 672 Z" fill="${T.coat}" ${S()}/>
      <path d="M 10 672 C 32 724 80 752 118 762 L 124 744 C 86 734 44 708 26 668 Z" fill="${T.coatShade}"/>
      <path d="M 4 628 C 30 618 62 624 80 642 L 74 682 C 52 670 26 668 4 674 Z" fill="${T.shirt}" ${S()}/>
      <path d="M 104 716 C 130 704 158 716 164 740 C 166 762 148 778 122 774 C 104 770 94 740 104 716 Z" fill="${T.glove}" ${S()}/>
      <path d="M 118 730 C 132 724 146 728 154 738 M 116 748 C 130 744 144 748 152 756" fill="none" stroke="${T.gloveDark}" stroke-width="1.6" stroke-linecap="round"/></g>`;
  }
  function figure(opts) {
    opts = opts || {};
    const id = uid('f'), back = opts.view === 'back';
    const V = `M 112 366 C 90 380 78 400 76 430 C 92 520 112 620 124 700 L 172 730 L 238 702 L 302 732 L 358 700 C 374 620 394 520 398 440 C 398 420 392 410 384 404 C 364 390 344 380 322 372 L 280 384 L 200 372 Z`;
    let s = `<g class="zug-figure" id="${opts.id || 'zug'}">`;
    if (!back) {
      s += maneBack() + `<g transform="${BT}">` + tail(false) + legs() + `<g class="zug-torso"><path d="${V}" fill="${T.vest}" ${S()}/>
        <clipPath id="${id}v"><path d="${V}"/></clipPath><g clip-path="url(#${id}v)"><path d="M 338 496 C 344 580 334 660 300 740 L 420 740 L 420 380 L 322 372 Z" fill="${T.vestDark}"/>
        <path d="M 112 366 C 150 372 200 380 240 392 C 200 400 160 420 130 450 Z" fill="${T.vestLit}" opacity=".8"/></g>
        <path d="M 232 388 L 338 498 L 328 382 L 290 370 Z" fill="${T.shirt}" ${S()}/><path d="M 270 396 L 338 498 L 332 420 Z" fill="${T.shirtShade}"/>
        <path d="M 338 498 C 344 580 334 650 302 730" fill="none" stroke="${T.vestDark}" stroke-width="2.200"/>
        <g class="zug-buttons">${[[341, 512], [342, 562], [336, 612], [324, 660]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6.500" fill="${T.gold}" ${S(1.2)}/><circle cx="${x - 1.8}" cy="${y - 1.8}" r="2.200" fill="${T.goldLit}"/>`).join('')}</g>
        <g class="zug-pin" transform="translate(218 428) scale(.42)">${knight({ bg: T.vest })}</g></g></g>`;
      s += head(Object.assign({}, opts, { maneBack: false, id: (opts.id || 'zug') + '-head' }));
      s += `<g transform="${BT}"><path d="M 92 384 L 240 392 L 244 412 L 92 412 Z" fill="${T.vest}"/>` + collar() + armHip() + `<g transform="translate(474 0) scale(-1 1)">${armHip()}</g></g>`;
    } else {
      s += `<g transform="${BT}">` + legs() + `<g class="zug-torso"><path d="${V.replace('L 280 384 L 200 372 Z', 'L 200 366 Z')}" fill="${T.vest}" ${S()}/>
        <path d="M 238 380 V 702" fill="none" stroke="${T.vestDark}" stroke-width="2.400"/><path d="M 150 610 H 326 V 632 H 150 Z" fill="${T.vestDark}" ${S(1.2)}/><rect x="224" y="604" width="28" height="34" rx="3" fill="${T.gold}" ${S(1.2)}/></g>
        <path d="M 170 300 C 160 340 150 370 140 392 H 336 C 322 370 310 340 302 300 Z" fill="${T.coatShade}" ${S()}/>
        <path d="M 108 372 C 150 356 320 356 368 372 L 360 398 C 300 384 170 384 116 398 Z" fill="${T.shirtLit}" ${S()}/>
        ${armHip()}<g transform="translate(474 0) scale(-1 1)">${armHip()}</g>
        <path d="M 150 196 C 130 130 140 60 164 20 C 190 60 206 110 204 170 Z" fill="${T.coat}" ${S()}/><path d="M 324 196 C 344 130 334 60 310 20 C 284 60 268 110 270 170 Z" fill="${T.coat}" ${S()}/>
        <path d="M 150 230 C 150 150 190 110 238 110 C 286 110 326 150 326 230 C 326 290 300 330 238 330 C 176 330 150 290 150 230 Z" fill="${T.coat}" ${S()}/>
        <path d="M 238 70 C 180 70 150 120 160 180 C 130 230 130 290 156 330 C 130 380 150 440 196 470 C 190 500 210 530 240 540 C 236 510 250 490 270 480 C 320 460 346 400 326 350 C 350 300 344 240 316 200 C 330 130 300 70 238 70 Z" fill="${T.mane}" ${S()}/>
        <path d="M 238 70 C 300 70 330 130 316 200 C 344 240 350 300 326 350 C 346 400 320 460 270 480 C 300 420 300 360 286 320 C 306 270 300 220 280 190 C 290 130 276 90 238 70 Z" fill="${T.maneLit}"/>
        <path d="M 220 100 C 200 160 210 200 196 250 C 180 310 200 360 196 420 M 250 110 C 250 180 260 240 250 300 C 244 360 250 420 240 500" fill="none" stroke="${T.maneDark}" stroke-width="2" stroke-linecap="round"/>
        ${tail(true)}</g>`;
    }
    return s + '</g>';
  }
  figure.viewBox = '-460 -230 1740 4760';

  /** Monta um <svg> pronto: Zug.render('bust', {expr:'confiante'}) */
  function render(kind, opts, attrs) {
    const m = { bust: [bust, bust.viewBox], figure: [figure, figure.viewBox], head: [head, '-380 -220 1240 1260'], logo: [logo, '0 0 340 340'],
      board: [board, '-30 -30 860 860'], background: [background, '0 0 1920 1080'], badge: [badge, '0 0 100 100'] }[kind];
    return api.svg(m[0](opts), m[1], attrs);
  }

  /** Browser: monta em um elemento e devolve um controle para trocar expressão/pose.
   *  const z = Zug.mount('#palco', 'bust', {expr:'confiante'});  z.set({expr:'surpreso'});  */
  function mount(target, kind, opts, attrs) {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    let cur = Object.assign({}, opts);
    el.innerHTML = render(kind, cur, attrs);
    return { el, get opts() { return cur; }, set(o) { cur = Object.assign({}, cur, o); el.innerHTML = render(kind, cur, attrs); return this; } };
  }

  /* placeholders preenchidos mais abaixo */
  const api = { T, FONT, EXPR, head, glassesOnFace, maneBack, forelock, tuft, knight, bust, torso, collar, ARMS, logo, badge, glassesProp, book, books, lamp, piece, board, background, figure, tail, legs, render, mount, START_FEN, BT, GLYPH, word, uid, rot, LS };
  api.svg = (inner, vb, extra) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" ${extra || ''}>${inner}</svg>`;
  return api;
});
