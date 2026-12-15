import { FoodItem } from '../types';
import { SAMPLE_FOOD_DATABASE } from './seedData';

const USER_AGENT = 'CardioVitalsPro/1.0 (support@fajostech.com)';

function mapProductToFoodItem(product: any, fallbackBarcode: string): FoodItem | null {
  if (!product) return null;
  const name = product.product_name || product.product_name_en || product.generic_name;
  if (!name) return null;

  const nutr = product.nutriments || {};
  // sodium_100g is in grams -> multiply by 1000 for mg; fallback to salt_100g * 400mg
  let sodiumMg = 0;
  if (typeof nutr.sodium_100g === 'number') {
    sodiumMg = Math.round(nutr.sodium_100g * 1000);
  } else if (typeof nutr.salt_100g === 'number') {
    sodiumMg = Math.round(nutr.salt_100g * 400);
  }

  const caloriesPer100g = Math.round(
    Number(nutr['energy-kcal_100g'] ?? nutr['energy-kcal'] ?? 0) || 0
  );
  const carbsG = Math.round((Number(nutr.carbohydrates_100g ?? 0) || 0) * 10) / 10;
  const sugarG = Math.round((Number(nutr.sugars_100g ?? 0) || 0) * 10) / 10;
  const fatG = Math.round((Number(nutr.fat_100g ?? 0) || 0) * 10) / 10;
  const proteinG = Math.round((Number(nutr.proteins_100g ?? 0) || 0) * 10) / 10;

  const rawGrade = String(product.nutriscore_grade || '').toUpperCase();
  let nutriScore: FoodItem['nutriScore'];
  if (['A', 'B', 'C', 'D', 'E'].includes(rawGrade)) {
    nutriScore = rawGrade as FoodItem['nutriScore'];
  } else if (sodiumMg <= 140 && sugarG <= 5) {
    nutriScore = 'A';
  } else if (sodiumMg <= 300 && sugarG <= 12) {
    nutriScore = 'B';
  } else if (sodiumMg <= 500) {
    nutriScore = 'C';
  } else if (sodiumMg <= 800) {
    nutriScore = 'D';
  } else {
    nutriScore = 'E';
  }

  const barcode = String(product.code || fallbackBarcode || '');

  return {
    id: `off_${barcode || Date.now()}`,
    barcode,
    name: String(name).trim(),
    brand: String(product.brands || 'Packaged Food').split(',')[0].trim(),
    caloriesPer100g,
    sodiumMg,
    carbsG,
    sugarG,
    fatG,
    proteinG,
    nutriScore,
    hypertensionFriendly: sodiumMg <= 400,
  };
}

export async function lookupFoodByBarcode(barcode: string): Promise<FoodItem | null> {
  const clean = barcode.trim();
  if (!clean) return null;

  // Check local sample database first for instant match
  const localMatch = SAMPLE_FOOD_DATABASE.find((f) => f.barcode === clean);
  if (localMatch) return localMatch;

  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
    clean
  )}.json?fields=code,product_name,product_name_en,generic_name,brands,nutriments,nutriscore_grade`;

  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
  });

  if (!response.ok) return null;
  const json = await response.json();
  if (json.status !== 1 || !json.product) return null;

  return mapProductToFoodItem(json.product, clean);
}

export async function searchFoodsOnline(query: string): Promise<FoodItem[]> {
  const clean = query.trim();
  if (!clean) return SAMPLE_FOOD_DATABASE;

  // If user typed digits only (a barcode), try exact barcode lookup first
  if (/^\d{8,14}$/.test(clean)) {
    const exact = await lookupFoodByBarcode(clean);
    if (exact) return [exact];
  }

  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
    clean
  )}&search_simple=1&action=process&json=1&page_size=8&fields=code,product_name,product_name_en,generic_name,brands,nutriments,nutriscore_grade`;

  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
  });

  if (!response.ok) {
    return SAMPLE_FOOD_DATABASE.filter(
      (f) =>
        f.name.toLowerCase().includes(clean.toLowerCase()) ||
        f.brand.toLowerCase().includes(clean.toLowerCase())
    );
  }

  const json = await response.json();
  const products: any[] = json.products || [];
  const mapped: FoodItem[] = [];
  for (const p of products) {
    const item = mapProductToFoodItem(p, p.code || '');
    if (item) mapped.push(item);
  }

  return mapped;
}
