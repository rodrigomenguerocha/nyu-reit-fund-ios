/**
 * SYSTEM ASSUMPTIONS, not market data.
 * Nominal cap rate ranges by property type, used as the slider's starting point.
 * They apply to GAAP NOI, which is what the filings give. Brokers quote cap rates on cash NOI, usually a little lower.
 * Everything is editable in the interface. Rationale and sources are in the README.
 */
export interface CapGuide {
  label: string
  low: number
  ref: number
  high: number
  /** How well NOI / cap rate describes this business */
  fit: 'good' | 'limited' | 'none'
  fitNote?: string
}

export const CAP_RATE_GUIDE: Record<string, CapGuide> = {
  office: { label: 'Office', low: 0.07, ref: 0.0825, high: 0.1, fit: 'good' },
  'office-sunbelt': { label: 'Sun Belt trophy office', low: 0.0725, ref: 0.08, high: 0.09, fit: 'good' },
  lifescience: { label: 'Life science', low: 0.06, ref: 0.0725, high: 0.0875, fit: 'good' },
  multifamily: { label: 'Apartments', low: 0.0475, ref: 0.0535, high: 0.0625, fit: 'good' },
  'multifamily-coastal': { label: 'West Coast apartments', low: 0.045, ref: 0.05, high: 0.0575, fit: 'good' },
  sfr: { label: 'Single-family rentals', low: 0.05, ref: 0.055, high: 0.0625, fit: 'good' },
  mh: { label: 'Manufactured housing', low: 0.045, ref: 0.0525, high: 0.0625, fit: 'good' },
  industrial: { label: 'Industrial', low: 0.0475, ref: 0.055, high: 0.065, fit: 'good' },
  'cold-storage': { label: 'Cold storage', low: 0.0475, ref: 0.055, high: 0.065, fit: 'limited', fitNote: 'NOI mixes rent with handling and other warehouse services. This starting point is the one for ordinary warehouses, which is probably too low here and makes the NAV too high.' },
  'shopping-center': { label: 'Shopping centers', low: 0.0575, ref: 0.065, high: 0.0775, fit: 'good' },
  mall: { label: 'Malls and outlets', low: 0.06, ref: 0.07, high: 0.09, fit: 'good' },
  netlease: { label: 'Net lease', low: 0.06, ref: 0.0675, high: 0.0775, fit: 'good' },
  healthcare: { label: 'Healthcare', low: 0.06, ref: 0.07, high: 0.085, fit: 'good' },
  'senior-housing': { label: 'Senior housing', low: 0.055, ref: 0.0625, high: 0.075, fit: 'limited', fitNote: 'Part of NOI comes from running the communities, not from rent, and the market pays up for growth.' },
  snf: { label: 'Skilled nursing and hospitals', low: 0.075, ref: 0.0875, high: 0.105, fit: 'good' },
  hotel: { label: 'Hotels', low: 0.07, ref: 0.0825, high: 0.1, fit: 'limited', fitNote: 'Hotel NOI swings with the season and needs a reserve for furniture and equipment.' },
  storage: { label: 'Self storage', low: 0.05, ref: 0.0555, high: 0.065, fit: 'good' },
  datacenter: { label: 'Data centers', low: 0.045, ref: 0.055, high: 0.07, fit: 'limited', fitNote: 'Much of the value sits in contracted power and projects under construction, which current NOI does not show.' },
  tower: { label: 'Towers and fiber', low: 0.045, ref: 0.055, high: 0.07, fit: 'limited', fitNote: 'The market values these on AFFO multiples. A cap rate is only a cross-check.' },
  gaming: { label: 'Casino net lease', low: 0.065, ref: 0.0725, high: 0.0825, fit: 'good' },
  timber: { label: 'Timberland', low: 0.035, ref: 0.05, high: 0.07, fit: 'limited', fitNote: 'The value is in land and standing timber, not in one quarter of earnings.' },
  farmland: { label: 'Farmland', low: 0.03, ref: 0.0425, high: 0.055, fit: 'limited', fitNote: 'The value is in the land. Annual rent explains only part of the price.' },
  diversified: { label: 'Diversified', low: 0.06, ref: 0.0725, high: 0.09, fit: 'limited', fitNote: 'One cap rate blends property types with different risks.' },
  specialty: { label: 'Specialty', low: 0.06, ref: 0.075, high: 0.095, fit: 'limited', fitNote: 'Revenue includes services and operations on top of rent.' },
  mortgage: { label: 'Mortgage REIT', low: 0, ref: 0, high: 0, fit: 'none', fitNote: 'The portfolio is mortgages, not property. Book value per share is the reference.' },
}

/** Property types on long leases, where straight-line rent makes GAAP NOI differ from cash NOI. */
export const LONG_LEASE = new Set(['office', 'office-sunbelt', 'lifescience', 'industrial', 'shopping-center', 'mall', 'netlease', 'healthcare', 'snf', 'datacenter', 'tower', 'gaming', 'diversified'])

export const guideFor = (key: string): CapGuide => CAP_RATE_GUIDE[key] ?? CAP_RATE_GUIDE.specialty!

/** Slider limits, with room to show the implied cap rate. */
export function sliderBounds(g: CapGuide, implied: number | null): { min: number; max: number } {
  let min = g.low - 0.01
  let max = g.high + 0.01
  if (implied !== null && implied > 0.01 && implied < 0.2) {
    min = Math.min(min, implied - 0.005)
    max = Math.max(max, implied + 0.005)
  }
  const step = 0.0025
  return { min: Math.max(0.02, Math.floor(min / step) * step), max: Math.ceil(max / step) * step }
}
