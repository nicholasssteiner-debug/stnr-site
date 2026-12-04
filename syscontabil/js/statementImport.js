// Leitura de extrato para a conciliação (como a importação do AASI).
//
// Formatos:
//  - OFX (extrato do banco ou da fatura do cartão): cada <STMTTRN> vira um item;
//    TRNAMT positivo = entrada (débito na conta), negativo = saída (crédito na conta).
//  - CSV (separador ; , ou tab): por linha, a 1ª data (dd/mm/aaaa ou aaaa-mm-dd), o histórico
//    (1º texto), o documento (opcional) e o valor (o último número). Se houver uma coluna "D"/"C",
//    ela dá o sentido no razão da conta; senão vale o sinal do valor (+ débito, − crédito).
//    Linhas sem data ou sem valor (cabeçalho, "1622;;;;") são ignoradas.
// Retorna itens com valor em centavos no sentido do razão (+ débito / − crédito).

const pad2 = (n) => String(n).padStart(2, '0');

// Decodifica o arquivo: UTF-8 se for válido, senão Windows-1252 (Excel/bancos)
export const decodeFile = (buffer) => {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
    catch { return new TextDecoder('windows-1252').decode(buffer); }
};

const parseDate = (s) => {
    s = String(s || '').trim();
    let m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s);
    if (m) {
        const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
        return `${y}-${pad2(m[2])}-${pad2(m[1])}`;
    }
    m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    return '';
};

// "1.234,56" | "-1234.56" | "R$ 12,00" | "(12,00)" -> centavos; null se não for valor
const parseMoney = (s) => {
    let t = String(s || '').trim().replace(/R\$\s?/i, '').replace(/\s/g, '');
    if (!t) return null;
    let neg = false;
    if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
    if (t.endsWith('-')) { neg = true; t = t.slice(0, -1); }
    if (t.startsWith('-')) { neg = !neg; t = t.slice(1); }
    if (t.startsWith('+')) t = t.slice(1);
    if (!/^[\d.,]+$/.test(t) || !/\d/.test(t)) return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, '');
    const v = Number(t);
    if (!isFinite(v)) return null;
    return Math.round(v * 100) * (neg ? -1 : 1);
};

const parseOFX = (text) => {
    const items = [];
    const blocks = text.split(/<STMTTRN>/i).slice(1);
    for (const raw of blocks) {
        const block = raw.split(/<\/STMTTRN>/i)[0];
        const tag = (name) => (new RegExp(`<${name}>([^<\\r\\n]*)`, 'i').exec(block)?.[1] || '').trim();
        const dt = tag('DTPOSTED');
        const date = /^\d{8}/.test(dt) ? `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}` : '';
        const cents = parseMoney(tag('TRNAMT').replace(',', '.'));
        if (!date || cents === null || cents === 0) continue;
        const memo = tag('MEMO'), name = tag('NAME');
        items.push({
            date, value: cents,
            history: (memo && name && !memo.includes(name) ? `${name} ${memo}` : (memo || name || tag('TRNTYPE'))).slice(0, 200),
            doc: tag('CHECKNUM') || tag('REFNUM'),
            fitid: tag('FITID'),
        });
    }
    return items;
};

const splitCsvLine = (line, sep) => {
    const out = [];
    let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
        else if (ch === sep && !q) { out.push(cur); cur = ''; }
        else cur += ch;
    }
    out.push(cur);
    return out.map(c => c.trim());
};

const parseCSV = (text) => {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    const sample = lines.slice(0, 20).join('\n');
    const sep = sample.includes(';') ? ';' : sample.includes('\t') ? '\t' : ',';
    const items = [];
    for (const line of lines) {
        const cells = splitCsvLine(line, sep);
        const di = cells.findIndex(c => parseDate(c));
        if (di < 0) continue;
        const date = parseDate(cells[di]);
        const dcIdx = cells.findIndex((c, i) => i !== di && /^[DC]$/i.test(c));
        const moneyIdx = cells.map((c, i) => (i !== di && i !== dcIdx && parseMoney(c) !== null && /[.,]\d{2}$|^-?\d+$/.test(c.replace(/\s/g, '')) ? i : -1)).filter(i => i >= 0);
        if (!moneyIdx.length) continue;
        const vi = moneyIdx[moneyIdx.length - 1];
        let cents = parseMoney(cells[vi]);
        if (!cents) continue;
        if (dcIdx >= 0) cents = Math.abs(cents) * (cells[dcIdx].toUpperCase() === 'C' ? -1 : 1);
        const textIdx = cells.findIndex((c, i) => i !== di && i !== vi && i !== dcIdx && /[A-Za-zÀ-ú]/.test(c));
        const docIdx = cells.findIndex((c, i) => i !== di && i !== vi && i !== dcIdx && i !== textIdx && c && c.length <= 20 && /\d/.test(c) && !moneyIdx.slice(0, -1).includes(i));
        items.push({ date, value: cents, history: (textIdx >= 0 ? cells[textIdx] : '').slice(0, 200), doc: docIdx >= 0 ? cells[docIdx] : '' });
    }
    return items;
};

export const parseStatementFile = (text, fileName = '') => {
    const isOfx = /\.ofx$/i.test(fileName) || /<OFX>|<STMTTRN>/i.test(text);
    return { format: isOfx ? 'OFX' : 'CSV', items: isOfx ? parseOFX(text) : parseCSV(text) };
};
