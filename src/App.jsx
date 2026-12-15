import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Utensils,
  Sparkles,
  Search,
  Plus,
  Minus,
  Trash2,
  Lock,
  Unlock,
  ArrowLeftRight,
  ExternalLink,
  AlertCircle,
  X,
  Flame,
  Dumbbell,
  Wheat,
  Droplet,
  CheckCircle2,
  Shuffle,
  Clock,
  ClipboardPaste,
  Upload,
  RotateCcw,
  SlidersHorizontal,
  Info,
  ChefHat,
  Zap,
  ShieldCheck,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  User,
  Mail,
  KeyRound,
  Loader2,
  RefreshCw,
  Calendar
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup
} from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore';

// ============================================================================
// 0. DUAL-ENVIRONMENT INITIALIZATION (VERCEL LIVE SITE + GEMINI PREVIEW)
// ============================================================================

const isLiveHost = typeof window !== 'undefined' && Boolean(window.__HUFFMAN_LIVE_HOST__);

const liveFirebaseConfig =
  typeof window !== 'undefined' &&
  window.__HUFFMAN_FIREBASE_CONFIG__ &&
  window.__HUFFMAN_FIREBASE_CONFIG__.apiKey &&
  window.__HUFFMAN_FIREBASE_CONFIG__.apiKey !== 'PASTE_YOUR_API_KEY_HERE'
    ? window.__HUFFMAN_FIREBASE_CONFIG__
    : null;

const sandboxFirebaseConfig =
  !liveFirebaseConfig && typeof __firebase_config !== 'undefined' && __firebase_config
    ? JSON.parse(__firebase_config)
    : null;

const activeFirebaseConfig = liveFirebaseConfig || sandboxFirebaseConfig;
const isLiveFirebase = Boolean(liveFirebaseConfig);

const firebaseApp = activeFirebaseConfig ? initializeApp(activeFirebaseConfig) : null;
const auth = firebaseApp ? getAuth(firebaseApp) : null;
const db = firebaseApp ? getFirestore(firebaseApp) : null;
const appId = typeof __app_id !== 'undefined' ? __app_id : 'huffman-macro-planner';

function normalizeAccountId(identifier) {
  return String(identifier || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._@-]/g, '')
    .replace(/\./g, '_dot_')
    .replace(/@/g, '_at_');
}

function createSalt() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function hashPassword(password, salt) {
  const input = `${salt}::${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const data = new TextEncoder().encode(input);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

function getLocalDateStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function friendlyFirebaseError(err) {
  const code = err?.code || '';
  if (code.includes('email-already-in-use')) return 'That email already has an account. Try Sign In instead.';
  if (code.includes('invalid-email')) return 'Please enter a valid email address.';
  if (code.includes('weak-password')) return 'Password must be at least 6 characters.';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'Incorrect email or password. Please check and try again.';
  }
  if (code.includes('popup-closed-by-user')) return 'Sign-in popup was closed before finishing.';
  if (code.includes('unauthorized-domain')) {
    return 'This website domain needs to be added to Firebase Authorized Domains (see Step 4 in your Launch Guide).';
  }
  return err?.message || 'Could not sign in right now. Please try again.';
}

// ============================================================================
// 1. CONSTANTS, THEME & AUTHENTIC STARTER MENU (~36 HUFFMAN DISHES)
// ============================================================================

const CRIMSON = '#C8102E';
const HUFFMAN_URL = 'https://denison.nmcfood.com/locations/the-table-at-huffman/';

const MEAL_PERIODS = [
  { id: 'Breakfast', hours: '7:30 – 10:30 AM', shortHours: '7:30–10:30a' },
  { id: 'Lunch', hours: '11:30 AM – 2:00 PM', shortHours: '11:30a–2p' },
  { id: 'Dinner', hours: '5:00 – 9:00 PM', shortHours: '5–9p' }
];

const MEAL_SCHEDULE_PRESETS = [
  { label: 'All 3', meals: ['Breakfast', 'Lunch', 'Dinner'] },
  { label: 'Lunch + Dinner', meals: ['Lunch', 'Dinner'] },
  { label: 'Breakfast + Dinner', meals: ['Breakfast', 'Dinner'] }
];

function getMealWeights(includedMeals) {
  const active = includedMeals?.length ? includedMeals : ['Breakfast', 'Lunch', 'Dinner'];
  if (active.length === 1) return { [active[0]]: 1.0 };
  if (active.length === 3) return { Breakfast: 0.25, Lunch: 0.37, Dinner: 0.38 };
  if (active.includes('Lunch') && active.includes('Dinner')) {
    return { Lunch: 0.48, Dinner: 0.52 };
  }
  if (active.includes('Breakfast') && active.includes('Dinner')) {
    return { Breakfast: 0.40, Dinner: 0.60 };
  }
  return { Breakfast: 0.42, Lunch: 0.58 };
}

const ALLERGEN_OPTIONS = [
  'Milk',
  'Egg',
  'Wheat',
  'Gluten',
  'Soybean',
  'Peanut',
  'Tree Nut',
  'Fish',
  'Shellfish',
  'Sesame'
];

const DIETARY_OPTIONS = ['Vegetarian', 'Vegan', 'Made without Gluten', 'Local', 'Coolfood'];

const GOAL_PRESETS = [
  {
    id: 'cut',
    label: 'Cut / Fat Loss',
    desc: 'Calorie deficit, high protein',
    calories: 1900,
    protein: 165,
    carbs: 170,
    fat: 60
  },
  {
    id: 'lean_protein',
    label: 'Lean High-Protein',
    desc: 'Recomp & athletic recovery',
    calories: 2250,
    protein: 185,
    carbs: 220,
    fat: 68
  },
  {
    id: 'maintain',
    label: 'Maintain',
    desc: 'Balanced campus energy',
    calories: 2450,
    protein: 165,
    carbs: 275,
    fat: 75
  },
  {
    id: 'bulk',
    label: 'Lean Bulk',
    desc: 'Steady muscle & weight gain',
    calories: 2950,
    protein: 195,
    carbs: 365,
    fat: 80
  }
];

const DEFAULT_GOALS = {
  presetId: 'maintain',
  calories: 2450,
  protein: 165,
  carbs: 275,
  fat: 75,
  includedMeals: ['Breakfast', 'Lunch', 'Dinner'],
  excludedAllergens: [],
  dietaryTags: [],
  preferencesNote: ''
};

// 36 authentic Table at Huffman dishes across Breakfast, Lunch, and Dinner
const STARTER_HUFFMAN_MENU = [
  // ---- BREAKFAST (12) ----
  {
    id: 'bf-mixed-berry-smoothie',
    name: 'Mixed Berry Mojo Smoothie',
    meal: 'Breakfast',
    station: 'Smoothie & Yogurt Bar',
    servingSize: '5 oz',
    calories: 100,
    protein: 4,
    carbs: 21,
    fat: 0,
    fiber: 2,
    sugar: 16,
    sodium: 35,
    allergens: ['Milk'],
    tags: ['Vegetarian', 'Made without Gluten'],
    ingredients: 'Mixed berries, nonfat yogurt, apple juice, banana.'
  },
  {
    id: 'bf-peachy-keen-smoothie',
    name: 'Peachy Keen Smoothie',
    meal: 'Breakfast',
    station: 'Smoothie & Yogurt Bar',
    servingSize: '5 oz',
    calories: 100,
    protein: 4,
    carbs: 20,
    fat: 0,
    fiber: 1,
    sugar: 17,
    sodium: 30,
    allergens: ['Milk'],
    tags: ['Vegetarian', 'Made without Gluten'],
    ingredients: 'Peaches, nonfat yogurt, orange juice, honey.'
  },
  {
    id: 'bf-vanilla-greek-yogurt',
    name: 'Nonfat Vanilla Greek Yogurt',
    meal: 'Breakfast',
    station: 'Smoothie & Yogurt Bar',
    servingSize: '0.5 cup',
    calories: 90,
    protein: 9,
    carbs: 11,
    fat: 0,
    fiber: 0,
    sugar: 9,
    sodium: 45,
    allergens: ['Milk'],
    tags: ['Vegetarian', 'Made without Gluten'],
    ingredients: 'Cultured pasteurized Grade A nonfat milk, cane sugar, vanilla.'
  },
  {
    id: 'bf-cottage-cheese',
    name: 'Cottage Cheese',
    meal: 'Breakfast',
    station: 'Smoothie & Yogurt Bar',
    servingSize: '0.5 cup',
    calories: 90,
    protein: 13,
    carbs: 5,
    fat: 2.5,
    fiber: 0,
    sugar: 4,
    sodium: 360,
    allergens: ['Milk'],
    tags: ['Vegetarian', 'Made without Gluten'],
    ingredients: 'Cultured skim milk, milk, cream, salt.'
  },
  {
    id: 'bf-cinnamon-granola',
    name: 'Signature Cinnamon Granola',
    meal: 'Breakfast',
    station: 'Smoothie & Yogurt Bar',
    servingSize: '0.5 cup',
    calories: 390,
    protein: 7,
    carbs: 73,
    fat: 8,
    fiber: 5,
    sugar: 22,
    sodium: 110,
    allergens: ['Wheat', 'Gluten'],
    tags: ['Vegetarian'],
    ingredients: 'Rolled oats, brown sugar, honey, canola oil, cinnamon, sea salt.'
  },
  {
    id: 'bf-scrambled-eggs',
    name: 'Cage-Free Scrambled Eggs',
    meal: 'Breakfast',
    station: 'Breakfast Grill',
    servingSize: '1/2 cup',
    calories: 180,
    protein: 13,
    carbs: 2,
    fat: 13,
    fiber: 0,
    sugar: 1,
    sodium: 190,
    allergens: ['Egg', 'Milk'],
    tags: ['Vegetarian', 'Made without Gluten'],
    ingredients: 'Whole eggs, milk, butter, salt, black pepper.'
  },
  {
    id: 'bf-egg-whites',
    name: 'Scrambled Egg Whites',
    meal: 'Breakfast',
    station: 'Breakfast Grill',
    servingSize: '1/2 cup',
    calories: 65,
    protein: 13,
    carbs: 1,
    fat: 0,
    fiber: 0,
    sugar: 0,
    sodium: 185,
    allergens: ['Egg'],
    tags: ['Vegetarian', 'Made without Gluten'],
    ingredients: 'Pasteurized liquid egg whites, sea salt, black pepper.'
  },
  {
    id: 'bf-turkey-sausage',
    name: 'Turkey Sausage Links',
    meal: 'Breakfast',
    station: 'Breakfast Grill',
    servingSize: '2 links',
    calories: 140,
    protein: 12,
    carbs: 2,
    fat: 9,
    fiber: 0,
    sugar: 1,
    sodium: 360,
    allergens: [],
    tags: ['Made without Gluten'],
    ingredients: 'Turkey, water, salt, spices, dextrose.'
  },
  {
    id: 'bf-steel-cut-oatmeal',
    name: 'Warm Steel-Cut Oatmeal',
    meal: 'Breakfast',
    station: 'Morning Grains',
    servingSize: '1 cup',
    calories: 170,
    protein: 6,
    carbs: 31,
    fat: 3,
    fiber: 5,
    sugar: 1,
    sodium: 95,
    allergens: [],
    tags: ['Vegan', 'Vegetarian'],
    ingredients: 'Water, steel-cut whole grain oats, sea salt.'
  },
  {
    id: 'bf-breakfast-potatoes',
    name: 'Seasoned Breakfast Potatoes',
    meal: 'Breakfast',
    station: 'Breakfast Grill',
    servingSize: '3/4 cup',
    calories: 160,
    protein: 3,
    carbs: 28,
    fat: 4.5,
    fiber: 3,
    sugar: 1,
    sodium: 270,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Red potatoes, canola oil, paprika, garlic powder, onion powder, salt.'
  },
  {
    id: 'bf-whole-wheat-toast',
    name: 'Whole Wheat Toast',
    meal: 'Breakfast',
    station: 'Bakery',
    servingSize: '2 slices',
    calories: 160,
    protein: 8,
    carbs: 28,
    fat: 2,
    fiber: 4,
    sugar: 4,
    sodium: 260,
    allergens: ['Wheat', 'Gluten', 'Soybean'],
    tags: ['Vegan', 'Vegetarian'],
    ingredients: 'Whole wheat flour, water, yeast, brown sugar, wheat gluten, salt.'
  },
  {
    id: 'bf-fresh-fruit-bowl',
    name: 'Seasonal Fresh Fruit Bowl',
    meal: 'Breakfast',
    station: 'Smoothie & Yogurt Bar',
    servingSize: '1 cup',
    calories: 80,
    protein: 1,
    carbs: 20,
    fat: 0,
    fiber: 3,
    sugar: 15,
    sodium: 5,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Cantaloupe, honeydew, pineapple, red grapes, strawberries.'
  },

  // ---- LUNCH (12) ----
  {
    id: 'ln-grilled-chicken-breast',
    name: 'Grilled Herb Chicken Breast',
    meal: 'Lunch',
    station: 'Flame Grill',
    servingSize: '4 oz',
    calories: 185,
    protein: 35,
    carbs: 1,
    fat: 4,
    fiber: 0,
    sugar: 0,
    sodium: 290,
    allergens: [],
    tags: ['Made without Gluten'],
    ingredients: 'Boneless skinless chicken breast, olive oil, lemon juice, rosemary, garlic, salt.'
  },
  {
    id: 'ln-jasmine-rice',
    name: 'Steamed Jasmine Rice',
    meal: 'Lunch',
    station: 'Global Kitchen',
    servingSize: '3/4 cup',
    calories: 205,
    protein: 4,
    carbs: 45,
    fat: 0.5,
    fiber: 1,
    sugar: 0,
    sodium: 15,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Jasmine rice, water.'
  },
  {
    id: 'ln-steamed-broccoli',
    name: 'Steamed Broccoli Florets',
    meal: 'Lunch',
    station: 'Harvest Table',
    servingSize: '1 cup',
    calories: 55,
    protein: 4,
    carbs: 8,
    fat: 1,
    fiber: 4,
    sugar: 2,
    sodium: 110,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Fresh broccoli florets, light sea salt.'
  },
  {
    id: 'ln-black-bean-burger',
    name: 'Southwest Black Bean Burger',
    meal: 'Lunch',
    station: 'Flame Grill',
    servingSize: '1 patty w/ bun',
    calories: 340,
    protein: 16,
    carbs: 52,
    fat: 8,
    fiber: 9,
    sugar: 5,
    sodium: 520,
    allergens: ['Wheat', 'Gluten', 'Soybean'],
    tags: ['Vegan', 'Vegetarian'],
    ingredients: 'Black beans, brown rice, corn, red bell pepper, spices, whole wheat bun.'
  },
  {
    id: 'ln-turkey-avocado-wrap',
    name: 'Turkey Avocado Wrap',
    meal: 'Lunch',
    station: 'Huffman Deli',
    servingSize: '1 wrap',
    calories: 410,
    protein: 29,
    carbs: 38,
    fat: 16,
    fiber: 6,
    sugar: 3,
    sodium: 710,
    allergens: ['Wheat', 'Gluten'],
    tags: [],
    ingredients: 'Whole wheat tortilla, roasted turkey breast, avocado, baby spinach, tomato.'
  },
  {
    id: 'ln-mixed-greens-salad',
    name: 'Mixed Greens Salad',
    meal: 'Lunch',
    station: 'Salad Bar',
    servingSize: '2 cups',
    calories: 45,
    protein: 2,
    carbs: 7,
    fat: 1,
    fiber: 3,
    sugar: 3,
    sodium: 45,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Spring mix, baby spinach, cucumber, cherry tomatoes, shredded carrots.'
  },
  {
    id: 'ln-roasted-sweet-potatoes',
    name: 'Roasted Sweet Potatoes',
    meal: 'Lunch',
    station: 'Harvest Table',
    servingSize: '3/4 cup',
    calories: 175,
    protein: 2.5,
    carbs: 34,
    fat: 3.5,
    fiber: 4.5,
    sugar: 9,
    sodium: 165,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Sweet potatoes, canola oil, cinnamon, sea salt.'
  },
  {
    id: 'ln-black-bean-quinoa',
    name: 'Black Bean Quinoa Bowl',
    meal: 'Lunch',
    station: 'Plant Forward',
    servingSize: '1.5 cups',
    calories: 340,
    protein: 14,
    carbs: 54,
    fat: 7,
    fiber: 11,
    sugar: 3,
    sodium: 380,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Tri-color quinoa, black beans, roasted corn, red bell pepper, cilantro lime.'
  },
  {
    id: 'ln-chicken-caesar-salad',
    name: 'Grilled Chicken Caesar Salad',
    meal: 'Lunch',
    station: 'Salad Bar',
    servingSize: '1 bowl',
    calories: 360,
    protein: 32,
    carbs: 14,
    fat: 19,
    fiber: 3,
    sugar: 2,
    sodium: 640,
    allergens: ['Milk', 'Egg', 'Wheat', 'Gluten', 'Fish'],
    tags: [],
    ingredients: 'Romaine lettuce, grilled chicken breast, parmesan cheese, croutons, Caesar dressing.'
  },
  {
    id: 'ln-steamed-edamame',
    name: 'Steamed Sea Salt Edamame',
    meal: 'Lunch',
    station: 'Plant Forward',
    servingSize: '3/4 cup',
    calories: 140,
    protein: 13,
    carbs: 11,
    fat: 5,
    fiber: 5,
    sugar: 2,
    sodium: 210,
    allergens: ['Soybean'],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Shelled soybeans, sea salt.'
  },
  {
    id: 'ln-hummus-pita',
    name: 'Roasted Red Pepper Hummus & Pita',
    meal: 'Lunch',
    station: 'Huffman Deli',
    servingSize: '1/3 cup + pita',
    calories: 250,
    protein: 8,
    carbs: 36,
    fat: 8,
    fiber: 5,
    sugar: 2,
    sodium: 390,
    allergens: ['Wheat', 'Gluten', 'Sesame'],
    tags: ['Vegan', 'Vegetarian'],
    ingredients: 'Chickpeas, tahini, roasted red peppers, olive oil, garlic, whole wheat pita.'
  },
  {
    id: 'ln-tomato-basil-soup',
    name: 'Creamy Tomato Basil Soup',
    meal: 'Lunch',
    station: 'Soup Kettle',
    servingSize: '1 cup',
    calories: 165,
    protein: 4,
    carbs: 21,
    fat: 7,
    fiber: 3,
    sugar: 11,
    sodium: 590,
    allergens: ['Milk'],
    tags: ['Vegetarian', 'Made without Gluten'],
    ingredients: 'Crushed tomatoes, vegetable broth, heavy cream, sweet basil, onion, garlic.'
  },

  // ---- DINNER (12) ----
  {
    id: 'dn-baked-salmon',
    name: 'Lemon Herb Baked Salmon',
    meal: 'Dinner',
    station: 'Chef Entrees',
    servingSize: '5 oz',
    calories: 290,
    protein: 32,
    carbs: 1,
    fat: 17,
    fiber: 0,
    sugar: 0,
    sodium: 260,
    allergens: ['Fish'],
    tags: ['Made without Gluten'],
    ingredients: 'Atlantic salmon fillet, olive oil, lemon juice, dill, sea salt.'
  },
  {
    id: 'dn-grilled-chicken-dinner',
    name: 'Grilled Herb Chicken Breast',
    meal: 'Dinner',
    station: 'Flame Grill',
    servingSize: '5 oz',
    calories: 230,
    protein: 43,
    carbs: 1,
    fat: 5,
    fiber: 0,
    sugar: 0,
    sodium: 340,
    allergens: [],
    tags: ['Made without Gluten'],
    ingredients: 'Chicken breast, olive oil, garlic, oregano, lemon zest, salt.'
  },
  {
    id: 'dn-pasta-marinara',
    name: 'Penne Pasta Marinara',
    meal: 'Dinner',
    station: 'Pasta & Hearth',
    servingSize: '1.5 cups',
    calories: 350,
    protein: 11,
    carbs: 66,
    fat: 4.5,
    fiber: 5,
    sugar: 9,
    sodium: 480,
    allergens: ['Wheat', 'Gluten'],
    tags: ['Vegan', 'Vegetarian'],
    ingredients: 'Durum wheat penne, crushed San Marzano tomatoes, olive oil, garlic, basil.'
  },
  {
    id: 'dn-turkey-meatballs',
    name: 'Italian Turkey Meatballs',
    meal: 'Dinner',
    station: 'Pasta & Hearth',
    servingSize: '3 meatballs',
    calories: 210,
    protein: 24,
    carbs: 8,
    fat: 9,
    fiber: 1,
    sugar: 2,
    sodium: 430,
    allergens: ['Egg', 'Wheat', 'Gluten', 'Milk'],
    tags: [],
    ingredients: 'Ground turkey, breadcrumbs, egg, parmesan, parsley, garlic, Italian herbs.'
  },
  {
    id: 'dn-beef-broccoli-stirfry',
    name: 'Beef & Broccoli Stir Fry',
    meal: 'Dinner',
    station: 'Global Kitchen',
    servingSize: '1.5 cups',
    calories: 380,
    protein: 30,
    carbs: 22,
    fat: 18,
    fiber: 4,
    sugar: 8,
    sodium: 690,
    allergens: ['Soybean', 'Wheat', 'Gluten', 'Sesame'],
    tags: [],
    ingredients: 'Sliced flank steak, broccoli, garlic, ginger, soy sauce, sesame oil.'
  },
  {
    id: 'dn-tofu-veg-stirfry',
    name: 'Tofu Vegetable Stir Fry',
    meal: 'Dinner',
    station: 'Plant Forward',
    servingSize: '1.5 cups',
    calories: 250,
    protein: 18,
    carbs: 20,
    fat: 11,
    fiber: 4,
    sugar: 6,
    sodium: 490,
    allergens: ['Soybean', 'Sesame'],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Baked firm tofu, snap peas, carrots, bell peppers, tamari, ginger, sesame oil.'
  },
  {
    id: 'dn-roasted-sweet-potatoes',
    name: 'Roasted Sweet Potatoes',
    meal: 'Dinner',
    station: 'Harvest Table',
    servingSize: '3/4 cup',
    calories: 175,
    protein: 2.5,
    carbs: 34,
    fat: 3.5,
    fiber: 4.5,
    sugar: 9,
    sodium: 165,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Sweet potatoes, canola oil, cinnamon, sea salt.'
  },
  {
    id: 'dn-brown-rice',
    name: 'Steamed Brown Rice',
    meal: 'Dinner',
    station: 'Global Kitchen',
    servingSize: '3/4 cup',
    calories: 195,
    protein: 4.5,
    carbs: 41,
    fat: 1.5,
    fiber: 3,
    sugar: 0,
    sodium: 10,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Whole grain brown rice, water.'
  },
  {
    id: 'dn-garlic-green-beans',
    name: 'Garlic Roasted Green Beans',
    meal: 'Dinner',
    station: 'Harvest Table',
    servingSize: '1 cup',
    calories: 70,
    protein: 2,
    carbs: 9,
    fat: 3,
    fiber: 4,
    sugar: 3,
    sodium: 150,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Fresh green beans, olive oil, minced garlic, sea salt, black pepper.'
  },
  {
    id: 'dn-mixed-greens-dinner',
    name: 'Mixed Greens Salad',
    meal: 'Dinner',
    station: 'Salad Bar',
    servingSize: '2 cups',
    calories: 45,
    protein: 2,
    carbs: 7,
    fat: 1,
    fiber: 3,
    sugar: 3,
    sodium: 45,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Spring mix, baby spinach, cucumber, cherry tomatoes, shredded carrots.'
  },
  {
    id: 'dn-cheese-pizza',
    name: 'Brick Oven Cheese Pizza',
    meal: 'Dinner',
    station: 'Pasta & Hearth',
    servingSize: '1 slice',
    calories: 285,
    protein: 13,
    carbs: 35,
    fat: 10,
    fiber: 2,
    sugar: 3,
    sodium: 580,
    allergens: ['Wheat', 'Gluten', 'Milk'],
    tags: ['Vegetarian'],
    ingredients: 'Pizza dough, crushed tomato sauce, whole milk mozzarella, oregano.'
  },
  {
    id: 'dn-lentil-curry',
    name: 'Spiced Red Lentil Curry',
    meal: 'Dinner',
    station: 'Plant Forward',
    servingSize: '1 cup',
    calories: 240,
    protein: 14,
    carbs: 38,
    fat: 4,
    fiber: 9,
    sugar: 4,
    sodium: 420,
    allergens: [],
    tags: ['Vegan', 'Vegetarian', 'Made without Gluten'],
    ingredients: 'Red lentils, diced tomatoes, coconut milk, onion, garlic, ginger, curry spices.'
  }
];

// ============================================================================
// 2. FORMATTING HELPERS
// ============================================================================

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

function parseNum(val) {
  if (typeof val === 'number' && !Number.isNaN(val)) return val;
  if (typeof val === 'string') {
    const m = val.match(/[\d.]+/);
    return m ? parseFloat(m[0]) : 0;
  }
  return 0;
}

function normalizeMealName(raw) {
  const s = String(raw || '').toLowerCase();
  if (s.includes('breakfast') || s.includes('brunch')) return 'Breakfast';
  if (s.includes('lunch')) return 'Lunch';
  if (s.includes('dinner') || s.includes('late night')) return 'Dinner';
  return 'Lunch';
}

// ============================================================================
// 3. ULTRA-FAST O(n) ZERO-BACKTRACKING HTML/JSON PARSER
// ============================================================================

function parseHuffmanFast(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];

  const normalized = rawText.includes('&quot;')
    ? rawText
        .replace(/&quot;/g, '"')
        .replace(/&#34;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&#039;/g, "'")
        .replace(/&#39;/g, "'")
    : rawText;

  const len = normalized.length;
  const lower = normalized.toLowerCase();
  const mealMarkers = [];
  const markerPatterns = [
    { meal: 'Breakfast', tokens: ['id="breakfast"', "id='breakfast'", 'data-meal="breakfast"', '>breakfast<', 'breakfast ('] },
    { meal: 'Lunch', tokens: ['id="lunch"', "id='lunch'", 'data-meal="lunch"', '>lunch<', 'lunch ('] },
    { meal: 'Dinner', tokens: ['id="dinner"', "id='dinner'", 'data-meal="dinner"', '>dinner<', 'dinner ('] }
  ];

  for (const group of markerPatterns) {
    for (const token of group.tokens) {
      let pos = lower.indexOf(token);
      while (pos !== -1) {
        mealMarkers.push({ pos, meal: group.meal });
        pos = lower.indexOf(token, pos + token.length);
      }
    }
  }
  mealMarkers.sort((a, b) => a.pos - b.pos);

  const getMealAt = (pos) => {
    let current = 'Lunch';
    for (let i = 0; i < mealMarkers.length; i++) {
      if (mealMarkers[i].pos <= pos) current = mealMarkers[i].meal;
      else break;
    }
    return current;
  };

  const dishes = [];
  const seen = new Set();
  let cursor = 0;
  let counter = 0;

  while (cursor < len) {
    const idx1 = normalized.indexOf('"facts":[', cursor);
    const idx2 = normalized.indexOf('"facts": [', cursor);
    let idx = -1;
    if (idx1 !== -1 && idx2 !== -1) idx = Math.min(idx1, idx2);
    else idx = idx1 !== -1 ? idx1 : idx2;

    if (idx === -1) break;

    const minStart = Math.max(0, idx - 6000);
    let startIdx = -1;
    let depthBack = 0;
    let inStrBack = false;

    for (let i = idx - 1; i >= minStart; i--) {
      const ch = normalized[i];
      if (ch === '"') {
        let bs = 0;
        let k = i - 1;
        while (k >= minStart && normalized[k] === '\\') {
          bs++;
          k--;
        }
        if (bs % 2 === 0) inStrBack = !inStrBack;
        continue;
      }
      if (!inStrBack) {
        if (ch === '}') depthBack++;
        else if (ch === '{') {
          if (depthBack === 0) {
            startIdx = i;
            break;
          }
          depthBack--;
        }
      }
    }

    if (startIdx === -1) {
      cursor = idx + 9;
      continue;
    }

    const maxEnd = Math.min(len, startIdx + 10000);
    let endIdx = -1;
    let depthFwd = 0;
    let inStrFwd = false;
    let escaped = false;

    for (let i = startIdx; i < maxEnd; i++) {
      const ch = normalized[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && inStrFwd) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inStrFwd = !inStrFwd;
        continue;
      }
      if (!inStrFwd) {
        if (ch === '{') depthFwd++;
        else if (ch === '}') {
          depthFwd--;
          if (depthFwd === 0) {
            endIdx = i;
            break;
          }
        }
      }
    }

    if (endIdx === -1) {
      cursor = idx + 9;
      continue;
    }

    cursor = endIdx + 1;

    try {
      const obj = JSON.parse(normalized.slice(startIdx, endIdx + 1));
      if (!obj || !obj.name || !Array.isArray(obj.facts)) continue;

      const name = String(obj.name).trim();
      if (!name) continue;

      const facts = {};
      for (let f = 0; f < obj.facts.length; f++) {
        const item = obj.facts[f];
        if (item && item.label) {
          facts[String(item.label).toLowerCase().trim()] = parseNum(item.value);
        }
      }

      const calories = Math.round(facts['calories'] ?? parseNum(obj.calories));
      const protein = Math.round((facts['protein'] ?? parseNum(obj.protein)) * 10) / 10;
      const carbs =
        Math.round(
          (facts['total carbohydrate'] ??
            facts['total carbohydrates'] ??
            facts['carbohydrates'] ??
            parseNum(obj.carbs)) * 10
        ) / 10;
      const fat = Math.round((facts['total fat'] ?? facts['fat'] ?? parseNum(obj.fat)) * 10) / 10;
      const fiber = Math.round((facts['dietary fiber'] ?? parseNum(obj.fiber)) * 10) / 10;
      const sugar = Math.round((facts['total sugars'] ?? facts['sugars'] ?? parseNum(obj.sugar)) * 10) / 10;
      const sodium = Math.round(facts['sodium'] ?? parseNum(obj.sodium));

      if (calories === 0 && protein === 0 && carbs === 0 && fat === 0) continue;

      const meal = obj.meal ? normalizeMealName(obj.meal) : getMealAt(startIdx);
      const dedupeKey = `${meal}::${name.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      let allergens = [];
      if (typeof obj.allergens_list === 'string' && obj.allergens_list.trim()) {
        allergens = obj.allergens_list
          .split(/[,;/]/)
          .map((a) => a.trim())
          .filter((a) => a && a.toLowerCase() !== 'none');
      } else if (Array.isArray(obj.allergens)) {
        allergens = obj.allergens.map((a) => (typeof a === 'string' ? a : a?.name || '')).filter(Boolean);
      }

      let tags = [];
      if (Array.isArray(obj.attributes)) {
        tags = obj.attributes.map((a) => (typeof a === 'string' ? a : a?.name || '')).filter(Boolean);
      } else if (Array.isArray(obj.tags)) {
        tags = obj.tags.filter(Boolean);
      }

      const rawIngredients = String(obj.ingredients_list || obj.ingredients || '').trim();
      const ingredients = rawIngredients.length > 300 ? rawIngredients.slice(0, 297) + '...' : rawIngredients;
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24);

      dishes.push({
        id: `${meal.toLowerCase()}-${counter++}-${slug}`,
        name,
        meal,
        station: String(obj.station || obj.category || 'Huffman Station').trim(),
        servingSize: String(obj.serving_size || obj.servingSize || '1 serving').trim(),
        calories,
        protein,
        carbs,
        fat,
        fiber,
        sugar,
        sodium,
        allergens,
        tags,
        ingredients,
        isEstimated: false
      });
    } catch {
      // Ignore malformed JSON slice
    }
  }

  return dishes;
}

// ============================================================================
// 4. GEMINI API HELPER (AUTO-ROUTES TO /api/plan ON VERCEL)
// ============================================================================

async function callGemini(payload) {
  const url = isLiveHost
    ? '/api/plan'
    : 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=';

  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const text = json?.text || json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('Empty AI response');
      return text;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, Math.pow(2, attempt) * 1000));
    }
  }
  throw lastErr || new Error('Gemini request failed');
}

async function parsePlainTextWithGemini(rawText) {
  const cleanText = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 1)
    .join('\n')
    .slice(0, 20000);

  const prompt = `Extract all college dining hall menu dishes from the pasted text below for Denison University's "The Table at Huffman".
Group each dish into "Breakfast", "Lunch", or "Dinner" based on the headings in the text.
Estimate realistic college dining hall serving sizes and nutrition macros (calories, protein, carbs, fat) for each dish.
Ignore navigation links, hours, and footers.

PASTED MENU TEXT:
${cleanText}`;

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING' },
            meal: { type: 'STRING' },
            station: { type: 'STRING' },
            servingSize: { type: 'STRING' },
            calories: { type: 'NUMBER' },
            protein: { type: 'NUMBER' },
            carbs: { type: 'NUMBER' },
            fat: { type: 'NUMBER' }
          },
          required: ['name', 'meal', 'calories', 'protein', 'carbs', 'fat']
        }
      }
    }
  };

  const rawResp = await callGemini(payload);
  const arr = JSON.parse(rawResp);
  if (!Array.isArray(arr)) return [];

  return arr
    .filter((x) => x && x.name && Number(x.calories) > 0)
    .map((x, i) => {
      const meal = normalizeMealName(x.meal);
      const name = String(x.name).trim();
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24);
      return {
        id: `ai-${meal.toLowerCase()}-${i}-${slug}`,
        name,
        meal,
        station: String(x.station || 'Huffman Station').trim(),
        servingSize: String(x.servingSize || '1 serving').trim(),
        calories: Math.round(Number(x.calories) || 0),
        protein: Math.round((Number(x.protein) || 0) * 10) / 10,
        carbs: Math.round((Number(x.carbs) || 0) * 10) / 10,
        fat: Math.round((Number(x.fat) || 0) * 10) / 10,
        fiber: 0,
        sugar: 0,
        sodium: 0,
        allergens: [],
        tags: [],
        ingredients: 'Estimated from pasted menu text.',
        isEstimated: true
      };
    });
}

// ============================================================================
// 5. FILTERING, CULINARY PAIRING ENGINE & AI CHEF MEAL PLANNER
// ============================================================================

function filterMenuForGoals(menu, goals) {
  const exAllergens = (goals.excludedAllergens || []).map((a) => a.toLowerCase());
  const reqTags = (goals.dietaryTags || []).map((t) => t.toLowerCase());

  return menu.filter((dish) => {
    if (exAllergens.length > 0) {
      const dAllergens = (dish.allergens || []).map((a) => a.toLowerCase());
      for (const ex of exAllergens) {
        if (dAllergens.some((a) => a.includes(ex) || ex.includes(a))) return false;
      }
    }
    if (reqTags.length > 0) {
      const dTags = (dish.tags || []).map((t) => t.toLowerCase());
      for (const req of reqTags) {
        if (req === 'vegetarian') {
          if (!dTags.some((t) => t.includes('vegetarian') || t.includes('vegan'))) return false;
        } else if (req === 'vegan') {
          if (!dTags.some((t) => t.includes('vegan'))) return false;
        } else if (req.includes('gluten')) {
          if (!dTags.some((t) => t.includes('gluten'))) return false;
        }
      }
    }
    return true;
  });
}

// Classifies any Huffman dish (starter or live-scraped) by plate role & flavor profile
function classifyDishCulinary(dish) {
  const text = `${dish.name || ''} ${dish.station || ''}`.toLowerCase();
  const meal = dish.meal || 'Lunch';
  const cal = dish.calories || 0;
  const pro = dish.protein || 0;

  // 1) Detect bare condiments / dressings / sauces / tiny toppings so they aren't picked as meal items
  const condimentRegex =
    /\b(dressing|vinaigrette|ketchup|mustard|mayo|mayonnaise|syrup|butter pat|whipped butter|margarine|sour cream|salsa|pico|jam|jelly|marmalade|cream cheese|croutons|hot sauce|soy sauce|bbq sauce|tartar|ranch|blue cheese dressing|thousand island|balsamic glaze|olive oil|vinegar|relish|pickle spear|lemon wedge|shredded cheddar|bacon bits|sunflower seeds|raisins|chocolate chips|sprinkles|whipped cream)\b/;
  const isCondiment =
    condimentRegex.test(text) &&
    pro < 6 &&
    cal <= 150 &&
    !/\b(chicken|salmon|turkey|beef|tofu|pasta|salad|wrap|burger|pizza|bowl|soup|sandwich)\b/.test(text);

  // 2) Detect culinary flavor/cuisine family
  let cuisine = 'neutral';
  if (
    /\b(pasta|penne|spaghetti|fettuccine|rigatoni|ziti|marinara|alfredo|meatball|pizza|parmesan|mozzarella|lasagna|ravioli|pesto|focaccia|risotto|italian|caesar|gnocchi|stromboli|calzone|garlic bread)\b/.test(
      text
    )
  ) {
    cuisine = 'italian';
  } else if (
    /\b(stir fry|stir-fry|teriyaki|sesame|ginger|tofu|edamame|jasmine|fried rice|lo mein|chow mein|ramen|udon|dumpling|potsticker|pad thai|curry|tikka|masala|naan|katsu|bulgogi|hibachi|kimchi|miso|orange chicken|general tso|kung pao|thai|asian|pho|baos?|gyoza|spring roll|egg roll)\b/.test(
      text
    )
  ) {
    cuisine = 'asian';
  } else if (
    /\b(taco|burrito|quesadilla|fajita|enchilada|southwest|black bean|cilantro|lime|guacamole|queso|nacho|fiesta|chipotle|carnitas|barbacoa|chorizo|spanish rice|mexican|elote|tamale|tostada|empanada)\b/.test(
      text
    )
  ) {
    cuisine = 'mexican';
  } else if (
    /\b(wrap|sandwich|panini|sub|hoagie|club|deli|hummus|pita|soup|chowder|bisque|chili|grilled cheese|melt|blt|tuna salad|chicken salad|bagel sandwich|gyro|falafel|mediterranean)\b/.test(
      text
    )
  ) {
    cuisine = 'deli';
  } else if (
    meal === 'Breakfast' &&
    /\b(smoothie|yogurt|parfait|granola|oatmeal|oats|pancake|waffle|french toast|berry|berries|peach|banana|cinnamon|honey|cottage cheese|cereal|muffin|danish|scone|fruit)\b/.test(
      text
    )
  ) {
    cuisine = 'breakfast_sweet';
  } else if (
    meal === 'Breakfast' &&
    /\b(egg|omelet|omelette|frittata|sausage|bacon|ham|hash ?brown|breakfast potato|biscuit|gravy|breakfast burrito|breakfast sandwich|toast|english muffin|bagel|tater)\b/.test(
      text
    )
  ) {
    cuisine = 'breakfast_savory';
  } else if (
    /\b(grill|grilled|flame|burger|steak|salmon|baked|roasted|herb|chicken|pork|brisket|bbq|wing|tender|meatloaf|pot roast|cod|tilapia|shrimp|sweet potato|mashed|mac and cheese|cornbread)\b/.test(
      text
    )
  ) {
    cuisine = 'grill';
  }

  // 3) Detect plate role
  let role = 'side';
  if (isCondiment) {
    role = 'condiment';
  } else if (/\b(smoothie|milk|juice|coffee|latte|tea|lemonade|punch|cider|hot chocolate)\b/.test(text)) {
    role = 'drink';
  } else if (/\b(cookie|brownie|cake|cupcake|pie|ice cream|gelato|sorbet|donut|doughnut|pastry|cobbler|pudding|churro|cheesecake|blondie|bar)\b/.test(text) && !/\b(protein bar|salad bar)\b/.test(text)) {
    role = 'dessert';
  } else if (/\b(soup|chili|chowder|bisque|stew)\b/.test(text)) {
    role = 'soup';
  } else if (/\b(fruit|berries|melon|cantaloupe|honeydew|pineapple|grapes|apple|banana|orange|strawberr|blueberr|peach|pear|watermelon)\b/.test(text) && !/\b(smoothie|yogurt|pancake|waffle|muffin|pie|cobbler)\b/.test(text)) {
    role = 'fruit';
  } else if (
    /\b(salad|greens|spring mix|coleslaw|slaw|cucumber salad|spinach salad)\b/.test(text) &&
    pro < 18 &&
    !/\b(chicken|turkey|salmon|tuna|steak|shrimp|tofu|egg)\b/.test(text)
  ) {
    role = 'salad';
  } else if (
    /\b(broccoli|green beans|carrot|asparagus|zucchini|cauliflower|brussels|peas|corn|squash|spinach|kale|bok choy|edamame|veggie|vegetable|roasted veg|steamed veg|peppers|mushrooms|ratatouille)\b/.test(
      text
    ) &&
    !/\b(stir fry|stir-fry|burger|pizza|pasta|wrap|curry|soup|quinoa|tofu|beef|chicken)\b/.test(text)
  ) {
    role = 'veggie';
  } else if (
    /\b(rice|sweet potato|potatoes|potato|mashed|fries|tots|quinoa|couscous|toast|bread|roll|bun|biscuit|bagel|pita|hummus|naan|tortilla|oatmeal|oats|granola|cereal|mac and cheese|pasta|penne|spaghetti|noodles|lo mein|pancake|waffle|french toast)\b/.test(
      text
    ) &&
    !/\b(chicken|beef|steak|salmon|turkey|pork|tofu|shrimp|meatball|burger|wrap|sandwich|stir fry|curry|black bean quinoa|lentil)\b/.test(
      text
    )
  ) {
    // Oatmeal or Pasta Marinara can act as a main for vegans/vegetarians if needed, but primarily carb_side
    role = 'carb_side';
  } else if (
    /\b(chicken|salmon|fish|cod|tilapia|tuna|shrimp|beef|steak|turkey|pork|ham|burger|wrap|sandwich|panini|sub|taco|burrito|quesadilla|fajita|enchilada|stir fry|stir-fry|curry|tofu|tempeh|meatball|pizza|lasagna|ravioli|egg|omelet|frittata|sausage|bacon|yogurt|cottage cheese|quinoa bowl|grain bowl|power bowl|lentil|chickpea|falafel|gyro|kabob|wing|tender|brisket|meatloaf)\b/.test(
      text
    ) ||
    pro >= 14
  ) {
    role = 'protein_main';
  }

  return {
    role,
    cuisine,
    isCondiment,
    station: (dish.station || '').toLowerCase(),
    proteinDensity: pro / Math.max(cal, 1)
  };
}

// Scores how appetizingly two dishes work together on the same Huffman tray (higher = better)
function getPairingScore(anchor, candidate, meal) {
  const a = classifyDishCulinary(anchor);
  const b = classifyDishCulinary(candidate);

  if (b.isCondiment) return -100;
  if (b.role === 'dessert') return -30;

  let score = 0;

  // Same dining station is almost always designed by Huffman chefs to go together
  if (a.station && b.station && a.station === b.station) {
    score += 18;
  }

  // BREAKFAST PAIRING LOGIC: keep Savory Grill Plates vs. Sweet Parfait/Oats Bowls cohesive
  if (meal === 'Breakfast') {
    if (a.cuisine === b.cuisine && a.cuisine !== 'neutral') score += 28;
    if (b.role === 'fruit') score += 16; // Fresh fruit goes well with both sweet & savory breakfast

    // Penalize clashing sweet + savory mashups (e.g., Granola + Turkey Sausage, Smoothie + Potatoes)
    const aSweet = a.cuisine === 'breakfast_sweet';
    const bSweet = b.cuisine === 'breakfast_sweet';
    const aSavory = a.cuisine === 'breakfast_savory';
    const bSavory = b.cuisine === 'breakfast_savory';
    if ((aSweet && bSavory) || (aSavory && bSweet)) {
      // Allow toast or cottage cheese lightly, strongly penalize heavy clashes
      const mildBridge = /\b(toast|bagel|english muffin|cottage cheese|yogurt)\b/i.test(
        `${anchor.name} ${candidate.name}`
      );
      score -= mildBridge ? 6 : 26;
    }

    // Avoid double liquids (e.g., two different smoothies in one breakfast)
    if (a.role === 'drink' && b.role === 'drink') score -= 40;
    // Avoid doubling eggs + egg whites unless needed, prefer pairing eggs with meat/carb/fruit
    if (/egg/i.test(anchor.name) && /egg/i.test(candidate.name)) score -= 18;
    // Granola loves yogurt or cottage cheese
    if (/granola/i.test(candidate.name) && /yogurt|cottage|oatmeal/i.test(anchor.name)) score += 24;
    if (/yogurt|cottage/i.test(candidate.name) && /granola|oatmeal|fruit|smoothie/i.test(anchor.name)) score += 20;
    return score;
  }

  // LUNCH & DINNER PAIRING LOGIC
  // Strongly avoid stacking two competing heavy entrees (e.g., Salmon + Beef Stir Fry, Pizza + Chicken Caesar)
  const isProteinSideOk =
    (/\b(pasta|penne|spaghetti|marinara)\b/i.test(anchor.name) && /\b(meatball|chicken|shrimp|sausage)\b/i.test(candidate.name)) ||
    (/\b(meatball)\b/i.test(anchor.name) && /\b(pasta|penne|spaghetti|marinara)\b/i.test(candidate.name));

  if (a.role === 'protein_main' && b.role === 'protein_main' && !isProteinSideOk) {
    score -= 34;
  }

  // Classic cuisine affinities
  if (a.cuisine === b.cuisine && a.cuisine !== 'neutral') {
    score += 28;
  }

  // Specific delicious cross-cuisine / neutral bridges
  const aName = anchor.name.toLowerCase();
  const bName = candidate.name.toLowerCase();

  // Stir-fry / Curry loves Rice & Edamame & Broccoli
  if (/\b(stir fry|stir-fry|curry|teriyaki|tofu)\b/.test(aName)) {
    if (/\b(rice|noodle|edamame|broccoli|green beans|bok choy)\b/.test(bName)) score += 28;
    if (/\b(pasta|pizza|burger|wrap|soup|hummus|pita|sweet potato)\b/.test(bName)) score -= 24;
  }

  // Pasta Marinara <-> Turkey Meatballs / Grilled Chicken / Salad / Green Beans
  if (/\b(pasta|penne|marinara|meatball|pizza)\b/.test(aName)) {
    if (/\b(meatball|pasta|marinara|salad|greens|broccoli|green beans|caesar)\b/.test(bName)) score += 26;
    if (/\b(rice|quinoa|curry|stir fry|edamame|hummus|pita|sweet potato)\b/.test(bName)) score -= 22;
  }

  // Deli Wrap / Sandwich / Burger loves Soup, Salad, Fruit, Hummus, Sweet Potatoes (NOT Pasta or Rice!)
  if (/\b(wrap|sandwich|panini|burger)\b/.test(aName)) {
    if (/\b(soup|salad|greens|fruit|hummus|sweet potato|fries|broccoli|edamame)\b/.test(bName)) score += 22;
    if (/\b(pasta|marinara|rice|stir fry|curry|pizza)\b/.test(bName)) score -= 26;
  }

  // Grilled Chicken / Baked Salmon loves Sweet Potatoes, Rice, Quinoa, Broccoli, Green Beans, Salad
  if (/\b(chicken breast|salmon|steak|fish|pork)\b/.test(aName)) {
    if (/\b(sweet potato|rice|quinoa|broccoli|green beans|salad|greens|potato|pasta)\b/.test(bName)) score += 24;
    if (/\b(pizza|burger|wrap|soup)\b/.test(bName)) score -= 18;
  }

  // Universal clean sides (greens, veggies) almost always improve a plate
  if (b.role === 'veggie' || b.role === 'salad') score += 12;
  if (b.role === 'soup' && (a.cuisine === 'deli' || a.cuisine === 'italian' || /salad|wrap|sandwich|pizza/i.test(aName))) {
    score += 18;
  }

  // Penalize clashing strong cuisines
  const clashingPairs = [
    ['italian', 'asian'],
    ['italian', 'mexican'],
    ['asian', 'mexican'],
    ['asian', 'deli']
  ];
  for (const [c1, c2] of clashingPairs) {
    if ((a.cuisine === c1 && b.cuisine === c2) || (a.cuisine === c2 && b.cuisine === c1)) {
      score -= 28;
    }
  }

  return score;
}

// Generates a friendly, appetizing plate name & pairing note for any meal
function describeMealPlate(entries, menuMap, meal) {
  const dishes = entries.map((e) => menuMap.get(e.itemId)).filter(Boolean);
  if (dishes.length === 0) {
    return { title: `${meal} Plate`, reason: 'Add dishes or regenerate to build a balanced plate.' };
  }

  const infos = dishes.map((d) => ({ dish: d, ...classifyDishCulinary(d) }));
  const namesLower = dishes.map((d) => d.name.toLowerCase()).join(' ');

  if (meal === 'Breakfast') {
    const sweetCount = infos.filter((x) => x.cuisine === 'breakfast_sweet').length;
    const savoryCount = infos.filter((x) => x.cuisine === 'breakfast_savory').length;
    if (savoryCount > sweetCount) {
      return {
        title: 'Savory Breakfast Grill Plate',
        reason: 'Paired warm savory grill protein with complementary breakfast carbs for steady morning energy.'
      };
    }
    if (sweetCount > savoryCount) {
      return {
        title: 'Yogurt, Oats & Fruit Morning Bowl',
        reason: 'Combined light breakfast-bar favorites that pair naturally without clashing savory flavors.'
      };
    }
    return {
      title: 'Balanced Huffman Breakfast',
      reason: 'Matched lean morning protein with clean energy carbs and fresh fruit.'
    };
  }

  if (/\b(stir fry|stir-fry|curry|teriyaki|tofu)\b/.test(namesLower)) {
    return {
      title: 'Global Kitchen Bowl',
      reason: 'Paired bold Asian-inspired flavors with a clean grain base and crisp greens.'
    };
  }
  if (/\b(pasta|penne|marinara|meatball|pizza)\b/.test(namesLower)) {
    return {
      title: 'Pasta & Hearth Italian Plate',
      reason: 'Matched Italian hearth classics with lean protein and fresh greens to balance macros.'
    };
  }
  if (/\b(wrap|sandwich|panini|burger|hummus|pita)\b/.test(namesLower)) {
    return {
      title: 'Huffman Deli & Grill Combo',
      reason: 'Paired a handheld main with light deli/salad-bar sides that fit together on one tray.'
    };
  }
  if (/\b(taco|burrito|quesadilla|black bean|quinoa|southwest)\b/.test(namesLower)) {
    return {
      title: 'Southwest Harvest Bowl',
      reason: 'Built around Southwest spices, plant fiber, and complementary sides.'
    };
  }
  if (/\b(salmon)\b/.test(namesLower)) {
    return {
      title: 'Chef’s Baked Salmon Plate',
      reason: 'Paired omega-rich baked salmon with roasted/steamed sides from the Harvest Table.'
    };
  }
  if (/\b(chicken)\b/.test(namesLower)) {
    return {
      title: 'Flame Grill Chicken Plate',
      reason: 'Anchored with lean grilled chicken, matched with a clean starch and green veggie.'
    };
  }

  return {
    title: `Balanced ${meal} Tray`,
    reason: 'Cohesive main, complementary carb side, and fresh produce tuned to your macro targets.'
  };
}

function buildLocalPlan(filteredMenu, goals, existingPlan = null, randomize = false, singleMealOnly = null) {
  const included = goals.includedMeals?.length ? goals.includedMeals : ['Breakfast', 'Lunch', 'Dinner'];
  const targetMeals = singleMealOnly ? [singleMealOnly] : included;
  const menuMap = new Map(filteredMenu.map((d) => [d.id, d]));
  const weights = getMealWeights(included);

  // Preserve existing meals when regenerating only one meal
  const finalPlan = {
    Breakfast: [...(existingPlan?.Breakfast || [])],
    Lunch: [...(existingPlan?.Lunch || [])],
    Dinner: [...(existingPlan?.Dinner || [])]
  };
  for (const m of ['Breakfast', 'Lunch', 'Dinner']) {
    if (!included.includes(m)) finalPlan[m] = [];
  }

  const buildCohesiveMeal = (meal) => {
    const weight = weights[meal] || 1 / included.length;
    const targetCal = goals.calories * weight;
    const targetPro = goals.protein * weight;
    const targetCarb = goals.carbs * weight;
    const targetFat = goals.fat * weight;

    const locked = (existingPlan?.[meal] || []).filter((e) => e.locked && menuMap.has(e.itemId));
    const prevIds = new Set((existingPlan?.[meal] || []).map((e) => e.itemId));

    // Pool for this meal, excluding bare condiments/dressings/desserts
    let pool = filteredMenu.filter((d) => {
      if (d.meal !== meal || d.calories <= 0) return false;
      const info = classifyDishCulinary(d);
      return !info.isCondiment && info.role !== 'dessert';
    });
    if (pool.length === 0) {
      pool = filteredMenu.filter((d) => d.meal === meal && d.calories > 0);
    }
    if (pool.length === 0) {
      pool = filteredMenu.filter((d) => d.calories > 0 && !classifyDishCulinary(d).isCondiment);
    }
    if (pool.length === 0) return locked;

    // Identify valid anchor dishes for this meal
    const classifiedPool = pool.map((d) => ({ dish: d, info: classifyDishCulinary(d) }));
    let anchors = classifiedPool.filter((x) => {
      if (meal === 'Breakfast') {
        return x.info.role === 'protein_main' || /oatmeal|yogurt|cottage|egg|sausage/i.test(x.dish.name);
      }
      return x.info.role === 'protein_main' || x.dish.protein >= 12;
    });
    if (anchors.length === 0) {
      anchors = [...classifiedPool].sort((a, b) => b.dish.protein - a.dish.protein).slice(0, 6);
    }

    // If user clicked shuffle / New Pairing, prefer anchors that weren't just used
    if (randomize && locked.length === 0) {
      const freshAnchors = anchors.filter((a) => !prevIds.has(a.dish.id));
      if (freshAnchors.length > 0) anchors = freshAnchors;
    }

    const evaluateCandidateMeal = (entries, culinaryBonus) => {
      let cal = 0;
      let pro = 0;
      let carb = 0;
      let fat = 0;
      for (const e of entries) {
        const d = menuMap.get(e.itemId);
        if (!d) continue;
        cal += d.calories * e.servings;
        pro += d.protein * e.servings;
        carb += d.carbs * e.servings;
        fat += d.fat * e.servings;
      }
      const macroError =
        Math.abs(cal - targetCal) * 1.15 +
        Math.abs(pro - targetPro) * 5.2 +
        Math.abs(carb - targetCarb) * 0.9 +
        Math.abs(fat - targetFat) * 1.8;

      // Penalize bloated trays (>4 items) or ultra-sparse trays (1 tiny item)
      const sizePenalty = entries.length > 4 ? (entries.length - 4) * 90 : 0;
      // Subtract culinary harmony bonus (higher harmony = lower total cost)
      return macroError + sizePenalty - culinaryBonus * 3.5;
    };

    // Build candidate trays anchored around each viable main dish
    const anchorChoices =
      locked.length > 0
        ? [{ dish: menuMap.get(locked[0].itemId), info: classifyDishCulinary(menuMap.get(locked[0].itemId)) }]
        : anchors.slice(0, 12);

    let bestEntries = locked.map((e) => ({ ...e }));
    let bestCost = Infinity;

    for (const anchorWrap of anchorChoices) {
      const anchor = anchorWrap.dish;
      if (!anchor) continue;

      // Try 2 variations per anchor for diversity
      const variations = randomize ? 2 : 1;
      for (let v = 0; v < variations; v++) {
        const entries = locked.map((e) => ({ ...e }));
        const usedIds = new Set(entries.map((e) => e.itemId));
        let culinaryScore = 15;

        if (!usedIds.has(anchor.id)) {
          entries.push({ itemId: anchor.id, servings: 1, locked: false });
          usedIds.add(anchor.id);
        }

        // Rank remaining pool strictly by pairing compatibility with this anchor
        const remaining = classifiedPool
          .filter((x) => !usedIds.has(x.dish.id))
          .map((x) => ({
            ...x,
            pairScore: getPairingScore(anchor, x.dish, meal) + (v > 0 ? Math.random() * 10 - 5 : 0)
          }))
          .filter((x) => x.pairScore >= -4)
          .sort((a, b) => b.pairScore - a.pairScore);

        const currentTotals = () =>
          entries.reduce(
            (acc, e) => {
              const d = menuMap.get(e.itemId);
              if (!d) return acc;
              return {
                cal: acc.cal + d.calories * e.servings,
                pro: acc.pro + d.protein * e.servings,
                carb: acc.carb + d.carbs * e.servings
              };
            },
            { cal: 0, pro: 0, carb: 0 }
          );

        const hasRole = (roles) =>
          entries.some((e) => {
            const d = menuMap.get(e.itemId);
            return d && roles.includes(classifyDishCulinary(d).role);
          });

        // Step A: If anchor was a carb_side (locked by user), add a well-paired protein_main first
        if (!hasRole(['protein_main'])) {
          const bestProt = remaining.find((x) => x.info.role === 'protein_main' && x.pairScore >= 0);
          if (bestProt) {
            entries.push({ itemId: bestProt.dish.id, servings: 1, locked: false });
            usedIds.add(bestProt.dish.id);
            culinaryScore += bestProt.pairScore;
          }
        }

        // Step B: Add 1 complementary carb / starch (or second matching breakfast item)
        let cur = currentTotals();
        if (cur.cal < targetCal * 0.85) {
          const carbPick = remaining.find(
            (x) =>
              !usedIds.has(x.dish.id) &&
              (x.info.role === 'carb_side' ||
                (meal === 'Breakfast' && (x.info.role === 'protein_main' || x.info.role === 'drink')) ||
                (x.info.role === 'soup' && x.pairScore >= 12)) &&
              cur.cal + x.dish.calories <= targetCal * 1.18
          );
          if (carbPick) {
            entries.push({ itemId: carbPick.dish.id, servings: 1, locked: false });
            usedIds.add(carbPick.dish.id);
            culinaryScore += carbPick.pairScore;
          }
        }

        // Step C: Add 1 fresh veggie, salad, or breakfast fruit side to round out the plate
        cur = currentTotals();
        if (entries.length < 4 && cur.cal < targetCal * 0.98) {
          const freshRoles = meal === 'Breakfast' ? ['fruit', 'drink'] : ['veggie', 'salad', 'soup', 'fruit'];
          const freshPick = remaining.find(
            (x) =>
              !usedIds.has(x.dish.id) &&
              freshRoles.includes(x.info.role) &&
              x.pairScore >= 4 &&
              cur.cal + x.dish.calories <= targetCal * 1.15
          );
          if (freshPick) {
            entries.push({ itemId: freshPick.dish.id, servings: 1, locked: false });
            usedIds.add(freshPick.dish.id);
            culinaryScore += freshPick.pairScore;
          }
        }

        // Step D: Clean portion tuning (0.5x to 2x) on anchor & carb before ever adding a 4th dish!
        const servingOptions = [0.5, 1, 1.5, 2];
        for (let idx = 0; idx < entries.length; idx++) {
          if (entries[idx].locked) continue;
          let bestMult = entries[idx].servings;
          let localBest = evaluateCandidateMeal(entries, culinaryScore);

          for (const mult of servingOptions) {
            entries[idx].servings = mult;
            const c = evaluateCandidateMeal(entries, culinaryScore);
            if (c < localBest) {
              localBest = c;
              bestMult = mult;
            }
          }
          entries[idx].servings = bestMult;
        }

        // Step E: If still noticeably short on calories or protein, add 1 more well-paired side (max 4 items)
        cur = currentTotals();
        if (entries.length < 4 && (cur.cal < targetCal * 0.82 || cur.pro < targetPro * 0.8)) {
          const booster = remaining.find((x) => {
            if (usedIds.has(x.dish.id) || x.pairScore < 6) return false;
            if (cur.pro < targetPro * 0.82) return x.dish.protein >= 8;
            return cur.cal + x.dish.calories <= targetCal * 1.12;
          });
          if (booster) {
            entries.push({ itemId: booster.dish.id, servings: 1, locked: false });
            usedIds.add(booster.dish.id);
            culinaryScore += booster.pairScore;
          }
        }

        const totalCost = evaluateCandidateMeal(entries, culinaryScore) + (randomize ? Math.random() * 45 : 0);
        if (totalCost < bestCost) {
          bestCost = totalCost;
          bestEntries = entries.map((e) => ({ ...e }));
        }
      }
    }

    return bestEntries;
  };

  for (const meal of targetMeals) {
    finalPlan[meal] = buildCohesiveMeal(meal);
  }

  const mealMeta = {};
  for (const meal of included) {
    mealMeta[meal] = describeMealPlate(finalPlan[meal], menuMap, meal);
  }

  const tipLabel = singleMealOnly
    ? `Swapped in a fresh cohesive ${singleMealOnly} plate (${mealMeta[singleMealOnly]?.title || singleMealOnly}) while keeping your other meals locked in.`
    : `Built cohesive Huffman plates (${included
        .map((m) => mealMeta[m]?.title)
        .filter(Boolean)
        .join(' · ')}) tuned to ${goals.calories} kcal and ${goals.protein}g protein.`;

  return {
    plan: finalPlan,
    mealMeta,
    coachTip: tipLabel,
    source: 'local'
  };
}

async function generateAIPlan(filteredMenu, goals, existingPlan = null, singleMealOnly = null) {
  const included = goals.includedMeals?.length ? goals.includedMeals : ['Breakfast', 'Lunch', 'Dinner'];
  const weights = getMealWeights(included);
  const splitDesc = included
    .map((m) => `${m} (~${Math.round((weights[m] || 1 / included.length) * 100)}%)`)
    .join(', ');

  // When regenerating only one meal, treat all other meals as locked
  const lockedSummary = {};
  for (const m of included) {
    if (singleMealOnly && m !== singleMealOnly) {
      lockedSummary[m] = (existingPlan?.[m] || []).map((e) => ({ itemId: e.itemId, servings: e.servings }));
    } else {
      const locked = (existingPlan?.[m] || []).filter((e) => e.locked);
      if (locked.length > 0) {
        lockedSummary[m] = locked.map((e) => ({ itemId: e.itemId, servings: e.servings }));
      }
    }
  }

  // Filter out bare condiments/dressings and annotate every dish with its culinary role & flavor family
  const compactMenu = filteredMenu
    .filter((d) => {
      if (!included.includes(d.meal)) return false;
      if (singleMealOnly && d.meal !== singleMealOnly) {
        return (existingPlan?.[d.meal] || []).some((e) => e.itemId === d.id);
      }
      const info = classifyDishCulinary(d);
      return !info.isCondiment;
    })
    .slice(0, 140)
    .map((d) => {
      const info = classifyDishCulinary(d);
      return {
        id: d.id,
        meal: d.meal,
        station: d.station,
        role: info.role,
        cuisine: info.cuisine,
        name: d.name,
        serving: d.servingSize,
        cal: d.calories,
        p: d.protein,
        c: d.carbs,
        f: d.fat
      };
    });

  const avoidPreviousHint = singleMealOnly
    ? `\nUSER REQUEST: Generate a FRESH, DIFFERENT cohesive meal theme for ${singleMealOnly} (avoid repeating these previous ${singleMealOnly} IDs if other good options exist: ${JSON.stringify(
        (existingPlan?.[singleMealOnly] || []).filter((e) => !e.locked).map((e) => e.itemId)
      )}), while keeping all other meals exactly as locked above.`
    : '';

  const prompt = `You are an elite culinary chef and college sports nutritionist for a Denison University student eating at The Table at Huffman.
Your #1 priority is building REAL, APPETIZING, COHESIVE DINING-HALL TRAYS where every food on the plate genuinely belongs together—while closely hitting their daily macro targets.

DAILY TARGETS:
- Calories: ${goals.calories} kcal
- Protein: ${goals.protein} g
- Carbs: ${goals.carbs} g
- Fat: ${goals.fat} g
- Included meals: ${included.join(', ')}
- Target calorie/macro split across active meals (MUST total 100% of daily targets): ${splitDesc}
- Locked dishes that MUST be kept unchanged: ${JSON.stringify(lockedSummary)}
- Personal taste notes / dislikes: ${goals.preferencesNote || 'None'}${avoidPreviousHint}

HUFFMAN MENU (annotated with station, culinary role, and cuisine):
${JSON.stringify(compactMenu)}

STRICT CULINARY PAIRING RULES (FOLLOW EVERY ONE):
1. REAL TRAY STRUCTURE (2 to 4 items per meal):
   - Breakfast: Commit to ONE coherent theme—either a Savory Grill Plate (e.g., Eggs/Egg Whites + Turkey Sausage + Breakfast Potatoes or Toast + optional Fruit), OR a Sweet Parfait/Oats Bowl (e.g., Greek Yogurt/Cottage Cheese + Oatmeal or Granola + Fruit/Smoothie). Never mix clashing sweet & savory combos (like Cinnamon Granola + Turkey Sausage + Potatoes).
   - Lunch & Dinner: Pick **1 primary entree/protein** (scale to 1.5x or 2x if more protein is needed—NEVER stack 2–3 competing heavy entrees like Pizza + Beef Stir Fry + Salmon on the same tray!), plus **1 complementary carb/starch** from the SAME cuisine or station (e.g., Stir Fry + Rice, Turkey Meatballs + Pasta Marinara, Grilled Chicken/Salmon + Sweet Potatoes or Rice, Deli Wrap + Soup or Salad), plus **1 fresh veggie/salad/fruit side**.
2. ZERO CUISINE CLASHES: Never mix incompatible cuisines on the same tray (e.g., no Pasta Marinara with Asian Stir Fry, no Deli Wrap with Jasmine Rice, no Lentil Curry with Cheese Pizza).
3. RESPECT LOCKED DISHES: If a meal has a locked dish, design the rest of that meal around its flavor profile and cuisine.
4. VALID IDS & PORTIONS: Only use exact "id" values from HUFFMAN MENU above matching each dish's meal period. Use sensible multipliers: 0.5, 1, 1.5, or 2. Return empty arrays for meals not in Included meals.
5. NAME EACH PLATE: Give each active meal a short appetizing title (e.g., "Savory Breakfast Grill Plate", "Global Kitchen Beef & Rice Bowl") and a 1-sentence pairingNote explaining why those foods go great together.`;

  try {
    const payload = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            coachTip: { type: 'STRING' },
            mealNotes: {
              type: 'OBJECT',
              properties: {
                BreakfastTitle: { type: 'STRING' },
                BreakfastReason: { type: 'STRING' },
                LunchTitle: { type: 'STRING' },
                LunchReason: { type: 'STRING' },
                DinnerTitle: { type: 'STRING' },
                DinnerReason: { type: 'STRING' }
              }
            },
            Breakfast: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: { itemId: { type: 'STRING' }, servings: { type: 'NUMBER' } },
                required: ['itemId', 'servings']
              }
            },
            Lunch: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: { itemId: { type: 'STRING' }, servings: { type: 'NUMBER' } },
                required: ['itemId', 'servings']
              }
            },
            Dinner: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: { itemId: { type: 'STRING' }, servings: { type: 'NUMBER' } },
                required: ['itemId', 'servings']
              }
            }
          },
          required: ['coachTip', 'Breakfast', 'Lunch', 'Dinner']
        }
      }
    };

    const rawText = await callGemini(payload);
    const parsed = JSON.parse(rawText);
    const validIds = new Set(filteredMenu.map((d) => d.id));
    const menuMap = new Map(filteredMenu.map((d) => [d.id, d]));

    const cleanMeal = (mealName) => {
      if (!included.includes(mealName)) return [];
      if (singleMealOnly && mealName !== singleMealOnly) {
        return [...(existingPlan?.[mealName] || [])];
      }
      const lockedSet = new Set((existingPlan?.[mealName] || []).filter((e) => e.locked).map((e) => e.itemId));
      const arr = Array.isArray(parsed[mealName]) ? parsed[mealName] : [];
      const cleaned = arr
        .filter((x) => validIds.has(x.itemId) && x.servings > 0)
        .map((x) => ({
          itemId: x.itemId,
          servings: Math.max(0.5, Math.min(3, Math.round(x.servings * 2) / 2)),
          locked: lockedSet.has(x.itemId)
        }));

      for (const lockEntry of (existingPlan?.[mealName] || []).filter((e) => e.locked)) {
        if (!cleaned.some((c) => c.itemId === lockEntry.itemId)) {
          cleaned.unshift({ ...lockEntry });
        }
      }
      return cleaned;
    };

    const plan = {
      Breakfast: cleanMeal('Breakfast'),
      Lunch: cleanMeal('Lunch'),
      Dinner: cleanMeal('Dinner')
    };

    if (plan.Breakfast.length + plan.Lunch.length + plan.Dinner.length === 0) {
      throw new Error('Empty AI plan');
    }

    const aiNotes = parsed.mealNotes || {};
    const mealMeta = {};
    for (const meal of included) {
      const fallbackMeta = describeMealPlate(plan[meal], menuMap, meal);
      mealMeta[meal] = {
        title: aiNotes[`${meal}Title`] || fallbackMeta.title,
        reason: aiNotes[`${meal}Reason`] || fallbackMeta.reason
      };
    }

    return {
      plan,
      mealMeta,
      coachTip: parsed.coachTip || 'Your chef-paired AI Huffman meal plan is ready!',
      source: 'ai'
    };
  } catch {
    return buildLocalPlan(filteredMenu, goals, existingPlan, Boolean(singleMealOnly), singleMealOnly);
  }
}

// ============================================================================
// 6. MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  const [activeTab, setActiveTab] = useState('plan'); // 'plan' | 'import' | 'menu' | 'goals'

  // Auth & Cloud Sync State
  const [fbUser, setFbUser] = useState(null);
  const [activeAccount, setActiveAccount] = useState(null); // { accountId, email, displayName }
  const [cloudStatus, setCloudStatus] = useState('local'); // 'local' | 'loading' | 'saving' | 'saved' | 'error'
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('signin'); // 'signin' | 'signup'
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const hasLoadedCloudRef = useRef(false);
  const saveTimerRef = useRef(null);

  const isSignedIn = Boolean(activeAccount);

  // Live Auto-Sync Menu State
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateStr(0));
  const [autoSyncStatus, setAutoSyncStatus] = useState('idle'); // 'idle' | 'syncing' | 'synced' | 'empty' | 'error'
  const [autoSyncMessage, setAutoSyncMessage] = useState('');

  // Menu & Metadata
  const [menu, setMenu] = useState(STARTER_HUFFMAN_MENU);
  const [menuMeta, setMenuMeta] = useState({
    isStarter: true,
    lastImportedAt: null,
    label: 'Starter Menu'
  });

  // Goals
  const [goals, setGoals] = useState(DEFAULT_GOALS);

  // Meal Plan
  const initialBuild = useMemo(
    () => buildLocalPlan(filterMenuForGoals(STARTER_HUFFMAN_MENU, DEFAULT_GOALS), DEFAULT_GOALS),
    []
  );
  const [mealPlan, setMealPlan] = useState(initialBuild.plan);
  const [mealNotes, setMealNotes] = useState(initialBuild.mealMeta || {});
  const [planSource, setPlanSource] = useState('local'); // 'local' | 'ai'
  const [regeneratingMeal, setRegeneratingMeal] = useState(null);
  const [coachTip, setCoachTip] = useState(
    isLiveHost
      ? 'Syncing today\'s live menu from The Table at Huffman...'
      : initialBuild.coachTip
  );
  const [generating, setGenerating] = useState(false);

  // ZERO-LAG PASTE STATE
  const rawPasteRef = useRef('');
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const [capturedLargePaste, setCapturedLargePaste] = useState(null);
  const [hasShortText, setHasShortText] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgressMsg, setImportProgressMsg] = useState('');
  const [importResult, setImportResult] = useState(null);

  // Full Menu Explorer & Pagination State
  const [menuSearch, setMenuSearch] = useState('');
  const [menuMealFilter, setMenuMealFilter] = useState('All');
  const [menuStationFilter, setMenuStationFilter] = useState('All');
  const [menuSort, setMenuSort] = useState('protein');
  const [allergenSafeOnly, setAllergenSafeOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(30);

  // Active Meals UI feedback
  const [mealWarning, setMealWarning] = useState('');
  const [needsRebalance, setNeedsRebalance] = useState(false);

  // Modals
  const [detailDish, setDetailDish] = useState(null);
  const [swapContext, setSwapContext] = useState(null);
  const [addPickerMeal, setAddPickerMeal] = useState(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customFood, setCustomFood] = useState({
    name: '',
    meal: 'Lunch',
    servingSize: '1 serving',
    calories: '',
    protein: '',
    carbs: '',
    fat: ''
  });

  const goalsRef = useRef(goals);
  useEffect(() => {
    goalsRef.current = goals;
  }, [goals]);

  const menuRef = useRef(menu);
  useEffect(() => {
    menuRef.current = menu;
  }, [menu]);

  // ==========================================================================
  // LIVE AUTO-SYNC FROM VERCEL SERVERLESS API (/api/menu)
  // ==========================================================================

  const syncLiveMenu = useCallback(async (dateStr = selectedDate, forceRefresh = false) => {
    if (!isLiveHost) return;

    const cacheKey = `huffman_live_menu_${dateStr}`;
    if (!forceRefresh) {
      try {
        const cachedRaw = localStorage.getItem(cacheKey);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          if (cached?.dishes?.length > 0 && Date.now() - cached.ts < 30 * 60 * 1000) {
            const customOnes = menuRef.current.filter((d) => String(d.id).startsWith('custom-'));
            const combined = [...customOnes, ...cached.dishes];
            setMenu(combined);
            setMenuMeta({
              isStarter: false,
              lastImportedAt: cached.ts,
              label: `Live Menu (${dateStr})`
            });
            setAutoSyncStatus('synced');
            setAutoSyncMessage(`Loaded ${cached.dishes.length} live Huffman dishes for ${dateStr}.`);
            const built = buildLocalPlan(filterMenuForGoals(combined, goalsRef.current), goalsRef.current);
            setMealPlan(built.plan);
            setMealNotes(built.mealMeta || {});
            setPlanSource('local');
            setCoachTip(built.coachTip);
            return;
          }
        }
      } catch {
        // Ignore localStorage cache errors
      }
    }

    setAutoSyncStatus('syncing');
    setAutoSyncMessage(`Fetching The Table at Huffman for ${dateStr}...`);

    try {
      const res = await fetch(`/api/menu?date=${encodeURIComponent(dateStr)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data?.ok || !data?.html) throw new Error(data?.error || 'Empty response from menu server');

      const parsed = parseHuffmanFast(data.html);
      if (parsed.length === 0) {
        setAutoSyncStatus('empty');
        setAutoSyncMessage(
          `Connected to Denison's menu, but 0 dishes are posted for ${dateStr}. Try picking a weekday or use Manual Paste below.`
        );
        return;
      }

      const now = Date.now();
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ ts: now, dishes: parsed }));
      } catch {
        // Ignore storage quota errors
      }

      const customOnes = menuRef.current.filter((d) => String(d.id).startsWith('custom-'));
      const combined = [...customOnes, ...parsed];
      setMenu(combined);
      setMenuMeta({
        isStarter: false,
        lastImportedAt: now,
        label: `Live Menu (${dateStr})`
      });
      setAutoSyncStatus('synced');
      setAutoSyncMessage(`Auto-synced ${parsed.length} live dishes from The Table at Huffman!`);

      const built = buildLocalPlan(filterMenuForGoals(combined, goalsRef.current), goalsRef.current);
      setMealPlan(built.plan);
      setMealNotes(built.mealMeta || {});
      setPlanSource('local');
      setCoachTip(`Auto-synced ${parsed.length} live Huffman dishes for ${dateStr}. ${built.coachTip}`);
    } catch (err) {
      setAutoSyncStatus('error');
      setAutoSyncMessage(
        `Auto-sync couldn't reach Denison's menu right now (${err?.message || 'network error'}). Starter menu is active, or use Manual Paste in Import Menu.`
      );
    }
  }, [selectedDate]);

  // Automatically sync on initial load when deployed on Vercel
  useEffect(() => {
    if (isLiveHost) {
      syncLiveMenu(selectedDate, false);
    }
  }, [selectedDate, syncLiveMenu]);

  // ==========================================================================
  // CLOUD AUTH & FIRESTORE SYNC (REAL FIREBASE ON VERCEL + SANDBOX IN PREVIEW)
  // ==========================================================================

  const buildCloudPayload = useCallback(() => {
    const customFoods = menu.filter((d) => String(d.id).startsWith('custom-'));
    return {
      goals,
      customFoods,
      mealPlan,
      coachTip,
      updatedAt: Date.now()
    };
  }, [goals, menu, mealPlan, coachTip]);

  const applyCloudData = useCallback((data) => {
    if (!data) return;
    if (data.goals) {
      setGoals((prev) => ({ ...prev, ...data.goals }));
    }
    if (Array.isArray(data.customFoods) && data.customFoods.length > 0) {
      setMenu((prev) => {
        const existingIds = new Set(prev.map((d) => d.id));
        return [...data.customFoods.filter((c) => !existingIds.has(c.id)), ...prev];
      });
    }
    if (data.mealPlan && !isLiveHost) {
      setMealPlan(data.mealPlan);
    }
    if (typeof data.coachTip === 'string' && !isLiveHost) {
      setCoachTip(data.coachTip);
    }
  }, []);

  const saveProfileToCloud = useCallback(
    async (accountOverride = activeAccount, userOverride = fbUser) => {
      if (!db || !userOverride || !accountOverride?.accountId) return;
      setCloudStatus('saving');
      try {
        const ref = isLiveFirebase
          ? doc(db, 'users', userOverride.uid)
          : doc(db, 'artifacts', appId, 'public', 'data', 'huffman_accounts', accountOverride.accountId);
        await setDoc(
          ref,
          {
            email: accountOverride.email || '',
            displayName: accountOverride.displayName || '',
            ...buildCloudPayload()
          },
          { merge: true }
        );
        setCloudStatus('saved');
      } catch {
        setCloudStatus('error');
      }
    },
    [fbUser, activeAccount, buildCloudPayload]
  );

  // 1) Initialize Auth Listener
  useEffect(() => {
    if (!auth) return;

    if (!isLiveFirebase) {
      // Gemini Preview sandbox auth bootstrap
      const initSandboxAuth = async () => {
        try {
          if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
            await signInWithCustomToken(auth, __initial_auth_token);
          } else {
            await signInAnonymously(auth);
          }
        } catch {
          // Ignore sandbox auth errors
        }
      };
      initSandboxAuth();
    }

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setFbUser(currentUser);

      if (isLiveFirebase) {
        if (currentUser && !currentUser.isAnonymous) {
          const acct = {
            accountId: currentUser.uid,
            email: currentUser.email || '',
            displayName: currentUser.displayName || ''
          };
          setActiveAccount(acct);
          setCloudStatus('loading');
          try {
            const ref = doc(db, 'users', currentUser.uid);
            const snap = await getDoc(ref);
            if (snap.exists()) {
              applyCloudData(snap.data());
              hasLoadedCloudRef.current = true;
              setCloudStatus('saved');
            } else {
              // First sign-in: save current guest goals to their new account
              hasLoadedCloudRef.current = true;
              await setDoc(
                ref,
                {
                  email: acct.email,
                  displayName: acct.displayName,
                  ...buildCloudPayload(),
                  createdAt: Date.now()
                },
                { merge: true }
              );
              setCloudStatus('saved');
            }
          } catch {
            hasLoadedCloudRef.current = true;
            setCloudStatus('error');
          }
        } else {
          hasLoadedCloudRef.current = false;
          setActiveAccount(null);
          setCloudStatus('local');
        }
      }
    });

    return () => unsubscribe();
  }, [applyCloudData]);

  // 2) Sandbox session restore (only runs inside Gemini Preview)
  useEffect(() => {
    if (isLiveFirebase || !fbUser || !db) return;

    let cancelled = false;
    const restoreSandboxSession = async () => {
      try {
        const sessionRef = doc(db, 'artifacts', appId, 'users', fbUser.uid, 'session', 'active');
        const sessionSnap = await getDoc(sessionRef);
        if (cancelled || !sessionSnap.exists()) return;

        const sessionData = sessionSnap.data();
        if (!sessionData?.accountId) return;

        setCloudStatus('loading');
        const acctRef = doc(db, 'artifacts', appId, 'public', 'data', 'huffman_accounts', sessionData.accountId);
        const acctSnap = await getDoc(acctRef);
        if (cancelled) return;

        if (acctSnap.exists()) {
          const data = acctSnap.data();
          applyCloudData(data);
          setActiveAccount({
            accountId: sessionData.accountId,
            email: data.email || sessionData.email || sessionData.accountId,
            displayName: data.displayName || sessionData.displayName || ''
          });
          hasLoadedCloudRef.current = true;
          setCloudStatus('saved');
        } else {
          setCloudStatus('local');
        }
      } catch {
        if (!cancelled) setCloudStatus('local');
      }
    };

    restoreSandboxSession();
    return () => {
      cancelled = true;
    };
  }, [fbUser, applyCloudData]);

  // 3) Debounced Auto-Save to Cloud when signed in
  useEffect(() => {
    if (!isSignedIn || !fbUser || !hasLoadedCloudRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    setCloudStatus('saving');
    saveTimerRef.current = setTimeout(() => {
      saveProfileToCloud();
    }, 900);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [goals, mealPlan, coachTip, menu, isSignedIn, fbUser, saveProfileToCloud]);

  // Email / Password Auth Handler (supports both Real Firebase & Sandbox)
  const handleAccountAuth = async (e) => {
    e.preventDefault();
    if (!db || !auth) {
      setAuthError('Cloud saving is not configured yet. Follow Step 1 in your Launch Guide to add Firebase.');
      return;
    }

    const rawIdentifier = authEmail.trim();
    if (isLiveFirebase) {
      if (!rawIdentifier.includes('@')) {
        setAuthError('Please enter a valid email address (e.g., you@denison.edu).');
        return;
      }
      if (authPassword.length < 6) {
        setAuthError('Password must be at least 6 characters.');
        return;
      }

      setAuthLoading(true);
      setAuthError('');
      try {
        if (authMode === 'signup') {
          const cred = await createUserWithEmailAndPassword(auth, rawIdentifier, authPassword);
          const displayName = authName.trim();
          if (displayName) {
            await updateProfile(cred.user, { displayName });
          }
          const acct = { accountId: cred.user.uid, email: cred.user.email || rawIdentifier, displayName };
          setActiveAccount(acct);
          hasLoadedCloudRef.current = true;
          await saveProfileToCloud(acct, cred.user);
        } else {
          await signInWithEmailAndPassword(auth, rawIdentifier, authPassword);
        }
        setShowAuthModal(false);
        setAuthPassword('');
        setAuthError('');
      } catch (err) {
        setAuthError(friendlyFirebaseError(err));
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    // Gemini Preview Sandbox Auth
    const accountId = normalizeAccountId(rawIdentifier);
    if (accountId.length < 3) {
      setAuthError('Please enter a valid email or username (at least 3 characters).');
      return;
    }
    if (authPassword.length < 4) {
      setAuthError('Password must be at least 4 characters.');
      return;
    }

    setAuthLoading(true);
    setAuthError('');

    try {
      let currentUser = auth.currentUser || fbUser;
      if (!currentUser) {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          const cred = await signInWithCustomToken(auth, __initial_auth_token);
          currentUser = cred.user;
        } else {
          const cred = await signInAnonymously(auth);
          currentUser = cred.user;
        }
        setFbUser(currentUser);
      }

      const acctRef = doc(db, 'artifacts', appId, 'public', 'data', 'huffman_accounts', accountId);
      const acctSnap = await getDoc(acctRef);

      if (authMode === 'signup') {
        if (acctSnap.exists()) {
          setAuthError('That email or username is already taken. Switch to Sign In instead.');
          setAuthLoading(false);
          return;
        }

        const salt = createSalt();
        const passwordHash = await hashPassword(authPassword, salt);
        const displayName = authName.trim();
        await setDoc(acctRef, {
          accountId,
          email: rawIdentifier,
          displayName,
          salt,
          passwordHash,
          ...buildCloudPayload(),
          createdAt: Date.now()
        });

        const sessionRef = doc(db, 'artifacts', appId, 'users', currentUser.uid, 'session', 'active');
        await setDoc(sessionRef, { accountId, email: rawIdentifier, displayName, updatedAt: Date.now() });

        hasLoadedCloudRef.current = true;
        setActiveAccount({ accountId, email: rawIdentifier, displayName });
        setCloudStatus('saved');
        setShowAuthModal(false);
        setAuthPassword('');
      } else {
        if (!acctSnap.exists()) {
          setAuthError('No account found for that email or username. Switch to Sign Up to create one.');
          setAuthLoading(false);
          return;
        }

        const data = acctSnap.data();
        const attemptedHash = await hashPassword(authPassword, data.salt || '');
        if (attemptedHash !== data.passwordHash) {
          setAuthError('Incorrect password. Please try again.');
          setAuthLoading(false);
          return;
        }

        applyCloudData(data);

        const sessionRef = doc(db, 'artifacts', appId, 'users', currentUser.uid, 'session', 'active');
        await setDoc(sessionRef, {
          accountId,
          email: data.email || rawIdentifier,
          displayName: data.displayName || '',
          updatedAt: Date.now()
        });

        hasLoadedCloudRef.current = true;
        setActiveAccount({
          accountId,
          email: data.email || rawIdentifier,
          displayName: data.displayName || ''
        });
        setCloudStatus('saved');
        setShowAuthModal(false);
        setAuthPassword('');
      }
    } catch {
      setAuthError('Could not connect to cloud storage right now. Please try again in a moment.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Google Sign-In Handler (Live Vercel + Firebase)
  const handleGoogleSignIn = async () => {
    if (!auth || !isLiveFirebase) return;
    setAuthLoading(true);
    setAuthError('');
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      setShowAuthModal(false);
    } catch (err) {
      setAuthError(friendlyFirebaseError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    hasLoadedCloudRef.current = false;
    setActiveAccount(null);
    setCloudStatus('local');
    if (isLiveFirebase && auth) {
      try {
        await firebaseSignOut(auth);
      } catch {
        // Ignore sign-out errors
      }
      return;
    }
    if (db && fbUser) {
      try {
        const sessionRef = doc(db, 'artifacts', appId, 'users', fbUser.uid, 'session', 'active');
        await setDoc(sessionRef, { accountId: null, updatedAt: Date.now() });
      } catch {
        // Ignore session clear errors
      }
    }
  };

  const userInitials = useMemo(() => {
    if (!isSignedIn) return '';
    const name = activeAccount?.displayName || activeAccount?.email || 'U';
    const parts = name.trim().split(/[\s@._-]+/).filter(Boolean);
    return (parts[0]?.[0] || 'U').toUpperCase() + (parts[1]?.[0] || '').toUpperCase();
  }, [isSignedIn, activeAccount]);

  useEffect(() => {
    setVisibleCount(30);
  }, [menuSearch, menuMealFilter, menuStationFilter, menuSort, allergenSafeOnly, menu.length]);

  const menuById = useMemo(() => {
    const map = {};
    for (let i = 0; i < menu.length; i++) map[menu[i].id] = menu[i];
    return map;
  }, [menu]);

  // ==========================================================================
  // DAILY MACRO TOTALS (ONLY COUNTS ACTIVE MEALS)
  // ==========================================================================

  const activeMeals = useMemo(
    () => (goals.includedMeals?.length ? goals.includedMeals : ['Breakfast', 'Lunch', 'Dinner']),
    [goals.includedMeals]
  );

  const skippedMeals = useMemo(
    () => MEAL_PERIODS.map((m) => m.id).filter((id) => !activeMeals.includes(id)),
    [activeMeals]
  );

  const toggleActiveMeal = (mealId) => {
    const isCurrentlyOn = activeMeals.includes(mealId);
    if (isCurrentlyOn && activeMeals.length <= 1) {
      setMealWarning('Keep at least 1 meal active for the day.');
      setTimeout(() => setMealWarning(''), 3000);
      return;
    }
    setMealWarning('');
    const next = isCurrentlyOn
      ? activeMeals.filter((m) => m !== mealId)
      : MEAL_PERIODS.map((m) => m.id).filter((id) => activeMeals.includes(id) || id === mealId);
    setGoals((g) => ({ ...g, includedMeals: next }));
    setNeedsRebalance(true);
  };

  const applyMealPreset = (presetMeals) => {
    setMealWarning('');
    setGoals((g) => ({ ...g, includedMeals: presetMeals }));
    setNeedsRebalance(true);
  };

  const totals = useMemo(() => {
    const acc = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    for (const meal of activeMeals) {
      for (const entry of mealPlan[meal] || []) {
        const d = menuById[entry.itemId];
        if (!d) continue;
        acc.calories += d.calories * entry.servings;
        acc.protein += d.protein * entry.servings;
        acc.carbs += d.carbs * entry.servings;
        acc.fat += d.fat * entry.servings;
      }
    }
    return {
      calories: Math.round(acc.calories),
      protein: Math.round(acc.protein),
      carbs: Math.round(acc.carbs),
      fat: Math.round(acc.fat)
    };
  }, [mealPlan, menuById, activeMeals]);

  // ==========================================================================
  // MEAL PLAN ACTIONS
  // ==========================================================================

  const handleGeneratePlan = useCallback(
    async (useLocalShuffle = false, customMenuOverride = null) => {
      const activeMenu = customMenuOverride || menu;
      if (!activeMenu.length) return;

      setGenerating(true);
      setNeedsRebalance(false);
      const filtered = filterMenuForGoals(activeMenu, goals);
      if (filtered.length === 0) {
        setCoachTip('No dishes matched your current allergen/dietary filters. Try loosening them in My Goals.');
        setGenerating(false);
        return;
      }

      if (useLocalShuffle) {
        await new Promise((r) => setTimeout(r, 15));
        const res = buildLocalPlan(filtered, goals, mealPlan, true);
        setMealPlan(res.plan);
        setMealNotes(res.mealMeta || {});
        setPlanSource('local');
        setCoachTip(res.coachTip);
        setGenerating(false);
        return;
      }

      const res = await generateAIPlan(filtered, goals, mealPlan);
      setMealPlan(res.plan);
      setMealNotes(res.mealMeta || {});
      setPlanSource(res.source || 'local');
      setCoachTip(res.coachTip);
      setGenerating(false);
    },
    [menu, goals, mealPlan]
  );

  const handleRegenerateSingleMeal = useCallback(
    async (mealId) => {
      if (!menu.length) return;
      setRegeneratingMeal(mealId);
      const filtered = filterMenuForGoals(menu, goals);
      if (filtered.length === 0) {
        setRegeneratingMeal(null);
        return;
      }

      const res = await generateAIPlan(filtered, goals, mealPlan, mealId);
      setMealPlan(res.plan);
      setMealNotes((prev) => ({ ...prev, ...(res.mealMeta || {}) }));
      setPlanSource(res.source || 'local');
      setCoachTip(res.coachTip);
      setRegeneratingMeal(null);
    },
    [menu, goals, mealPlan]
  );

  const adjustServings = (meal, idx, delta) => {
    setMealPlan((prev) => {
      const list = [...(prev[meal] || [])];
      const next = Math.max(0.5, Math.min(4, (list[idx].servings || 1) + delta));
      list[idx] = { ...list[idx], servings: Math.round(next * 2) / 2 };
      return { ...prev, [meal]: list };
    });
  };

  const toggleLock = (meal, idx) => {
    setMealPlan((prev) => {
      const list = [...(prev[meal] || [])];
      list[idx] = { ...list[idx], locked: !list[idx].locked };
      return { ...prev, [meal]: list };
    });
  };

  const removeDish = (meal, idx) => {
    setMealPlan((prev) => {
      const list = [...(prev[meal] || [])];
      list.splice(idx, 1);
      return { ...prev, [meal]: list };
    });
  };

  const swapDish = (meal, idx, newDishId) => {
    setMealPlan((prev) => {
      const list = [...(prev[meal] || [])];
      list[idx] = { itemId: newDishId, servings: 1, locked: false };
      return { ...prev, [meal]: list };
    });
    setSwapContext(null);
  };

  const addDishToMeal = (dish, targetMeal) => {
    const meal = targetMeal || dish.meal || 'Lunch';
    setMealPlan((prev) => {
      const list = [...(prev[meal] || [])];
      const existing = list.findIndex((e) => e.itemId === dish.id);
      if (existing !== -1) {
        list[existing] = { ...list[existing], servings: Math.round((list[existing].servings + 0.5) * 2) / 2 };
      } else {
        list.push({ itemId: dish.id, servings: 1, locked: false });
      }
      return { ...prev, [meal]: list };
    });
  };

  const handleAddCustomFood = (e) => {
    e.preventDefault();
    const name = customFood.name.trim();
    if (!name) return;

    const newDish = {
      id: `custom-${Date.now()}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 16)}`,
      name,
      meal: customFood.meal,
      station: 'Custom / Dorm Snack',
      servingSize: customFood.servingSize.trim() || '1 serving',
      calories: Math.max(0, Math.round(Number(customFood.calories) || 0)),
      protein: Math.max(0, Math.round((Number(customFood.protein) || 0) * 10) / 10),
      carbs: Math.max(0, Math.round((Number(customFood.carbs) || 0) * 10) / 10),
      fat: Math.max(0, Math.round((Number(customFood.fat) || 0) * 10) / 10),
      fiber: 0,
      sugar: 0,
      sodium: 0,
      allergens: [],
      tags: [],
      ingredients: 'Added manually.',
      isEstimated: false
    };

    setMenu((prev) => [newDish, ...prev]);
    addDishToMeal(newDish, newDish.meal);
    setCustomFood({
      name: '',
      meal: customFood.meal,
      servingSize: '1 serving',
      calories: '',
      protein: '',
      carbs: '',
      fat: ''
    });
    setShowCustomModal(false);
  };

  // ==========================================================================
  // ZERO-LAG PASTE, FILE UPLOAD & IMPORT HANDLERS
  // ==========================================================================

  const clearPasteBuffer = () => {
    rawPasteRef.current = '';
    setCapturedLargePaste(null);
    setHasShortText(false);
    setImportResult(null);
    if (textareaRef.current) textareaRef.current.value = '';
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleTextareaPaste = (e) => {
    const pasted = e.clipboardData?.getData('text') || '';
    if (!pasted) return;

    if (pasted.length > 4000) {
      e.preventDefault();
      rawPasteRef.current = pasted;
      setCapturedLargePaste({
        sizeLabel: formatBytes(pasted.length),
        sourceName: 'Clipboard Paste'
      });
      setHasShortText(false);
      setImportResult(null);
    } else {
      setTimeout(() => {
        if (textareaRef.current) {
          rawPasteRef.current = textareaRef.current.value;
          setHasShortText(textareaRef.current.value.trim().length > 0);
        }
      }, 0);
    }
  };

  const handleTextareaChange = (e) => {
    const val = e.target.value;
    rawPasteRef.current = val;
    setHasShortText(val.trim().length > 0);
  };

  const handleFileUpload = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      rawPasteRef.current = text;
      setCapturedLargePaste({
        sizeLabel: formatBytes(text.length),
        sourceName: file.name
      });
      setHasShortText(false);
      setImportResult(null);
    };
    reader.readAsText(file);
  };

  const handleRunImport = async () => {
    const raw = (rawPasteRef.current || '').trim();
    if (!raw) {
      setImportResult({
        ok: false,
        message: 'Paste the Huffman menu source/text or upload a saved .html file first.'
      });
      return;
    }

    setImporting(true);
    setImportResult(null);
    setImportProgressMsg('Scanning menu data...');

    await new Promise((r) => setTimeout(r, 30));

    try {
      const t0 = performance.now();
      let parsed = parseHuffmanFast(raw);
      let mode = 'exact';
      let elapsedMs = Math.max(1, Math.round(performance.now() - t0));

      if (parsed.length === 0) {
        const looksLikeRawHtml = /<!doctype html|<html[\s>]|<head[\s>]/i.test(raw.slice(0, 1500));
        if (looksLikeRawHtml) {
          setImportResult({
            ok: false,
            message:
              'HTML was detected, but no Huffman nutrition items were found. Make sure you are on The Table at Huffman menu page for a day with active meals.'
          });
          setImporting(false);
          setImportProgressMsg('');
          return;
        }

        mode = 'ai';
        setImportProgressMsg('Reading plain menu text & estimating macros with AI...');
        await new Promise((r) => setTimeout(r, 20));
        parsed = await parsePlainTextWithGemini(raw);
        elapsedMs = Math.max(1, Math.round(performance.now() - t0));
      }

      if (parsed.length === 0) {
        setImportResult({
          ok: false,
          message: 'No menu dishes were found. Try copying the full Huffman page source (Ctrl+U) and pasting again.'
        });
        setImporting(false);
        setImportProgressMsg('');
        return;
      }

      const counts = {
        Breakfast: parsed.filter((d) => d.meal === 'Breakfast').length,
        Lunch: parsed.filter((d) => d.meal === 'Lunch').length,
        Dinner: parsed.filter((d) => d.meal === 'Dinner').length
      };

      const customOnes = menu.filter((d) => String(d.id).startsWith('custom-'));
      setMenu([...customOnes, ...parsed]);
      setMenuMeta({
        isStarter: false,
        lastImportedAt: Date.now(),
        label: mode === 'exact' ? 'Imported Live Menu' : 'AI-Parsed Menu'
      });

      rawPasteRef.current = '';
      setCapturedLargePaste(null);
      setHasShortText(false);
      if (textareaRef.current) textareaRef.current.value = '';
      if (fileInputRef.current) fileInputRef.current.value = '';

      setImportResult({
        ok: true,
        total: parsed.length,
        counts,
        elapsedMs,
        mode
      });
    } catch {
      setImportResult({
        ok: false,
        message: 'Something went wrong while parsing. Try saving the page (Ctrl+S) and uploading the .html file.'
      });
    } finally {
      setImporting(false);
      setImportProgressMsg('');
    }
  };

  const handleRestoreStarter = () => {
    setMenu(STARTER_HUFFMAN_MENU);
    setMenuMeta({ isStarter: true, lastImportedAt: null, label: 'Starter Menu' });
    setImportResult({
      ok: true,
      total: STARTER_HUFFMAN_MENU.length,
      counts: {
        Breakfast: STARTER_HUFFMAN_MENU.filter((d) => d.meal === 'Breakfast').length,
        Lunch: STARTER_HUFFMAN_MENU.filter((d) => d.meal === 'Lunch').length,
        Dinner: STARTER_HUFFMAN_MENU.filter((d) => d.meal === 'Dinner').length
      },
      elapsedMs: 1,
      mode: 'starter'
    });
  };

  // ==========================================================================
  // FULL MENU EXPLORER (MEMOIZED + PAGINATED)
  // ==========================================================================

  const stationOptions = useMemo(() => {
    const set = new Set(menu.map((d) => d.station).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [menu]);

  const filteredFullMenu = useMemo(() => {
    const base = allergenSafeOnly ? filterMenuForGoals(menu, goals) : menu;
    const q = menuSearch.toLowerCase().trim();

    const filtered = base.filter((d) => {
      if (menuMealFilter !== 'All' && d.meal !== menuMealFilter) return false;
      if (menuStationFilter !== 'All' && d.station !== menuStationFilter) return false;
      if (q && !d.name.toLowerCase().includes(q) && !d.station.toLowerCase().includes(q)) return false;
      return true;
    });

    return filtered.sort((a, b) => {
      if (menuSort === 'protein') return b.protein - a.protein;
      if (menuSort === 'calories') return a.calories - b.calories;
      if (menuSort === 'ratio') return b.protein / Math.max(b.calories, 1) - a.protein / Math.max(a.calories, 1);
      return a.name.localeCompare(b.name);
    });
  }, [menu, goals, allergenSafeOnly, menuSearch, menuMealFilter, menuStationFilter, menuSort]);

  const paginatedMenu = useMemo(
    () => filteredFullMenu.slice(0, visibleCount),
    [filteredFullMenu, visibleCount]
  );

  const swapCandidates = useMemo(() => {
    if (!swapContext) return [];
    const { meal, currentDish } = swapContext;
    const pool = filterMenuForGoals(menu, goals).filter(
      (d) => d.meal === meal && d.id !== currentDish?.id
    );
    return pool
      .sort((a, b) => {
        const distA =
          Math.abs(a.calories - (currentDish?.calories || 0)) +
          Math.abs(a.protein - (currentDish?.protein || 0)) * 5;
        const distB =
          Math.abs(b.calories - (currentDish?.calories || 0)) +
          Math.abs(b.protein - (currentDish?.protein || 0)) * 5;
        return distA - distB;
      })
      .slice(0, 30);
  }, [swapContext, menu, goals]);

  // ==========================================================================
  // MACRO CARD HELPER
  // ==========================================================================

  const renderMacroCard = (label, val, target, unit, icon, barColor) => {
    const pct = target > 0 ? Math.min(100, Math.round((val / target) * 100)) : 0;
    const delta = val - target;
    const tol = Math.max(10, target * 0.08);
    const isClose = Math.abs(delta) <= tol;
    const isOver = delta > tol;

    return (
      <div className="bg-white rounded-2xl p-3.5 border border-stone-200/90 shadow-sm">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-stone-600">
            {icon}
            <span>{label}</span>
          </div>
          <span
            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
              isClose
                ? 'bg-emerald-50 text-emerald-700'
                : isOver
                ? 'bg-amber-50 text-amber-700'
                : 'bg-stone-100 text-stone-600'
            }`}
          >
            {isClose ? 'On Target' : isOver ? `+${delta}${unit}` : `${Math.abs(delta)}${unit} left`}
          </span>
        </div>
        <div className="flex items-baseline justify-between mb-2">
          <span className="text-xl font-extrabold text-stone-900 tracking-tight">
            {val}
            <span className="text-xs font-medium text-stone-400 ml-0.5">{unit}</span>
          </span>
          <span className="text-xs text-stone-500">
            / {target}
            {unit}
          </span>
        </div>
        <div className="w-full h-2 bg-stone-100 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all duration-300 ${barColor}`} style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  };

  // ==========================================================================
  // RENDER
  // ==========================================================================

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-stone-900 font-sans pb-16">
      {/* STICKY HEADER */}
      <header className="bg-white border-b border-stone-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 py-3.5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0"
                style={{ backgroundColor: CRIMSON }}
              >
                <Utensils className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-stone-900 leading-tight">
                  Huffman Macro Planner
                </h1>
                <div className="flex items-center gap-2 flex-wrap mt-0.5">
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      autoSyncStatus === 'synced'
                        ? 'bg-emerald-50 text-emerald-700'
                        : autoSyncStatus === 'syncing'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-stone-100 text-stone-700'
                    }`}
                  >
                    {autoSyncStatus === 'syncing' ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <Clock className="w-3 h-3 opacity-70" />
                    )}
                    {autoSyncStatus === 'syncing'
                      ? 'Auto-syncing live menu...'
                      : `${menuMeta.label} · ${menu.length} dishes`}
                    {menuMeta.lastImportedAt && autoSyncStatus !== 'syncing'
                      ? ` · ${formatTimestamp(menuMeta.lastImportedAt)}`
                      : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isLiveHost && (
                <button
                  onClick={() => syncLiveMenu(selectedDate, true)}
                  disabled={autoSyncStatus === 'syncing'}
                  title="Refresh live menu from The Table at Huffman"
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${autoSyncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Sync Live</span>
                </button>
              )}

              {isSignedIn ? (
                <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-stone-50 border border-stone-200">
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-extrabold text-white shrink-0"
                    style={{ backgroundColor: CRIMSON }}
                  >
                    {userInitials}
                  </div>
                  <div className="hidden md:block text-left leading-tight">
                    <div className="text-xs font-bold text-stone-800 max-w-[130px] truncate">
                      {activeAccount?.displayName || activeAccount?.email}
                    </div>
                    <div className="text-[10px] font-semibold flex items-center gap-1">
                      {cloudStatus === 'saving' || cloudStatus === 'loading' ? (
                        <span className="text-amber-600 inline-flex items-center gap-0.5">
                          <Loader2 className="w-2.5 h-2.5 animate-spin" />
                          Saving...
                        </span>
                      ) : cloudStatus === 'error' ? (
                        <span className="text-red-600">Sync error</span>
                      ) : (
                        <span className="text-emerald-600 inline-flex items-center gap-0.5">
                          <Cloud className="w-2.5 h-2.5" />
                          Cloud Saved
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={handleSignOut}
                    title="Sign Out"
                    className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    setAuthMode('signin');
                    setAuthError('');
                    setShowAuthModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 transition cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#C8102E]" />
                  Sign In / Save Goals
                </button>
              )}

              <button
                onClick={() => {
                  setActiveTab('plan');
                  handleGeneratePlan(false);
                }}
                disabled={generating}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: CRIMSON }}
              >
                <Sparkles className={`w-3.5 h-3.5 ${generating ? 'animate-pulse' : ''}`} />
                {generating ? 'Building Plan...' : 'Generate Plan'}
              </button>
            </div>
          </div>

          {/* 4 STREAMLINED TABS */}
          <nav className="flex items-center justify-between gap-2 overflow-x-auto pt-2 border-t border-stone-100">
            <div className="flex items-center gap-1">
              {[
                { id: 'plan', label: "Today's Plan" },
                { id: 'import', label: isLiveHost ? 'Sync & Import' : 'Import Menu' },
                { id: 'menu', label: `Full Menu (${menu.length})` },
                { id: 'goals', label: 'My Goals' }
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                      active
                        ? 'bg-rose-50 text-[#A6192E]'
                        : 'text-stone-500 hover:text-stone-800 hover:bg-stone-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {isLiveHost && (
              <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                <Calendar className="w-3.5 h-3.5 text-stone-400" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="text-xs font-bold text-stone-700 bg-stone-100 hover:bg-stone-200/70 px-2.5 py-1.5 rounded-lg border-0 focus:outline-none cursor-pointer"
                />
              </div>
            )}
          </nav>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        {/* ================================================================ */}
        {/* TAB 1: TODAY'S PLAN                                              */}
        {/* ================================================================ */}
        {activeTab === 'plan' && (
          <div className="space-y-4">
            {/* MEALS TODAY TOGGLE BAR */}
            <section className="bg-white rounded-2xl p-4 border border-stone-200/90 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-stone-500">
                    Meals Today
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {MEAL_SCHEDULE_PRESETS.map((preset) => {
                      const isMatch =
                        preset.meals.length === activeMeals.length &&
                        preset.meals.every((m) => activeMeals.includes(m));
                      return (
                        <button
                          key={preset.label}
                          onClick={() => applyMealPreset(preset.meals)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer ${
                            isMatch
                              ? 'bg-stone-900 text-white'
                              : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {skippedMeals.length > 0 && (
                  <span className="text-[11px] font-semibold text-stone-500">
                    Skipping {skippedMeals.join(' & ')} — 100% of targets split across {activeMeals.join(' & ')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {MEAL_PERIODS.map((m) => {
                  const isOn = activeMeals.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      onClick={() => toggleActiveMeal(m.id)}
                      className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                        isOn
                          ? 'bg-rose-50/70 border-[#A6192E] text-stone-900 shadow-xs'
                          : 'bg-stone-50 border-stone-200 text-stone-400 hover:bg-stone-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className={`text-xs font-extrabold truncate ${isOn ? 'text-[#A6192E]' : 'text-stone-500'}`}>
                          {m.id}
                        </div>
                        <div className="text-[10px] text-stone-500 truncate">{m.shortHours}</div>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                          isOn ? 'bg-[#A6192E] text-white' : 'bg-stone-200 text-stone-400'
                        }`}
                      >
                        {isOn ? '✓' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>

              {mealWarning && (
                <div className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  {mealWarning}
                </div>
              )}

              {needsRebalance && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-rose-50/60 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  <span className="text-xs font-semibold text-stone-700">
                    Meal schedule updated! Want to rebalance 100% of your macros for{' '}
                    <strong>{activeMeals.join(' & ')}</strong>?
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleGeneratePlan(true)}
                      disabled={generating}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-rose-200 text-[#A6192E] hover:bg-rose-50 cursor-pointer"
                    >
                      Quick Rebalance
                    </button>
                    <button
                      onClick={() => handleGeneratePlan(false)}
                      disabled={generating}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
                      style={{ backgroundColor: CRIMSON }}
                    >
                      AI Re-optimize
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* DAILY MACRO DASHBOARD */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {renderMacroCard(
                'Calories',
                totals.calories,
                goals.calories,
                ' kcal',
                <Flame className="w-3.5 h-3.5 text-[#A6192E]" />,
                'bg-[#A6192E]'
              )}
              {renderMacroCard(
                'Protein',
                totals.protein,
                goals.protein,
                'g',
                <Dumbbell className="w-3.5 h-3.5 text-emerald-600" />,
                'bg-emerald-500'
              )}
              {renderMacroCard(
                'Carbs',
                totals.carbs,
                goals.carbs,
                'g',
                <Wheat className="w-3.5 h-3.5 text-amber-600" />,
                'bg-amber-500'
              )}
              {renderMacroCard(
                'Fat',
                totals.fat,
                goals.fat,
                'g',
                <Droplet className="w-3.5 h-3.5 text-blue-600" />,
                'bg-blue-500'
              )}
            </section>

            {/* ACTION BAR */}
            <section className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => handleGeneratePlan(false)}
                disabled={generating}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: CRIMSON }}
              >
                <Sparkles className={`w-3.5 h-3.5 ${generating ? 'animate-pulse' : ''}`} />
                {generating ? 'Generating AI Plan...' : 'Generate AI Plan'}
              </button>

              <button
                onClick={() => handleGeneratePlan(true)}
                disabled={generating}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 transition cursor-pointer disabled:opacity-50"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Quick Shuffle
              </button>

              <button
                onClick={() => setShowCustomModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Custom Food / Snack
              </button>
            </section>

            {/* COACH TIP */}
            {coachTip && (
              <div className="bg-white border border-stone-200 rounded-2xl p-4 flex items-start gap-3 shadow-sm">
                <div className="w-8 h-8 rounded-xl bg-rose-50 text-[#A6192E] flex items-center justify-center shrink-0">
                  <ChefHat className="w-4 h-4" />
                </div>
                <div className="text-xs sm:text-sm text-stone-700 leading-relaxed flex-1">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <span className="font-bold text-stone-900">Nutritionist & Chef Note</span>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        planSource === 'ai'
                          ? 'bg-rose-50 text-[#A6192E]'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {planSource === 'ai' ? 'AI Chef Paired' : 'Smart Culinary Pairing'}
                    </span>
                  </div>
                  <p>{coachTip}</p>
                </div>
              </div>
            )}

            {/* MEAL SECTIONS */}
            <div className="space-y-4">
              {MEAL_PERIODS.filter((m) => activeMeals.includes(m.id)).map((mealMeta) => {
                const entries = mealPlan[mealMeta.id] || [];
                const plateNote = mealNotes[mealMeta.id];
                const isRerolling = regeneratingMeal === mealMeta.id;
                const sub = entries.reduce(
                  (acc, e) => {
                    const d = menuById[e.itemId];
                    if (!d) return acc;
                    return {
                      cal: acc.cal + d.calories * e.servings,
                      p: acc.p + d.protein * e.servings,
                      c: acc.c + d.carbs * e.servings,
                      f: acc.f + d.fat * e.servings
                    };
                  },
                  { cal: 0, p: 0, c: 0, f: 0 }
                );

                return (
                  <section
                    key={mealMeta.id}
                    className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden"
                  >
                    <div className="px-4 py-3.5 bg-stone-50/90 border-b border-stone-200 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-base font-extrabold text-stone-900">{mealMeta.id}</h2>
                            {plateNote?.title && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-50 text-[#A6192E] border border-rose-200/70">
                                <ChefHat className="w-3 h-3" />
                                {plateNote.title}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-stone-500 mt-0.5">
                            The Table at Huffman · {mealMeta.hours}
                            {plateNote?.reason ? ` — ${plateNote.reason}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-bold flex-wrap">
                          <span className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-stone-800">
                            {Math.round(sub.cal)} kcal
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700">
                            {Math.round(sub.p)}g P
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700">
                            {Math.round(sub.c)}g C
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700">
                            {Math.round(sub.f)}g F
                          </span>
                          <button
                            onClick={() => handleRegenerateSingleMeal(mealMeta.id)}
                            disabled={generating || Boolean(regeneratingMeal)}
                            title={`Generate a new cohesive ${mealMeta.id} pairing`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 transition cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw className={`w-3 h-3 ${isRerolling ? 'animate-spin' : ''}`} />
                            <span>{isRerolling ? 'Pairing...' : 'New Pairing'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="divide-y divide-stone-100">
                      {entries.length === 0 ? (
                        <div className="p-6 text-center text-xs text-stone-500">
                          No dishes in {mealMeta.id}. Click <strong>+ Add Dish</strong> or <strong>Generate AI Plan</strong>.
                        </div>
                      ) : (
                        entries.map((entry, idx) => {
                          const dish = menuById[entry.itemId];
                          if (!dish) return null;
                          const cal = Math.round(dish.calories * entry.servings);
                          const p = Math.round(dish.protein * entry.servings * 10) / 10;
                          const c = Math.round(dish.carbs * entry.servings * 10) / 10;
                          const f = Math.round(dish.fat * entry.servings * 10) / 10;

                          return (
                            <div
                              key={`${entry.itemId}-${idx}`}
                              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-stone-50/50 transition"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <button
                                    onClick={() => setDetailDish(dish)}
                                    className="text-sm font-extrabold text-stone-900 hover:text-[#A6192E] text-left cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <span>{dish.name}</span>
                                    <Info className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                                  </button>
                                  {entry.locked && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                                      Locked
                                    </span>
                                  )}
                                  {dish.isEstimated && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                                      Est.
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-stone-500 mt-0.5">
                                  {dish.station} · {entry.servings}× ({dish.servingSize})
                                </div>
                                <div className="flex items-center gap-2.5 mt-1.5 text-xs font-bold flex-wrap">
                                  <span className="text-stone-800">{cal} kcal</span>
                                  <span className="text-emerald-700">{p}g P</span>
                                  <span className="text-amber-700">{c}g C</span>
                                  <span className="text-blue-700">{f}g F</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                                <div className="inline-flex items-center border border-stone-200 rounded-xl bg-white overflow-hidden">
                                  <button
                                    onClick={() => adjustServings(mealMeta.id, idx, -0.5)}
                                    aria-label="Decrease servings"
                                    className="p-2 hover:bg-stone-100 text-stone-600 cursor-pointer"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="px-2 text-xs font-extrabold text-stone-800 min-w-[2.5rem] text-center">
                                    {entry.servings}×
                                  </span>
                                  <button
                                    onClick={() => adjustServings(mealMeta.id, idx, 0.5)}
                                    aria-label="Increase servings"
                                    className="p-2 hover:bg-stone-100 text-stone-600 cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <button
                                  onClick={() => toggleLock(mealMeta.id, idx)}
                                  title={entry.locked ? 'Unlock dish' : 'Lock dish when regenerating'}
                                  className={`p-2 rounded-xl border transition cursor-pointer ${
                                    entry.locked
                                      ? 'bg-amber-50 border-amber-300 text-amber-700'
                                      : 'bg-white border-stone-200 text-stone-500 hover:bg-stone-100'
                                  }`}
                                >
                                  {entry.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                                </button>

                                <button
                                  onClick={() =>
                                    setSwapContext({ meal: mealMeta.id, index: idx, currentDish: dish })
                                  }
                                  title="Swap for a similar dish"
                                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-xs font-bold text-stone-700 cursor-pointer"
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Swap</span>
                                </button>

                                <button
                                  onClick={() => removeDish(mealMeta.id, idx)}
                                  title="Remove dish"
                                  className="p-2 rounded-xl border border-stone-200 bg-white hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-stone-400 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="px-4 py-2.5 bg-stone-50/50 border-t border-stone-100 flex justify-end">
                      <button
                        onClick={() => {
                          setPickerSearch('');
                          setAddPickerMeal(mealMeta.id);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#A6192E] hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Dish to {mealMeta.id}
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: AUTO-SYNC & MANUAL PASTE IMPORT                           */}
        {/* ================================================================ */}
        {activeTab === 'import' && (
          <div className="space-y-4">
            {/* LIVE AUTO-SYNC CARD */}
            <section className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full mb-1">
                    <RefreshCw className="w-3 h-3" />
                    {isLiveHost ? 'Live Auto-Sync Active' : 'Auto-Sync Ready for Vercel'}
                  </div>
                  <h2 className="text-base font-extrabold text-stone-900">Automatic Huffman Menu Sync</h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {isLiveHost
                      ? 'Your Vercel server fetches The Table at Huffman automatically every day—pick any date below.'
                      : 'Once deployed to Vercel using your Launch Guide, this automatically pulls Denison\'s live menu every time you open the app!'}
                  </p>
                </div>

                {isLiveHost && (
                  <button
                    onClick={() => syncLiveMenu(selectedDate, true)}
                    disabled={autoSyncStatus === 'syncing'}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white shadow-sm hover:opacity-95 transition shrink-0 cursor-pointer disabled:opacity-50"
                    style={{ backgroundColor: CRIMSON }}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${autoSyncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                    {autoSyncStatus === 'syncing' ? 'Syncing...' : 'Sync Now'}
                  </button>
                )}
              </div>

              {isLiveHost && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setSelectedDate(getLocalDateStr(0))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      selectedDate === getLocalDateStr(0)
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    Today
                  </button>
                  <button
                    onClick={() => setSelectedDate(getLocalDateStr(1))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      selectedDate === getLocalDateStr(1)
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    Tomorrow
                  </button>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold border border-stone-300 bg-white text-stone-700 cursor-pointer"
                  />
                </div>
              )}

              {autoSyncMessage && (
                <div
                  className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    autoSyncStatus === 'synced'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : autoSyncStatus === 'error' || autoSyncStatus === 'empty'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-stone-50 border-stone-200 text-stone-700'
                  }`}
                >
                  {autoSyncStatus === 'synced' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <span>{autoSyncMessage}</span>
                </div>
              )}
            </section>

            {/* MANUAL SMART PASTE BACKUP */}
            <section className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-stone-700 bg-stone-100 px-2.5 py-0.5 rounded-full mb-1">
                    <Zap className="w-3 h-3" />
                    Zero-Lag Backup · Handles 5MB+ HTML in &lt;30ms
                  </div>
                  <h2 className="text-base font-extrabold text-stone-900">Manual Paste / File Import</h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Paste View Source HTML, upload a saved page, or paste plain menu text anytime.
                  </p>
                </div>
                <a
                  href={HUFFMAN_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 transition shrink-0"
                >
                  Open Live Huffman Menu
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    Best Manual Method (100% Exact Denison Macros)
                  </div>
                  <ol className="text-xs text-emerald-900/90 space-y-1 list-decimal pl-4">
                    <li>Open the Huffman menu page above.</li>
                    <li>
                      Press <kbd className="px-1.5 py-0.5 bg-white rounded border border-emerald-200 font-mono text-[11px]">Ctrl+U</kbd> (Windows) or{' '}
                      <kbd className="px-1.5 py-0.5 bg-white rounded border border-emerald-200 font-mono text-[11px]">Cmd+Option+U</kbd> (Mac).
                    </li>
                    <li>
                      Press <kbd className="px-1.5 py-0.5 bg-white rounded border border-emerald-200 font-mono text-[11px]">Ctrl+A</kbd> →{' '}
                      <kbd className="px-1.5 py-0.5 bg-white rounded border border-emerald-200 font-mono text-[11px]">Ctrl+C</kbd>, click the box below and press{' '}
                      <kbd className="px-1.5 py-0.5 bg-white rounded border border-emerald-200 font-mono text-[11px]">Ctrl+V</kbd>.
                    </li>
                  </ol>
                </div>

                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-900">
                    <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                    Quick Method (Plain Text)
                  </div>
                  <ol className="text-xs text-stone-700 space-y-1 list-decimal pl-4">
                    <li>Highlight & copy visible menu text directly from the Huffman page.</li>
                    <li>Paste it into the box below and click <strong>Import Menu</strong>.</li>
                    <li>AI automatically extracts the dishes and estimates macros for each meal.</li>
                  </ol>
                </div>
              </div>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer?.files?.[0];
                  if (file) handleFileUpload(file);
                }}
                className="space-y-3"
              >
                {capturedLargePaste ? (
                  <div className="p-5 rounded-2xl bg-emerald-50 border-2 border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-extrabold text-emerald-950">
                          Captured {capturedLargePaste.sizeLabel} of menu data — ready to import!
                        </div>
                        <div className="text-xs text-emerald-800 mt-0.5">
                          Source: {capturedLargePaste.sourceName} · Held in fast memory (zero textarea lag).
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={clearPasteBuffer}
                        disabled={importing}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                      >
                        Clear
                      </button>
                      <button
                        onClick={handleRunImport}
                        disabled={importing}
                        className="px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-50"
                        style={{ backgroundColor: CRIMSON }}
                      >
                        {importing ? 'Importing...' : 'Import Menu Now'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <textarea
                    ref={textareaRef}
                    rows={5}
                    onPaste={handleTextareaPaste}
                    onChange={handleTextareaChange}
                    placeholder="Click here and press Ctrl+V / Cmd+V to paste Huffman View Source HTML or plain menu text (or drag & drop a saved .html file)..."
                    className="w-full p-4 rounded-2xl border-2 border-dashed border-stone-300 text-xs font-mono focus:outline-none focus:border-[#A6192E] bg-stone-50/60 transition"
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {!capturedLargePaste && (
                      <button
                        onClick={handleRunImport}
                        disabled={importing || !hasShortText}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-40"
                        style={{ backgroundColor: CRIMSON }}
                      >
                        <ClipboardPaste className="w-4 h-4" />
                        {importing ? importProgressMsg || 'Importing...' : 'Import Menu'}
                      </button>
                    )}

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".html,.htm,.txt,.json"
                      onChange={(e) => handleFileUpload(e.target.files?.[0])}
                      className="hidden"
                    />
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={importing}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Saved Page (.html / .txt)
                    </button>
                  </div>

                  <button
                    onClick={handleRestoreStarter}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-600 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Starter Menu
                  </button>
                </div>
              </div>

              {importing && importProgressMsg && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold flex items-center gap-2">
                  <Zap className="w-4 h-4 animate-pulse text-amber-600" />
                  {importProgressMsg}
                </div>
              )}

              {importResult && (
                <div
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    importResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <div className="flex items-start gap-2.5 text-xs">
                    {importResult.ok ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      {importResult.ok ? (
                        <>
                          <div className="font-extrabold text-sm">
                            Imported {importResult.total} dishes in {importResult.elapsedMs}ms!
                          </div>
                          <div className="mt-0.5">
                            <strong>{importResult.counts.Breakfast}</strong> Breakfast ·{' '}
                            <strong>{importResult.counts.Lunch}</strong> Lunch ·{' '}
                            <strong>{importResult.counts.Dinner}</strong> Dinner
                            {importResult.mode === 'exact' && ' (Exact Denison Nutrition)'}
                            {importResult.mode === 'ai' && ' (AI Estimated Macros)'}
                          </div>
                        </>
                      ) : (
                        <div className="font-semibold">{importResult.message}</div>
                      )}
                    </div>
                  </div>
                  {importResult.ok && (
                    <button
                      onClick={async () => {
                        setActiveTab('plan');
                        await handleGeneratePlan(false);
                      }}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shrink-0 cursor-pointer shadow-sm"
                    >
                      Build My Meal Plan Now →
                    </button>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: FULL MENU (PAGINATED FOR ZERO-LAG RENDERING)              */}
        {/* ================================================================ */}
        {activeTab === 'menu' && (
          <div className="space-y-4">
            <section className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Search Huffman dishes or stations..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-[#A6192E]"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4 text-stone-400 shrink-0 hidden sm:block" />
                  <select
                    value={menuStationFilter}
                    onChange={(e) => setMenuStationFilter(e.target.value)}
                    className="w-full sm:w-auto px-3 py-2 rounded-xl border border-stone-300 text-xs font-bold bg-white text-stone-700"
                  >
                    {stationOptions.map((st) => (
                      <option key={st} value={st}>
                        {st === 'All' ? 'All Stations' : st}
                      </option>
                    ))}
                  </select>
                  <select
                    value={menuSort}
                    onChange={(e) => setMenuSort(e.target.value)}
                    className="w-full sm:w-auto px-3 py-2 rounded-xl border border-stone-300 text-xs font-bold bg-white text-stone-700"
                  >
                    <option value="protein">Sort: High Protein</option>
                    <option value="calories">Sort: Low Calorie</option>
                    <option value="ratio">Sort: Best Protein / Cal Ratio</option>
                    <option value="az">Sort: A – Z</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {['All', 'Breakfast', 'Lunch', 'Dinner'].map((period) => (
                    <button
                      key={period}
                      onClick={() => setMenuMealFilter(period)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                        menuMealFilter === period
                          ? 'bg-stone-900 text-white'
                          : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                      }`}
                    >
                      {period}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => setAllergenSafeOnly((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    allergenSafeOnly
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Allergen-Safe Only
                </button>
              </div>
            </section>

            <div className="text-xs font-semibold text-stone-500 px-1">
              Showing {paginatedMenu.length} of {filteredFullMenu.length} matching dishes
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {paginatedMenu.length === 0 ? (
                <div className="sm:col-span-2 bg-white rounded-2xl p-8 text-center text-xs text-stone-500 border border-stone-200">
                  No dishes match your search or filters.
                </div>
              ) : (
                paginatedMenu.map((dish) => (
                  <div
                    key={dish.id}
                    className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <button
                          onClick={() => setDetailDish(dish)}
                          className="text-sm font-extrabold text-stone-900 hover:text-[#A6192E] text-left cursor-pointer"
                        >
                          {dish.name}
                        </button>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 shrink-0">
                          {dish.meal}
                        </span>
                      </div>
                      <div className="text-xs text-stone-500 mt-0.5">
                        {dish.station} · {dish.servingSize}
                      </div>

                      <div className="flex items-center gap-2.5 mt-2.5 text-xs font-bold flex-wrap">
                        <span className="text-stone-800">{dish.calories} kcal</span>
                        <span className="text-emerald-700">{dish.protein}g P</span>
                        <span className="text-amber-700">{dish.carbs}g C</span>
                        <span className="text-blue-700">{dish.fat}g F</span>
                      </div>

                      {dish.allergens?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {dish.allergens.map((a) => (
                            <span
                              key={a}
                              className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700"
                            >
                              {a}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-stone-100 flex items-center justify-between">
                      <button
                        onClick={() => setDetailDish(dish)}
                        className="text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
                      >
                        Nutrition Facts
                      </button>
                      <button
                        onClick={() => addDishToMeal(dish, dish.meal)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer hover:opacity-95"
                        style={{ backgroundColor: CRIMSON }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add to {dish.meal}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {visibleCount < filteredFullMenu.length && (
              <div className="flex justify-center pt-2">
                <button
                  onClick={() => setVisibleCount((c) => c + 30)}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 shadow-sm cursor-pointer"
                >
                  Load 30 More ({filteredFullMenu.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: MY GOALS                                                  */}
        {/* ================================================================ */}
        {activeTab === 'goals' && (
          <div className="space-y-5">
            {/* ACCOUNT CLOUD SYNC CARD */}
            <section className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    isSignedIn ? 'bg-emerald-50 text-emerald-600' : 'bg-stone-100 text-stone-500'
                  }`}
                >
                  {isSignedIn ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-extrabold text-stone-900">
                      {isSignedIn
                        ? `Signed in as ${activeAccount?.displayName || activeAccount?.email}`
                        : 'Guest Mode — Not Synced'}
                    </h2>
                    {isSignedIn && (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          cloudStatus === 'saving' || cloudStatus === 'loading'
                            ? 'bg-amber-50 text-amber-700'
                            : cloudStatus === 'error'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {cloudStatus === 'saving'
                          ? 'Saving...'
                          : cloudStatus === 'loading'
                          ? 'Loading...'
                          : cloudStatus === 'error'
                          ? 'Sync Error'
                          : 'Saved to Cloud'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {isSignedIn
                      ? 'Your macro targets, allergens, meal schedule, and custom snacks automatically sync across devices.'
                      : 'Sign in or create a free account to back up your goals and access them from any phone or laptop.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isSignedIn ? (
                  <>
                    <button
                      onClick={() => saveProfileToCloud()}
                      disabled={cloudStatus === 'saving'}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      {cloudStatus === 'saving' ? 'Saving...' : 'Save Goals to Account'}
                    </button>
                    <button
                      onClick={handleSignOut}
                      className="px-3 py-2 rounded-xl text-xs font-bold border border-stone-200 bg-white text-stone-600 hover:bg-stone-50 cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => {
                      setAuthMode('signup');
                      setAuthError('');
                      setShowAuthModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
                    style={{ backgroundColor: CRIMSON }}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    Sign In / Create Account
                  </button>
                )}
              </div>
            </section>

            {/* 1. DAILY MEAL SCHEDULE */}
            <section className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-3">
              <div>
                <h2 className="text-base font-extrabold text-stone-900">1. Daily Meal Schedule</h2>
                <p className="text-xs text-stone-500">
                  Choose which meals you eat at Huffman. 100% of your macro goals will be distributed across these meals.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MEAL_SCHEDULE_PRESETS.map((preset) => {
                  const isMatch =
                    preset.meals.length === activeMeals.length &&
                    preset.meals.every((m) => activeMeals.includes(m));
                  return (
                    <button
                      key={preset.label}
                      onClick={() => applyMealPreset(preset.meals)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                        isMatch ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {MEAL_PERIODS.map((m) => {
                  const isOn = activeMeals.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      onClick={() => toggleActiveMeal(m.id)}
                      className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                        isOn
                          ? 'bg-rose-50/70 border-[#A6192E] text-stone-900'
                          : 'bg-stone-50 border-stone-200 text-stone-400 hover:bg-stone-100'
                      }`}
                    >
                      <div>
                        <div className={`text-xs font-extrabold ${isOn ? 'text-[#A6192E]' : 'text-stone-500'}`}>
                          {m.id}
                        </div>
                        <div className="text-[10px] text-stone-500">{m.shortHours}</div>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                          isOn ? 'bg-[#A6192E] text-white' : 'bg-stone-200 text-stone-400'
                        }`}
                      >
                        {isOn ? '✓' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 2. CALORIES & MACROS */}
            <section className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-4">
              <div>
                <h2 className="text-base font-extrabold text-stone-900">2. Daily Calorie & Macro Targets</h2>
                <p className="text-xs text-stone-500">Pick a quick preset or customize your exact numbers.</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {GOAL_PRESETS.map((p) => {
                  const active = goals.presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() =>
                        setGoals((g) => ({
                          ...g,
                          presetId: p.id,
                          calories: p.calories,
                          protein: p.protein,
                          carbs: p.carbs,
                          fat: p.fat
                        }))
                      }
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        active
                          ? 'border-[#A6192E] bg-rose-50/50 ring-1 ring-[#A6192E]'
                          : 'border-stone-200 hover:border-stone-300 bg-white'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-stone-900">{p.label}</div>
                      <div className="text-[11px] text-stone-500 mt-0.5">{p.desc}</div>
                      <div className="text-[11px] font-bold text-[#A6192E] mt-1.5">
                        {p.calories} kcal · {p.protein}g P
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                {[
                  { key: 'calories', label: 'Calories (kcal)' },
                  { key: 'protein', label: 'Protein (g)' },
                  { key: 'carbs', label: 'Carbs (g)' },
                  { key: 'fat', label: 'Fat (g)' }
                ].map((f) => (
                  <div key={f.key}>
                    <label className="block text-xs font-bold text-stone-700 mb-1">{f.label}</label>
                    <input
                      type="number"
                      value={goals[f.key]}
                      onChange={(e) =>
                        setGoals((g) => ({
                          ...g,
                          presetId: 'custom',
                          [f.key]: Math.max(0, Number(e.target.value) || 0)
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm font-bold focus:outline-none focus:border-[#A6192E]"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* 3. ALLERGENS & TASTE NOTES */}
            <section className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm space-y-5">
              <div>
                <h2 className="text-base font-extrabold text-stone-900">3. Allergens, Diet & Taste Notes</h2>
                <p className="text-xs text-stone-500">
                  {isSignedIn
                    ? 'Changes automatically sync to your account.'
                    : 'Sign in above to save your settings across visits and devices.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-2">Dietary Filters</label>
                <div className="flex flex-wrap gap-2">
                  {DIETARY_OPTIONS.map((tag) => {
                    const active = (goals.dietaryTags || []).includes(tag);
                    return (
                      <button
                        key={tag}
                        onClick={() =>
                          setGoals((g) => ({
                            ...g,
                            dietaryTags: active
                              ? g.dietaryTags.filter((x) => x !== tag)
                              : [...(g.dietaryTags || []), tag]
                          }))
                        }
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white text-stone-700 border-stone-300'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-2">Exclude Allergens</label>
                <div className="flex flex-wrap gap-2">
                  {ALLERGEN_OPTIONS.map((a) => {
                    const excluded = (goals.excludedAllergens || []).includes(a);
                    return (
                      <button
                        key={a}
                        onClick={() =>
                          setGoals((g) => ({
                            ...g,
                            excludedAllergens: excluded
                              ? g.excludedAllergens.filter((x) => x !== a)
                              : [...(g.excludedAllergens || []), a]
                          }))
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                          excluded
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {excluded ? '✕ ' : ''}
                        {a}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Personal Taste Notes / Dislikes (used by AI planner)
                </label>
                <textarea
                  rows={2}
                  value={goals.preferencesNote || ''}
                  onChange={(e) => setGoals((g) => ({ ...g, preferencesNote: e.target.value }))}
                  placeholder="e.g., No mushrooms, love grilled chicken and sweet potatoes, keep breakfast light..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:border-[#A6192E]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={async () => {
                    if (isSignedIn) await saveProfileToCloud();
                    setActiveTab('plan');
                    await handleGeneratePlan(false);
                  }}
                  disabled={generating}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-sm font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: CRIMSON }}
                >
                  Save & Rebuild Today's Plan
                </button>
                {isSignedIn && (
                  <button
                    onClick={() => saveProfileToCloud()}
                    disabled={cloudStatus === 'saving'}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 cursor-pointer disabled:opacity-50"
                  >
                    <Cloud className="w-4 h-4 text-emerald-600" />
                    {cloudStatus === 'saving' ? 'Saving...' : 'Save Goals to Account'}
                  </button>
                )}
              </div>
            </section>
          </div>
        )}
      </main>

      {/* ================================================================== */}
      {/* MODAL: ADD DISH PICKER                                             */}
      {/* ================================================================== */}
      {addPickerMeal && (
        <div className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl flex flex-col max-h-[80vh] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-stone-900">Add Dish to {addPickerMeal}</h3>
                <p className="text-xs text-stone-500">Pick from loaded Huffman dishes</p>
              </div>
              <button onClick={() => setAddPickerMeal(null)} className="text-stone-400 hover:text-stone-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search dishes..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-[#A6192E]"
              />
            </div>
            <div className="overflow-y-auto divide-y divide-stone-100 flex-1">
              {menu
                .filter((d) => {
                  const q = pickerSearch.toLowerCase().trim();
                  if (q) return d.name.toLowerCase().includes(q) || d.station.toLowerCase().includes(q);
                  return d.meal === addPickerMeal;
                })
                .slice(0, 40)
                .map((dish) => (
                  <div key={dish.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-stone-900 truncate">{dish.name}</div>
                      <div className="text-xs text-stone-500">
                        {dish.calories} kcal · {dish.protein}g P · {dish.carbs}g C · {dish.fat}g F
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        addDishToMeal(dish, addPickerMeal);
                        setAddPickerMeal(null);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white shrink-0 cursor-pointer"
                      style={{ backgroundColor: CRIMSON }}
                    >
                      Add
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: DISH NUTRITION FACTS                                        */}
      {/* ================================================================== */}
      {detailDish && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4"
          onClick={() => setDetailDish(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
                  {detailDish.meal} · {detailDish.station}
                </span>
                <h3 className="text-lg font-extrabold text-stone-900 mt-1.5">{detailDish.name}</h3>
                <p className="text-xs text-stone-500">Serving size: {detailDish.servingSize}</p>
              </div>
              <button
                onClick={() => setDetailDish(null)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-center">
                <div className="text-[10px] font-bold text-stone-500">Calories</div>
                <div className="text-base font-extrabold text-stone-900">{detailDish.calories}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                <div className="text-[10px] font-bold text-emerald-700">Protein</div>
                <div className="text-base font-extrabold text-emerald-900">{detailDish.protein}g</div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-center">
                <div className="text-[10px] font-bold text-amber-700">Carbs</div>
                <div className="text-base font-extrabold text-amber-900">{detailDish.carbs}g</div>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-center">
                <div className="text-[10px] font-bold text-blue-700">Fat</div>
                <div className="text-base font-extrabold text-blue-900">{detailDish.fat}g</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="px-3 py-2 rounded-xl bg-stone-50 flex justify-between">
                <span className="text-stone-500">Fiber</span>
                <span className="font-bold text-stone-800">{detailDish.fiber ?? 0}g</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-stone-50 flex justify-between">
                <span className="text-stone-500">Sugar</span>
                <span className="font-bold text-stone-800">{detailDish.sugar ?? 0}g</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-stone-50 flex justify-between">
                <span className="text-stone-500">Sodium</span>
                <span className="font-bold text-stone-800">{detailDish.sodium ?? 0}mg</span>
              </div>
            </div>

            {detailDish.allergens?.length > 0 && (
              <div>
                <div className="text-xs font-bold text-stone-700 mb-1.5">Allergens</div>
                <div className="flex flex-wrap gap-1.5">
                  {detailDish.allergens.map((a) => (
                    <span
                      key={a}
                      className="text-xs font-semibold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200"
                    >
                      {a}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {detailDish.tags?.length > 0 && (
              <div>
                <div className="text-xs font-bold text-stone-700 mb-1.5">Dietary Tags</div>
                <div className="flex flex-wrap gap-1.5">
                  {detailDish.tags.map((t) => (
                    <span
                      key={t}
                      className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {detailDish.ingredients && (
              <div>
                <div className="text-xs font-bold text-stone-700 mb-1">Ingredients</div>
                <p className="text-xs text-stone-600 leading-relaxed bg-stone-50 p-3 rounded-xl border border-stone-100">
                  {detailDish.ingredients}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: SMART SWAP DISH                                             */}
      {/* ================================================================== */}
      {swapContext && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4"
          onClick={() => setSwapContext(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl flex flex-col max-h-[80vh] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-stone-900">Swap Dish</h3>
                <p className="text-xs text-stone-500">
                  Similar macro options for <strong>{swapContext.currentDish?.name}</strong> ({swapContext.meal})
                </p>
              </div>
              <button
                onClick={() => setSwapContext(null)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto divide-y divide-stone-100 flex-1">
              {swapCandidates.length === 0 ? (
                <div className="py-8 text-center text-xs text-stone-500">
                  No other matching dishes found for {swapContext.meal}.
                </div>
              ) : (
                swapCandidates.map((cand) => (
                  <div key={cand.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-stone-900 truncate">{cand.name}</div>
                      <div className="text-xs text-stone-500">
                        {cand.calories} kcal · {cand.protein}g P · {cand.carbs}g C · {cand.fat}g F
                      </div>
                    </div>
                    <button
                      onClick={() => swapDish(swapContext.meal, swapContext.index, cand.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-white shrink-0 cursor-pointer"
                      style={{ backgroundColor: CRIMSON }}
                    >
                      Swap
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: ADD CUSTOM FOOD / SNACK                                     */}
      {/* ================================================================== */}
      {showCustomModal && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4"
          onClick={() => setShowCustomModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-stone-900">Add Custom Food or Snack</h3>
                <p className="text-xs text-stone-500">Log a protein shake, dorm snack, or Slayter item.</p>
              </div>
              <button
                onClick={() => setShowCustomModal(false)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCustomFood} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Food Name</label>
                <input
                  type="text"
                  required
                  value={customFood.name}
                  onChange={(e) => setCustomFood((c) => ({ ...c, name: e.target.value }))}
                  placeholder="e.g., Fairlife Protein Shake"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-[#C8102E]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Meal</label>
                  <select
                    value={customFood.meal}
                    onChange={(e) => setCustomFood((c) => ({ ...c, meal: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white focus:outline-none focus:border-[#C8102E]"
                  >
                    {MEAL_PERIODS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Serving Size</label>
                  <input
                    type="text"
                    value={customFood.servingSize}
                    onChange={(e) => setCustomFood((c) => ({ ...c, servingSize: e.target.value }))}
                    placeholder="1 bottle"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { key: 'calories', label: 'Calories' },
                  { key: 'protein', label: 'Protein (g)' },
                  { key: 'carbs', label: 'Carbs (g)' },
                  { key: 'fat', label: 'Fat (g)' }
                ].map((f) => (
                  <div key={f.key}>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">{f.label}</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      required={f.key === 'calories'}
                      value={customFood[f.key]}
                      onChange={(e) => setCustomFood((c) => ({ ...c, [f.key]: e.target.value }))}
                      placeholder="0"
                      className="w-full px-2.5 py-2 rounded-xl border border-stone-300 text-sm font-bold focus:outline-none focus:border-[#C8102E]"
                    />
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl text-sm font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer"
                style={{ backgroundColor: CRIMSON }}
              >
                Add to {customFood.meal}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* MODAL: SIGN IN / CREATE ACCOUNT                                    */}
      {/* ================================================================== */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 bg-stone-900/50 flex items-center justify-center p-4"
          onClick={() => setShowAuthModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-stone-900">
                  {authMode === 'signup' ? 'Create Your Account' : 'Welcome Back'}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Save your Huffman macro targets, allergens, meal schedule, and custom snacks to the cloud.
                </p>
              </div>
              <button
                onClick={() => setShowAuthModal(false)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* GOOGLE SIGN-IN (AUTOMATICALLY ENABLED ON LIVE VERCEL + FIREBASE) */}
            {isLiveFirebase && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={authLoading}
                  className="w-full py-2.5 px-4 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-sm font-bold text-stone-800 transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  Continue with Google
                </button>
                <div className="relative flex items-center justify-center">
                  <div className="border-t border-stone-200 w-full" />
                  <span className="bg-white px-2 text-[11px] font-bold text-stone-400 uppercase shrink-0">
                    or use email
                  </span>
                  <div className="border-t border-stone-200 w-full" />
                </div>
              </>
            )}

            {/* MODE TOGGLE */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setAuthError('');
                }}
                className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  authMode === 'signin' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthError('');
                }}
                className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  authMode === 'signup' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                Sign Up
              </button>
            </div>

            {authError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleAccountAuth} className="space-y-3">
              {authMode === 'signup' && (
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">Display Name (optional)</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="e.g., Alex"
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-[#C8102E]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  {isLiveFirebase ? 'Email Address' : 'Email or Username'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={isLiveFirebase ? 'email' : 'text'}
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder={isLiveFirebase ? 'you@denison.edu' : 'you@denison.edu or username'}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">Password</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={isLiveFirebase ? 6 : 4}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder={isLiveFirebase ? 'At least 6 characters' : 'At least 4 characters'}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 rounded-xl text-sm font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
                style={{ backgroundColor: CRIMSON }}
              >
                {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {authMode === 'signup' ? 'Create Account & Sync Goals' : 'Sign In'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              className="w-full py-1.5 text-xs font-semibold text-stone-500 hover:text-stone-800 cursor-pointer"
            >
              Continue as Guest
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
