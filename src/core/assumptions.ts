/**
 * PREMISSAS DO SISTEMA, não dados de mercado.
 * Faixas de cap rate nominal por tipo de imóvel, usadas como ponto de partida do slider.
 * Todas são editáveis na interface. Justificativa e fontes no README.
 */
export interface CapGuide {
  label: string
  low: number
  ref: number
  high: number
  /** O quanto NOI / cap rate descreve bem este negócio */
  fit: 'boa' | 'limitada' | 'não se aplica'
  fitNote?: string
}

export const CAP_RATE_GUIDE: Record<string, CapGuide> = {
  office: { label: 'Escritórios', low: 0.065, ref: 0.0775, high: 0.095, fit: 'boa' },
  'office-sunbelt': { label: 'Escritórios de alto padrão no Sun Belt', low: 0.0625, ref: 0.0725, high: 0.0825, fit: 'boa' },
  lifescience: { label: 'Laboratórios e life science', low: 0.06, ref: 0.0725, high: 0.0875, fit: 'boa' },
  multifamily: { label: 'Apartamentos', low: 0.0475, ref: 0.0535, high: 0.0625, fit: 'boa' },
  'multifamily-coastal': { label: 'Apartamentos na Costa Oeste', low: 0.045, ref: 0.05, high: 0.0575, fit: 'boa' },
  sfr: { label: 'Casas para locação', low: 0.05, ref: 0.055, high: 0.0625, fit: 'boa' },
  mh: { label: 'Comunidades de casas pré-fabricadas', low: 0.045, ref: 0.0525, high: 0.0625, fit: 'boa' },
  industrial: { label: 'Galpões logísticos', low: 0.0475, ref: 0.055, high: 0.065, fit: 'boa' },
  'shopping-center': { label: 'Shopping centers abertos', low: 0.0575, ref: 0.065, high: 0.0775, fit: 'boa' },
  mall: { label: 'Malls e outlets', low: 0.06, ref: 0.07, high: 0.09, fit: 'boa' },
  netlease: { label: 'Net lease', low: 0.06, ref: 0.0675, high: 0.0775, fit: 'boa' },
  healthcare: { label: 'Saúde', low: 0.06, ref: 0.07, high: 0.085, fit: 'boa' },
  'senior-housing': { label: 'Moradia sênior', low: 0.055, ref: 0.0625, high: 0.075, fit: 'limitada', fitNote: 'Parte do NOI vem de operação, não de aluguel, e o mercado paga por crescimento.' },
  snf: { label: 'Enfermagem especializada e hospitais', low: 0.075, ref: 0.0875, high: 0.105, fit: 'boa' },
  hotel: { label: 'Hotéis', low: 0.07, ref: 0.0825, high: 0.1, fit: 'limitada', fitNote: 'O NOI hoteleiro oscila com a estação e exige reserva de reposição de móveis e equipamentos.' },
  storage: { label: 'Self storage', low: 0.05, ref: 0.0555, high: 0.065, fit: 'boa' },
  datacenter: { label: 'Data centers', low: 0.045, ref: 0.055, high: 0.07, fit: 'limitada', fitNote: 'Boa parte do valor está em energia contratada e projetos em obra, que o NOI atual não mostra.' },
  tower: { label: 'Torres e fibra', low: 0.045, ref: 0.055, high: 0.07, fit: 'limitada', fitNote: 'O mercado avalia por múltiplo de AFFO. Cap rate serve só como referência.' },
  gaming: { label: 'Cassinos em net lease', low: 0.065, ref: 0.0725, high: 0.0825, fit: 'boa' },
  timber: { label: 'Florestas', low: 0.035, ref: 0.05, high: 0.07, fit: 'limitada', fitNote: 'O valor está na terra e na madeira em pé, não no resultado do trimestre.' },
  farmland: { label: 'Terras agrícolas', low: 0.03, ref: 0.0425, high: 0.055, fit: 'limitada', fitNote: 'O valor está na terra. O aluguel anual explica só parte do preço.' },
  diversified: { label: 'Diversificado', low: 0.06, ref: 0.0725, high: 0.09, fit: 'limitada', fitNote: 'Um único cap rate mistura tipos de imóvel com riscos diferentes.' },
  specialty: { label: 'Especiais', low: 0.06, ref: 0.075, high: 0.095, fit: 'limitada', fitNote: 'A receita inclui serviços e operação além do aluguel.' },
  mortgage: { label: 'Mortgage REIT', low: 0, ref: 0, high: 0, fit: 'não se aplica', fitNote: 'A carteira é de crédito, não de imóveis. A referência é o valor patrimonial por ação.' },
}

export const guideFor = (key: string): CapGuide => CAP_RATE_GUIDE[key] ?? CAP_RATE_GUIDE.specialty!

/** Limites do controle deslizante, com folga para mostrar o cap rate implícito. */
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
