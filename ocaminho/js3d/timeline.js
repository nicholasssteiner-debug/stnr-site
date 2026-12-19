/* ===================== O Caminho 3D — cronologia dos Evangelhos ===================== */
// O mundo segue sozinho: cada passo das antigas missões que tem fala bíblica vira um evento com dia, hora,
// lugar e elenco. Jesus e os discípulos caminham de um evento ao outro, quer o jogador esteja lá ou não.

export const RATE = 3;           // minutos de jogo por segundo real (1 hora = 20 s)
export const WALK = .37;         // ladrilhos por minuto de jogo (velocidade do grupo de Jesus)
// [dia, minuto do dia] em que cada episódio começa (cronologia comprimida, na ordem dos Evangelhos)
export const SCHED = {
  jordao: [1, 540], cordeiro: [3, 600], cana: [5, 690], nazare: [8, 540], pesca: [9, 400], cafarnaum: [10, 560], mateus: [11, 600],
  monte: [13, 330], centuriao: [14, 600], tempestade: [15, 600], gadara: [16, 480], jairo: [17, 600], samaria: [19, 690],
  cincomil: [22, 600], aguas: [22, 1230], tiro: [25, 600], cesareia: [28, 600], setenta: [31, 540], samaritano: [33, 600],
  marta: [34, 660], cego: [36, 600], lazaro: [39, 600], jerico: [42, 600], uncao: [44, 1110], ramos: [45, 480], templo: [46, 420],
  ceia: [48, 840], getsemani: [48, 1360], patio: [49, 90], pilatos: [49, 360], calvario: [49, 540], tumulo: [51, 330],
  emaus: [51, 840], tome: [58, 1140], tiberiades: [62, 330], comissao: [68, 600],
};
// quantos dos Doze já andam com ele em cada episódio
export const ND = { jordao: 0, cordeiro: 0, cana: 5, nazare: 5, pesca: 0, cafarnaum: 4, mateus: 4, monte: 7, centuriao: 12 };
export const ndFor = q => ND[q] != null ? ND[q] : 12;
const SINCE_ARREST = ['patio', 'pilatos', 'calvario', 'tumulo', 'emaus', 'tome', 'tiberiades', 'comissao'];

export const EVENTS = [], LEGS = [];
export let JOIN_FROM = 0, ARREST_AT = 1e9, END_AT = 1e9;

function castPos(cast, id, center) {
  const e = cast.find(c => c[0].split(':')[0] === id); if (!e) return null;
  return resolve(e[1], e[2] || 0, e[3] || 0, cast, center);
}
function resolve(pl, dx, dy, cast, center, depth = 0) {
  if (Array.isArray(pl)) return [pl[0] + dx, pl[1] + dy];
  if (pl === '@') return center ? [center[0] + dx, center[1] + dy] : null;
  if (PLACES[pl]) return placePos(pl, dx, dy);
  if (depth < 3 && cast) { const p = castPos(cast, pl, center); if (p) return [p[0] + dx, p[1] + dy]; }
  return center ? [center[0] + dx, center[1] + dy] : null;
}
const lineDur = txt => 9 + txt.length / 8.5;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const travelMin = (a, b) => dist(a, b) * 1.3 / WALK;
function waterLeg(a, b) { let w = 0, n = 0; const L = dist(a, b); for (let s = 0; s <= L; s += 1) { const x = a[0] + (b[0] - a[0]) * s / L, y = a[1] + (b[1] - a[1]) * s / L; n++; if (isWater(at(x | 0, y | 0))) w++; } return n > 6 && w / n > .45; }

export function buildTimeline() {
  let prev = null, lastPos = placePos('jordao');
  for (const Q of QUESTS) {
    if (Q.act === 0) continue;
    const sch = SCHED[Q.id] || [prev ? Math.floor(prev.t1 / 1440) + 2 : 1, 600];
    let qStart = (sch[0] - 1) * 1440 + sch[1], first = true;
    const steps = Q.steps || [];
    steps.forEach((st, si) => {
      const lines = [];
      for (const e of st.sc || []) if (Array.isArray(e) && e.length >= 3 && e[2] && typeof e[1] === 'string') lines.push({ who: e[0] || '', text: e[1], ref: e[2] });
      if (!lines.length) return;
      const cast = (st.cast || []).filter(c => !(c[4] && c[4].hidden));
      let center = null;
      if (st.go) center = resolve(st.go[0], st.go[1] || 0, st.go[2] || 0, cast, null);
      if (!center && st.talk) center = castPos(cast, st.talk, null);
      if (!center) center = castPos(cast, 'jesus', null);
      if (!center && PLACES[Q.id]) center = placePos(Q.id);
      if (!center) center = lastPos;
      const jp = castPos(cast, 'jesus', center);
      let t0;
      const arriveOk = prev ? prev.t1 + travelMin(prev.pos, center) + 15 : 0;
      if (first) t0 = Math.max(qStart, arriveOk);
      else if (st.time != null) { const day = Math.floor(prev.t1 / 1440) * 1440; t0 = day + st.time; while (t0 < arriveOk) t0 += 1440; }
      else t0 = arriveOk;
      t0 = Math.round(t0);
      const lt = []; let acc = 4; for (const l of lines) { lt.push(acc); acc += lineDur(l.text); }
      const ev = { id: Q.id + '_' + si, qid: Q.id, si, title: Q.title, refs: Q.refs, act: Q.act, obj: st.o || '', pos: center, jpos: jp, cast, lines, lt, t0, t1: Math.round(t0 + acc + 6), nd: ndFor(Q.id), jesus: !!jp, rumor: null, last: false };
      EVENTS.push(ev); prev = ev; lastPos = center; first = false;
    });
    const evs = EVENTS.filter(e => e.qid === Q.id); if (evs.length) { const l = evs[evs.length - 1]; l.last = true; l.rumor = Q.rumor || null; }
  }
  const jor = EVENTS.filter(e => e.qid === 'jordao'); JOIN_FROM = jor.length ? jor[jor.length - 1].t1 : 0;
  const pris = EVENTS.find(e => e.qid === 'getsemani'); ARREST_AT = pris ? pris.t1 : 1e9;
  END_AT = EVENTS[EVENTS.length - 1].t1;
  // percursos do grupo de Jesus entre os eventos em que ele está
  const com = EVENTS.filter(e => e.jesus && e.t0 < ARREST_AT);
  for (let i = 1; i < com.length; i++) {
    const a = com[i - 1], b = com[i], A = a.jpos || a.pos, B = b.jpos || b.pos, tr = travelMin(A, B);
    const dep = Math.max(a.t1 + 10, b.t0 - tr - 40), arr = Math.max(dep + 1, Math.min(b.t0 - 5, dep + tr));
    LEGS.push({ a: A, b: B, dep, arr, boat: waterLeg(A, B), path: null, plen: 0, ea: a, eb: b });
  }
}
export const isFollowerPhase = t => t >= JOIN_FROM && t < ARREST_AT;
export const sinceArrest = q => SINCE_ARREST.includes(q);

/* ---------------- missões de ação ---------------- */
// t: say | go | fetch | collect | visit | mash | boat | follow | escort | escape | race | vigil | seventy
// need: 'aberta' (qualquer um que esteja lá) | 'seguidor' (só quem segue Jesus)
export const MISSIONS = [
  {
    id: 'talhas', qid: 'cana', need: 'aberta', giver: 'maria', title: 'As seis talhas', lead: 150, refs: 'Jo 2:1-11',
    stages: [
      { t: 'say', lines: [['maria', 'Eles não têm vinho.', 'Jo 2:3'], ['', 'Ela olha para os servos, e para você, que está perto das talhas.'], ['maria', 'Fazei tudo o que ele vos disser.', 'Jo 2:5'], ['jesus', 'Enchei de água essas talhas.', 'Jo 2:7']] },
      { t: 'fetch', o: 'Encha as seis talhas de pedra com água do poço', n: 6, item: 'agua', src: 'well', dst: 'jars' },
      { t: 'say', lines: [['jesus', 'Tirai agora, e levai ao mestre-sala.', 'Jo 2:8'], ['', 'O mestre-sala prova. Não sabe de onde veio. Os servos sabem, e você também.', 'Jo 2:9']] },
    ],
  },
  {
    id: 'redes', qid: 'pesca', need: 'aberta', giver: 'pedro', title: 'Lançai as redes', lead: 120, refs: 'Lc 5:1-11',
    stages: [
      { t: 'say', lines: [['pedro', 'Mestre, havendo trabalhado toda a noite, nada apanhamos; mas, sobre a tua palavra, lançarei a rede.', 'Lc 5:5'], ['pedro', 'Você aí! Sabe remar? Pegue o remo e venha.']] },
      { t: 'boat', o: 'Reme o barco de Simão até as águas fundas', to: 'deep', crew: ['pedro', 'andre'] },
      { t: 'mash', o: 'Puxe a rede! (aperte E sem parar)', n: 26, label: 'Rede', fish: 1 },
      { t: 'say', lines: [['', 'Apanharam tão grande quantidade de peixes que a rede se rompia.', 'Lc 5:6'], ['pedro', 'Senhor, ausenta-te de mim, que sou um homem pecador.', 'Lc 5:8']] },
      { t: 'boat', o: 'Volte com o barco cheio para a praia', to: 'shore', crew: ['pedro', 'andre'] },
    ],
  },
  {
    id: 'telhado', qid: 'cafarnaum', ev: 2, need: 'aberta', giver: 'amigo1', title: 'O telhado', lead: 120, refs: 'Mc 2:1-12',
    stages: [
      { t: 'say', lines: [['amigo1', 'Não há como entrar! A casa está cheia até a porta. Nosso amigo não anda desde menino…'], ['amigo2', 'Pelo telhado! Ajude a gente a subir o leito pela escada de fora.']] },
      { t: 'escort', o: 'Leve o leito do paralítico até a escada da casa de Pedro', npc: 'paralitico', to: 'house', r: 3.5, carried: 1 },
      { t: 'mash', o: 'Abra o telhado (aperte E sem parar)', n: 18, label: 'Telhado' },
      { t: 'say', lines: [['', 'Descem o leito com cordas, bem no meio de todos. Poeira cai na cabeça dos escribas.'], ['jesus', 'Filho, perdoados estão os teus pecados.', 'Mc 2:5']] },
    ],
  },
  {
    id: 'tempestade', qid: 'tempestade', need: 'seguidor', giver: 'pedro', title: 'Até o vento e o mar', lead: 90, refs: 'Mc 4:35-41',
    stages: [
      { t: 'say', lines: [['jesus', 'Passemos para a outra margem.', 'Mc 4:35'], ['pedro', 'Venha no meu barco. Você fica no leme.']] },
      { t: 'boat', o: 'Atravesse o lago até a margem de Gadara', to: 'gadara', storm: 1, crew: ['jesus', 'pedro', 'andre', 'joaoz'] },
      { t: 'say', lines: [['', 'Saltam todos na areia, encharcados. Ninguém diz nada por um bom tempo.'], ['', 'Quem é este, que até o vento e o mar lhe obedecem?', 'Mc 4:41']] },
    ],
  },
  {
    id: 'paes', qid: 'cincomil', ev: 1, need: 'seguidor', giver: 'jesus', title: 'Dai-lhes vós de comer', lead: 90, refs: 'Mc 6:30-44; Jo 6:1-14',
    stages: [
      { t: 'say', lines: [['jesus', 'Dai-lhes vós de comer.', 'Mc 6:37'], ['andre', 'Está aqui um rapaz que tem cinco pães de cevada e dois peixinhos; mas que é isto para tantos?', 'Jo 6:9'], ['jesus', 'Fazei assentar os homens.', 'Jo 6:10'], ['', 'Ele toma os pães, dá graças e os parte. E os pedaços não acabam.', 'Jo 6:11']] },
      { t: 'visit', o: 'Distribua o pão e o peixe aos grupos sentados na relva', n: 10, label: 'Entregar pão', r: 16 },
      { t: 'say', lines: [['jesus', 'Recolhei os pedaços que sobejaram, para que nada se perca.', 'Jo 6:12']] },
      { t: 'collect', o: 'Recolha os pedaços que sobraram', n: 12, item: 'cesto', r: 18 },
      { t: 'say', lines: [['', 'Encheram doze cestos de pedaços dos cinco pães de cevada.', 'Jo 6:13']] },
    ],
  },
  { id: 'setenta', qid: 'setenta', need: 'seguidor', giver: 'jesus', title: 'Dois a dois', lead: 120, refs: 'Lc 10:1-24', stages: [{ t: 'seventy' }] },
  {
    id: 'samaritano', qid: 'samaritano', need: 'aberta', giver: 'ferido', title: 'Quem é o meu próximo?', lead: 200, refs: 'Lc 10:25-37', where: ['estrada', 0, 2],
    stages: [
      { t: 'say', lines: [['', 'Na descida para Jericó, um homem caído à beira da estrada. Roubado, espancado, meio morto. Um sacerdote passou. Um levita passou.'], ['ferido', 'Água… por favor…']] },
      { t: 'mash', o: 'Limpe e enfaixe as feridas com azeite e vinho (aperte E)', n: 14, label: 'Curativo' },
      { t: 'escort', o: 'Leve o ferido até a estalagem de Jericó', npc: 'ferido', to: [122.5, 178], r: 3.5, slow: 1 },
      { t: 'say', lines: [['estalajadeiro', 'Eu cuido dele. Volte quando puder.'], ['', 'Cuida dele, e tudo o que de mais gastares eu to pagarei quando voltar.', 'Lc 10:35'], ['jesus', 'Vai, e faze da mesma maneira.', 'Lc 10:37']] },
    ],
  },
  {
    id: 'pedra', qid: 'lazaro', need: 'seguidor', giver: 'jesus', title: 'Tirai a pedra', lead: 30, refs: 'Jo 11:38-44', ev: -1,
    stages: [
      { t: 'say', lines: [['jesus', 'Tirai a pedra.', 'Jo 11:39'], ['marta', 'Senhor, já cheira mal, porque é já de quatro dias.', 'Jo 11:39'], ['jesus', 'Não te hei dito que, se creres, verás a glória de Deus?', 'Jo 11:40']] },
      { t: 'mash', o: 'Role a pedra do sepulcro (aperte E sem parar)', n: 22, label: 'Pedra' },
      { t: 'say', lines: [['jesus', 'Lázaro, sai para fora.', 'Jo 11:43'], ['', 'E o defunto saiu, tendo as mãos e os pés ligados com faixas.', 'Jo 11:44']] },
    ],
  },
  {
    id: 'bartimeu', qid: 'jerico', need: 'aberta', giver: 'bartimeu', title: 'Tem bom ânimo', lead: 60, refs: 'Mc 10:46-52',
    stages: [
      { t: 'say', lines: [['bartimeu', 'Jesus, Filho de Davi, tem misericórdia de mim!', 'Mc 10:47'], ['', 'Muitos o repreendem para que se cale. Ele grita ainda mais.', 'Mc 10:48'], ['', 'Tem bom ânimo; levanta-te, que ele te chama.', 'Mc 10:49']] },
      { t: 'escort', o: 'Guie Bartimeu pela multidão até Jesus', npc: 'bartimeu', to: 'jesus', r: 3, blind: 1 },
      { t: 'say', lines: [['jesus', 'Que queres que te faça?', 'Mc 10:51'], ['bartimeu', 'Mestre, que eu veja.', 'Mc 10:51'], ['jesus', 'Vai, a tua fé te salvou.', 'Mc 10:52']] },
    ],
  },
  {
    id: 'jumentinho', qid: 'ramos', need: 'seguidor', giver: 'jesus', title: 'O Senhor precisa dele', lead: 150, refs: 'Mc 11:1-11; Jo 12:12-13',
    stages: [
      { t: 'say', lines: [['jesus', 'Ide à aldeia que está defronte de vós, e logo achareis preso um jumentinho, sobre o qual ainda não montou homem algum; soltai-o, e trazei-mo.', 'Mc 11:2']] },
      { t: 'go', o: 'Vá a Betfagé e encontre o jumentinho preso', at: ['betfage', 0, 1.5], r: 3, spawn: 'colt' },
      { t: 'say', lines: [['dono', 'Que fazeis, soltando o jumentinho?', 'Mc 11:5'], ['@', 'O Senhor precisa dele.', 'Mc 11:3'], ['dono', '…Então levem. Que Deus os acompanhe.']] },
      { t: 'escort', o: 'Leve o jumentinho até Jesus', npc: 'colt', to: 'jesus', r: 3.5, animal: 1 },
      { t: 'collect', o: 'Corte ramos de palmeira para a estrada', n: 6, item: 'ramo', r: 14, palms: 1 },
      { t: 'say', lines: [['', 'Tomaram ramos de palmeiras, e saíram-lhe ao encontro, e clamavam: Hosana!', 'Jo 12:13']] },
    ],
  },
  {
    id: 'cantaro', qid: 'ceia', need: 'seguidor', giver: 'jesus', title: 'O homem do cântaro', lead: 180, refs: 'Mc 14:12-16',
    stages: [
      { t: 'say', lines: [['jesus', 'Ide à cidade, e um homem, que leva um cântaro de água, vos encontrará; segui-o.', 'Mc 14:13']] },
      { t: 'go', o: 'Vá ao tanque de Siloé, ao sul da cidade', at: ['siloe', 0, 0], r: 4 },
      { t: 'follow', o: 'Siga o homem do cântaro sem perdê-lo de vista', from: ['siloe', 1, 0], to: ['cenaculo', 0, 1], max: 22 },
      { t: 'say', lines: [['@', 'O Mestre diz: Onde está o aposento em que hei de comer a páscoa com os meus discípulos?', 'Mc 14:14'], ['dono', 'Lá em cima. Um cenáculo grande, mobiliado e preparado.', 'Mc 14:15']] },
    ],
  },
  {
    id: 'vigiai', qid: 'getsemani', need: 'seguidor', giver: 'jesus', title: 'Vigiai e orai', lead: 40, refs: 'Mc 14:32-52',
    stages: [
      { t: 'say', lines: [['jesus', 'A minha alma está profundamente triste até a morte; ficai aqui, e vigiai.', 'Mc 14:34']] },
      { t: 'vigil', o: 'Fique acordado: aperte E quando os olhos pesarem', dur: 45 },
      { t: 'say', lines: [['jesus', 'Levantai-vos, vamos; eis que está perto o que me trai.', 'Mc 14:42'], ['', 'Tochas entre as oliveiras. Espadas e varapaus. Judas vem à frente.'], ['', 'Então, deixando-o, todos fugiram.', 'Mc 14:50']] },
      { t: 'escape', o: 'Fuja dos soldados: saia do horto sem ser agarrado', n: 7, safe: 55 },
      { t: 'say', lines: [['', 'Um jovem que o seguia, envolto num lençol, foi agarrado, mas largou o lençol e fugiu nu. Você corre até perder o fôlego.', 'Mc 14:51-52']] },
    ],
  },
  {
    id: 'corrida', qid: 'tumulo', need: 'aberta', giver: 'madalena', title: 'Correram os dois juntos', lead: 60, refs: 'Jo 20:1-10',
    stages: [
      { t: 'say', lines: [['madalena', 'Levaram o Senhor do sepulcro, e não sabemos onde o puseram.', 'Jo 20:2'], ['', 'Pedro e João saem correndo. Você também.']] },
      { t: 'race', o: 'Corra até o sepulcro no jardim (chegue antes de Pedro)', to: ['jardim', 0, 1.5], rivals: [['joaoz', 7.2], ['pedro', 5.9]] },
      { t: 'say', lines: [['', 'A pedra está removida. Os lençóis estão ali, e o lenço dobrado à parte.', 'Jo 20:5-7'], ['', 'E viu, e creu.', 'Jo 20:8']] },
    ],
  },
  {
    id: 'cento53', qid: 'tiberiades', need: 'seguidor', giver: 'pedro', title: 'Cento e cinquenta e três', lead: 120, refs: 'Jo 21:1-14',
    stages: [
      { t: 'say', lines: [['pedro', 'Vou pescar.', 'Jo 21:3'], ['tome', 'Também nós vamos contigo.', 'Jo 21:3']] },
      { t: 'boat', o: 'Reme mar adentro', to: 'deep', crew: ['pedro', 'tome', 'joaoz'] },
      { t: 'say', lines: [['', 'A noite inteira, nada. De manhã, um homem na praia.'], ['', 'Lançai a rede para a banda direita do barco, e achareis.', 'Jo 21:6']] },
      { t: 'mash', o: 'Puxe a rede (aperte E sem parar)', n: 30, label: 'Peixes', fish: 153 },
      { t: 'say', lines: [['joaoz', 'É o Senhor!', 'Jo 21:7']] },
      { t: 'boat', o: 'Leve o barco até a praia, onde há brasas acesas', to: 'shore', crew: ['pedro', 'tome', 'joaoz'] },
      { t: 'say', lines: [['jesus', 'Vinde, comei.', 'Jo 21:12']] },
    ],
  },
];
export const missionEvent = M => { const evs = EVENTS.filter(e => e.qid === M.qid); if (!evs.length) return null; return M.ev === -1 ? evs[evs.length - 1] : evs[Math.min(evs.length - 1, M.ev || 0)]; };

// diálogo do convite (Lc 9:57-62)
export const INVITE = [
  ['@', 'Senhor, seguir-te-ei para onde quer que fores.', 'Lc 9:57'],
  ['jesus', 'As raposas têm covis, e as aves do céu, ninhos; mas o Filho do Homem não tem onde reclinar a cabeça.', 'Lc 9:58'],
];
export const INVITE2 = [
  ['jesus', 'Segue-me.', 'Lc 9:59'],
  ['jesus', 'Ninguém que lança mão do arado e olha para trás é apto para o Reino de Deus.', 'Lc 9:62'],
  ['', 'Desde esse dia você caminha com o grupo maior que o acompanha de aldeia em aldeia: os Doze, as mulheres que os servem com seus bens, e outros discípulos. Um dia ele enviará setenta e dois deles, dois a dois.', 'Lc 8:1-3; 10:1'],
];
export const SEVENTY = {
  send: [['jesus', 'A seara é realmente grande, mas os trabalhadores são poucos. Ide; eis que vos mando como cordeiros ao meio de lobos.', 'Lc 10:2-3'], ['jesus', 'Em qualquer casa onde entrardes, dizei primeiro: Paz seja nesta casa.', 'Lc 10:5'], ['', 'Ele põe você ao lado de Eleazar, um galileu de poucas palavras. Sem bolsa, sem alforje, sem sandálias de reserva.', 'Lc 10:4']],
  peace: [['@', 'Paz seja nesta casa.', 'Lc 10:5'], ['anfitriao', 'E paz contigo. Entrem, comam do que houver. Minha mãe está doente, lá dentro.']],
  heal: [['@', 'O Reino de Deus é chegado a vós.', 'Lc 10:9'], ['', 'Vocês impõem as mãos e oram. A febre cede. A velha senhora se senta e pede água.']],
  reject: [['', 'Ninguém os recebe. Portas se fecham. Alguém atira uma pedra.'], ['eleazar', 'Ele disse o que fazer.', 'Lc 10:10']],
  dust: [['@', 'Até o pó da vossa cidade, que se nos pegou, sacudimos sobre vós. Sabei, contudo, isto: já o Reino de Deus é chegado a vós.', 'Lc 10:11']],
  back: [['@', 'Senhor, pelo teu nome, até os demônios se nos submetem.', 'Lc 10:17'], ['jesus', 'Eu via Satanás, como raio, cair do céu.', 'Lc 10:18'], ['jesus', 'Mas não vos alegreis porque se vos sujeitem os espíritos; alegrai-vos antes por estar o vosso nome escrito nos céus.', 'Lc 10:20']],
};
