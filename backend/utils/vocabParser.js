/**
 * Pure JavaScript Rule-Based Vocabulary Parser (0% AI)
 * Hỗ trợ nhiều định dạng tiếng Anh phổ biến:
 * - word (n.) nghĩa / word (adj, adv) - nghĩa / word (v): nghĩa
 * - word /ipa/ (pos) nghĩa hoặc word (pos) /ipa/ nghĩa
 * - word n. nghĩa (loại từ viết tắt có dấu chấm không cần ngoặc)
 * - word - nghĩa / word : nghĩa / word = nghĩa / word | nghĩa / word => nghĩa
 * - Tab-separated (Excel, Google Sheets, Quizlet)
 * - Danh sách đánh số (1., 2), -, •) và dòng ví dụ (Ex:, Example:, VD:, Ví dụ:)
 * - Text dài nhiều từ bị dính trên cùng 1 dòng
 */

const POS_MAP = {
  n: 'noun',
  noun: 'noun',
  cn: 'noun',
  un: 'noun',
  'n(c)': 'noun',
  'n(u)': 'noun',
  'n[c]': 'noun',
  'n[u]': 'noun',
  'n.pl': 'noun',
  'pl.n': 'noun',
  v: 'verb',
  vt: 'verb',
  vi: 'verb',
  'v.t': 'verb',
  'v.i': 'verb',
  verb: 'verb',
  'tr.v': 'verb',
  'intr.v': 'verb',
  aux: 'verb',
  'aux.v': 'verb',
  modal: 'verb',
  adj: 'adjective',
  adjective: 'adjective',
  adv: 'adverb',
  adverb: 'adverb',
  prep: 'preposition',
  preposition: 'preposition',
  conj: 'conjunction',
  conjunction: 'conjunction',
  pron: 'pronoun',
  pronoun: 'pronoun',
  phr: 'phrase',
  'phr.v': 'phrase',
  'phr v': 'phrase',
  'phrasal verb': 'phrase',
  'phrasal v': 'phrase',
  pv: 'phrase',
  vp: 'phrase',
  np: 'phrase',
  phrase: 'phrase',
  idiom: 'phrase',
  idm: 'phrase',
  exp: 'phrase',
  expr: 'phrase',
  collocation: 'phrase',
  det: 'determiner',
  art: 'article',
  interj: 'interjection',
  excl: 'interjection',
  num: 'number',
  abbr: 'abbreviation',
};

// Các từ tiếng Việt không dấu phổ biến hay đứng cuối nghĩa, tránh bị gom nhầm vào từ tiếng Anh kế tiếp khi text dính liền 1 dòng
const VI_UNACCENTED_STOPWORDS = new Set([
  'ra', 'cho', 'trong', 'nhau', 'khi', 'va', 'hay', 'hoac', 'nhu', 'la', 'di',
  'bi', 'co', 'con', 'lam', 'noi', 'ngay', 'sau', 'moi', 'rat', 'qua', 've',
  'theo', 'voi', 'tai', 'vi', 'do', 'cua', 'khong', 'duoc', 'nguoi', 'cai',
  'nhung', 'cac', 'mot', 'nha', 'nuoc', 'thoi', 'gian', 'viec', 'cach', 'the',
  'nao', 'sao', 'nay', 'roi', 'chua', 'dang', 'se', 'da', 'cung', 'chi', 'van',
  'ma', 'thi', 'neu', 'nen', 'phai', 'muon', 'thich', 'yeu', 'vui', 'buon',
  'tot', 'xau', 'lon', 'nho', 'cao', 'thap', 'nhanh', 'cham', 'xa', 'gan',
  'cu', 'dung', 'sai', 'du', 'thieu', 'het', 'xong', 'mat', 'them', 'bot',
  'tang', 'giam', 'giu', 'bo', 'mang', 'dua', 'lay', 'mua', 'ban', 'uong',
  'ngu', 'hoc', 'choi', 'xem', 'nghe', 'doc', 'viet', 'hieu', 'quen', 'tin',
  'nghi', 'hoi', 'tra', 'loi', 'giup', 'tim', 'gap', 'goi', 'gui', 'nhan',
  'mo', 'dong', 'bat', 'tat', 'vao', 'xuong', 'len', 'sang', 'de', 'tu', 'den',
  'bang', 'su', 'tinh', 'chat', 'muc', 'hon', 'nhat', 'nhieu', 'it', 'ai', 'gi',
]);

const VIETNAMESE_CHAR_REGEX = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;
const EXAMPLE_LINE_REGEX = /^(?:ex|example|e\.g\.?|vd|ví dụ)\s*[:\-–—]\s*(.+)$/i;
const INLINE_EXAMPLE_REGEX = /(?:\s*[|—–]\s*|\s+-\s+|\s+)(?:ex|example|e\.g\.?|vd|ví dụ)\s*[:]\s*(.+)$/i;
const HEADER_LINE_REGEX = /^(?:unit|lesson|chapter|part|topic|day|week|section|bài|phần|chương|chủ đề|mục)\s+\d+\b/i;
const DIVIDER_LINE_REGEX = /^[\s=\-_~*•·]+$/;
const PHONETIC_REGEX = /\/[^\/\n]{1,60}\//;
const BARE_DOTTED_POS_REGEX = /\s+((?:(?:phr\.?\s*v|phrasal\s+verb|n|v|vt|vi|adj|adv|prep|conj|pron|phr|idm)\.)(?:\s*[,/&;+]\s*(?:phr\.?\s*v|phrasal\s+verb|n|v|vt|vi|adj|adv|prep|conj|pron|phr|idm)\.?)*)(?=\s|$|[:\-–—=|])/i;

function mapSinglePosToken(rawToken) {
  const cleaned = rawToken.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  if (cleaned === 'a.') return 'adjective';
  const normalized = cleaned
    .replace(/\.+$/, '')
    .replace(/\.\s+/g, ' ');
  return POS_MAP[normalized] || null;
}

function normalizePosGroup(innerText) {
  if (!innerText || innerText.length > 40) return null;
  const parts = innerText
    .split(/[,/&;+]+/)
    .map(p => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;

  const mapped = [];
  for (const part of parts) {
    const pos = mapSinglePosToken(part);
    if (!pos) return null;
    if (!mapped.includes(pos)) mapped.push(pos);
  }
  return mapped.join(', ');
}

function isPosGroup(innerText) {
  return normalizePosGroup(innerText) !== null;
}

function normalizeText(rawText) {
  return String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00A0/g, ' ')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/：/g, ':');
}

function stripLeadingMarker(line) {
  return line
    .replace(/^\s*(?:\(\d{1,4}\)|\[\d{1,4}\]|\d{1,4}\s*[\.\)\-:])\s+/, '')
    .replace(/^\s*[-–—•*+➢➤→▪●○◆◇]\s+/, '')
    .trim();
}

function extractInlineExample(definition) {
  const match = definition.match(INLINE_EXAMPLE_REGEX);
  if (!match) return { definition: definition.trim(), example_sentence: '' };
  const def = definition.slice(0, match.index).replace(/[\s;,\-|–—]+$/, '').trim();
  const ex = match[1].trim();
  if (!def) return { definition: definition.trim(), example_sentence: '' };
  return { definition: def, example_sentence: ex };
}

function extractPhonetic(str) {
  const match = str.match(PHONETIC_REGEX);
  if (!match) return { text: str.trim(), phonetic: '' };
  const phonetic = match[0].trim();
  const text = (str.slice(0, match.index) + ' ' + str.slice(match.index + phonetic.length))
    .replace(/\s+/g, ' ')
    .trim();
  return { text, phonetic };
}

function findPosParentheses(line) {
  const matches = [];
  const regex = /\(([^()\n]{1,40})\)/g;
  let m;
  while ((m = regex.exec(line)) !== null) {
    const pos = normalizePosGroup(m[1]);
    if (pos) {
      matches.push({
        index: m.index,
        end: m.index + m[0].length,
        raw: m[0],
        inner: m[1],
        pos,
      });
    }
  }
  return matches;
}

/**
 * Tách 1 dòng dài chứa nhiều mục từ vựng bị dính liền nhau
 */
function splitInlineEntries(line) {
  if (!line || line.includes('\t')) return [line];

  // 1. Tách các mục đánh số nằm cùng 1 dòng: "1. apple (n.) táo 2. banana (n.) chuối"
  let segments = [line];
  const numberedMatches = line.match(/(?:^|\s)\d{1,4}[\.\)]\s+[A-Za-z]/g);
  if (numberedMatches && numberedMatches.length >= 2) {
    segments = line
      .split(/(?<=\S)\s+(?=\d{1,4}[\.\)]\s+[A-Za-z])/)
      .map(s => s.trim())
      .filter(Boolean);
  }

  // 2. Với mỗi đoạn, nếu có >= 2 cụm (pos) hợp lệ và có từ tiếng Anh đứng trước cụm (pos) sau
  const output = [];
  for (const seg of segments) {
    const posMatches = findPosParentheses(seg);
    if (posMatches.length < 2) {
      output.push(seg);
      continue;
    }

    const splitPoints = [0];
    let prevEnd = posMatches[0].end;

    for (let i = 1; i < posMatches.length; i++) {
      const curr = posMatches[i];
      let prefix = seg.slice(prevEnd, curr.index);

      // Giữ lại phiên âm /.../ nếu nằm ngay trước (pos)
      const trailingIpa = prefix.match(/\s*(\/[^\/\n]{1,60}\/)\s*$/);
      const prefixWithoutIpa = trailingIpa
        ? prefix.slice(0, prefix.length - trailingIpa[0].length)
        : prefix;

      // Quét ngược các token từ cuối prefixWithoutIpa để tìm cụm từ tiếng Anh
      const maxTokens = curr.pos.includes('phrase') ? 5 : 3;
      const trimmedRight = prefixWithoutIpa.replace(/\s+$/, '');
      const tokenMatches = [...trimmedRight.matchAll(/\S+/g)];

      let termStartInPrefix = null;
      let collected = 0;

      for (let t = tokenMatches.length - 1; t >= 0 && collected < maxTokens; t--) {
        const tok = tokenMatches[t];
        const word = tok[0];

        // Dừng nếu token kết thúc bằng dấu câu (thuộc nghĩa của từ trước)
        if (/[.;,!?|•–—:)]$/.test(word)) break;

        // Dừng nếu có ký tự tiếng Việt hoặc không phải từ tiếng Anh hợp lệ
        if (VIETNAMESE_CHAR_REGEX.test(word)) break;
        if (!/^[A-Za-z][A-Za-z'’-]*$/.test(word)) break;

        const lower = word.toLowerCase();
        // Nếu đã lấy ít nhất 1 từ tiếng Anh mà từ trước đó là stopword tiếng Việt không dấu -> dừng
        if (collected > 0 && VI_UNACCENTED_STOPWORDS.has(lower)) break;
        // Nếu từ đầu tiên gặp phải (ngay trước POS) vẫn có thể là từ tiếng Anh trùng chữ (như "can", "ban", "mat", "do", "bat", "bo"...)
        // nên chỉ áp dụng stopword từ token thứ 2 trở đi!

        termStartInPrefix = tok.index;
        collected++;

        // Nếu token này viết hoa chữ cái đầu (VD: "Resilient (adj.)") và không phải chữ cái "I" đứng giữa cụm, thường là đầu từ mới
        if (/^[A-Z]/.test(word) && word !== 'I') {
          break;
        }
      }

      if (collected > 0 && termStartInPrefix !== null) {
        const beforeTerm = prefixWithoutIpa.slice(0, termStartInPrefix).trim();
        if (beforeTerm.length > 0) {
          splitPoints.push(prevEnd + termStartInPrefix);
          prevEnd = curr.end;
        }
      }
    }

    for (let i = 0; i < splitPoints.length; i++) {
      const start = splitPoints[i];
      const end = i + 1 < splitPoints.length ? splitPoints[i + 1] : seg.length;
      const chunk = seg.slice(start, end).replace(/[;,\s]+$/, '').trim();
      if (chunk) output.push(chunk);
    }
  }

  return output;
}

function cleanDefinition(str) {
  return str
    .replace(/^\s*(?:=>|->|→|[:\-–—=|])\s*/, '')
    .replace(/[;\s]+$/, '')
    .trim();
}

function cleanTerm(str) {
  return str
    .replace(/[\s:\-–—=|,]+$/, '')
    .replace(/^\s*["'“”]+|["'“”]+\s*$/g, '')
    .trim();
}

function parseTabLine(line) {
  const cols = line.split('\t').map(c => c.trim());
  if (cols.length < 2 || !cols[0]) return null;

  let termRaw = cols[0];
  let phonetic = '';
  let part_of_speech = '';
  let definition = '';
  let example_sentence = '';

  // Kiểm tra term có sẵn /ipa/ hoặc (pos) không
  const posInTerm = findPosParentheses(termRaw);
  if (posInTerm.length > 0) {
    part_of_speech = posInTerm[0].pos;
    termRaw = (termRaw.slice(0, posInTerm[0].index) + ' ' + termRaw.slice(posInTerm[0].end)).trim();
  }
  const ipaInTerm = extractPhonetic(termRaw);
  if (ipaInTerm.phonetic) {
    phonetic = ipaInTerm.phonetic;
    termRaw = ipaInTerm.text;
  }

  if (cols.length === 2) {
    definition = cols[1];
  } else if (cols.length === 3) {
    const col1Pos = normalizePosGroup(cols[1].replace(/^\(|\)$/g, ''));
    if (PHONETIC_REGEX.test(cols[1])) {
      phonetic = phonetic || cols[1];
      definition = cols[2];
    } else if (col1Pos) {
      part_of_speech = part_of_speech || col1Pos;
      definition = cols[2];
    } else {
      definition = cols[1];
      example_sentence = cols[2];
    }
  } else if (cols.length === 4) {
    const col1Pos = normalizePosGroup(cols[1].replace(/^\(|\)$/g, ''));
    const col2Pos = normalizePosGroup(cols[2].replace(/^\(|\)$/g, ''));
    if (col1Pos && PHONETIC_REGEX.test(cols[2])) {
      part_of_speech = part_of_speech || col1Pos;
      phonetic = phonetic || cols[2];
      definition = cols[3];
    } else {
      phonetic = phonetic || cols[1];
      part_of_speech = part_of_speech || col2Pos || cols[2];
      definition = cols[3];
    }
  } else {
    phonetic = phonetic || cols[1];
    part_of_speech = part_of_speech || normalizePosGroup(cols[2].replace(/^\(|\)$/g, '')) || cols[2];
    definition = cols[3];
    example_sentence = cols[4] || '';
  }

  const term = cleanTerm(termRaw);
  definition = cleanDefinition(definition);
  if (!term || !definition) return null;

  return { term, phonetic, part_of_speech, definition, example_sentence };
}

function parseSingleLine(cleanedLine) {
  // Strategy 1: Tab-separated
  if (cleanedLine.includes('\t')) {
    return parseTabLine(cleanedLine);
  }

  // Strategy 2: Có loại từ trong ngoặc: word [ipa] (pos) [ipa] [sep] definition
  const posMatches = findPosParentheses(cleanedLine);
  if (posMatches.length > 0) {
    const firstPos = posMatches[0];
    const beforePos = cleanedLine.slice(0, firstPos.index).trim();
    const afterPos = cleanedLine.slice(firstPos.end).trim();

    if (beforePos && afterPos) {
      let phonetic = '';
      const beforeIpa = extractPhonetic(beforePos);
      let term = cleanTerm(beforeIpa.text);
      if (beforeIpa.phonetic) phonetic = beforeIpa.phonetic;

      let defRaw = afterPos;
      // Kiểm tra phiên âm nằm ngay sau (pos)
      const afterLeadingIpa = defRaw.match(/^(\/[^\/\n]{1,60}\/)\s*(.*)$/);
      if (afterLeadingIpa) {
        if (!phonetic) phonetic = afterLeadingIpa[1].trim();
        defRaw = afterLeadingIpa[2];
      }

      defRaw = cleanDefinition(defRaw);
      const { definition, example_sentence } = extractInlineExample(defRaw);

      if (term && definition) {
        return {
          term,
          phonetic,
          part_of_speech: firstPos.pos,
          definition,
          example_sentence,
        };
      }
    }
  }

  // Strategy 2b: Loại từ viết tắt có dấu chấm không cần ngoặc: "apple n. quả táo", "implement v. thực hiện"
  const barePosMatch = cleanedLine.match(BARE_DOTTED_POS_REGEX);
  if (barePosMatch && barePosMatch.index > 0) {
    const beforePos = cleanedLine.slice(0, barePosMatch.index).trim();
    const afterPos = cleanedLine.slice(barePosMatch.index + barePosMatch[0].length).trim();
    const normalizedPos = normalizePosGroup(barePosMatch[1]);
    if (normalizedPos && beforePos && afterPos && !VIETNAMESE_CHAR_REGEX.test(beforePos)) {
      const beforeIpa = extractPhonetic(beforePos);
      const term = cleanTerm(beforeIpa.text);
      let phonetic = beforeIpa.phonetic;
      let defRaw = afterPos;
      const afterLeadingIpa = defRaw.match(/^(\/[^\/\n]{1,60}\/)\s*(.*)$/);
      if (afterLeadingIpa) {
        if (!phonetic) phonetic = afterLeadingIpa[1].trim();
        defRaw = afterLeadingIpa[2];
      }
      const { definition, example_sentence } = extractInlineExample(cleanDefinition(defRaw));
      if (term && definition) {
        return {
          term,
          phonetic,
          part_of_speech: normalizedPos,
          definition,
          example_sentence,
        };
      }
    }
  }

  // Bỏ qua tiêu đề chương nếu không có POS (VD: "Unit 1: Environment")
  if (HEADER_LINE_REGEX.test(cleanedLine)) {
    return null;
  }

  // Strategy 3: Phiên âm làm dấu ngăn cách: "word /ipa/ nghĩa"
  const ipaSepMatch = cleanedLine.match(/^(.+?)\s+(\/[^\/\n]{1,60}\/)\s*(?:=>|->|→|[:\-–—=|])?\s*(.+)$/);
  if (ipaSepMatch) {
    const term = cleanTerm(ipaSepMatch[1]);
    const phonetic = ipaSepMatch[2].trim();
    const { definition, example_sentence } = extractInlineExample(cleanDefinition(ipaSepMatch[3]));
    if (term && definition && !VIETNAMESE_CHAR_REGEX.test(term)) {
      return { term, phonetic, part_of_speech: '', definition, example_sentence };
    }
  }

  // Strategy 4: Dấu ngăn cách rõ ràng (=>, ->, →, :, =, |, " - ", " – ", " — ")
  const sepPatterns = [
    /^(.+?)\s*(?:=>|->|→)\s*(.+)$/,
    /^(.+?)\s*:\s*(.+)$/,
    /^(.+?)\s*=\s*(.+)$/,
    /^(.+?)\s*\|\s*(.+)$/,
    /^(.+?)\s+[-–—]\s+(.+)$/,
    /^(.+?)\s*[–—]\s*(.+)$/,
  ];

  for (const regex of sepPatterns) {
    const m = cleanedLine.match(regex);
    if (m) {
      const leftIpa = extractPhonetic(m[1]);
      let term = cleanTerm(leftIpa.text);
      let phonetic = leftIpa.phonetic;
      let part_of_speech = '';
      let rightRaw = m[2].trim();

      // Kiểm tra nếu đầu phần nghĩa có (pos) hoặc pos. (VD: "apple: (n.) quả táo" hoặc "apple - n. quả táo")
      const rightPosParen = rightRaw.match(/^\(([^()\n]{1,40})\)\s*(.*)$/);
      if (rightPosParen && isPosGroup(rightPosParen[1])) {
        part_of_speech = normalizePosGroup(rightPosParen[1]);
        rightRaw = cleanDefinition(rightPosParen[2]);
      } else {
        const rightBarePos = rightRaw.match(/^((?:phr\.?\s*v|n|v|vt|vi|adj|adv|prep|conj|pron|phr|idm)\.)\s+(.+)$/i);
        if (rightBarePos && isPosGroup(rightBarePos[1])) {
          part_of_speech = normalizePosGroup(rightBarePos[1]);
          rightRaw = cleanDefinition(rightBarePos[2]);
        }
      }

      const { definition, example_sentence } = extractInlineExample(cleanDefinition(rightRaw));
      if (term && definition) {
        return { term, phonetic, part_of_speech, definition, example_sentence };
      }
    }
  }

  // Strategy 4b: Dấu gạch ngang không khoảng trắng (chỉ khi bên phải có tiếng Việt để không tách nhầm từ ghép "well-known")
  const tightDash = cleanedLine.match(/^([A-Za-z][A-Za-z0-9\s'’]*?)-(.+)$/);
  if (tightDash && VIETNAMESE_CHAR_REGEX.test(tightDash[2])) {
    const term = cleanTerm(tightDash[1]);
    const { definition, example_sentence } = extractInlineExample(cleanDefinition(tightDash[2]));
    if (term && definition) {
      return { term, phonetic: '', part_of_speech: '', definition, example_sentence };
    }
  }

  // Strategy 5: Không có POS và không có dấu ngăn cách, tách theo ranh giới tiếng Anh -> tiếng Việt có dấu
  if (VIETNAMESE_CHAR_REGEX.test(cleanedLine)) {
    const tokens = [...cleanedLine.matchAll(/\S+/g)];
    let firstViIndex = -1;
    for (let i = 0; i < tokens.length; i++) {
      if (VIETNAMESE_CHAR_REGEX.test(tokens[i][0])) {
        firstViIndex = i;
        break;
      }
    }
    if (firstViIndex > 0 && firstViIndex <= 6) {
      const termCandidate = cleanedLine.slice(0, tokens[firstViIndex].index).trim();
      const defCandidate = cleanedLine.slice(tokens[firstViIndex].index).trim();
      if (/^[A-Za-z][A-Za-z0-9\s'’\-]*$/.test(termCandidate) && defCandidate) {
        const { definition, example_sentence } = extractInlineExample(cleanDefinition(defCandidate));
        if (termCandidate && definition) {
          return {
            term: cleanTerm(termCandidate),
            phonetic: '',
            part_of_speech: '',
            definition,
            example_sentence,
          };
        }
      }
    }
  }

  return null;
}

/**
 * Parse raw vocabulary text into structured flashcard entries without AI.
 * @param {string} rawText
 * @param {{ existingTerms?: string[] | Set<string>, deduplicate?: boolean }} [options]
 */
function parseVocabText(rawText, options = {}) {
  const { existingTerms = [], deduplicate = true } = options;
  const normalized = normalizeText(rawText);
  const rawLines = normalized.split('\n');

  const existingSet = new Set(
    Array.from(existingTerms, t => String(t || '').trim().toLowerCase()).filter(Boolean)
  );
  const seenSet = new Set();

  const cards = [];
  const unparsedLines = [];
  let duplicateCount = 0;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed || DIVIDER_LINE_REGEX.test(trimmed)) continue;

    // Kiểm tra dòng ví dụ cho thẻ ngay phía trên
    const exMatch = trimmed.match(EXAMPLE_LINE_REGEX);
    if (exMatch && cards.length > 0) {
      const lastCard = cards[cards.length - 1];
      lastCard.example_sentence = lastCard.example_sentence
        ? `${lastCard.example_sentence} / ${exMatch[1].trim()}`
        : exMatch[1].trim();
      continue;
    }

    // Tách dòng dài chứa nhiều từ dính liền nhau (nếu có)
    const chunks = splitInlineEntries(trimmed);

    for (const chunk of chunks) {
      const cleaned = stripLeadingMarker(chunk);
      if (!cleaned || DIVIDER_LINE_REGEX.test(cleaned)) continue;

      const parsed = parseSingleLine(cleaned);
      if (!parsed) {
        unparsedLines.push(chunk);
        continue;
      }

      const key = parsed.term.toLowerCase();
      if (deduplicate && (existingSet.has(key) || seenSet.has(key))) {
        duplicateCount++;
        continue;
      }

      seenSet.add(key);
      cards.push(parsed);
    }
  }

  return {
    cards,
    unparsedLines,
    duplicateCount,
  };
}

module.exports = {
  parseVocabText,
  normalizePosGroup,
  isPosGroup,
};
