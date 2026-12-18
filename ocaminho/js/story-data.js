/* aparências aleatórias (usadas também nos dados das missões) */
const LOOKPAL = {
  robe: ['#8b6b4a', '#6f5b45', '#9c7d55', '#5f6b55', '#7a5a3a', '#a68a64', '#5b4d3c', '#846c56', '#6d7d8a', '#93734f', '#b49a74', '#704d3b', '#7d4a3a', '#5a6a7a'],
  cover: ['#e8dcc0', '#d9c9a5', '#c9b48e', '#efe6d0', '#b8a07a', '#a88a6a'],
  veil: ['#b85a4a', '#5a6e9a', '#d0b070', '#8a5a7a', '#e0d0b0', '#6a8a6a', '#a8704a'],
  skin: ['#c58c5c', '#b07a4c', '#d09a6a', '#a66e42', '#bd8657'], hair: ['#2a1d14', '#3b2a1c', '#1c1410', '#5a4030', '#7a7470'],
};
function randLook(seed, o) {
  const r = i => hsh(seed, i, 99), pick = (a, i) => a[(r(i) * a.length) | 0];
  const f = o && o.f != null ? o.f : r(1) < .42, kid = o && o.kid != null ? o.kid : r(2) < .14;
  const L = { robe: pick(LOOKPAL.robe, 3), skin: pick(LOOKPAL.skin, 4), hair: pick(LOOKPAL.hair, 5), f, kid };
  if (f) L.veil = pick(LOOKPAL.veil, 6); else { if (r(7) < .7) L.cover = pick(LOOKPAL.cover, 8); L.beard = !kid; }
  if (r(9) < .35) L.sash = pick(['#a5523a', '#c9b27a', '#4a6a8a', '#6a4a2a'], 10);
  if (!f && !kid && r(11) < .12) L.staff = 1;
  L.hs = f ? (r(12) < .6 ? 'longo' : 'preso') : ['curto', 'curto', 'cacheado', 'longo'][(r(12) * 4) | 0];
  if (L.beard && r(13) < .35) L.bs = 'curta';
  if (!kid) { if (r(14) < .28) L.build = 1; L.h = [.95, 1, 1, 1.05][(r(15) * 4) | 0]; }
  return L;
}

'use strict';
/* ===================== O Caminho — personagens, eventos, relatos ===================== */
const LOOKS = {
  jesus: { robe: '#efe6d2', mantle: '#9a3b32', sash: '#c9b27a', skin: '#b98358', hair: '#3a2618', beard: 1, long: 1 },
  viajante: { robe: '#a08a6a', cover: '#cdbb98', skin: '#b98358', hair: '#3a2618', beard: 1, staff: 1 },
  batista: { robe: '#8a6a3e', sash: '#5a3d22', skin: '#a8703f', hair: '#24170e', beard: 1, long: 1, wild: 1 },
  pedro: { robe: '#6e5a3e', mantle: '#4f6b78', skin: '#b07a4c', hair: '#5a5450', beard: 1, beardc: '#77716b' },
  andre: { robe: '#7a6a4a', sash: '#a5523a', skin: '#b5804f', hair: '#3a2a1c', beard: 1 },
  tiago: { robe: '#5c6e3c', skin: '#b07a4c', hair: '#2a1d14', beard: 1, cover: '#d9c9a5' },
  joaoz: { robe: '#3f6a8a', skin: '#c58c5c', hair: '#3b2a1c' },
  filipe: { robe: '#8a5a3a', skin: '#b5804f', hair: '#2a1d14', beard: 1 },
  natanael: { robe: '#6a7a5a', skin: '#a66e42', hair: '#1c1410', beard: 1, cover: '#e8dcc0' },
  mateus: { robe: '#5a3f6a', sash: '#c9a54a', skin: '#c58c5c', hair: '#2a1d14', beard: 1 },
  tome: { robe: '#5a5f66', skin: '#b07a4c', hair: '#2a1d14', beard: 1 },
  tiagoa: { robe: '#7d6b52', skin: '#b5804f', hair: '#3b2a1c', beard: 1 },
  tadeu: { robe: '#66563f', skin: '#a66e42', hair: '#2a1d14', beard: 1, cover: '#c9b48e' },
  simao: { robe: '#7a3d33', skin: '#b07a4c', hair: '#1c1410', beard: 1 },
  judas: { robe: '#7b6a2b', sash: '#3a3a3a', skin: '#c58c5c', hair: '#1c1410', beard: 1, bag: 1 },
  maria: { robe: '#e8e0d0', mantle: '#3a5c8c', veil: '#3a5c8c', skin: '#c58c5c', hair: '#2a1d14', f: 1 },
  jose: { robe: '#7a5a3a', cover: '#d9c9a5', skin: '#b07a4c', hair: '#3a2a1c', beard: 1, staff: 1 },
  madalena: { robe: '#e0d0b0', veil: '#9b3a4a', skin: '#c58c5c', hair: '#4a2a1a', f: 1 },
  marta: { robe: '#a07040', veil: '#d9c9a5', skin: '#b07a4c', hair: '#2a1d14', f: 1 },
  mariab: { robe: '#5a7a6a', veil: '#e8dcc0', skin: '#c58c5c', hair: '#2a1d14', f: 1 },
  lazaro: { robe: '#d8d0c0', skin: '#b5804f', hair: '#3a2a1c', beard: 1 },
  fariseu: { robe: '#e7dcc0', mantle: '#ebe6da', sash: '#2c4a8a', cover: '#f0ead8', band: '#2c4a8a', skin: '#c58c5c', hair: '#666', beard: 1 },
  escriba: { robe: '#c9b48e', mantle: '#e7dcc0', cover: '#e8e0cc', band: '#2c4a8a', skin: '#b5804f', hair: '#444', beard: 1 },
  sacerdote: { robe: '#f4f0e6', sash: '#8a2a5a', cover: '#f4f0e6', band: '#c9a54a', skin: '#c58c5c', hair: '#555', beard: 1 },
  caifas: { robe: '#f4f0e6', mantle: '#3a4a8a', sash: '#c9a54a', cover: '#f4f0e6', band: '#c9a54a', skin: '#c58c5c', hair: '#888', beard: 1 },
  soldado: { robe: '#9b2f2a', sash: '#5a4030', helm: 1, skin: '#c89a70', hair: '#3a2a1c', spear: 1 },
  centuriao: { robe: '#9b2f2a', mantle: '#6a1f1a', helm: 1, crest: 1, skin: '#d0a078', hair: '#3a2a1c' },
  pilatos: { robe: '#f2eee4', mantle: '#6a2a6a', skin: '#d8aa80', hair: '#5a4030' },
  anjo: { robe: '#ffffff', mantle: '#f2e8c4', skin: '#ead0aa', hair: '#e6cf90', angel: 1 },
  pastor: { robe: '#8a6a4a', cover: '#d9c9a5', skin: '#b07a4c', hair: '#2a1d14', beard: 1, staff: 1 },
  abiel: { robe: '#7a5d42', cover: '#cdb994', skin: '#a8703f', hair: '#3a2a1c', beard: 1, staff: 1 },
  zebedeu: { robe: '#5d4c3a', cover: '#d9c9a5', skin: '#a8703f', hair: '#8a8580', beard: 1, beardc: '#a09a94' },
  zaqueu: { robe: '#7a4a8a', sash: '#c9a54a', skin: '#c58c5c', hair: '#2a1d14', beard: 1, small: 1 },
  bartimeu: { robe: '#6a5a4a', cover: '#8a7a6a', skin: '#a66e42', hair: '#555', beard: 1, staff: 1 },
  cego: { robe: '#7a6a58', cover: '#9a8a74', skin: '#b07a4c', hair: '#2a1d14', beard: 1 },
  leproso: { robe: '#9a948a', cover: '#b8b2a6', skin: '#c9a88a', hair: '#666', beard: 1 },
  samaritana: { robe: '#8a4a3a', veil: '#d0a85a', skin: '#c58c5c', hair: '#2a1d14', f: 1 },
  viuva: { robe: '#3a3430', veil: '#2a2420', skin: '#b5804f', hair: '#777', f: 1 },
  cleopas: { robe: '#6a7058', cover: '#cfc0a0', skin: '#b07a4c', hair: '#4a3a2a', beard: 1, staff: 1 },
  jose_ar: { robe: '#e9e0cc', mantle: '#4a5a3a', sash: '#c9a54a', skin: '#c58c5c', hair: '#888', beard: 1 },
  nicodemos: { robe: '#e7dcc0', mantle: '#5a4a6a', cover: '#f0ead8', band: '#2c4a8a', skin: '#c58c5c', hair: '#999', beard: 1 },
  cireneu: { robe: '#a06a3a', skin: '#6a4028', hair: '#1c1410', beard: 1 },
  mestre: { robe: '#e9dcc0', mantle: '#8a4a2a', sash: '#c9a54a', skin: '#c58c5c', hair: '#555', beard: 1 },
  jairo: { robe: '#d9ccb0', mantle: '#3a5a7a', cover: '#efe6d0', skin: '#c58c5c', hair: '#555', beard: 1 },
  mulher: { robe: '#6a5a6a', veil: '#4a3a4a', skin: '#b5804f', hair: '#2a1d14', f: 1 },
  legiao: { robe: '#5a5048', skin: '#9a6a42', hair: '#1c1410', beard: 1, wild: 1, long: 1 },
  rico: { robe: '#7a2a5a', mantle: '#c9a54a', sash: '#e0c060', skin: '#d0a078', hair: '#2a1d14', beard: 1 },
  mendigo: { robe: '#8a7a62', skin: '#a66e42', hair: '#555', beard: 1 },
  menino: { robe: '#a58a64', skin: '#c58c5c', hair: '#2a1d14', kid: 1 },
  menina: { robe: '#c9a0a0', skin: '#c58c5c', hair: '#2a1d14', kid: 1, f: 1 },
};
const SPK = {
  jesus: { n: 'Jesus' }, viajante: { n: 'Viajante' }, batista: { n: 'João Batista' }, pedro: { n: 'Simão Pedro' }, andre: { n: 'André' }, tiago: { n: 'Tiago' },
  joaoz: { n: 'João, filho de Zebedeu' }, filipe: { n: 'Filipe' }, natanael: { n: 'Natanael' }, mateus: { n: 'Mateus' }, tome: { n: 'Tomé' },
  tiagoa: { n: 'Tiago, filho de Alfeu' }, tadeu: { n: 'Tadeu' }, simao: { n: 'Simão, o zelote' }, judas: { n: 'Judas Iscariotes' },
  maria: { n: 'Maria, mãe de Jesus' }, jose: { n: 'José' }, madalena: { n: 'Maria Madalena' }, marta: { n: 'Marta' }, mariab: { n: 'Maria de Betânia' }, lazaro: { n: 'Lázaro' },
  fariseu: { n: 'Fariseu' }, escriba: { n: 'Escriba' }, sacerdote: { n: 'Sacerdote' }, caifas: { n: 'Caifás' }, soldado: { n: 'Soldado' }, centuriao: { n: 'Centurião' },
  pilatos: { n: 'Pôncio Pilatos' }, anjo: { n: 'Anjo do Senhor' }, pastor: { n: 'Pastor' }, abiel: { n: 'Abiel, seu pai' }, zebedeu: { n: 'Zebedeu' },
  zaqueu: { n: 'Zaqueu' }, bartimeu: { n: 'Bartimeu' }, cego: { n: 'O cego de nascença' }, samaritana: { n: 'Mulher samaritana' }, viuva: { n: 'Viúva' },
  cleopas: { n: 'Cleopas' }, jose_ar: { n: 'José de Arimateia' }, nicodemos: { n: 'Nicodemos' }, cireneu: { n: 'Simão de Cirene' }, mestre: { n: 'Mestre-sala' },
  jairo: { n: 'Jairo' }, mulher: { n: 'Mulher na multidão' }, legiao: { n: 'O homem dos sepulcros' }, rico: { n: 'Homem rico' }, mendigo: { n: 'Lázaro, o mendigo' },
  menino: { n: 'Rapaz' }, menina: { n: 'Menina' }, leproso: { n: 'Leproso' },
  ladrao1: { n: 'Um dos malfeitores' }, ladrao2: { n: 'O outro malfeitor' }, servo: { n: 'Servo' },
};
for (let i = 0; i < 10; i++) SPK['povo' + i] = { n: 'Alguém na multidão' };
const DISC = ['pedro', 'andre', 'tiago', 'joaoz', 'filipe', 'natanael', 'mateus', 'tome', 'tiagoa', 'tadeu', 'simao', 'judas'];
const ACTS = [
  { n: 'Prólogo', t: 'Uma noite em Belém' },
  { n: 'Ato I', t: 'A voz no deserto' },
  { n: 'Ato II', t: 'O Reino na Galileia' },
  { n: 'Ato III', t: 'Pão e tempestade' },
  { n: 'Ato IV', t: 'A subida a Jerusalém' },
  { n: 'Ato V', t: 'A semana' },
  { n: 'Ato VI', t: 'O primeiro dia' },
];

/* Harmonia dos Evangelhos: cada evento com suas referências nos quatro livros */
const EVENTS = [
  { id: 'zacarias', t: 'O anúncio a Zacarias', r: 'Lc 1:5-25', s: 'No templo, o anjo Gabriel anuncia ao sacerdote Zacarias que Isabel, já idosa, terá um filho: João.' },
  { id: 'anunciacao', t: 'A anunciação a Maria', r: 'Lc 1:26-38', s: 'Gabriel visita Maria em Nazaré: ela conceberá pelo Espírito Santo e dará à luz Jesus. “Cumpra-se em mim segundo a tua palavra.”' },
  { id: 'jose', t: 'O sonho de José', r: 'Mt 1:18-25', s: 'Um anjo diz a José que não tema receber Maria: o menino será chamado Jesus, porque salvará o seu povo dos seus pecados.' },
  { id: 'nascimento', t: 'O nascimento em Belém', r: 'Lc 2:1-7', s: 'Por causa do recenseamento, José e Maria vão a Belém. Não havia lugar na hospedaria: o menino é deitado numa manjedoura.' },
  { id: 'pastores', t: 'O anúncio aos pastores', r: 'Lc 2:8-20', s: 'Anjos anunciam aos pastores o nascimento do Salvador. Eles vão depressa e encontram o menino, como lhes fora dito.' },
  { id: 'magos', t: 'A visita dos magos', r: 'Mt 2:1-12', s: 'Magos do Oriente seguem a estrela até Belém e oferecem ouro, incenso e mirra.' },
  { id: 'egito', t: 'A fuga para o Egito', r: 'Mt 2:13-23', s: 'Avisado em sonho, José foge com Maria e o menino para o Egito; depois da morte de Herodes, vão morar em Nazaré.' },
  { id: 'menino_templo', t: 'O menino de doze anos no templo', r: 'Lc 2:41-52', s: 'Na Páscoa, Jesus fica no templo entre os mestres. “Não sabíeis que me convém tratar dos negócios de meu Pai?”' },
  { id: 'joao_prega', t: 'A pregação de João Batista', r: 'Mt 3:1-12; Mc 1:1-8; Lc 3:1-18; Jo 1:19-28', s: 'No deserto, João prega o arrependimento e anuncia alguém mais poderoso, que batizará com o Espírito Santo.' },
  { id: 'batismo', t: 'O batismo de Jesus', r: 'Mt 3:13-17; Mc 1:9-11; Lc 3:21-22', s: 'O céu se abre, o Espírito desce como pomba e uma voz diz: “Este é o meu Filho amado.”' },
  { id: 'tentacao', t: 'A tentação no deserto', r: 'Mt 4:1-11; Mc 1:12-13; Lc 4:1-13', s: 'Quarenta dias de jejum. A cada tentação Jesus responde com a Escritura: “Nem só de pão viverá o homem.”' },
  { id: 'cordeiro', t: '“Eis o Cordeiro de Deus”', r: 'Jo 1:29-51', s: 'João aponta Jesus; André, Simão, Filipe e Natanael começam a segui-lo. “Vinde e vede.”' },
  { id: 'cana', t: 'A água em vinho em Caná', r: 'Jo 2:1-11', s: 'Numa festa de casamento, seis talhas de água se tornam o melhor vinho. O primeiro dos sinais.' },
  { id: 'templo1', t: 'A primeira purificação do templo', r: 'Jo 2:13-25', s: 'Com um chicote de cordas, Jesus expulsa os vendedores: “Não façais da casa de meu Pai casa de negócio.”' },
  { id: 'nicodemos', t: 'Nicodemos de noite', r: 'Jo 3:1-21', s: '“Necessário vos é nascer de novo.” “Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito.”' },
  { id: 'samaritana', t: 'A mulher samaritana', r: 'Jo 4:1-42', s: 'Junto ao poço de Jacó, Jesus oferece água viva a uma samaritana. Muitos em Sicar creem.' },
  { id: 'oficial', t: 'O filho do oficial do rei', r: 'Jo 4:46-54', s: 'Em Caná, Jesus diz ao oficial: “Vai, o teu filho vive.” Na mesma hora, em Cafarnaum, o menino é curado.' },
  { id: 'nazare', t: 'Rejeitado em Nazaré', r: 'Mt 13:53-58; Mc 6:1-6; Lc 4:16-30', s: 'Na sinagoga, Jesus lê Isaías: “Hoje se cumpriu esta Escritura.” Furiosos, querem lançá-lo do monte.' },
  { id: 'pesca', t: 'A pesca maravilhosa e o chamado', r: 'Mt 4:18-22; Mc 1:16-20; Lc 5:1-11', s: 'Depois de uma noite sem nada, as redes quase se rompem. “Doravante serás pescador de homens.”' },
  { id: 'sinagoga_caf', t: 'Autoridade na sinagoga de Cafarnaum', r: 'Mc 1:21-28; Lc 4:31-37', s: 'Um espírito imundo grita na sinagoga; Jesus o repreende. “Que nova doutrina é esta?”' },
  { id: 'sogra', t: 'A sogra de Pedro', r: 'Mt 8:14-17; Mc 1:29-34; Lc 4:38-41', s: 'Jesus toma-a pela mão e a febre a deixa. Ao pôr do sol, a cidade inteira se junta à porta.' },
  { id: 'leproso', t: 'A cura de um leproso', r: 'Mt 8:1-4; Mc 1:40-45; Lc 5:12-16', s: '“Se quiseres, podes tornar-me limpo.” Jesus o toca: “Quero; sê limpo.”' },
  { id: 'paralitico', t: 'O paralítico descido pelo telhado', r: 'Mt 9:1-8; Mc 2:1-12; Lc 5:17-26', s: 'Quatro amigos abrem o teto. “Filho, perdoados estão os teus pecados… levanta-te e anda.”' },
  { id: 'mateus', t: 'O chamado de Mateus', r: 'Mt 9:9-13; Mc 2:13-17; Lc 5:27-32', s: 'O cobrador de impostos deixa tudo. “Não vim chamar os justos, mas os pecadores.”' },
  { id: 'betesda', t: 'O paralítico de Betesda', r: 'Jo 5:1-18', s: 'Doente havia 38 anos, ouve num sábado: “Levanta-te, toma o teu leito e anda.”' },
  { id: 'espigas', t: 'O Senhor do sábado', r: 'Mt 12:1-14; Mc 2:23-3:6; Lc 6:1-11', s: 'Os discípulos colhem espigas no sábado. “O sábado foi feito por causa do homem.”' },
  { id: 'doze', t: 'A escolha dos Doze', r: 'Mt 10:1-4; Mc 3:13-19; Lc 6:12-16', s: 'Depois de uma noite em oração, Jesus escolhe doze, a quem chama apóstolos.' },
  { id: 'sermao', t: 'O Sermão do Monte', r: 'Mt 5:1-7:29; Lc 6:17-49', s: 'As bem-aventuranças, o sal e a luz, o amor aos inimigos, a casa sobre a rocha.' },
  { id: 'pai_nosso', t: 'O Pai Nosso', r: 'Mt 6:9-13; Lc 11:1-4', s: 'Jesus ensina a orar: “Pai nosso, que estás nos céus, santificado seja o teu nome.”' },
  { id: 'centuriao', t: 'O servo do centurião', r: 'Mt 8:5-13; Lc 7:1-10', s: '“Dize somente uma palavra.” Jesus se admira: nem em Israel achou tanta fé.' },
  { id: 'naim', t: 'O filho da viúva de Naim', r: 'Lc 7:11-17', s: 'Diante de um cortejo fúnebre, Jesus se compadece: “Jovem, eu te digo: levanta-te.”' },
  { id: 'pecadora', t: 'A mulher que muito amou', r: 'Lc 7:36-50', s: 'Na casa de Simão, uma mulher lava os pés de Jesus com lágrimas. “Os seus muitos pecados lhe são perdoados.”' },
  { id: 'mulheres', t: 'As mulheres que o seguiam', r: 'Lc 8:1-3', s: 'Maria Madalena, Joana, Susana e muitas outras serviam a Jesus com os seus bens.' },
  { id: 'semeador', t: 'A parábola do semeador', r: 'Mt 13:1-23; Mc 4:1-20; Lc 8:4-15', s: 'A semente cai à beira do caminho, entre pedras, entre espinhos e em boa terra.' },
  { id: 'tempestade', t: 'A tempestade acalmada', r: 'Mt 8:23-27; Mc 4:35-41; Lc 8:22-25', s: '“Cala-te, aquieta-te!” O vento cessa. “Quem é este, que até o vento e o mar lhe obedecem?”' },
  { id: 'gadareno', t: 'O endemoninhado gadareno', r: 'Mt 8:28-34; Mc 5:1-20; Lc 8:26-39', s: '“Legião é o meu nome.” Os espíritos entram nos porcos; o homem, liberto, anuncia na Decápolis.' },
  { id: 'jairo', t: 'A filha de Jairo e a mulher do fluxo', r: 'Mt 9:18-26; Mc 5:21-43; Lc 8:40-56', s: '“Filha, a tua fé te salvou.” E à menina: “Talita cumi” — menina, levanta-te.' },
  { id: 'envio', t: 'O envio dos Doze', r: 'Mt 10:5-42; Mc 6:7-13; Lc 9:1-6', s: 'Jesus envia os doze, dois a dois, sem bolsa nem alforje, a pregar e curar.' },
  { id: 'joao_morte', t: 'A morte de João Batista', r: 'Mt 14:1-12; Mc 6:14-29; Lc 9:7-9', s: 'Num banquete de Herodes, João é decapitado na prisão. Seus discípulos o sepultam e vão contar a Jesus.' },
  { id: 'cinco_mil', t: 'A multiplicação para cinco mil', r: 'Mt 14:13-21; Mc 6:30-44; Lc 9:10-17; Jo 6:1-15', s: 'Cinco pães e dois peixes alimentam uma multidão. Sobram doze cestos.' },
  { id: 'aguas', t: 'Jesus anda sobre as águas', r: 'Mt 14:22-33; Mc 6:45-52; Jo 6:16-21', s: '“Tende bom ânimo, sou eu.” Pedro anda sobre as águas — até ver o vento.' },
  { id: 'pao_vida', t: '“Eu sou o pão da vida”', r: 'Jo 6:22-71', s: 'Muitos o abandonam. “Senhor, para quem iremos? Tu tens as palavras da vida eterna.”' },
  { id: 'sirofenicia', t: 'A mulher siro-fenícia', r: 'Mt 15:21-28; Mc 7:24-30', s: '“Também os cachorrinhos comem das migalhas.” “Ó mulher, grande é a tua fé!”' },
  { id: 'efata', t: '“Efatá!” — o surdo-mudo', r: 'Mc 7:31-37', s: 'Na Decápolis, Jesus toca os ouvidos e a língua de um surdo: “Abre-te!”' },
  { id: 'quatro_mil', t: 'A multiplicação para quatro mil', r: 'Mt 15:32-39; Mc 8:1-10', s: 'Sete pães e alguns peixinhos; sobram sete cestos.' },
  { id: 'cego_betsaida', t: 'O cego de Betsaida', r: 'Mc 8:22-26', s: '“Vejo os homens como árvores que andam.” Ao segundo toque, vê tudo claramente.' },
  { id: 'confissao', t: 'A confissão de Pedro', r: 'Mt 16:13-28; Mc 8:27-9:1; Lc 9:18-27', s: '“Tu és o Cristo, o Filho do Deus vivo.” E Jesus anuncia pela primeira vez a sua morte.' },
  { id: 'transfig', t: 'A transfiguração', r: 'Mt 17:1-13; Mc 9:2-13; Lc 9:28-36', s: 'No monte, o rosto de Jesus resplandece; Moisés e Elias aparecem. “Este é o meu Filho amado; a ele ouvi.”' },
  { id: 'menino_monte', t: 'O menino liberto ao pé do monte', r: 'Mt 17:14-21; Mc 9:14-29; Lc 9:37-43', s: '“Eu creio, Senhor! Ajuda a minha incredulidade.”' },
  { id: 'imposto', t: 'A moeda na boca do peixe', r: 'Mt 17:24-27', s: 'Em Cafarnaum, Pedro pesca um peixe com um estáter na boca para pagar o imposto do templo.' },
  { id: 'maior', t: 'Quem é o maior?', r: 'Mt 18:1-5; Mc 9:33-37; Lc 9:46-48', s: 'Jesus põe uma criança no meio deles: quem se humilha como ela é o maior no Reino.' },
  { id: 'setenta', t: 'O envio dos setenta', r: 'Lc 10:1-24', s: 'Setenta e dois discípulos vão adiante dele, dois a dois. Voltam cheios de alegria.' },
  { id: 'samaritano', t: 'A parábola do bom samaritano', r: 'Lc 10:25-37', s: '“Quem é o meu próximo?” — “O que usou de misericórdia.” “Vai, e faze da mesma maneira.”' },
  { id: 'marta', t: 'Marta e Maria', r: 'Lc 10:38-42', s: '“Marta, Marta, estás ansiosa com muitas coisas; uma só é necessária.”' },
  { id: 'adultera', t: 'A mulher surpreendida em adultério', r: 'Jo 8:1-11', s: '“Aquele que está sem pecado atire a primeira pedra.” “Vai, e não peques mais.”' },
  { id: 'cego_nascenca', t: 'O cego de nascença', r: 'Jo 9:1-41', s: '“Vai, lava-te no tanque de Siloé.” “Uma coisa sei: eu era cego e agora vejo.”' },
  { id: 'bom_pastor', t: '“Eu sou o bom pastor”', r: 'Jo 10:1-42', s: 'O bom pastor dá a vida pelas ovelhas; elas ouvem a sua voz.' },
  { id: 'ovelha', t: 'A ovelha perdida', r: 'Mt 18:12-14; Lc 15:1-7', s: 'O pastor deixa as noventa e nove e procura a perdida até achá-la.' },
  { id: 'dracma', t: 'A dracma perdida', r: 'Lc 15:8-10', s: 'Uma mulher acende a candeia, varre a casa e procura com cuidado até achar a moeda.' },
  { id: 'prodigo', t: 'O filho pródigo', r: 'Lc 15:11-32', s: 'O pai vê o filho de longe, corre, abraça-o e faz festa: “estava perdido e foi achado.”' },
  { id: 'rico_lazaro', t: 'O rico e Lázaro', r: 'Lc 16:19-31', s: 'Um mendigo à porta de um rico; depois da morte, os destinos se invertem.' },
  { id: 'dez_leprosos', t: 'Os dez leprosos', r: 'Lc 17:11-19', s: 'Dez são curados; só um volta para agradecer — e era samaritano.' },
  { id: 'fariseu_publicano', t: 'O fariseu e o publicano', r: 'Lc 18:9-14', s: '“Ó Deus, sê propício a mim, pecador!” Este desceu justificado para casa.' },
  { id: 'criancas', t: 'Jesus abençoa as crianças', r: 'Mt 19:13-15; Mc 10:13-16; Lc 18:15-17', s: '“Deixai vir a mim as crianças… porque dos tais é o Reino de Deus.”' },
  { id: 'jovem_rico', t: 'O jovem rico', r: 'Mt 19:16-30; Mc 10:17-31; Lc 18:18-30', s: '“Vende tudo o que tens, dá aos pobres, e vem e segue-me.” Ele se retira triste.' },
  { id: 'lazaro', t: 'A ressurreição de Lázaro', r: 'Jo 11:1-57', s: '“Eu sou a ressurreição e a vida.” Jesus chora. “Lázaro, vem para fora!”' },
  { id: 'bartimeu', t: 'O cego Bartimeu', r: 'Mt 20:29-34; Mc 10:46-52; Lc 18:35-43', s: '“Filho de Davi, tem misericórdia de mim!” “Vai, a tua fé te salvou.”' },
  { id: 'zaqueu', t: 'Zaqueu', r: 'Lc 19:1-10', s: '“Hoje me convém pousar em tua casa.” O Filho do Homem veio buscar e salvar o perdido.' },
  { id: 'uncao', t: 'A unção em Betânia', r: 'Mt 26:6-13; Mc 14:3-9; Jo 12:1-11', s: 'Maria derrama nardo puro sobre Jesus. “Ela fez uma boa obra para comigo.”' },
  { id: 'entrada', t: 'A entrada triunfal', r: 'Mt 21:1-11; Mc 11:1-11; Lc 19:28-44; Jo 12:12-19', s: 'Montado num jumentinho, Jesus entra em Jerusalém sob ramos e hosanas — e chora sobre a cidade.' },
  { id: 'figueira', t: 'A figueira sem fruto', r: 'Mt 21:18-22; Mc 11:12-14, 20-25', s: 'A figueira cheia de folhas e sem frutos seca. “Tende fé em Deus.”' },
  { id: 'templo2', t: 'A purificação do templo', r: 'Mt 21:12-17; Mc 11:15-19; Lc 19:45-48', s: '“A minha casa será chamada casa de oração para todas as nações.”' },
  { id: 'cesar', t: '“Dai a César”', r: 'Mt 22:15-22; Mc 12:13-17; Lc 20:20-26', s: '“De quem é esta imagem?” “Dai a César o que é de César, e a Deus o que é de Deus.”' },
  { id: 'viuva', t: 'A oferta da viúva', r: 'Mc 12:41-44; Lc 21:1-4', s: 'Duas pequenas moedas: ela deu mais do que todos, porque deu tudo o que tinha.' },
  { id: 'monte_oliveiras', t: 'O sermão no monte das Oliveiras', r: 'Mt 24:1-51; Mc 13:1-37; Lc 21:5-38', s: '“O céu e a terra passarão, mas as minhas palavras não hão de passar.” Vigiai.' },
  { id: 'virgens', t: 'As dez virgens', r: 'Mt 25:1-13', s: 'Cinco prudentes levam azeite; cinco não. “Vigiai, pois não sabeis o dia nem a hora.”' },
  { id: 'talentos', t: 'Os talentos', r: 'Mt 25:14-30; Lc 19:11-27', s: '“Muito bem, servo bom e fiel. Sobre o pouco foste fiel, sobre muito te colocarei.”' },
  { id: 'a_mim', t: '“A mim o fizestes”', r: 'Mt 25:31-46', s: '“Tive fome e me destes de comer… quando o fizestes a um destes pequeninos, a mim o fizestes.”' },
  { id: 'judas_trato', t: 'O acordo de Judas', r: 'Mt 26:14-16; Mc 14:10-11; Lc 22:3-6', s: 'Judas vai aos principais sacerdotes e combina entregá-lo por trinta moedas de prata.' },
  { id: 'ceia', t: 'A última ceia', r: 'Mt 26:17-30; Mc 14:12-26; Lc 22:7-38; Jo 13:21-30', s: '“Isto é o meu corpo… este cálice é a nova aliança no meu sangue. Fazei isto em memória de mim.”' },
  { id: 'lava_pes', t: 'O lava-pés', r: 'Jo 13:1-17', s: 'O Mestre se cinge com uma toalha e lava os pés dos discípulos: “Dei-vos o exemplo.”' },
  { id: 'caminho', t: '“Eu sou o caminho”', r: 'Jo 14:1-17:26', s: '“Não se turbe o vosso coração.” A promessa do Consolador e a oração por todos os que haviam de crer.' },
  { id: 'getsemani', t: 'A agonia no Getsêmani', r: 'Mt 26:36-46; Mc 14:32-42; Lc 22:39-46', s: '“Não seja como eu quero, mas como tu queres.” Os discípulos dormem de tristeza.' },
  { id: 'prisao', t: 'A prisão', r: 'Mt 26:47-56; Mc 14:43-52; Lc 22:47-53; Jo 18:1-12', s: 'Um beijo, tochas e espadas. Jesus cura a orelha de Malco. Todos fogem.' },
  { id: 'sinedrio', t: 'Diante do Sinédrio', r: 'Mt 26:57-68; Mc 14:53-65; Lc 22:66-71; Jo 18:12-24', s: '“És tu o Cristo?” — “Eu o sou.” Rasgam as vestes e o condenam.' },
  { id: 'negacao', t: 'A negação de Pedro', r: 'Mt 26:69-75; Mc 14:66-72; Lc 22:54-62; Jo 18:15-27', s: 'Três vezes Pedro nega conhecê-lo. O galo canta; o Senhor olha para ele.' },
  { id: 'herodes', t: 'Diante de Herodes', r: 'Lc 23:6-12', s: 'Herodes quer ver um sinal; Jesus nada responde. Vestem-no de roupa resplandecente, por zombaria.' },
  { id: 'pilatos', t: 'Diante de Pilatos', r: 'Mt 27:11-26; Mc 15:1-15; Lc 23:1-25; Jo 18:28-19:16', s: '“O meu reino não é deste mundo.” A multidão escolhe Barrabás. “Eis o homem!”' },
  { id: 'cireneu', t: 'Simão de Cirene leva a cruz', r: 'Mt 27:32; Mc 15:21; Lc 23:26-31', s: 'Um homem que vinha do campo é obrigado a carregar a cruz atrás de Jesus.' },
  { id: 'crucificacao', t: 'A crucificação', r: 'Mt 27:33-56; Mc 15:22-41; Lc 23:32-49; Jo 19:17-37', s: '“Pai, perdoa-lhes.” “Hoje estarás comigo no paraíso.” “Está consumado.”' },
  { id: 'sepultamento', t: 'O sepultamento', r: 'Mt 27:57-66; Mc 15:42-47; Lc 23:50-56; Jo 19:38-42', s: 'José de Arimateia e Nicodemos o depositam num sepulcro novo, no jardim. Rolam a pedra.' },
  { id: 'ressurreicao', t: 'O túmulo vazio', r: 'Mt 28:1-15; Mc 16:1-8; Lc 24:1-12; Jo 20:1-10', s: '“Não está aqui, porque ressuscitou.” Os lençóis ficaram dobrados no sepulcro.' },
  { id: 'madalena', t: 'Aparição a Maria Madalena', r: 'Mc 16:9-11; Jo 20:11-18', s: '“Maria!” — “Raboni!” Ela corre a anunciar: “Vi o Senhor.”' },
  { id: 'emaus', t: 'O caminho de Emaús', r: 'Mc 16:12-13; Lc 24:13-35', s: 'Reconhecido no partir do pão. “Não ardia o nosso coração enquanto nos falava pelo caminho?”' },
  { id: 'aparicao', t: '“Paz seja convosco”', r: 'Lc 24:36-49; Jo 20:19-23', s: 'Ele aparece aos discípulos, mostra as mãos e os pés, e come diante deles um pedaço de peixe.' },
  { id: 'tome', t: 'Tomé', r: 'Jo 20:24-29', s: '“Senhor meu, e Deus meu!” “Bem-aventurados os que não viram e creram.”' },
  { id: 'tiberiades', t: 'À beira do mar de Tiberíades', r: 'Jo 21:1-25', s: '153 peixes, brasas e pão. Três vezes: “Tu me amas?” — “Apascenta as minhas ovelhas.”' },
  { id: 'comissao', t: 'A grande comissão', r: 'Mt 28:16-20; Mc 16:15-18', s: '“Ide, fazei discípulos de todas as nações… eu estou convosco todos os dias.”' },
  { id: 'ascensao', t: 'A ascensão', r: 'Mc 16:19-20; Lc 24:50-53', s: 'Perto de Betânia, abençoando-os, foi elevado ao céu. Voltaram a Jerusalém com grande alegria.' },
];

/* Relatos: moradores contam o que você não viu */
const RELATOS = [
  { ev: 'magos', p: 'belem', q: 'jordao', l: ['Minha avó contava: anos atrás vieram magos do Oriente seguindo uma estrela. Pararam bem ali.', 'Trouxeram ouro, incenso e mirra para um menino. Depois o rei Herodes ficou furioso…'] },
  { ev: 'egito', p: 'belem', q: 'jordao', l: ['Dizem que um carpinteiro fugiu de noite para o Egito com a mulher e o filho. Um sonho o avisou.', 'Foi pouco antes de Herodes mandar matar os meninos de Belém. Ainda há mães que choram por eles.'] },
  { ev: 'anunciacao', p: 'nazare', q: 'cana', l: ['Maria, a mãe do Nazareno, é uma mulher de poucas palavras.', 'Mas uma vez contou que um anjo, Gabriel, a visitou aqui mesmo, antes de ela se casar. E ela respondeu: “Eis aqui a serva do Senhor.”'] },
  { ev: 'jose', p: 'nazare', q: 'cana', l: ['José, o carpinteiro, era um homem justo. Quando soube que Maria esperava um filho, quis deixá-la em segredo, sem expô-la.', 'Aí teve um sonho. Um anjo lhe disse que não temesse. Ele obedeceu e a recebeu.'] },
  { ev: 'menino_templo', p: 'jerusalem', q: 'nazare', l: ['Um velho mestre da Lei me contou: anos atrás, um menino de doze anos ficou três dias no templo conversando com os doutores.', 'Todos se admiravam das respostas dele. Quando os pais o acharam, ele disse que precisava estar na casa de seu Pai.'] },
  { ev: 'zacarias', p: 'jerusalem', q: 'nazare', l: ['Conheci o sacerdote Zacarias. Ficou mudo depois de ver um anjo no Santo Lugar!', 'Só voltou a falar quando escreveu numa tabuinha o nome do filho: “João é o seu nome.” Esse menino é o profeta do Jordão.'] },
  { ev: 'templo1', p: 'jerusalem', q: 'pesca', l: ['Na Páscoa, um galileu fez um chicote de cordas e expulsou os cambistas do templo!', '“Destruí este templo, e em três dias o levantarei”, ele disse. Ninguém entendeu.'] },
  { ev: 'nicodemos', p: 'jerusalem', q: 'cafarnaum', l: ['Nicodemos, um dos principais dos fariseus, foi ver o Nazareno escondido, de noite.', 'Voltou repetindo uma frase estranha: “Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito…”'] },
  { ev: 'oficial', p: 'cana', q: 'pesca', l: ['Um oficial do rei veio de Cafarnaum até aqui implorar pelo filho que morria.', 'O Mestre só disse: “Vai, o teu filho vive.” Os servos encontraram o oficial no caminho: o menino sarou naquela mesma hora.'] },
  { ev: 'leproso', p: 'cafarnaum', q: 'mateus', l: ['Você soube do leproso? Ajoelhou-se diante do Mestre: “Se quiseres, podes tornar-me limpo.”', 'E ele o TOCOU. Tocou num leproso! “Quero; sê limpo.” A pele do homem ficou como a de uma criança.'] },
  { ev: 'betesda', p: 'jerusalem', q: 'monte', l: ['No tanque de Betesda havia um homem doente fazia trinta e oito anos.', 'Num sábado, o Nazareno mandou: “Levanta-te, toma o teu leito e anda.” Os fariseus ficaram mais bravos com o sábado do que alegres com a cura.'] },
  { ev: 'espigas', p: 'cafarnaum', q: 'monte', l: ['Os discípulos dele colheram espigas num sábado, ao passar pelas searas. Os fariseus reclamaram.', 'Ele respondeu: “O sábado foi feito por causa do homem, e não o homem por causa do sábado.”'] },
  { ev: 'pecadora', p: 'magdala', q: 'tempestade', l: ['Na casa de Simão, o fariseu, uma mulher conhecida na cidade lavou os pés do Mestre com lágrimas e os enxugou com os cabelos.', 'Simão torceu o nariz. O Mestre disse: “Perdoados lhe são os seus muitos pecados, porque muito amou.”'] },
  { ev: 'mulheres', p: 'magdala', q: 'tempestade', l: ['Muitas mulheres seguem o Mestre: Maria de Magdala, Joana, mulher de Cuza, procurador de Herodes, Susana…', 'Elas sustentam o grupo com os próprios bens. Sem elas, ninguém comeria!'] },
  { ev: 'envio', p: 'betsaida', q: 'cincomil', l: ['O Mestre mandou os doze, de dois em dois, pelas aldeias. Sem bolsa, sem pão, sem dinheiro no cinto.', 'Dois deles passaram por aqui. Pregavam o arrependimento e ungiam os doentes com óleo.'] },
  { ev: 'efata', p: 'gadara', q: 'cesareia', l: ['Trouxeram ao Nazareno um homem surdo, que mal falava. Ele o tirou da multidão, tocou-lhe os ouvidos e suspirou: “Efatá!”', 'Que quer dizer “abre-te”. E o homem falou direitinho!'] },
  { ev: 'quatro_mil', p: 'gadara', q: 'cesareia', l: ['Três dias a multidão ficou com ele aqui na Decápolis, sem comer.', 'Com sete pães ele alimentou quatro mil homens! Sobraram sete cestos.'] },
  { ev: 'cego_betsaida', p: 'betsaida', q: 'cesareia', l: ['Ele levou um cego para fora da aldeia e cuspiu-lhe nos olhos. “Vejo homens como árvores que andam”, disse o cego.', 'Então tocou de novo — e ele passou a ver tudo claramente.'] },
  { ev: 'maior', p: 'cafarnaum', q: 'setenta', l: ['Os discípulos discutiam no caminho quem seria o maior.', 'O Mestre pegou uma criança e a pôs no meio deles: “Quem receber uma criança destas em meu nome, a mim me recebe.”'] },
  { ev: 'imposto', p: 'cafarnaum', q: 'setenta', l: ['O cobrador do imposto do templo perguntou a Pedro se o Mestre não pagava as duas dracmas.', 'Pedro foi pescar, como o Mestre mandou: o primeiro peixe tinha um estáter na boca! Pagou por ele e pelo Mestre.'] },
  { ev: 'dez_leprosos', p: 'fronteira', q: 'samaritano', l: ['Dez leprosos gritaram de longe: “Jesus, Mestre, tem misericórdia de nós!” Ele mandou que fossem mostrar-se aos sacerdotes.', 'No caminho ficaram limpos. Só um voltou, glorificando a Deus em alta voz — e era samaritano.'] },
  { ev: 'adultera', p: 'jerusalem', q: 'lazaro', l: ['Trouxeram ao Nazareno uma mulher pega em adultério, prontos para apedrejá-la.', 'Ele escrevia no chão. Depois disse: “Quem estiver sem pecado, atire a primeira pedra.” Um a um, foram embora, dos mais velhos aos mais novos.'] },
  { ev: 'criancas', p: 'jerico', q: 'uncao', l: ['As mães traziam as crianças para ele tocar, e os discípulos as enxotavam.', 'Ele ficou indignado: “Deixai vir a mim as crianças, e não as impeçais.” E as abençoou, uma por uma.'] },
  { ev: 'jovem_rico', p: 'jerico', q: 'uncao', l: ['Um jovem muito rico correu até o Mestre e ajoelhou-se: “Que farei para herdar a vida eterna?”', 'O Mestre o olhou com amor: “Vende tudo, dá aos pobres, e segue-me.” O moço foi embora triste. Tinha muitas propriedades.'] },
  { ev: 'judas_trato', p: 'jerusalem', q: 'ceia', l: ['Vi um dos homens do Nazareno sair da casa do sumo sacerdote. Contava moedas.', 'Dizem que foram trinta moedas de prata. O preço de um escravo.'] },
  { ev: 'monte_oliveiras', p: 'betania', q: 'ceia', l: ['Sentado no monte das Oliveiras, o Mestre falou de guerras, de sinais, do fim.', '“O céu e a terra passarão, mas as minhas palavras não hão de passar. Vigiai.”'] },
  { ev: 'a_mim', p: 'betania', q: 'ceia', l: ['Ele contou que o Rei separará as pessoas como o pastor separa ovelhas de cabritos.', '“Tive fome e me destes de comer… sempre que o fizestes a um destes meus pequeninos irmãos, a mim o fizestes.”'] },
];

const LINES = {
  galileia: ['O mar está bom de peixe esta semana, graças a Deus.', 'Cuidado com os cobradores de Herodes Antipas. Levam até o sal da mesa.', 'Meu sogro diz que o Messias virá montado num cavalo de guerra. Eu não sei, não…', 'A cevada já está alta. Logo vem a colheita.', 'Em Magdala salgam peixe para vender até em Roma, dizem.', 'Você é de onde? Pelo sotaque, galileu como eu.', 'Os pescadores de Betsaida acordam antes do galo.', 'Paz contigo, viajante. Shalom.'],
  samaria: ['Vocês, judeus, não se dão com a gente. Mas o poço de Jacó é de todos.', 'Nós adoramos neste monte, o Gerizim. Vocês dizem que é em Jerusalém…', 'Aqui em Samaria também esperamos o Messias. Ele nos anunciará todas as coisas.', 'Cuidado na estrada: há salteadores nos desfiladeiros.'],
  judeia: ['Jerusalém fica a duas horas daqui, subindo sempre.', 'O deserto é bonito ao amanhecer. E terrível ao meio-dia.', 'Em Jericó há palmeiras e bálsamo. Os ricos passam o inverno lá.', 'A estrada para Jericó desce muito. E tem ladrões.'],
  jerusalem: ['Na Páscoa a cidade triplica de gente. Não se acha um canto para dormir.', 'Olhe o templo ao sol da manhã! Herodes gastou uma fortuna nele.', 'Os cambistas cobram caro para trocar moeda pagã pela moeda do templo.', 'Os soldados romanos ficam na Fortaleza Antônia, de olho no templo.', 'O sumo sacerdote Caifás mora na parte alta da cidade.'],
  decapolis: ['Aqui é terra de gregos. Criamos porcos, sim — e daí?', 'Vocês, judeus, vêm de barco e nos olham como se fôssemos impuros.', 'Há um louco que vive nos sepulcros. Quebra correntes com as mãos!'],
  fenicia: ['Tiro é cidade de mercadores. Púrpura, vidro, cedro do Líbano.', 'Seu Deus não é o nosso, galileu. Mas ouvi falar do curador.', 'Os navios saem para Chipre com a maré.'],
  soldado: ['Circulando, circulando.', 'Mais um galileu. Não arrume confusão na festa.', 'Ordens do prefeito: nada de ajuntamentos.'],
};
const IDLE = {
  jesus: [['Vinde a mim, todos os que estais cansados e oprimidos, e eu vos aliviarei.', 'Mt 11:28'], ['Buscai primeiro o Reino de Deus e a sua justiça.', 'Mt 6:33'], ['Não andeis ansiosos pelo dia de amanhã.', 'Mt 6:34'], ['Eu sou a luz do mundo; quem me segue não andará em trevas.', 'Jo 8:12'], ['Amai-vos uns aos outros.', 'Jo 13:34'], ['Pedi, e dar-se-vos-á; buscai, e achareis.', 'Mt 7:7'], ['Bem-aventurados os pacificadores.', 'Mt 5:9']],
  pedro: [['Eu era só um pescador, sabe? Ainda sou. Só que agora a rede é outra.'], ['Esse Mestre… às vezes não entendo nada do que ele diz. Mas não consigo sair de perto.'], ['André me arrastou até ele. Devo essa ao meu irmão.']],
  andre: [['Fui eu que levei Simão até ele. A melhor coisa que já fiz.'], ['João Batista apontou para ele: “Eis o Cordeiro de Deus.” Eu nunca esqueci.']],
  joaoz: [['Meu pai Zebedeu ainda resmunga que deixamos o barco. Mas sorri quando conta.'], ['Ele me chama, e meu irmão, de “filhos do trovão”. Acho que merecemos.']],
  tiago: [['Barcos eu sei consertar. Corações, ele é quem conserta.']],
  judas: [['Alguém precisa cuidar da bolsa. Com tanta gente, o dinheiro some.']],
  tome: [['Eu só acredito no que vejo. Pelo menos é o que eu dizia.']],
  maria: [['Fazei tudo o que ele vos disser.', 'Jo 2:5']],
  _: [['Paz seja contigo.'], ['Que o Senhor te guarde no caminho.'], ['Estamos todos esperando para ver o que ele fará.']],
};
const ANIMAL = { sheep: 'Méééé. A ovelha reconhece a sua voz.', pig: 'Os porcos fuçam a terra, indiferentes.', donkey: 'O jumentinho abana as orelhas, paciente.', dove: 'Um arrulho suave.' };
const RUMOR = q => { const Q = QUESTS[q]; return Q && Q.rumor ? Q.rumor : null; };
const MARKS = [
  { t: 'Pastor{inho|inha} em Belém na noite do anúncio', c: () => G.q > 0 },
  { t: 'Batizad{o|a} por João no Jordão', c: () => G.f.batizado },
  { t: 'Deixou as redes para segui-lo', c: () => G.f.seguiu },
  { t: 'Ajudou a abrir o telhado em Cafarnaum', c: () => G.f.telhado },
  { t: 'Andou sobre as águas', c: () => G.f.andou },
  { t: 'Foi um dos setenta e dois enviados', c: () => G.f.setenta },
  { t: 'Parou para socorrer o ferido na estrada de Jericó', c: () => G.f.ajudou },
  { t: 'Deu tudo no gazofilácio, como a viúva', c: () => G.f.deu_tudo },
  { t: 'Confessou-o no pátio do sumo sacerdote', c: () => G.f.confessou },
  { t: 'Negou-o no pátio — e foi restaurad{o|a}', c: () => G.f.negou && G.q > QI('tiberiades') },
  { t: 'Ficou junto à cruz', c: () => G.f.junto_cruz },
  { t: 'Reconheceu-o no partir do pão', c: () => G.q > QI('emaus') },
].map(m => ({ get t() { return fmt(m.t); }, c: m.c }));

/* interações com objetos fixos e dinâmicos */
const USEKIND = {
  well: {
    label: () => G.f.agua ? (G.f.carrega === 'jar' ? 'Já está com o cântaro cheio' : 'Encher o cântaro') : 'Beber água do poço',
    use: async () => {
      if (G.f.agua) { if (G.f.carrega !== 'jar') { G.f.carrega = 'jar'; sfx('agua'); toast('Cântaro cheio. Leve-o à talha.'); } return; }
      sfx('agua'); toast('Água fresca. Você bebe e segue.');
    },
  },
  boat: {
    label: () => 'Pescar com o barco',
    use: async () => {
      const st = curStep(); if (st && st.nofish) { await sayAlone('Agora não é hora de pescar.'); return; }
      const r = await runScene([{ c: [{ t: 'Sair para pescar (5 lances)', go: 1 }, { t: 'Deixar para depois' }] }]);
      if (!LASTCHOICE || !LASTCHOICE.go) return;
      FADE = 1; FADET = 0;
      const n = await GAMES.pesca({ modo: 'livre' });
      G.inv.peixe += n; addTime(120); if (n) toast(`+${n} peixes — venda a um vendedor`); hud(); save();
    },
  },
  fire: { label: () => 'Aquecer-se junto ao fogo', use: async () => { toast('O calor do fogo aquece as mãos.'); } },
};
const USEID = {
  estalagem: {
    label: () => 'Pousar na estalagem (1 denário)', use: async () => {
      if (G.coins < 1) { await sayAlone('O estalajadeiro balança a cabeça: sem denário, sem cama.'); return; }
      G.coins--; FADE = 1; FADET = 0; const h = G.time; addTime(((24 * 60 + 360) - h) % 1440 || 1440); toast('Você descansa até o amanhecer.'); hud(); save();
    },
  },
};
const DYNLABEL = {
  jar: o => (o.full || G.f[o.id]) ? 'Talha cheia' : G.f.carrega === 'jar' ? 'Despejar água na talha' : 'Talha de pedra vazia',
  basket: () => 'Recolher o cesto com sobras', branch: () => 'Pegar ramos de palmeira', fire: () => 'Fogueira', cloths: () => 'Olhar os lençóis',
  table: () => 'Mesa dos cambistas', cage: () => 'Gaiola de pombas', coin: () => 'Moeda', grave: () => 'Sepultura',
};
const DYNUSE = {
  jar: async o => {
    if (o.full || G.f[o.id]) { toast('Esta talha já está cheia até a borda.'); return; }
    if (G.f.carrega !== 'jar') { toast('Tire água do poço primeiro.'); return; }
    o.full = 1; G.f[o.id] = 1; G.f.carrega = null; G.c.talhas = (G.c.talhas || 0) + 1; sfx('agua'); toast(`Talhas cheias: ${G.c.talhas}/6`); hud();
  },
  basket: async o => { G.f[o.id] = 1; DYN.splice(DYN.indexOf(o), 1); G.c.cestos = (G.c.cestos || 0) + 1; sfx('ok'); toast(`Cestos recolhidos: ${G.c.cestos}/12`); },
  branch: async o => { G.f[o.id] = 1; DYN.splice(DYN.indexOf(o), 1); G.c.ramos = (G.c.ramos || 0) + 1; G.f.carrega = 'branch'; sfx('ok'); toast(`Ramos: ${G.c.ramos}/5`); },
  fire: async () => { toast('Brasas acesas. O cheiro de peixe assado.'); },
  cloths: async () => { await sayAlone('Os lençóis de linho estão ali, e o lenço que estivera sobre a cabeça dele, enrolado num lugar à parte.'); },
  table: async () => { await sayAlone('Moedas de toda parte do império, trocadas por siclos de Tiro — com lucro.'); },
  cage: async () => { await sayAlone('Pombas para o sacrifício dos pobres. Vendidas a preço de ouro.'); },
};
function nearestNPC(pred) { let b = null, bd = 1e9; for (const n of NPCS) if (pred(n)) { const d = Math.hypot(n.x - PL.x, n.y - PL.y); if (d < bd) { bd = d; b = [n.x, n.y]; } } return b; }
function nearestDyn(pred) { let b = null, bd = 1e9; for (const o of DYN) if (pred(o)) { const d = Math.hypot(o.x - PL.x, o.y - PL.y); if (d < bd) { bd = d; b = [o.x + .5, o.y + .5]; } } return b; }
const D = (ids, pl, dx = 0, dy = 0, o = {}) => ids.map((id, i) => [id, pl, dx + Math.cos(i * .62 + 1.9) * 2.2, dy + Math.sin(i * .62 + 1.9) * 1.6, Object.assign({ follow: 'jesus', fi: i }, o)]);
const SH = (id, dx = 0, dy = 0) => { const p = PLACES[id], s = p.shore || [p.x, p.y]; return [s[0] + .5 + dx, s[1] + .5 + dy]; };
