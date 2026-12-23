'use strict';

// Not gövdesinde izin verilen etiketler. Özel düğümler ayrıca işlenir: check (yapılacak), toggle (açılır blok, ilk çocuğu summary), img.
const NOTE_TAGS = new Set(['div', 'p', 'h2', 'h3', 'h4', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'span',
  'ul', 'ol', 'li', 'br', 'blockquote', 'hr', 'pre', 'code', 'aside', 'table', 'thead', 'tbody', 'tr', 'th', 'td']);
const NOTE_COLORS = [['plain', 'Varsayılan'], ['violet', 'Mor'], ['blue', 'Mavi'], ['green', 'Yeşil'],
  ['amber', 'Turuncu'], ['rose', 'Gül'], ['gray', 'Gri']];
const NOTE_ALIGNS = [['left', 'Sola'], ['center', 'Ortala'], ['right', 'Sağa']];
const NOTE_ALIGN_TAGS = new Set(['div', 'p', 'h2', 'h3', 'h4', 'blockquote', 'aside', 'td', 'th']);
// Sayfa simgesi: tek bir emoji (birleşik emojiler dahil).
const NOTE_ICON = /^[\p{Extended_Pictographic}\p{Regional_Indicator}][\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0f]*$/u;

function noteStyle(tag, ink, mark, align) {
  const validColor = key => NOTE_COLORS.some(([color]) => key === color);
  const result = {};
  if (tag === 'span' && validColor(ink)) result.ink = ink;
  if (tag === 'span' && validColor(mark)) result.mark = mark;
  if (NOTE_ALIGN_TAGS.has(tag) && NOTE_ALIGNS.some(([value]) => align === value)) result.align = align;
  return result;
}
function noteIcon(value) {
  const icon = typeof value === 'string' ? value.trim() : '';
  return icon.length <= 16 && NOTE_ICON.test(icon) ? icon : '';
}
if (typeof module !== 'undefined') module.exports = { NOTE_TAGS, NOTE_COLORS, NOTE_ALIGNS, NOTE_ALIGN_TAGS, noteStyle, noteIcon };
