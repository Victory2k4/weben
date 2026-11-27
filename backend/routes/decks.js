const express = require('express');
const { query, pool } = require('../db/setup');
const { authMiddleware } = require('../middleware/auth');
const { parseVocabText } = require('../utils/vocabParser');

const router = express.Router();
router.use(authMiddleware);

function sanitizeCards(cards, { existingTerms = [], deduplicate = true } = {}) {
  const existingSet = new Set(
    existingTerms.map(t => String(t || '').trim().toLowerCase()).filter(Boolean)
  );
  const seenSet = new Set();
  const cleaned = [];
  let duplicateCount = 0;

  for (const c of cards || []) {
    const term = String(c?.term || '').trim();
    const definition = String(c?.definition || '').trim();
    if (!term || !definition) continue;

    const key = term.toLowerCase();
    if (deduplicate && (existingSet.has(key) || seenSet.has(key))) {
      duplicateCount++;
      continue;
    }

    seenSet.add(key);
    cleaned.push({
      term,
      phonetic: String(c?.phonetic || '').trim(),
      part_of_speech: String(c?.part_of_speech || '').trim(),
      definition,
      example_sentence: String(c?.example_sentence || '').trim(),
    });
  }

  return { cards: cleaned, duplicateCount };
}

// GET /api/decks – list user's decks with card count
router.get('/', async (req, res) => {
  try {
    const result = await query(`
      SELECT d.*,
        COUNT(c.id)::int AS card_count,
        COALESCE(SUM(CASE WHEN p.status = 'mastered' THEN 1 ELSE 0 END), 0)::int AS mastered_count
      FROM decks d
      LEFT JOIN cards c ON c.deck_id = d.id
      LEFT JOIN user_card_progress p ON p.card_id = c.id AND p.user_id = $1
      WHERE d.user_id = $1
      GROUP BY d.id
      ORDER BY d.created_at DESC
    `, [req.userId]);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/decks – create deck
router.post('/', async (req, res) => {
  const { title, description = '', color = '#6366f1' } = req.body;
  if (!title) return res.status(400).json({ error: 'Title is required' });

  try {
    const result = await query(
      'INSERT INTO decks (user_id, title, description, color) VALUES ($1, $2, $3, $4) RETURNING *',
      [req.userId, title, description, color]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/decks/import – Tạo bộ thẻ từ văn bản dán hoặc danh sách thẻ đã preview (không dùng AI)
router.post('/import', async (req, res) => {
  const { title, rawText, cards: incomingCards, deduplicate = true, color = '#6366f1' } = req.body;
  const hasCards = Array.isArray(incomingCards) && incomingCards.length > 0;
  const hasRawText = typeof rawText === 'string' && rawText.trim().length > 0;

  if (!title || !title.trim() || (!hasCards && !hasRawText)) {
    return res.status(400).json({ error: 'Thiếu tên bộ thẻ hoặc nội dung từ vựng' });
  }

  try {
    let cards = [];
    let unparsedLines = [];
    let duplicateCount = 0;

    if (hasCards) {
      const result = sanitizeCards(incomingCards, { deduplicate });
      cards = result.cards;
      duplicateCount = result.duplicateCount;
    } else {
      const parsed = parseVocabText(rawText, { deduplicate });
      cards = parsed.cards;
      unparsedLines = parsed.unparsedLines;
      duplicateCount = parsed.duplicateCount;
    }

    if (cards.length === 0) {
      return res.status(400).json({
        error: 'Không tách được từ vựng nào. Hãy kiểm tra định dạng (VD: word (n.) nghĩa hoặc word - nghĩa).',
        unparsedLines,
      });
    }

    const client = await pool.connect();
    let deckId;
    try {
      await client.query('BEGIN');
      const deckRes = await client.query(
        'INSERT INTO decks (user_id, title, description, color) VALUES ($1, $2, $3, $4) RETURNING id',
        [req.userId, title.trim(), `Bộ thẻ dán nhanh (${cards.length} từ)`, color]
      );
      deckId = deckRes.rows[0].id;

      for (const c of cards) {
        await client.query(
          'INSERT INTO cards (deck_id, term, phonetic, part_of_speech, definition, example_sentence) VALUES ($1, $2, $3, $4, $5, $6)',
          [deckId, c.term, c.phonetic || '', c.part_of_speech || '', c.definition || '', c.example_sentence || '']
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    res.status(201).json({
      success: true,
      deck_id: deckId,
      count: cards.length,
      duplicateCount,
      unparsedCount: unparsedLines.length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/decks/:id/import – Thêm nhiều từ vào bộ có sẵn (không dùng AI)
router.post('/:id/import', async (req, res) => {
  const { rawText, cards: incomingCards, deduplicate = true } = req.body;
  const deckId = req.params.id;
  const hasCards = Array.isArray(incomingCards) && incomingCards.length > 0;
  const hasRawText = typeof rawText === 'string' && rawText.trim().length > 0;

  if (!hasCards && !hasRawText) {
    return res.status(400).json({ error: 'Thiếu nội dung từ vựng' });
  }

  try {
    const deckRes = await query('SELECT id FROM decks WHERE id = $1 AND user_id = $2', [deckId, req.userId]);
    if (deckRes.rowCount === 0) return res.status(404).json({ error: 'Không tìm thấy bộ từ' });

    let existingTerms = [];
    if (deduplicate) {
      const existingRes = await query('SELECT term FROM cards WHERE deck_id = $1', [deckId]);
      existingTerms = existingRes.rows.map(r => r.term);
    }

    let cards = [];
    let unparsedLines = [];
    let duplicateCount = 0;

    if (hasCards) {
      const result = sanitizeCards(incomingCards, { existingTerms, deduplicate });
      cards = result.cards;
      duplicateCount = result.duplicateCount;
    } else {
      const parsed = parseVocabText(rawText, { existingTerms, deduplicate });
      cards = parsed.cards;
      unparsedLines = parsed.unparsedLines;
      duplicateCount = parsed.duplicateCount;
    }

    if (cards.length === 0) {
      const errorMsg = duplicateCount > 0
        ? `Tất cả ${duplicateCount} từ đều đã có sẵn trong bộ từ này.`
        : 'Không tách được từ vựng nào. Hãy kiểm tra định dạng (VD: word (n.) nghĩa hoặc word - nghĩa).';
      return res.status(400).json({ error: errorMsg, unparsedLines, duplicateCount });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const c of cards) {
        await client.query(
          'INSERT INTO cards (deck_id, term, phonetic, part_of_speech, definition, example_sentence) VALUES ($1, $2, $3, $4, $5, $6)',
          [deckId, c.term, c.phonetic || '', c.part_of_speech || '', c.definition || '', c.example_sentence || '']
        );
      }
      await client.query('COMMIT');
      res.status(201).json({
        success: true,
        count: cards.length,
        duplicateCount,
        unparsedCount: unparsedLines.length,
      });
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// GET /api/decks/:id – get single deck with all cards
router.get('/:id', async (req, res) => {
  try {
    const deckRes = await query(
      'SELECT * FROM decks WHERE id = $1 AND user_id = $2',
      [req.params.id, req.userId]
    );
    const deck = deckRes.rows[0];
    if (!deck) return res.status(404).json({ error: 'Deck not found' });

    const cardsRes = await query(`
      SELECT c.*, p.status, p.next_review_at, p.ease_factor, p.interval, p.repetitions
      FROM cards c
      LEFT JOIN user_card_progress p ON p.card_id = c.id AND p.user_id = $1
      WHERE c.deck_id = $2
      ORDER BY c.created_at ASC
    `, [req.userId, req.params.id]);

    res.json({ ...deck, cards: cardsRes.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/decks/:id – update deck
router.put('/:id', async (req, res) => {
  const { title, description, color } = req.body;
  try {
    const deckRes = await query(
      'SELECT * FROM decks WHERE id = $1 AND user_id = $2',
      [req.params.id, req.userId]
    );
    const deck = deckRes.rows[0];
    if (!deck) return res.status(404).json({ error: 'Deck not found' });

    const result = await query(
      'UPDATE decks SET title = $1, description = $2, color = $3 WHERE id = $4 RETURNING *',
      [title || deck.title, description ?? deck.description, color || deck.color, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/decks/:id
router.delete('/:id', async (req, res) => {
  try {
    const result = await query(
      'DELETE FROM decks WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Deck not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/decks/:id/study – cards due for review today
router.get('/:id/study', async (req, res) => {
  try {
    const deckRes = await query(
      'SELECT * FROM decks WHERE id = $1 AND user_id = $2',
      [req.params.id, req.userId]
    );
    if (!deckRes.rows[0]) return res.status(404).json({ error: 'Deck not found' });

    const cardsRes = await query(`
      SELECT c.*, COALESCE(p.status, 'new') AS status, p.next_review_at, p.ease_factor, p.interval, p.repetitions
      FROM cards c
      LEFT JOIN user_card_progress p ON p.card_id = c.id AND p.user_id = $1
      WHERE c.deck_id = $2
        AND (p.next_review_at IS NULL OR p.next_review_at <= NOW())
        AND COALESCE(p.status, 'new') != 'mastered'
      ORDER BY RANDOM()
      LIMIT 20
    `, [req.userId, req.params.id]);

    res.json(cardsRes.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
