import type { Category } from '../src/core/types.ts'

/**
 * Classificação setorial mantida à mão, no espírito dos setores da Nareit.
 * A lista não decide quem está listado: a ingestão confere cada ticker na SEC, exclui os que saíram
 * e avisa sobre empresas com SIC 6798 que ainda não têm setor aqui.
 */
export interface UniverseEntry { ticker: string; category: Category; sector: string; subsector: string; capKey: string }

const block = (sector: string, subsector: string, capKey: string, tickers: string, category: Category = 'equity'): UniverseEntry[] =>
  tickers.trim().split(/\s+/).map((ticker) => ({ ticker, category, sector, subsector, capKey }))

export const UNIVERSE: UniverseEntry[] = [
  ...block('Escritórios', 'Sun Belt', 'office-sunbelt', 'CUZ HIW'),
  ...block('Escritórios', 'Mercados centrais', 'office', 'BXP VNO KRC DEI SLG PGRE ESRT HPP JBGS'),
  ...block('Escritórios', 'Suburbano e regional', 'office', 'CDP PDM BDN OPI CIO FSP NLOP ONL CMCT'),
  ...block('Escritórios', 'Locação ao governo', 'office', 'DEA PSTL'),
  ...block('Escritórios', 'Life science', 'lifescience', 'ARE'),
  ...block('Residencial', 'Apartamentos, Costa Oeste', 'multifamily-coastal', 'ESS'),
  ...block('Residencial', 'Apartamentos', 'multifamily', 'EQR AVB UDR MAA CPT AIV IRT VRE ELME NXRT CSR BRT CLPR'),
  ...block('Residencial', 'Casas para locação', 'sfr', 'INVH AMH BHM'),
  ...block('Residencial', 'Casas pré-fabricadas', 'mh', 'SUI ELS UMH'),
  ...block('Industrial', 'Logística', 'industrial', 'PLD EGP FR REXR STAG TRNO LXP PLYM ILPT'),
  ...block('Industrial', 'Armazenagem refrigerada', 'industrial', 'LINE COLD'),
  ...block('Industrial', 'Uso especial', 'specialty', 'IIPR'),
  ...block('Varejo', 'Shopping centers abertos', 'shopping-center', 'KIM REG FRT BRX AKR KRG PECO SITC CURB IVT UE WSR BFS WHLR CTO'),
  ...block('Varejo', 'Malls e outlets', 'mall', 'SPG MAC SKT CBL ALX SRG'),
  ...block('Varejo', 'Net lease', 'netlease', 'O NNN ADC EPRT FCPT NTST GTY PINE FVR'),
  ...block('Saúde', 'Moradia sênior', 'senior-housing', 'WELL VTR AHR DHC'),
  ...block('Saúde', 'Consultórios e diversificado', 'healthcare', 'DOC HR NHI CHCT GMRE UHT SILA LTC'),
  ...block('Saúde', 'Enfermagem especializada e hospitais', 'snf', 'OHI SBRA CTRE MPW STRW'),
  ...block('Hotéis', 'Serviço completo e resorts', 'hotel', 'HST RHP PK SHO DRH PEB XHR BHR AHT SOHO'),
  ...block('Hotéis', 'Serviço selecionado', 'hotel', 'APLE RLJ INN CLDT SVC IHT'),
  ...block('Self storage', 'Self storage', 'storage', 'PSA EXR CUBE NSA SMA SELF'),
  ...block('Data centers', 'Data centers', 'datacenter', 'EQIX DLR'),
  ...block('Telecomunicações', 'Torres e fibra', 'tower', 'AMT CCI SBAC UNIT'),
  ...block('Cassinos', 'Net lease de cassinos', 'gaming', 'VICI GLPI'),
  ...block('Florestas', 'Florestas', 'timber', 'WY RYN PCH'),
  ...block('Terras agrícolas', 'Terras agrícolas', 'farmland', 'FPI LAND'),
  ...block('Diversificado', 'Net lease diversificado', 'netlease', 'WPC BNL GNL GOOD OLP MDV GIPR PKST'),
  ...block('Diversificado', 'Diversificado', 'diversified', 'AAT AHH ALEX NXDT SQFT PW MKZR'),
  ...block('Especiais', 'Outdoor', 'specialty', 'LAMR OUT'),
  ...block('Especiais', 'Arquivo e dados', 'specialty', 'IRM'),
  ...block('Especiais', 'Entretenimento e terrenos', 'specialty', 'EPR SAFE MRP FRPH'),
  ...block('Mortgage', 'Crédito comercial', 'mortgage', 'STWD BXMT ABR ARI LADR KREF TRTX RC FBRT BRSP CMTG GPMT NREF ACRE ACR LFT LOAN SACH SEVN REFI SUNS', 'mortgage'),
  ...block('Mortgage', 'Crédito residencial', 'mortgage', 'NLY AGNC RITM TWO CIM MFA PMT DX ARR ORC EFC NYMT ADAM IVR CHMI MITT AOMR RWT', 'mortgage'),
]
