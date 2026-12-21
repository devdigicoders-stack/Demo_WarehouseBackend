require('dotenv').config();
const mongoose = require('mongoose');
const MasterOption = require('./models/MasterOption');
const Product = require('./models/Product');

const CATEGORIES = [
  'Basic GP',
  'Nec Group',
  'Hosp Comf GP',
  'LPG GP',
  'FOL GP',
  'FOL PM GP',
  'Hyg/Chem GP',
  'Sup PM GP',
  'G&F GP',
  'Fresh GP',
];

const MAIN_UNITS = [
  'Carton SA',
  'Tin 15 Kg SA',
  'Tin 13 Kg SA',
  'Tin 18 Ltr SQR SA',
  'Jute Bag 50 Kg SA',
  "New 'B' Twill Jute Bag 50 Kg SA",
  'New HDPE Bag 50 Kg SA',
  'Poly Bag 50 Kg SA',
  'Poly Bag 40 Kg SA',
  'Poly Bag 30 Kg SA',
  'Poly Bag 25 Kg SA',
  'Poly Bag 20 Kg SA',
  'Poly Bag 15 Kg SA',
  'Poly Bag 10 Kg SA',
  'CFC Box SA',
  'CFB Box SA',
];

const BASE_UNITS = [
  'Pouch',
  'Bottle',
  'Tin',
  'Kg',
  'Litre',
  'Packet',
  'Piece',
  'Bag',
  'Box',
];

const SUB_UNITS = [
  { value: 'g', label: 'Gram (g)' },
  { value: 'ml', label: 'Milliliter (ml)' },
  { value: 'Kg', label: 'Kilogram (Kg)' },
  { value: 'Ltr', label: 'Liter (Ltr)' },
  { value: 'Piece', label: 'Piece' },
];

const S1 = 'SH-01 (Shed 1: Rice & Refined)';
const S2 = 'SH-02 (Shed 2: Ata)';
const S3 = 'SH-03 (Shed 3: Refined)';
const S4 = 'SH-04 (Shed 4: Dal & Sugar)';
const S5 = 'SH-05 (Shed 5: Neccessary & Hospital Comfort)';

// [name, category, maxUnit, minUnit, ratio, subUnitSize, subUnit, storageZone, shadeId]
const RAW_PRODUCTS = [
  // --- IMAGE 1: BASIC GROUP & PACKAGING (1-36) ---
  ['Atta', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S2, 'SH02'],
  ['Rice', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S1, 'SH01'],
  ['Sugar', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Salt', 'Basic GP', 'Poly Bag 25 Kg SA', 'Packet', 25, 1, 'Kg', S4, 'SH04'],
  ['R/SF Oil', 'Basic GP', 'Tin 15 Kg SA', 'Tin', 1, 15, 'Kg', S1, 'SH01'],
  ['R/M Oil', 'Basic GP', 'Tin 15 Kg SA', 'Tin', 1, 15, 'Kg', S3, 'SH03'],
  ['R/GN Oil', 'Basic GP', 'Tin 15 Kg SA', 'Tin', 1, 15, 'Kg', S3, 'SH03'],
  ['Dal Chana', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Arhar', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Massur Crd', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Moong W', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Urd Crd', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ["Urd 'D'", 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ["Massur 'W'", 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ["Urd 'W'", 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Moong Crd', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ["Moong 'D'", 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Rajmah', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['K/ Chana', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Lobia', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Jowar', 'G&F GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Ragi', 'G&F GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Bajra', 'G&F GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['Bag 1 MD BTSA', 'Sup PM GP', 'Jute Bag 50 Kg SA', 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ["New 'B' Twill", 'Sup PM GP', "New 'B' Twill Jute Bag 50 Kg SA", 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ['P/ Bag 50 KG SA', 'Sup PM GP', 'Poly Bag 50 Kg SA', 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ['P/ Bag 25 Kg SA', 'Sup PM GP', 'Poly Bag 25 Kg SA', 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ['15 Kg Tin SA', 'Sup PM GP', 'Tin 15 Kg SA', 'Piece', 1, 1, 'Piece', S5, 'SH05'],
  ['Tin 15 KG ISI Mk SQR SA', 'Sup PM GP', 'Tin 15 Kg SA', 'Piece', 1, 1, 'Piece', S5, 'SH05'],
  ['CFC SA', 'Sup PM GP', 'CFC Box SA', 'Piece', 10, 1, 'Piece', S5, 'SH05'],
  ['New HDPE Bag 50 Kg SA', 'Sup PM GP', 'New HDPE Bag 50 Kg SA', 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ['Jute Bag 50 Kg SA', 'Sup PM GP', 'Jute Bag 50 Kg SA', 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ['P/Bag 30 Kg SA', 'Sup PM GP', 'Poly Bag 30 Kg SA', 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ['Peas Dried', 'Basic GP', 'Jute Bag 50 Kg SA', 'Kg', 50, 1, 'Kg', S4, 'SH04'],
  ['HDPE Bag 20 Kg SA', 'Sup PM GP', 'Poly Bag 20 Kg SA', 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ['13 Kg Tin SA', 'Sup PM GP', 'Tin 13 Kg SA', 'Piece', 1, 1, 'Piece', S5, 'SH05'],

  // --- IMAGE 2 LEFT: NEC / HOSP COMF (1-45) ---
  ["Tea 'R'", 'Nec Group', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Coffee Pdr', 'Nec Group', 'Carton SA', 'Packet', 24, 200, 'g', S5, 'SH05'],
  ['M/Box', 'Nec Group', 'Carton SA', 'Box', 100, 1, 'Piece', S5, 'SH05'],
  ['Suji', 'Nec Group', 'Poly Bag 25 Kg SA', 'Packet', 25, 1, 'Kg', S2, 'SH02'],
  ['Maida', 'Nec Group', 'Poly Bag 25 Kg SA', 'Packet', 25, 1, 'Kg', S2, 'SH02'],
  ['MM Food', 'Hosp Comf GP', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['MB Food', 'Hosp Comf GP', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Jam TD Mix Fruit', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 500, 'g', S5, 'SH05'],
  ['Jam TD Mango', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 500, 'g', S5, 'SH05'],
  ['Jam TD Orange', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 500, 'g', S5, 'SH05'],
  ['Jam TD P/Apple', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 500, 'g', S5, 'SH05'],
  ['Dallia', 'Hosp Comf GP', 'Poly Bag 25 Kg SA', 'Packet', 25, 500, 'g', S2, 'SH02'],
  ['C/Flacks', 'Hosp Comf GP', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['C/Pdr', 'Hosp Comf GP', 'Carton SA', 'Packet', 24, 200, 'g', S5, 'SH05'],
  ['C/Flour', 'Hosp Comf GP', 'Carton SA', 'Packet', 24, 200, 'g', S5, 'SH05'],
  ['Jelly', 'Hosp Comf GP', 'Carton SA', 'Packet', 40, 100, 'g', S5, 'SH05'],
  ['Cheese TD', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 400, 'g', S5, 'SH05'],
  ['Cheese Sprd', 'Hosp Comf GP', 'Carton SA', 'Box', 24, 200, 'g', S5, 'SH05'],
  ['Cheese Slice', 'Hosp Comf GP', 'Carton SA', 'Packet', 24, 200, 'g', S5, 'SH05'],
  ['Cheese Cube', 'Hosp Comf GP', 'Carton SA', 'Box', 24, 200, 'g', S5, 'SH05'],
  ['Soft Drink Maaza', 'Hosp Comf GP', 'Carton SA', 'Bottle', 24, 910, 'ml', S5, 'SH05'],
  ['Soft Drink Coca Cola', 'Hosp Comf GP', 'Carton SA', 'Bottle', 24, 910, 'ml', S5, 'SH05'],
  ['Soft Drink Sprite', 'Hosp Comf GP', 'Carton SA', 'Bottle', 24, 910, 'ml', S5, 'SH05'],
  ['Soft Drink Thums Up', 'Hosp Comf GP', 'Carton SA', 'Bottle', 24, 910, 'ml', S5, 'SH05'],
  ['Soft Drink Limca', 'Hosp Comf GP', 'Carton SA', 'Bottle', 24, 910, 'ml', S5, 'SH05'],
  ['Soft Drink Slice', 'Hosp Comf GP', 'Carton SA', 'Bottle', 24, 910, 'ml', S5, 'SH05'],
  ['Soft Drink Mirinda', 'Hosp Comf GP', 'Carton SA', 'Bottle', 24, 910, 'ml', S5, 'SH05'],
  ['CFC Box SA', 'Sup PM GP', 'CFC Box SA', 'Piece', 10, 1, 'Piece', S5, 'SH05'],
  ['CFB Box SA', 'Sup PM GP', 'CFB Box SA', 'Piece', 10, 1, 'Piece', S5, 'SH05'],
  ['Tin 18 Ltr SQR SA', 'Sup PM GP', 'Tin 18 Ltr SQR SA', 'Piece', 1, 18, 'Ltr', S5, 'SH05'],
  ['New Tin ISI Mk SA', 'Sup PM GP', 'Tin 15 Kg SA', 'Piece', 1, 15, 'Kg', S5, 'SH05'],
  ['5 Ply CFC Box SA', 'Sup PM GP', 'CFC Box SA', 'Piece', 10, 1, 'Piece', S5, 'SH05'],
  ['7 Ply CFC Box SA', 'Sup PM GP', 'CFC Box SA', 'Piece', 10, 1, 'Piece', S5, 'SH05'],
  ['Poly Bag 25 Kg SA', 'Sup PM GP', 'Poly Bag 25 Kg SA', 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ['Poly Bag 15 Kg SA', 'Sup PM GP', 'Poly Bag 15 Kg SA', 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ['Poly Bag 10 Kg SA', 'Sup PM GP', 'Poly Bag 10 Kg SA', 'Piece', 50, 1, 'Piece', S5, 'SH05'],
  ['Biscuits Parle G', 'Nec Group', 'Carton SA', 'Packet', 48, 250, 'g', S5, 'SH05'],
  ['Sago', 'Hosp Comf GP', 'Poly Bag 25 Kg SA', 'Packet', 25, 500, 'g', S5, 'SH05'],
  ['Protinex', 'Hosp Comf GP', 'Carton SA', 'Tin', 12, 400, 'g', S5, 'SH05'],
  ['Horlicks', 'Hosp Comf GP', 'Carton SA', 'Bottle', 12, 500, 'g', S5, 'SH05'],
  ['Semiya', 'Hosp Comf GP', 'Carton SA', 'Packet', 24, 500, 'g', S5, 'SH05'],
  ['R/Juice', 'Hosp Comf GP', 'Carton SA', 'Packet', 12, 1, 'Ltr', S5, 'SH05'],
  ['Honey', 'Hosp Comf GP', 'Carton SA', 'Bottle', 12, 500, 'g', S5, 'SH05'],

  // --- IMAGE 2 RIGHT: HOSP COMF & SPECIAL (1-45) ---
  ['Bournvita', 'Hosp Comf GP', 'Carton SA', 'Bottle', 12, 500, 'g', S5, 'SH05'],
  ['Soyabeen', 'Nec Group', 'Carton SA', 'Packet', 25, 500, 'g', S5, 'SH05'],
  ['Lactogen No-1', 'Hosp Comf GP', 'Carton SA', 'Box', 12, 400, 'g', S5, 'SH05'],
  ['Viniger', 'Nec Group', 'Carton SA', 'Bottle', 12, 700, 'ml', S5, 'SH05'],
  ['Oats', 'Hosp Comf GP', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Tomato Sauce', 'Nec Group', 'Carton SA', 'Bottle', 12, 500, 'g', S5, 'SH05'],
  ['Cerelac', 'Hosp Comf GP', 'Carton SA', 'Box', 12, 300, 'g', S5, 'SH05'],
  ['Mixed Pickle', 'Nec Group', 'Carton SA', 'Bottle', 12, 500, 'g', S5, 'SH05'],
  ['Dog Biscuit', 'G&F GP', 'Carton SA', 'Packet', 12, 1, 'Kg', S5, 'SH05'],
  ['Raison Brown', 'Hosp Comf GP', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Almond Giri', 'Hosp Comf GP', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Apricoted', 'Hosp Comf GP', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Cashew Kernel', 'Hosp Comf GP', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Fruit TD Cocktail', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 850, 'g', S5, 'SH05'],
  ['Fruit TD P/Apple', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 850, 'g', S5, 'SH05'],
  ['Fruit TD', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 850, 'g', S5, 'SH05'],
  ['Butter TD', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 400, 'g', S5, 'SH05'],
  ['Milk Pdr', 'Hosp Comf GP', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ["Milk TD 'S'", 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 400, 'g', S5, 'SH05'],
  ['Fish TD Tunna', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 400, 'g', S5, 'SH05'],
  ['Fish TD Makral', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 400, 'g', S5, 'SH05'],
  ['Chicken Carryd', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 400, 'g', S5, 'SH05'],
  ['Egg Pdr', 'Hosp Comf GP', 'Carton SA', 'Tin', 12, 500, 'g', S5, 'SH05'],
  ['Allo Mater TD', 'Hosp Comf GP', 'Carton SA', 'Tin', 24, 400, 'g', S5, 'SH05'],
  ['Potato Dehyd', 'Nec Group', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Onion Dehyd', 'Nec Group', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['RTE Mix Veg', 'Nec Group', 'Carton SA', 'Pouch', 20, 300, 'g', S5, 'SH05'],
  ['RTE Navratan Korma', 'Nec Group', 'Carton SA', 'Pouch', 20, 300, 'g', S5, 'SH05'],
  ['Peas Dehyd', 'Nec Group', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Veg Dehyd Methi', 'Nec Group', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Veg Dehyd Sarson Ka Sag', 'Nec Group', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Beans Dehyd Rajmah', 'Nec Group', 'Carton SA', 'Packet', 20, 500, 'g', S5, 'SH05'],
  ['Mutton Palak Gosht', 'Nec Group', 'Carton SA', 'Pouch', 20, 300, 'g', S5, 'SH05'],
  ['Juice Mix Fruit', 'Hosp Comf GP', 'Carton SA', 'Packet', 12, 1, 'Ltr', S5, 'SH05'],
  ['Amul Lassi', 'Hosp Comf GP', 'Carton SA', 'Packet', 24, 250, 'ml', S5, 'SH05'],
  ['Coconut Water', 'Hosp Comf GP', 'Carton SA', 'Packet', 24, 200, 'ml', S5, 'SH05'],
  ['Limca / 7Up', 'Hosp Comf GP', 'Carton SA', 'Bottle', 24, 910, 'ml', S5, 'SH05'],
  ['Fanta / Mirinda', 'Hosp Comf GP', 'Carton SA', 'Bottle', 24, 910, 'ml', S5, 'SH05'],
  ['Real Juice', 'Hosp Comf GP', 'Carton SA', 'Packet', 12, 1, 'Ltr', S5, 'SH05'],
  ['Safri Ghee', 'Basic GP', 'Tin 15 Kg SA', 'Tin', 1, 15, 'Kg', S1, 'SH01'],
];

async function run() {
  await mongoose.connect(process.env.MONGO_URI);

  // 1. Replace Category, Main Unit, Base Unit, Sub Unit master options (preserve vehicle_type & movement_type)
  await MasterOption.deleteMany({
    type: { $in: ['category', 'main_unit', 'base_unit', 'sub_unit'] },
  });

  const optDocs = [
    ...CATEGORIES.map((c) => ({ type: 'category', value: c, label: c, active: true })),
    ...MAIN_UNITS.map((u) => ({ type: 'main_unit', value: u, label: u, active: true })),
    ...BASE_UNITS.map((u) => ({ type: 'base_unit', value: u, label: u, active: true })),
    ...SUB_UNITS.map((u) => ({ type: 'sub_unit', value: u.value, label: u.label, active: true })),
  ];
  await MasterOption.insertMany(optDocs);
  console.log(`Seeded ${optDocs.length} MasterOptions (Categories, Main Units, Base Units, Sub-Units)`);

  // 2. Seed Products cleanly
  await Product.deleteMany({});
  const prodDocs = RAW_PRODUCTS.map((item, idx) => {
    const [name, category, maxUnit, minUnit, conversionRatio, subUnitSize, subUnit, storageZone, shadeId] = item;
    const sku = `PRD-${String(idx + 1).padStart(3, '0')}`;
    return {
      name,
      sku,
      category,
      maxUnit,
      outerPackaging: maxUnit,
      minUnit,
      baseUnit: minUnit,
      conversionRatio,
      packSize: conversionRatio,
      subUnitSize,
      subUnit,
      storageZone,
      shadeId,
      currentStock: 0,
      reorderLevel: 50,
      status: 'Active',
    };
  });
  await Product.insertMany(prodDocs);
  console.log(`Seeded ${prodDocs.length} Products across 5 Sheds`);

  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
