/**
 * Reads a block/lot address the way guards type it:
 *   "B5 L12", "b5l12", "Blk 5 Lot 12", "Block 5, Lot 12", "5-12", "5/12"
 * Returns { block, lot } (strings) or null when the text is not a block/lot address.
 */
export const parseBlockLot = (text) => {
  const s = String(text || '').toLowerCase().replace(/[.,#]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const labelled = s.match(/\b(?:b|bl|blk|block)\s*(\d+)\s*(?:l|lt|lot)\s*(\d+)\b/);
  if (labelled) return { block: labelled[1], lot: labelled[2] };
  const bare = s.match(/^(\d+)\s*[-/ ]\s*(\d+)$/);
  if (bare) return { block: bare[1], lot: bare[2] };
  return null;
};

/** Block only, e.g. "B5", "Blk 5", "Block 5" → "5". */
export const parseBlockOnly = (text) => {
  const m = String(text || '').toLowerCase().trim().match(/^(?:b|bl|blk|block)\s*\.?\s*(\d+)$/);
  return m ? m[1] : null;
};

/** True when a property (and its resident's name) matches what the guard typed. */
export const propertyMatches = ({ block, lot, street, residentName }, query) => {
  const bl = parseBlockLot(query);
  if (bl) return String(block) === bl.block && String(lot) === bl.lot;
  const b = parseBlockOnly(query);
  if (b) return String(block) === b;
  const q = String(query || '').toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return false;
  const hay = `${block} ${lot} blk ${block} lot ${lot} block ${block} b${block} l${lot} ${street || ''} ${residentName || ''}`.toLowerCase();
  return q.split(' ').every((t) => hay.includes(t));
};
