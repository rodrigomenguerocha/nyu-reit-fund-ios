import type { Category } from '../src/core/types.ts'

/**
 * Sector classification kept by hand, following Nareit's property sectors.
 * This list does not decide who is listed: the pipeline checks every ticker with the SEC, drops the ones
 * that left the market, and reports companies filing as REITs (SIC 6798) that have no sector here yet.
 * CIK is the SEC's permanent company number, so a ticker change does not break the link.
 */
export interface UniverseEntry { ticker: string; cik: number; coCik?: number; category: Category; sector: string; subsector: string; capKey: string }

const CIK: Record<string, number> = {
  AAT: 1500217, ABR: 1253986, ACR: 1332551, ACRE: 1529377, ADAM: 1273685, ADC: 917251, AGNC: 1423689, AHR: 1632970, AHRT: 1569187, AHT: 1232582, AIV:
  922864, AKR: 899629, ALX: 3499, AMH: 1562401, AMT: 1053507, AOMR: 1766478, APLE: 1418121, ARE: 1035443, ARR: 1428205, BDN: 790816, BFS: 907254, BHM:
  1903382, BHR: 1574085, BNL: 1424182, BRSP: 1717547, BRT: 14846, BRX: 1581068, BXMT: 1061630, BXP: 1037540, CBL: 910612, CCI: 1051470, CDP: 860546,
  CHCT: 1631569, CHMI: 1571776, CIM: 1409493, CLDT: 1476045, CLPR: 1649096, CMCT: 908311, CMTG: 1666291, COLD: 1455863, CPT: 906345, CSR: 798359, CTO:
  23795, CTRE: 1590717, CUBE: 1298675, CURB: 2027317, CUZ: 25232, DEA: 1622194, DEI: 1364250, DHC: 1075415, DLR: 1297996, DOC: 765880, DRH: 1298946, DX:
  826675, EFC: 1411342, EGP: 49600, ELS: 895417, EPR: 1045450, EPRT: 1728951, EQIX: 1101239, ESRT: 1541401, ESS: 920522, EXR: 1289490, FBRT: 1562528,
  FCPT: 1650132, FPI: 1591670, FR: 921825, FRT: 34903, FSP: 1031316, FVR: 1988494, GIPR: 1651721, GLPI: 1575965, GNL: 1526113, GOOD: 1234006, GTY:
  1052752, HIW: 921082, HPP: 1482512, HR: 1360604, HST: 1070750, IHT: 82473, IIPR: 1677576, ILPT: 1717307, INN: 1497645, INVH: 1687229, IRM: 1020569,
  IRT: 1466085, IVR: 1437071, IVT: 1307748, JAN: 2100805, JBGS: 1689796, KIM: 879101, KRC: 1025996, KREF: 1631596, KRG: 1286043, LADR: 1577670, LAMR:
  1090425, LAND: 1495240, LFT: 1547546, LINE: 1868159, LOAN: 1080340, LTC: 887905, LXP: 910108, MAA: 912595, MAC: 912242, MDRR: 1654595, MFA: 1055160,
  MITT: 1514281, MKZR: 1550913, MPT: 1287865, MRP: 2017206, NHI: 877860, NHP: 1561032, NLOP: 1952976, NLY: 1043219, NNN: 751364, NREF: 1786248, NTST:
  1798100, NXDT: 1356115, NXRT: 1620393, NYC: 1595527, O: 726728, OHI: 888491, OLP: 712770, ONL: 1873923, OPI: 1456772, ORC: 1518621, OUT: 1579877, PDM:
  1042776, PEB: 1474098, PECO: 1476204, PINE: 1786117, PK: 1617406, PLD: 1045609, PMT: 1464423, PSA: 1393311, PSTL: 1759774, PW: 1532619, RC: 1527590,
  REFI: 1867949, REG: 910606, REXR: 1571283, RHP: 1040829, RITM: 1556593, RLJ: 1511337, RPT: 1614806, RWT: 930236, RYN: 52827, SACH: 1682220, SAFE:
  1095651, SBAC: 1034054, SBRA: 1492298, SELF: 1031235, SEVN: 1452477, SHO: 1295810, SITC: 894315, SKT: 899715, SLG: 1040971, SMA: 1585389, SPG:
  1063761, SQFT: 1080657, SRG: 1628063, STAG: 1479094, STRW: 1782430, STWD: 1465128, SUI: 912593, SUNS: 2012706, SVC: 945394, TRNO: 1476150, TRTX:
  1630472, UDR: 74208, UE: 1611547, UHT: 798783, UMH: 752642, UNIT: 2020795, VICI: 1705696, VMRK: 906107, VNO: 899689, VTR: 740260, WELL: 766704, WHLR:
  1527541, WPC: 1025378, WY: 106535, XHR: 1616000, XRN: 1533615,
}
/** Operating partnerships that file together with the parent. The SEC sometimes stores the newest quarter only under them. */
const CO_CIK: Record<string, number> = {
  AAT: 1509570, BDN: 1060386, BXP: 1043121, CUBE: 1300485, DLR: 1494877, ESS: 1053059, FR: 1033128, FRT: 1901876, HIW: 941713, HPP: 1496264, KIM: 1959472, KRC: 1493976, MAA: 1581776, MPT: 1524607, PLD: 1045610, REG: 1066247, RYN: 1806931, SLG: 1492869, UE: 1681169, VMRK: 931182, VNO: 1040765,
}

const block = (sector: string, subsector: string, capKey: string, tickers: string, category: Category = 'equity'): UniverseEntry[] =>
  tickers.trim().split(/\s+/).map((ticker) => ({ ticker, cik: CIK[ticker]!, ...(CO_CIK[ticker] ? { coCik: CO_CIK[ticker] } : {}), category, sector, subsector, capKey }))

export const UNIVERSE: UniverseEntry[] = [
  ...block('Office', 'Sun Belt', 'office-sunbelt', 'CUZ HIW'),
  ...block('Office', 'Gateway markets', 'office', 'BXP VNO KRC DEI SLG ESRT HPP JBGS NYC'),
  ...block('Office', 'Suburban and regional', 'office', 'CDP PDM BDN OPI FSP NLOP ONL CMCT'),
  ...block('Office', 'Government tenants', 'office', 'DEA PSTL'),
  ...block('Office', 'Life science', 'lifescience', 'ARE'),
  ...block('Residential', 'West Coast apartments', 'multifamily-coastal', 'ESS'),
  ...block('Residential', 'Apartments', 'multifamily', 'VMRK UDR MAA CPT AIV IRT NXRT CSR BRT CLPR'),
  ...block('Residential', 'Single-family rentals', 'sfr', 'INVH AMH BHM'),
  ...block('Residential', 'Manufactured housing', 'mh', 'SUI ELS UMH'),
  ...block('Industrial', 'Logistics', 'industrial', 'PLD EGP FR REXR STAG TRNO LXP ILPT'),
  ...block('Industrial', 'Cold storage', 'cold-storage', 'LINE COLD'),
  ...block('Industrial', 'Special use', 'specialty', 'IIPR'),
  ...block('Retail', 'Open-air centers', 'shopping-center', 'KIM REG FRT BRX AKR KRG PECO SITC CURB IVT UE BFS WHLR CTO'),
  ...block('Retail', 'Malls and outlets', 'mall', 'SPG MAC SKT CBL ALX SRG'),
  ...block('Retail', 'Net lease', 'netlease', 'O NNN ADC EPRT FCPT NTST GTY PINE FVR'),
  ...block('Healthcare', 'Senior housing', 'senior-housing', 'WELL VTR AHR DHC JAN NHP'),
  ...block('Healthcare', 'Medical office and diversified', 'healthcare', 'DOC HR NHI CHCT XRN UHT LTC'),
  ...block('Healthcare', 'Skilled nursing and hospitals', 'snf', 'OHI SBRA CTRE MPT STRW'),
  ...block('Hotels', 'Full service and resorts', 'hotel', 'HST RHP PK SHO DRH PEB XHR BHR AHT'),
  ...block('Hotels', 'Select service', 'hotel', 'APLE RLJ INN CLDT SVC IHT'),
  ...block('Self storage', 'Self storage', 'storage', 'PSA EXR CUBE SMA SELF'),
  ...block('Data centers', 'Data centers', 'datacenter', 'EQIX DLR'),
  ...block('Telecom', 'Towers and fiber', 'tower', 'AMT CCI SBAC UNIT'),
  ...block('Gaming', 'Casino net lease', 'gaming', 'VICI GLPI'),
  ...block('Timberland', 'Timberland', 'timber', 'WY RYN'),
  ...block('Farmland', 'Farmland', 'farmland', 'FPI LAND'),
  ...block('Diversified', 'Diversified net lease', 'netlease', 'WPC BNL GNL GOOD OLP GIPR'),
  ...block('Diversified', 'Diversified', 'diversified', 'AAT AHRT NXDT SQFT PW MKZR MDRR'),
  ...block('Specialty', 'Billboards', 'specialty', 'LAMR OUT'),
  ...block('Specialty', 'Records and data', 'specialty', 'IRM'),
  ...block('Specialty', 'Experiential and land', 'specialty', 'EPR SAFE MRP'),
  ...block('Mortgage', 'Commercial mortgages', 'mortgage', 'STWD BXMT ABR LADR KREF TRTX RC FBRT BRSP CMTG NREF ACRE ACR LFT LOAN SACH SEVN REFI SUNS RPT', 'mortgage'),
  ...block('Mortgage', 'Residential mortgages', 'mortgage', 'NLY AGNC RITM CIM MFA PMT DX ARR ORC EFC ADAM IVR CHMI MITT AOMR RWT', 'mortgage'),
]
