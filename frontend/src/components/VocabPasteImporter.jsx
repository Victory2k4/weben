import React, { useEffect, useMemo, useState } from 'react'
import { parseVocabText } from '../utils/vocabParser'

const SAMPLE_PLACEHOLDER = `resilient (adj.) kiên cường, bền bỉ
implement (v.): thực hiện, triển khai
access (n, v) - sự tiếp cận, truy cập
abandon (v.) /əˈbændən/ từ bỏ
look forward to (phr. v) mong đợi
Ex: I look forward to hearing from you.`

export default function VocabPasteImporter({
  rawText,
  onRawTextChange,
  cards,
  onCardsChange,
  existingTerms = [],
  deduplicate = true,
  onDeduplicateChange,
}) {
  const [showUnparsed, setShowUnparsed] = useState(false)

  const existingKey = useMemo(() => existingTerms.join('\u0001'), [existingTerms])

  const parsedMeta = useMemo(() => {
    if (!rawText.trim()) {
      return { parsedCards: [], unparsedLines: [], duplicateCount: 0 }
    }
    const { cards: parsedCards, unparsedLines, duplicateCount } = parseVocabText(rawText, {
      existingTerms,
      deduplicate,
    })
    return { parsedCards, unparsedLines, duplicateCount }
  }, [rawText, existingKey, deduplicate])

  useEffect(() => {
    onCardsChange(parsedMeta.parsedCards)
  }, [parsedMeta.parsedCards])

  const updateCard = (index, field, value) => {
    onCardsChange(cards.map((c, i) => (i === index ? { ...c, [field]: value } : c)))
  }

  const removeCard = (index) => {
    onCardsChange(cards.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="block text-sm text-white/70">
            Dán danh sách từ (tách tự động, không dùng AI) *
          </label>
          {rawText && (
            <button
              type="button"
              onClick={() => onRawTextChange('')}
              className="text-xs text-white/40 hover:text-white/80 transition-colors"
            >
              Xóa trắng
            </button>
          )}
        </div>
        <textarea
          className="input-field !h-36 resize-y text-sm font-mono leading-relaxed"
          placeholder={SAMPLE_PLACEHOLDER}
          value={rawText}
          onChange={e => onRawTextChange(e.target.value)}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5">
          <p className="text-[11px] text-white/40">
            Hỗ trợ: <span className="text-white/60">word (n., adj, adv) nghĩa</span>,{' '}
            <span className="text-white/60">/phiên âm/</span>,{' '}
            <span className="text-white/60">word - nghĩa</span>,{' '}
            <span className="text-white/60">Ex: ví dụ</span>, Tab, hoặc text dính liền 1 dòng.
          </p>
          <label className="flex items-center gap-1.5 text-xs text-white/60 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-white/20 bg-white/5 text-indigo-500 focus:ring-0"
              checked={deduplicate}
              onChange={e => onDeduplicateChange?.(e.target.checked)}
            />
            Bỏ qua từ trùng
          </label>
        </div>
      </div>

      {/* Status badges */}
      {rawText.trim() && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`px-2.5 py-1 rounded-full border font-medium ${
            cards.length > 0
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-red-500/15 text-red-300 border-red-500/30'
          }`}>
            {cards.length > 0 ? `✓ Tách được ${cards.length} từ` : 'Chưa tách được từ nào'}
          </span>

          {parsedMeta.duplicateCount > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-white/5 text-white/50 border border-white/10">
              ↺ Bỏ qua {parsedMeta.duplicateCount} từ trùng
            </span>
          )}

          {parsedMeta.unparsedLines.length > 0 && (
            <button
              type="button"
              onClick={() => setShowUnparsed(v => !v)}
              className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors"
            >
              ⚠ {parsedMeta.unparsedLines.length} dòng chưa tách được {showUnparsed ? '▲' : '▼'}
            </button>
          )}
        </div>
      )}

      {/* Unparsed lines inspector */}
      {showUnparsed && parsedMeta.unparsedLines.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3 text-xs space-y-1 max-h-28 overflow-y-auto">
          <div className="text-amber-300 font-medium mb-1">Các dòng bị bỏ qua (kiểm tra lại định dạng):</div>
          {parsedMeta.unparsedLines.map((line, idx) => (
            <div key={idx} className="text-amber-200/70 font-mono truncate" title={line}>
              • {line}
            </div>
          ))}
        </div>
      )}

      {/* Live Preview Table */}
      {cards.length > 0 && (
        <div className="border border-white/10 rounded-xl bg-white/[0.02] overflow-hidden">
          <div className="grid grid-cols-12 gap-2 px-3 py-2 bg-white/5 text-[11px] font-medium text-white/50 border-b border-white/10">
            <div className="col-span-3">Từ vựng</div>
            <div className="col-span-2">Loại từ</div>
            <div className="col-span-2">Phiên âm</div>
            <div className="col-span-4">Nghĩa tiếng Việt</div>
            <div className="col-span-1 text-right">Xóa</div>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-white/5">
            {cards.map((card, idx) => (
              <div key={idx} className="px-3 py-2 hover:bg-white/[0.03] transition-colors">
                <div className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={card.term}
                    onChange={e => updateCard(idx, 'term', e.target.value)}
                    className="col-span-3 bg-transparent border border-transparent hover:border-white/15 focus:border-indigo-500/60 focus:bg-white/5 rounded px-1.5 py-1 text-xs text-white font-medium outline-none"
                    placeholder="Từ"
                  />
                  <input
                    type="text"
                    value={card.part_of_speech}
                    onChange={e => updateCard(idx, 'part_of_speech', e.target.value)}
                    className="col-span-2 bg-transparent border border-transparent hover:border-white/15 focus:border-indigo-500/60 focus:bg-white/5 rounded px-1.5 py-1 text-xs text-violet-300 outline-none"
                    placeholder="noun..."
                  />
                  <input
                    type="text"
                    value={card.phonetic}
                    onChange={e => updateCard(idx, 'phonetic', e.target.value)}
                    className="col-span-2 bg-transparent border border-transparent hover:border-white/15 focus:border-indigo-500/60 focus:bg-white/5 rounded px-1.5 py-1 text-xs text-white/50 outline-none"
                    placeholder="/ipa/"
                  />
                  <input
                    type="text"
                    value={card.definition}
                    onChange={e => updateCard(idx, 'definition', e.target.value)}
                    className="col-span-4 bg-transparent border border-transparent hover:border-white/15 focus:border-indigo-500/60 focus:bg-white/5 rounded px-1.5 py-1 text-xs text-indigo-200 outline-none"
                    placeholder="Nghĩa"
                  />
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() => removeCard(idx)}
                      className="text-white/30 hover:text-red-400 text-xs px-1.5 py-0.5 rounded hover:bg-red-500/10 transition-colors"
                      title="Bỏ từ này"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                {card.example_sentence && (
                  <div className="mt-1 pl-1.5 text-[11px] text-white/40 italic truncate" title={card.example_sentence}>
                    Ex: {card.example_sentence}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
