/** Words that stay in capitals when a name filed in capitals is turned into normal case. */
const KEEP = new Set(['REIT', 'BXP', 'COPT', 'CBL', 'EPR', 'BRT', 'UMH', 'LTC', 'NNN', 'SBA', 'UDR', 'STAG', 'CTO', 'SL', 'NLOP', 'AGNC', 'ACRES', 'MFA', 'TPG', 'KKR', 'W', 'P', 'RLJ', 'PMT', 'VICI', 'NETSTREIT', 'FRP', 'AH', 'II', 'III', 'NYC', 'US', 'USA', 'AG', 'CIM', 'CMCT', 'JBG', 'INVENTRUST', 'TCI', 'ICR', 'LXP', 'IRT', 'NXRT', 'OUTFRONT', 'EQT', 'DLR'])
/** Spellings the filing in capitals cannot tell us. */
const FIX: [RegExp, string][] = [[/^Alexanders$/, "Alexander's"], [/^Mid America /, 'Mid-America '], [/^Eastgroup /, 'EastGroup '], [/^Innsuites /, 'InnSuites '], [/^Nexpoint /, 'NexPoint '], [/^Phillips Edison &$/, 'Phillips Edison & Company']]
const SMALL = new Set(['of', 'and', 'the', 'for', 'in'])

/** "COUSINS PROPERTIES INC" becomes "Cousins Properties"; the legal suffix and state code go away. */
export const displayName = (raw: string): string => FIX.reduce((s, [a, b]) => s.replace(a, b), clean(raw))

function clean(raw: string): string {
  let s = raw.replace(/\s*\/[A-Z]{2,3}\/?\s*$/, '').replace(/\s+/g, ' ').trim()
  for (let i = 0; i < 2; i++) s = s.replace(/,?\s+(inc|corp|corporation|co|company|ltd|l\.?p|llc)\.?$/i, '')
  const letters = s.replace(/[^A-Za-z]/g, '')
  const upper = letters.replace(/[^A-Z]/g, '').length
  if (letters.length < 5 || upper / letters.length < 0.8) return s
  return s.split(' ').map((w, i) => {
    const bare = w.replace(/[^A-Za-z]/g, '')
    if (KEEP.has(bare)) return w
    const l = w.toLowerCase()
    if (i > 0 && SMALL.has(l)) return l
    return l.replace(/(^|[-(.&])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase())
  }).join(' ')
}
