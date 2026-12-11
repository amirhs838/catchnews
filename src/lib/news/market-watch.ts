// ─────────────────────────────────────────────────────────────
// Preset «پایش بازار» — شناسه پایدار: market-watch-v2
// دستور سردبیر (دسامبر ۲۰۲۵):
//  ۱) همه کلمات کلیدی قبلی حذف و فقط فهرست جدید (۷۰۰+ عبارت انگلیسی) ست می‌شود
//  ۲) عبارت‌ها در ۲۵ گروه موضوعی سازمان می‌گیرند — هر گروه یک رکورد MonitoredKeyword
//     با فاصله اجرای ۱۲۰ دقیقه
//  ۳) عبارت‌های مستثنی سراسری (آگهی استخدام/دوره/تبلیغات/آکادمیک) اگر در تیتر/لید
//     دیده شود خبر ارسال نمی‌شود (مستثنی سراسری — global-exclude.ts)
//  ۴) دریافت خبر فقط از ۳۰ دامنه اعلامی؛ اپشن «تمام سایت‌ها» (anySite) خاموش
//
// معماری جست‌وجو و تطبیق (بار موتور):
//  - کوئری موتور هر گروه فقط «ریشه‌ها» (searchTerms) است — چند عبارت کوتاه که
//    هر عبارتِ گروه شامل حداقل یکی از آن‌هاست → همیشه یک chunk، پوشش کامل ۳۰ رسانه
//  - تطبیق نهایی با فهرست کامل عبارت‌های گروه انجام می‌شود (articleMatchesKeywords)
//  - امتیازدهی ارتباط در حین جست‌وجو هم با فهرست کامل است
// ─────────────────────────────────────────────────────────────

import { db } from '@/lib/db';
import { SOURCES } from './sources';
import { joinPhraseList, normalizeForMatch } from './normalize';
import { buildQueriesForSource } from './query-builder';
import { EDITOR_DEFAULT_EXCLUDE } from './commodity-preset';
import { NEWS_EXCLUDE_SETTING_KEY, DEFAULT_NEWS_EXCLUDE_PHRASES } from './global-exclude';
import type { SearchRequest } from './types';

export const MARKET_WATCH_PRESET_KEY = 'market-watch-v2';
export const MARKET_WATCH_INTERVAL_MIN = 120; // فاصله اجرای هر گروه — دستور سردبیر
const STAGGER_OFFSET_MS = 60_000; // شروع پلکانی: هر گروه ۱ دقیقه بعد از قبلی

// ─── ۳۰ دامنه مجاز خبر (دستور سردبیر) ────────────────────────
// ۵ دامنه در رجیستری داخلی موجودند (فعال می‌مانند)؛ ۲۵ دامنه جدید
// به‌صورت منبع سفارشی (custom=true) ثبت می‌شوند؛ بقیه رسانه‌های
// داخلی (اکونومیست، WSJ، CNN، رسانه‌های فارسی و...) غیرفعال می‌شوند.

export interface MarketSourceSpec {
  id: string;
  nameFa: string;
  nameEn: string;
  domain: string;
  altDomains: string; // comma separated — خالی یعنی فقط دامنه اصلی (www خودکار پوشش داده می‌شود)
  freeAccess: boolean;
  isNew: boolean; // true = دامنه جدید (ایجاد رکورد سفارشی) | false = رسانه داخلی موجود
}

export const MARKET_SOURCES: MarketSourceSpec[] = [
  { id: 'argusmedia', nameFa: 'آرگوس مدیا', nameEn: 'Argus Media', domain: 'argusmedia.com', altDomains: '', freeAccess: false, isNew: false },
  { id: 'icis', nameFa: 'آی‌سی‌آی‌اس', nameEn: 'ICIS', domain: 'icis.com', altDomains: '', freeAccess: false, isNew: false },
  { id: 'spglobal', nameFa: 'پلاتس / اس‌اندپی گلوبال', nameEn: 'S&P Global / Platts', domain: 'spglobal.com', altDomains: '', freeAccess: false, isNew: false },
  { id: 'oilprice.com', nameFa: 'اوایل‌پرایس', nameEn: 'OilPrice', domain: 'oilprice.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'bloomberg', nameFa: 'بلومبرگ', nameEn: 'Bloomberg', domain: 'bloomberg.com', altDomains: '', freeAccess: false, isNew: false },
  { id: 'reuters', nameFa: 'رویترز', nameEn: 'Reuters', domain: 'reuters.com', altDomains: '', freeAccess: true, isNew: false },
  { id: 'chemorbis.com', nameFa: 'کم‌اوربیس', nameEn: 'ChemOrbis', domain: 'chemorbis.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'chemweek.com', nameFa: 'کمیکل ویک', nameEn: 'Chemical Week', domain: 'chemweek.com', altDomains: '', freeAccess: false, isNew: true },
  { id: 'hydrocarbonprocessing.com', nameFa: 'هیدروکاربن پروسسینگ', nameEn: 'Hydrocarbon Processing', domain: 'hydrocarbonprocessing.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'energyintel.com', nameFa: 'انرژی اینتلیجنس', nameEn: 'Energy Intelligence', domain: 'energyintel.com', altDomains: '', freeAccess: false, isNew: true },
  { id: 'fertilizerdaily.com', nameFa: 'فертиلایزر دیلی', nameEn: 'Fertilizer Daily', domain: 'fertilizerdaily.com', altDomains: 'fertilizerdaily.ru', freeAccess: true, isNew: true },
  { id: 'fertilizerinternational.com', nameFa: 'فертиلایزر اینترنشنال', nameEn: 'Fertilizer International', domain: 'fertilizerinternational.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'worldfertilizer.com', nameFa: 'ورلد فертиلایزر', nameEn: 'World Fertilizer', domain: 'worldfertilizer.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'lngindustry.com', nameFa: 'ال‌ان‌جی اینداستری', nameEn: 'LNG Industry', domain: 'lngindustry.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'offshore-energy.biz', nameFa: 'آفشور انرژی', nameEn: 'Offshore Energy', domain: 'offshore-energy.biz', altDomains: '', freeAccess: true, isNew: true },
  { id: 'offshore-mag.com', nameFa: 'آفشور مگ', nameEn: 'Offshore Magazine', domain: 'offshore-mag.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'upstreamonline.com', nameFa: 'آپستریم', nameEn: 'Upstream', domain: 'upstreamonline.com', altDomains: '', freeAccess: false, isNew: true },
  { id: 'naturalgasworld.com', nameFa: 'نیچرال گاز ورلد', nameEn: 'Natural Gas World', domain: 'naturalgasworld.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'rigzone.com', nameFa: 'ریگ‌زون', nameEn: 'Rigzone', domain: 'rigzone.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'ogj.com', nameFa: 'ژورنال نفت و گاز', nameEn: 'Oil & Gas Journal', domain: 'ogj.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'worldoil.com', nameFa: 'ورلد اویل', nameEn: 'World Oil', domain: 'worldoil.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'chemanalyst.com', nameFa: 'کم‌آنالیست', nameEn: 'ChemAnalyst', domain: 'chemanalyst.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'polymerupdate.com', nameFa: 'پلیمرآپدیت', nameEn: 'Polymerupdate', domain: 'polymerupdate.com', altDomains: '', freeAccess: false, isNew: true },
  { id: 'plasticstoday.com', nameFa: 'پلاستیکس تودی', nameEn: 'Plastics Today', domain: 'plasticstoday.com', altDomains: '', freeAccess: true, isNew: true },
  { id: 'plasticsnews.com', nameFa: 'پلاستیکس نیوز', nameEn: 'Plastics News', domain: 'plasticsnews.com', altDomains: '', freeAccess: false, isNew: true },
  { id: 'eia.gov', nameFa: 'اداره اطلاعات انرژی آمریکا', nameEn: 'US EIA', domain: 'eia.gov', altDomains: '', freeAccess: true, isNew: true },
  { id: 'iea.org', nameFa: 'آژانس بین‌المللی انرژی', nameEn: 'IEA', domain: 'iea.org', altDomains: '', freeAccess: true, isNew: true },
  { id: 'opec.org', nameFa: 'اوپک', nameEn: 'OPEC', domain: 'opec.org', altDomains: '', freeAccess: true, isNew: true },
  { id: 'jodidata.org', nameFa: 'جودی (داده نفت)', nameEn: 'JODI', domain: 'jodidata.org', altDomains: '', freeAccess: true, isNew: true },
  { id: 'methanex.com', nameFa: 'متانکس', nameEn: 'Methanex', domain: 'methanex.com', altDomains: '', freeAccess: true, isNew: true },
];

// ─── ۲۵ گروه موضوعی کلمات کلیدی ──────────────────────────────

export interface MarketGroupSpec {
  familyKey: string;
  title: string; // نام فارسی گروه
  phrases: string[]; // همه عبارت‌های گروه — تطبیق نهایی با همین‌ها
  searchTerms: string[]; // ریشه‌های جست‌وجو — هر عبارت شامل حداقل یکی از این‌هاست
}

export const MARKET_GROUPS: MarketGroupSpec[] = [
  {
    familyKey: '01-urea-ammonia',
    title: 'اوره و آمونیاک',
    phrases: [
      'Urea price', 'Urea capacity', 'Urea demand', 'Urea supply', 'Urea production cuts',
      'Urea plant shutdown', 'Urea plant restart', 'Urea export restrictions', 'Urea tender',
      'Urea production costs', 'Urea operating rates', 'Urea plant', 'Ammonia plant',
      'Ammonia price', 'Ammonia capacity', 'Ammonia production costs',
      'Urea', 'Granular urea', 'Prilled urea', 'Technical grade urea',
      'Ammonia', 'Anhydrous ammonia', 'Green ammonia', 'Blue ammonia',
    ],
    searchTerms: ['urea', 'ammonia'],
  },
  {
    familyKey: '02-fertilizer-phosphate',
    title: 'کود، فسفات و پتاس',
    phrases: [
      'Fertilizer feedstock costs', 'Fertilizer market outlook', 'Fertilizer merger', 'Fertilizer gas supply',
      'Fertilizer industry', 'Fertilizer market', 'Fertilizer plant', 'Nitrogen fertilizer market', 'Phosphate fertilizer market',
      'DAP price', 'Potash price', 'Sulphur price',
      'Ammonium nitrate', 'Ammonium sulphate', 'Ammonium sulfate', 'Calcium ammonium nitrate', 'Urea ammonium nitrate',
      'UAN fertilizer', 'Diammonium phosphate', 'DAP fertilizer', 'Monoammonium phosphate', 'MAP fertilizer',
      'Triple superphosphate', 'Single superphosphate', 'NPK fertilizer',
      'Potash', 'Muriate of potash', 'Sulphate of potash', 'Phosphate rock', 'Phosphoric acid',
      'Sulphur', 'Sulfur', 'Sulphuric acid', 'Sulfuric acid', 'Melamine',
    ],
    searchTerms: ['fertilizer', 'ammonium', 'phosphate', 'phosphoric', 'DAP', 'potash', 'superphosphate', 'melamine', 'sulphur', 'sulfur', 'UAN'],
  },
  {
    familyKey: '03-methanol',
    title: 'متانول و مشتقات',
    phrases: [
      'Methanol price', 'Methanol demand', 'Methanol supply', 'Methanol capacity', 'Methanol capacity expansion',
      'Methanol production cuts', 'Methanol plant outage', 'Methanol plant restart', 'Methanol operating rates',
      'Methanol production margins', 'Methanol imports', 'Methanol inventories', 'Methanol marine fuel',
      'Green methanol capacity', 'Methanol market outlook',
      'MTO operating rates', 'MTO margins', 'MTO plant', 'Methanol to olefins', 'Methanol to propylene', 'MTP plant',
      'Coal to methanol',
      'Methanol', 'Green methanol', 'Blue methanol', 'Biomethanol', 'E-methanol',
      'Dimethyl ether', 'DME',
    ],
    searchTerms: ['methanol', 'MTO', 'MTP', 'dimethyl', 'DME'],
  },
  {
    familyKey: '04-feedstocks',
    title: 'خوراک: اتان، نافتا، گاز مایع و PDH',
    phrases: [
      'Ethane price', 'Ethane supply', 'Ethane exports', 'Ethane shortage', 'Ethane cracker',
      'Naphtha price', 'Naphtha demand', 'Naphtha crack spread',
      'Propane price', 'Butane price', 'LPG exports', 'LPG demand', 'PDH margins',
      'Propane dehydrogenation', 'PDH plant', 'Butane dehydrogenation',
      'Petrochemical feedstock prices', 'Feedstock cost increase', 'Feedstock shortage', 'Feedstock pricing formula',
      'Ethane', 'Propane', 'Butane', 'Isobutane',
      'Naphtha', 'Light naphtha', 'Heavy naphtha', 'Bionaphtha', 'Circular naphtha',
      'Pyrolysis gasoline', 'Pygas', 'Pyrolysis oil',
      'Liquefied petroleum gas', 'LPG', 'Natural gas liquids', 'NGL',
      'Condensate', 'Gas condensate',
    ],
    searchTerms: ['ethane', 'naphtha', 'propane', 'butane', 'LPG', 'PDH', 'feedstock', 'pyrolysis', 'pygas', 'condensate', 'NGL', 'liquefied petroleum', 'natural gas'],
  },
  {
    familyKey: '05-olefins',
    title: 'الفین‌ها: اتیلن، پروپیلن و بوتادین',
    phrases: [
      'Ethylene price', 'Ethylene capacity', 'Ethylene cracker shutdown', 'Ethylene margins',
      'Propylene price', 'Propylene capacity', 'Butadiene price',
      'Ethylene', 'Propylene',
      'Polymer grade propylene', 'Chemical grade propylene', 'Refinery grade propylene',
      'Butadiene', 'Isoprene', 'Isobutylene',
      'Butene-1', '1-Butene', 'Hexene-1', '1-Hexene', 'Octene-1', '1-Octene',
      'Mixed C4', 'Mixed C5', 'Raffinate-1', 'Raffinate-2',
      'Dicyclopentadiene', 'DCPD',
    ],
    searchTerms: ['ethylene', 'propylene', 'butadiene', 'isoprene', 'isobutylene', 'butene', 'hexene', 'octene', 'mixed C4', 'mixed C5', 'raffinate', 'dicyclopentadiene', 'DCPD'],
  },
  {
    familyKey: '06-polyethylene',
    title: 'پلی‌اتیلن و گریدها',
    phrases: [
      'Polyethylene price', 'Polyethylene demand', 'Polyethylene oversupply',
      'Polyethylene', 'High density polyethylene', 'Low density polyethylene', 'Linear low density polyethylene',
      'Medium density polyethylene', 'Very low density polyethylene', 'Ultra high molecular weight polyethylene',
      'Metallocene polyethylene', 'Recycled polyethylene',
      'HDPE', 'HDPE film', 'HDPE blow moulding', 'HDPE blow molding', 'HDPE injection', 'HDPE pipe', 'HDPE raffia', 'HDPE PE100', 'HDPE PE80',
      'LDPE', 'LDPE film', 'LDPE injection', 'LDPE coating',
      'LLDPE', 'LLDPE film', 'LLDPE injection', 'LLDPE butene', 'LLDPE hexene', 'LLDPE octene',
      'Metallocene LLDPE', 'mLLDPE', 'MDPE', 'VLDPE', 'UHMWPE',
      'Recycled HDPE', 'Recycled LDPE', 'Recycled LLDPE', 'R-HDPE', 'R-LDPE',
    ],
    searchTerms: ['polyethylene', 'HDPE', 'LDPE', 'LLDPE', 'mLLDPE', 'MDPE', 'VLDPE', 'UHMWPE'],
  },
  {
    familyKey: '07-polypropylene-polyolefins',
    title: 'پلی‌پروپیلن و پلی‌الفین‌ها',
    phrases: [
      'Polypropylene price', 'Polypropylene capacity', 'Polypropylene demand',
      'Polymer production cuts', 'Polymer market', 'Polyolefin market',
      'Polypropylene', 'Biaxially oriented polypropylene', 'Cast polypropylene', 'Recycled polypropylene',
      'PP homopolymer', 'PP copolymer', 'PP random copolymer', 'PP block copolymer', 'PP impact copolymer',
      'PP raffia', 'PP injection', 'PP film', 'PP fibre', 'PP fiber', 'PP nonwoven', 'PP extrusion',
      'BOPP film', 'CPP film',
      'Polyolefin elastomer', 'Polyolefin plastomer', 'POE resin', 'R-PP',
    ],
    searchTerms: ['polypropylene', 'polymer', 'PP', 'BOPP', 'CPP', 'polyolefin', 'POE'],
  },
  {
    familyKey: '08-styrenics',
    title: 'استایرن، پلی‌استایرن و ABS',
    phrases: [
      'Styrene price', 'Styrene', 'Styrene monomer', 'Alpha methyl styrene', 'Ethylbenzene',
      'Polystyrene', 'General purpose polystyrene', 'High impact polystyrene', 'Expandable polystyrene', 'Recycled polystyrene',
      'GPPS', 'HIPS', 'EPS resin',
      'Acrylonitrile butadiene styrene', 'ABS resin', 'Styrene acrylonitrile', 'SAN resin',
      'Acrylonitrile styrene acrylate', 'ASA resin',
    ],
    searchTerms: ['styrene', 'ethylbenzene', 'GPPS', 'HIPS', 'EPS', 'ABS', 'SAN', 'ASA'],
  },
  {
    familyKey: '09-pvc-chloralkali',
    title: 'PVC و کلرآلکالی',
    phrases: [
      'PVC price', 'Polyvinyl chloride',
      'PVC resin', 'Suspension PVC', 'S-PVC', 'Emulsion PVC', 'E-PVC', 'Paste PVC', 'PVC pipe grade',
      'PVC K67', 'PVC K65', 'PVC K70', 'Chlorinated PVC', 'CPVC', 'Recycled PVC',
      'Chlor alkali market', 'Chlor alkali plant', 'Chlorine',
      'Caustic soda', 'Liquid caustic soda', 'Caustic soda flakes', 'Sodium hydroxide',
      'Ethylene dichloride', 'EDC', 'Vinyl chloride monomer', 'VCM', 'Hydrochloric acid',
      'Sodium hypochlorite', 'Sodium chlorate', 'Potassium hydroxide', 'Soda ash', 'Sodium carbonate',
      'Epichlorohydrin', 'Hydrogen peroxide', 'Titanium dioxide', 'Carbon black',
    ],
    searchTerms: ['PVC', 'vinyl chloride', 'chlor alkali', 'chlorine', 'chlorinated', 'caustic', 'dichloride', 'EDC', 'VCM', 'CPVC', 'sodium', 'potassium', 'soda ash', 'epichlorohydrin', 'hydrochloric', 'hydrogen peroxide', 'titanium dioxide', 'carbon black'],
  },
  {
    familyKey: '10-pet-polyester-glycols',
    title: 'PET، پلی‌استر و گلیکول‌ها',
    phrases: [
      'MEG price', 'PET demand', 'Polyester market',
      'Polyethylene terephthalate', 'PET resin', 'PET bottle grade', 'PET film grade', 'PET fibre grade', 'PET fiber grade', 'Bottle grade PET',
      'Polyester staple fibre', 'Polyester staple fiber', 'Polyester filament yarn',
      'Polyester partially oriented yarn', 'Polyester fully drawn yarn', 'Polyester draw textured yarn',
      'Recycled PET', 'R-PET',
      'Ethylene oxide', 'Monoethylene glycol', 'Mono ethylene glycol', 'MEG', 'Diethylene glycol', 'DEG',
      'Triethylene glycol', 'TEG', 'Ethylene glycol',
      'Propylene oxide', 'Propylene glycol', 'Monopropylene glycol', 'Dipropylene glycol', 'Tripropylene glycol',
      'Purified terephthalic acid', 'PTA', 'Dimethyl terephthalate', 'DMT', 'Isophthalic acid', 'Purified isophthalic acid',
    ],
    searchTerms: ['PET', 'polyester', 'glycol', 'terephthalic', 'terephthalate', 'PTA', 'MEG', 'DEG', 'TEG', 'DMT', 'ethylene oxide', 'isophthalic', 'propylene'],
  },
  {
    familyKey: '11-engineering-plastics',
    title: 'پلاستیک‌های مهندسی و رزین‌ها',
    phrases: [
      'Engineering plastics market',
      'Polycarbonate', 'Polycarbonate resin',
      'Polyamide', 'Polyamide 6', 'Polyamide 66', 'Nylon 6', 'Nylon 66',
      'Polyacetal', 'Polyoxymethylene', 'POM resin',
      'Polybutylene terephthalate', 'PBT resin',
      'Polymethyl methacrylate', 'PMMA resin',
      'Polyphenylene sulfide', 'PPS resin', 'Polyether ether ketone', 'PEEK resin', 'Polyphenylene ether',
      'Polytetrafluoroethylene', 'PTFE resin', 'Polyvinylidene fluoride', 'PVDF resin', 'Fluoropolymers',
      'Thermoplastic elastomers', 'Thermoplastic polyurethane', 'TPU resin',
      'Epoxy resin', 'Liquid epoxy resin', 'Solid epoxy resin', 'Unsaturated polyester resin', 'Phenolic resin',
      'Hydrocarbon resin', 'C5 hydrocarbon resin', 'C9 hydrocarbon resin', 'Hydrogenated hydrocarbon resin',
      'Bio-based polymers', 'Bioplastics', 'Polylactic acid', 'PLA resin', 'Polyhydroxyalkanoates',
    ],
    searchTerms: ['polycarbonate', 'polyamide', 'nylon', 'polyacetal', 'polyoxymethylene', 'POM', 'PBT', 'PMMA', 'methacrylate', 'phenylene', 'PPS', 'PEEK', 'ketone', 'PTFE', 'PVDF', 'fluoro', 'vinylidene', 'thermoplastic', 'TPU', 'epoxy', 'phenolic', 'hydrocarbon resin', 'bioplastics', 'bio-based', 'lactic', 'PLA', 'hydroxyalkanoates', 'terephthalate', 'polyester'],
  },
  {
    familyKey: '12-acids-acrylates-alcohols',
    title: 'اسیدها، آکریلات و الکل‌ها',
    phrases: [
      'Acetic acid', 'Glacial acetic acid', 'Acetic anhydride',
      'Ethyl acetate', 'Butyl acetate', 'Methyl acetate', 'Isopropyl acetate',
      'Vinyl acetate monomer', 'VAM', 'Polyvinyl acetate', 'Polyvinyl alcohol', 'PVA resin',
      'Ethylene vinyl acetate', 'EVA resin', 'Ethylene vinyl alcohol', 'EVOH resin',
      'Acrylonitrile', 'Acrylic acid', 'Glacial acrylic acid',
      'Butyl acrylate', 'Ethyl acrylate', 'Methyl acrylate', '2-Ethylhexyl acrylate',
      'Methyl methacrylate', 'Methacrylic acid',
      'Isopropyl alcohol', 'Isopropanol', 'IPA solvent',
      'Ethanol', 'Industrial ethanol',
      'N-Butanol', 'Normal butanol', 'Isobutanol', '2-Ethylhexanol', 'Octanol', 'Oxo alcohols',
      'Methyl ethyl ketone', 'MEK solvent', 'Methyl isobutyl ketone', 'MIBK solvent',
    ],
    searchTerms: ['acetic', 'acetate', 'polyvinyl', 'vinyl alcohol', 'PVA', 'VAM', 'EVA', 'EVOH', 'acrylonitrile', 'acrylic', 'acrylate', 'methacryl', 'isopropyl', 'isopropanol', 'IPA', 'ethanol', 'butanol', 'ethylhexanol', 'octanol', 'oxo', 'ketone', 'MEK', 'MIBK'],
  },
  {
    familyKey: '13-formaldehyde-bdo-plasticizers',
    title: 'فرمالدهید، BDO و نرم‌کننده‌ها',
    phrases: [
      'Formic acid', 'Propionic acid', 'Formaldehyde', 'Paraformaldehyde',
      'Pentaerythritol', 'Acetaldehyde', 'Succinic acid',
      '1,4-Butanediol', 'Butanediol', 'BDO', 'Tetrahydrofuran', 'THF', 'Gamma butyrolactone', 'GBL',
      'N-Methyl-2-pyrrolidone', 'NMP solvent',
      'Plasticizers', 'Dioctyl phthalate', 'DOP plasticizer', 'Diisononyl phthalate', 'DINP plasticizer',
      'Diisodecyl phthalate', 'DIDP plasticizer', 'Dioctyl terephthalate', 'DOTP plasticizer',
    ],
    searchTerms: ['formic', 'propionic', 'formaldehyde', 'pentaerythritol', 'acetaldehyde', 'succinic', 'butanediol', 'BDO', 'tetrahydrofuran', 'THF', 'butyrolactone', 'GBL', 'pyrrolidone', 'NMP', 'plasticizer', 'phthalate', 'dioctyl', 'DOP', 'DINP', 'DIDP', 'DOTP'],
  },
  {
    familyKey: '14-pu-polyamide-oleo',
    title: 'پلی‌یورتان، پلی‌آمید و مواد تخصصی',
    phrases: [
      'Adipic acid', 'Caprolactam', 'Adiponitrile', 'Hexamethylenediamine',
      'Hexamethylene diisocyanate', 'Isophorone diisocyanate', 'Isocyanates',
      'Toluene diisocyanate', 'TDI', 'Methylene diphenyl diisocyanate', 'MDI', 'Polymeric MDI', 'Monomeric MDI',
      'Polyurethane', 'Polyurethanes', 'Polyurethane market',
      'Polyether polyols', 'Polyester polyols',
      'Phthalic anhydride', 'Maleic anhydride', 'Bisphenol A',
      'Fatty acids', 'Fatty alcohols', 'Glycerine', 'Glycerin', 'Glycerol', 'Oleochemicals',
      'Stearic acid', 'Oleic acid', 'Lauric acid',
      'Linear alkylbenzene', 'LAB', 'Linear alkylbenzene sulfonate', 'LABSA', 'Ethoxylates', 'Surfactants',
    ],
    searchTerms: ['adipic', 'caprolactam', 'adiponitrile', 'hexamethylene', 'isophorone', 'isocyanate', 'TDI', 'MDI', 'polyurethane', 'polyol', 'anhydride', 'bisphenol', 'fatty', 'glycer', 'oleochemical', 'stearic', 'oleic', 'lauric', 'alkylbenzene', 'LAB', 'LABSA', 'ethoxylate', 'surfactant'],
  },
  {
    familyKey: '15-aromatics',
    title: 'آروماتیک‌ها',
    phrases: [
      'Benzene price', 'Paraxylene price', 'Paraxylene margins', 'Aromatics market outlook',
      'Aromatics complex', 'Aromatics production', 'BTX market',
      'Benzene', 'Toluene', 'Xylene', 'Mixed xylenes', 'Paraxylene', 'Para-xylene',
      'Orthoxylene', 'Ortho-xylene', 'Metaxylene', 'Meta-xylene',
      'Cyclohexane', 'Cumene', 'Phenol', 'Acetone',
    ],
    searchTerms: ['benzene', 'toluene', 'xylene', 'aromatics', 'BTX', 'cyclohexane', 'cumene', 'phenol', 'acetone'],
  },
  {
    familyKey: '16-crude-oil-opec',
    title: 'نفت خام و اوپک',
    phrases: [
      'Crude oil prices', 'Brent crude outlook', 'Oil demand forecast', 'Oil supply forecast',
      'Oil production cuts', 'Oil supply disruption', 'Oil market surplus', 'Oil market deficit',
      'Oil inventories', 'OPEC+ production', 'OPEC+ production quota', 'OPEC production',
      'Oil spare capacity', 'Crude oil exports', 'Crude oil differentials',
      'Oil market backwardation', 'Oil market contango', 'Oil sanctions', 'Oil tanker freight rates',
      'Oil investment outlook', 'Oilfield development', 'Gas field development', 'Offshore drilling',
      'Upstream investment', 'Upstream capital expenditure',
      'Crude oil', 'Brent crude', 'WTI crude', 'Dubai crude', 'Oman crude', 'Urals crude', 'Murban crude',
    ],
    searchTerms: ['crude', 'oil', 'opec', 'oilfield', 'gas field', 'upstream', 'offshore'],
  },
  {
    familyKey: '17-refining',
    title: 'پالایشگاه و مارجین‌ها',
    phrases: [
      'Refining margins', 'Refinery capacity', 'Refinery capacity expansion', 'Refinery shutdown',
      'Refinery outage', 'Refinery turnaround', 'Refinery utilization rates', 'Refinery utilization',
      'Refinery run cuts', 'Refinery closure', 'Refinery crude runs', 'Refinery expansion',
      'Crack spreads', 'Diesel crack spread', 'Gasoline crack spread', 'Jet fuel crack spread',
      'Refinery petrochemical integration', 'Crude oil to chemicals', 'COTC project',
      'Integrated refinery', 'Integrated petrochemical complex',
    ],
    searchTerms: ['refinery', 'refining', 'crack spread', 'COTC', 'petrochemical', 'to chemicals'],
  },
  {
    familyKey: '18-fuels-bitumen-petcoke',
    title: 'فرآورده‌های نفتی، قیر و کک',
    phrases: [
      'Fuel oil price', 'Fuel oil demand', 'Diesel supply shortage', 'Gasoline inventories', 'Bitumen price',
      'Gasoline', 'Diesel', 'Gasoil', 'Jet fuel', 'Kerosene', 'Aviation fuel', 'Sustainable aviation fuel',
      'Marine fuel', 'Bunker fuel', 'Fuel oil', 'High sulphur fuel oil', 'HSFO', 'Very low sulphur fuel oil',
      'VLSFO', 'Ultra low sulphur diesel', 'ULSD', 'Vacuum gas oil', 'VGO', 'Light cycle oil', 'Heavy cycle oil',
      'Straight run fuel oil', 'Bitumen', 'Petroleum coke price', 'Petroleum coke', 'Petcoke', 'Calcined petroleum coke', 'Green petroleum coke',
    ],
    searchTerms: ['fuel oil', 'gasoline', 'diesel', 'jet fuel', 'kerosene', 'aviation', 'marine fuel', 'bunker', 'gasoil', 'bitumen', 'petroleum coke', 'petcoke', 'HSFO', 'VLSFO', 'ULSD', 'vacuum gas', 'VGO', 'cycle oil', 'straight run'],
  },
  {
    familyKey: '19-base-oils-lubes',
    title: 'روغن پایه، واکس و روانکار',
    phrases: [
      'Base oil prices', 'Base oil', 'Group I base oil', 'Group II base oil', 'Group III base oil', 'Group IV base oil',
      'SN150 base oil', 'SN500 base oil', 'Bright stock', 'Lubricants',
      'Paraffin wax', 'Slack wax', 'Microcrystalline wax', 'White oil', 'Mineral oil',
    ],
    searchTerms: ['base oil', 'SN150', 'SN500', 'bright stock', 'lubricant', 'wax', 'white oil', 'mineral oil'],
  },
  {
    familyKey: '20-gas-lng-hydrogen',
    title: 'گاز، LNG و هیدروژن',
    phrases: [
      'Natural gas prices', 'Natural gas supply disruption', 'Gas supply curtailment',
      'LNG prices', 'LNG supply', 'LNG demand', 'LNG capacity expansion', 'LNG export capacity',
      'LNG project delay', 'LNG final investment decision', 'LNG long-term contracts', 'LNG shipping rates',
      'LNG liquefaction capacity', 'LNG regasification capacity', 'LNG terminal', 'Global LNG oversupply',
      'European gas prices', 'TTF gas prices', 'Henry Hub gas prices', 'JKM LNG prices',
      'Gas storage levels', 'Gas pipeline disruption', 'Gas pipeline capacity', 'Gas demand forecast',
      'European gas storage', 'Gas market outlook', 'Gas price chart', 'Gas price surge', 'Gas price outlook', 'Gas supply disruption',
      'Natural gas', 'Liquefied natural gas', 'LNG',
      'Hydrogen', 'Green hydrogen', 'Blue hydrogen', 'Grey hydrogen', 'Syngas', 'Synthesis gas',
    ],
    searchTerms: ['LNG', 'gas', 'hydrogen', 'syngas', 'synthesis', 'TTF', 'henry hub', 'JKM', 'liquefied natural'],
  },
  {
    familyKey: '21-petchem-industry',
    title: 'صنعت و بازار پتروشیمی',
    phrases: [
      'Petrochemical overcapacity', 'Petrochemical plant closure', 'Petrochemical restructuring',
      'Petrochemical merger', 'Petrochemical acquisition', 'Petrochemical asset sale', 'Petrochemical investment',
      'Petrochemical profitability', 'Petrochemical earnings', 'Petrochemical margin squeeze',
      'Petrochemical capacity rationalization', 'Petrochemical trade flows', 'Petrochemical anti-dumping duties',
      'Petrochemical export tariffs', 'Petrochemical force majeure', 'Petrochemical supply glut',
      'Petrochemical demand recovery', 'Petrochemical market forecast', 'Petrochemical project cancellation',
      'Petrochemical project commissioning', 'Petrochemical industry consolidation',
      'Petrochemical competitive advantage', 'Petrochemical cost curve',
      'Petrochemical industry', 'Petrochemical market', 'Petrochemical complex', 'Petrochemical plant',
      'Petrochemical feedstock', 'Petrochemical capacity', 'Petrochemical margins', 'Petrochemical exports',
      'Petrochemical production',
      'Chemical industry', 'Chemical market', 'Chemical plant', 'Chemical production', 'Chemical capacity',
    ],
    searchTerms: ['petrochemical', 'chemical'],
  },
  {
    familyKey: '22-market-events',
    title: 'رویدادهای عمومی بازار',
    phrases: [
      'Capacity expansion', 'Production cuts', 'Supply disruption', 'Plant shutdown', 'Export restrictions',
      'Price surge', 'Price slump', 'Feedstock costs', 'Operating rates', 'Margin squeeze', 'Demand recovery',
      'Oversupply', 'Supply shortage', 'Merger and acquisition', 'Force majeure', 'Plant restart', 'Trade flows',
      'Market outlook', 'Project commissioning', 'Capacity rationalization',
    ],
    searchTerms: [
      'Capacity expansion', 'Production cuts', 'Supply disruption', 'Plant shutdown', 'Export restrictions',
      'Price surge', 'Price slump', 'Feedstock costs', 'Operating rates', 'Margin squeeze', 'Demand recovery',
      'Oversupply', 'Supply shortage', 'merger', 'Force majeure', 'Plant restart', 'Trade flows',
      'Market outlook', 'Project commissioning', 'Capacity rationalization',
    ],
  },
  {
    familyKey: '23-crackers-conversion',
    title: 'کراکرها و مسیرهای تبدیل',
    phrases: [
      'Steam cracker', 'Naphtha cracker', 'Mixed feed cracker', 'Olefins cracker',
      'Cracker shutdown', 'Cracker restart', 'Cracker operating rates', 'Cracker feedstock',
      'Ethane cracking', 'Naphtha cracking',
      'Coal to olefins', 'CTO plant', 'Coal to chemicals', 'Coal chemical industry',
      'Gas to liquids', 'GTL plant', 'Gas to chemicals',
    ],
    searchTerms: ['cracker', 'cracking', 'coal', 'CTO', 'gas to', 'GTL'],
  },
  {
    familyKey: '24-rubber-elastomers',
    title: 'لاستیک مصنوعی و الاستومرها',
    phrases: [
      'Synthetic rubber', 'Synthetic rubber market',
      'Styrene butadiene rubber', 'SBR rubber', 'Emulsion SBR', 'Solution SBR',
      'Polybutadiene rubber', 'Butadiene rubber', 'Nitrile butadiene rubber', 'NBR rubber',
      'Hydrogenated nitrile rubber', 'Butyl rubber', 'Halobutyl rubber', 'Bromobutyl rubber', 'Chlorobutyl rubber',
      'EPDM rubber', 'Ethylene propylene rubber', 'Polyisoprene rubber', 'Chloroprene rubber',
      'Styrene butadiene styrene', 'SBS polymer', 'Styrene ethylene butylene styrene', 'SEBS polymer',
      'Styrene isoprene styrene', 'SIS polymer',
    ],
    searchTerms: ['rubber', 'SBR', 'NBR', 'EPDM', 'SBS', 'SEBS', 'SIS', 'styrene', 'butylene', 'nitrile', 'chloroprene', 'butadiene'],
  },
  {
    familyKey: '25-fuel-ethers',
    title: 'اترهای سوختی',
    phrases: [
      'Methyl tertiary butyl ether', 'MTBE', 'Ethyl tertiary butyl ether', 'ETBE',
      'Tertiary amyl methyl ether', 'TAME', 'Tertiary butyl alcohol', 'TBA',
    ],
    searchTerms: ['MTBE', 'ETBE', 'TAME', 'TBA', 'tertiary'],
  },
];

// ─── اعتبارسنجی گروه‌ها ──────────────────────────────────────

export interface MarketVerifyIssue {
  type: 'coverage' | 'chunk' | 'duplicate' | 'language' | 'latin';
  group?: string;
  detail: string;
}

/** بررسی کامل پوشش ریشه‌ها، اندازه کوئری، تکرار و زبان — باید خروجی خالی بدهد */
export function verifyMarketGroups(): { groups: number; phrases: number; issues: MarketVerifyIssue[]; maxQueryChars: number } {
  const issues: MarketVerifyIssue[] = [];
  const seen = new Map<string, string>(); // normalized phrase → group
  let total = 0;
  let maxQueryChars = 0;

  const enSource = SOURCES.find((s) => s.language === 'en') ?? SOURCES[0];
  const faSource = SOURCES.find((s) => s.language === 'fa') ?? SOURCES[0];

  for (const g of MARKET_GROUPS) {
    total += g.phrases.length;
    const rootsN = g.searchTerms.map((r) => normalizeForMatch(r)).filter(Boolean);

    for (const p of g.phrases) {
      const pN = normalizeForMatch(p);
      if (!pN) continue;
      // پوشش: هر عبارت باید شامل حداقل یک ریشه باشد تا جست‌وجوی ریشه آن را می‌یابد
      const covered = rootsN.some((r) => pN.includes(r));
      if (!covered) {
        issues.push({ type: 'coverage', group: g.familyKey, detail: `«${p}» هیچ ریشه‌ای از [${g.searchTerms.join(', ')}] ندارد` });
      }
      const owner = seen.get(pN);
      if (owner) {
        issues.push({ type: 'duplicate', group: g.familyKey, detail: `«${p}» تکراری (قبلاً در ${owner})` });
      } else {
        seen.set(pN, g.familyKey);
      }
    }

    // اندازه کوئری ریشه‌ها — باید در یک chunk جا شود (سقف ۴۲۰ نویسه)
    const quoted = rootsN.map((r) => `"${r.replace(/"/g, '')}"`);
    const chars = quoted.reduce((s, q, i) => s + q.length + (i > 0 ? 4 : 0), 0);
    maxQueryChars = Math.max(maxQueryChars, chars);
    if (chars > 420) {
      issues.push({ type: 'chunk', group: g.familyKey, detail: `کوئری ریشه‌ها ${chars} نویسه است (سقف ۴۲۰)` });
    }

    // زبان ریشه‌ها: باید لاتین باشند تا در کوئری رسانه‌های انگلیسی فیلتر نشوند
    const enFiltered = buildQueriesForSource(enSource, fakeRequest(g));
    // مسیر رسانه فارسی: با fallback ترجمه (در اجرای واقعی runMonitor همان معادل فارسی را می‌فرستد)
    const faFiltered = buildQueriesForSource(faSource, fakeRequest(g), 'ترجمه آزمایشی');
    if (enFiltered.length === 0) {
      issues.push({ type: 'language', group: g.familyKey, detail: 'هیچ کوئری انگلیسی از ریشه‌ها ساخته نشد' });
    }
    if (faFiltered.length === 0) {
      issues.push({ type: 'latin', group: g.familyKey, detail: 'برای رسانه فارسی (fallback ترجمه) کوئری ساخته نشد' });
    }
  }

  return { groups: MARKET_GROUPS.length, phrases: total, issues, maxQueryChars };
}

function fakeRequest(g: MarketGroupSpec): SearchRequest {
  return {
    faKeyword: '',
    enKeyword: g.searchTerms[0] ?? '',
    synonyms: '',
    searchSynonyms: joinPhraseList(g.searchTerms),
    exclude: '',
    timeRange: 'h24',
    customStart: null,
    customEnd: null,
    matchMode: 'phrase',
    mode: 'quick',
    sources: [],
    autoTranslate: false,
  };
}

// ─── اعمال Preset روی دیتابیس ────────────────────────────────

export interface MarketApplyReport {
  sourcesCreated: number;
  sourcesEnabled: number;
  sourcesDisabled: number;
  monitorsDeleted: number;
  monitorsCreated: number;
  readbackVerified: number;
  readbackErrors: string[];
  excludeSeeded: boolean;
  verifyIssues: MarketVerifyIssue[];
  firstRunSchedule: { familyKey: string; dueAt: string }[];
}

/**
 * اعمال کامل دستور سردبیر — idempotent:
 *  ۱) ۲۵ منبع سفارشی جدید + فعال‌سازی ۵ رسانه داخلی مجاز + غیرفعال‌سازی بقیه
 *  ۲) حذف همه پایش‌های قبلی
 *  ۳) درج عبارت‌های مستثنی سراسری در AppSetting (اگر رکورد نباشد)
 *  ۴) ساخت ۲۵ پایش گروهی با فاصله ۱۲۰ دقیقه، بدون «تمام سایت‌ها»، ارسال تکی
 */
export async function marketWatchApply(): Promise<MarketApplyReport> {
  const verify = verifyMarketGroups();
  const report: MarketApplyReport = {
    sourcesCreated: 0,
    sourcesEnabled: 0,
    sourcesDisabled: 0,
    monitorsDeleted: 0,
    monitorsCreated: 0,
    readbackVerified: 0,
    readbackErrors: [],
    excludeSeeded: false,
    verifyIssues: verify.issues,
    firstRunSchedule: [],
  };
  if (verify.issues.length > 0) {
    // ساختار فهرست‌ها باید سالم باشد؛ در صورت مشکل اعمال متوقف می‌شود
    return report;
  }

  // ── ۱) منابع ──
  const allowedIds = new Set(MARKET_SOURCES.map((s) => s.id));
  for (const s of MARKET_SOURCES) {
    if (s.isNew) {
      const existing = await db.source.findUnique({ where: { id: s.id } });
      await db.source.upsert({
        where: { id: s.id },
        create: {
          id: s.id,
          nameFa: s.nameFa,
          nameEn: s.nameEn,
          domain: s.domain,
          altDomains: s.altDomains,
          language: 'en',
          category: 'energy',
          allowedPaths: '',
          logo: '',
          enabled: true,
          freeAccess: s.freeAccess,
          rssUrl: null,
          custom: true,
        },
        update: { enabled: true, nameFa: s.nameFa, nameEn: s.nameEn, domain: s.domain, altDomains: s.altDomains, freeAccess: s.freeAccess, custom: true },
      });
      if (!existing) report.sourcesCreated++;
      else report.sourcesEnabled++;
    } else {
      // رسانه داخلی مجاز — فعال می‌ماند
      const def = SOURCES.find((x) => x.id === s.id);
      await db.source.upsert({
        where: { id: s.id },
        create: {
          id: s.id,
          nameFa: def?.nameFa ?? s.nameFa,
          nameEn: def?.nameEn ?? s.nameEn,
          domain: s.domain,
          altDomains: (def?.altDomains ?? []).join(','),
          language: 'en',
          category: def?.category ?? 'energy',
          allowedPaths: (def?.allowedPaths ?? []).join(','),
          logo: '',
          enabled: true,
          freeAccess: def?.freeAccess ?? s.freeAccess,
          rssUrl: null,
          custom: false,
        },
        update: { enabled: true },
      });
      report.sourcesEnabled++;
    }
  }

  // غیرفعال‌سازی همه رسانه‌های دیگر (داخلی + سفارشی) که در فهرست مجاز نیستند
  const allRows = await db.source.findMany();
  for (const row of allRows) {
    if (allowedIds.has(row.id)) continue;
    if (!row.enabled) continue;
    if (row.custom && !row.id.startsWith('web:')) {
      await db.source.update({ where: { id: row.id }, data: { enabled: false } });
      report.sourcesDisabled++;
    } else if (!row.custom) {
      const def = SOURCES.find((x) => x.id === row.id);
      await db.source.upsert({
        where: { id: row.id },
        create: {
          id: row.id,
          nameFa: def?.nameFa ?? row.nameFa,
          nameEn: def?.nameEn ?? row.nameEn,
          domain: row.domain,
          altDomains: row.altDomains,
          language: row.language,
          category: row.category,
          allowedPaths: row.allowedPaths,
          logo: row.logo,
          enabled: false,
          freeAccess: row.freeAccess,
          rssUrl: row.rssUrl,
          custom: false,
        },
        update: { enabled: false },
      });
      report.sourcesDisabled++;
    }
  }

  // ── ۲) حذف همه پایش‌های قبلی ──
  const del = await db.monitoredKeyword.deleteMany({});
  report.monitorsDeleted = del.count;

  // ── ۳) درج مستثنی‌های سراسری (اگر رکورد موجود نباشد) ──
  const exRow = await db.appSetting.findUnique({ where: { key: NEWS_EXCLUDE_SETTING_KEY } });
  if (!exRow) {
    await db.appSetting.create({
      data: { key: NEWS_EXCLUDE_SETTING_KEY, value: DEFAULT_NEWS_EXCLUDE_PHRASES.join(', ') },
    });
    report.excludeSeeded = true;
  }

  // ── ۴) ساخت ۲۵ پایش گروهی ──
  const intervalMs = MARKET_WATCH_INTERVAL_MIN * 60_000;
  let index = 0;
  for (const g of MARKET_GROUPS) {
    const enKeyword = g.searchTerms[0] ?? g.phrases[0];
    const enSyn = g.phrases.filter((p) => p !== enKeyword);
    // شروع پلکانی — اولین اجرای هر گروه: اکنون + index دقیقه
    const lastRunAt = new Date(Date.now() - intervalMs + index * STAGGER_OFFSET_MS);
    const dueAt = new Date(lastRunAt.getTime() + intervalMs);

    const row = await db.monitoredKeyword.create({
      data: {
        name: `${String(index + 1).padStart(2, '0')} ـ ${g.title} — پایش بازار`,
        faKeyword: null,
        enKeyword,
        faSynonyms: '',
        enSynonyms: joinPhraseList(enSyn),
        exclude: EDITOR_DEFAULT_EXCLUDE,
        searchTerms: joinPhraseList(g.searchTerms),
        timeRange: 'h24',
        sources: '[]', // همه منابع فعال = دقیقاً ۳۰ دامنه مجاز
        anySite: false, // اپشن «تمام سایت‌ها» خاموش — دستور سردبیر
        intervalMin: MARKET_WATCH_INTERVAL_MIN,
        telegramSend: true,
        threadId: null,
        baselineDone: false, // بار اول فقط Baseline
        overlapMin: 120,
        presetKey: MARKET_WATCH_PRESET_KEY,
        familyKey: g.familyKey,
        sendMode: 'single',
        active: true,
        lastRunAt,
      },
    });

    // تأیید بازخوانی — هیچ عبارتی نباید بی‌صدا ناقص ذخیره شده باشد
    const back = await db.monitoredKeyword.findUnique({ where: { id: row.id } });
    const expectedSyn = joinPhraseList(enSyn);
    const expectedSearch = joinPhraseList(g.searchTerms);
    if (
      back &&
      back.enKeyword === enKeyword &&
      back.enSynonyms === expectedSyn &&
      back.searchTerms === expectedSearch &&
      back.intervalMin === MARKET_WATCH_INTERVAL_MIN &&
      back.anySite === false &&
      back.presetKey === MARKET_WATCH_PRESET_KEY
    ) {
      report.readbackVerified++;
    } else {
      report.readbackErrors.push(`گروه ${g.familyKey} — بازخوانی رکورد ${row.id} با ورودی یکسان نیست`);
    }

    report.monitorsCreated++;
    report.firstRunSchedule.push({ familyKey: g.familyKey, dueAt: dueAt.toISOString() });
    index++;
  }

  return report;
}
