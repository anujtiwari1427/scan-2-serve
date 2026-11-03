// ============================================================
//  SCAN2SERVE — Premium Menu Data
// ============================================================

const MENU_DATA = {
  starters: {
    label: 'Appetizers & Starters',
    icon: '🥗',
    items: [
      {
        id: 's1',
        name: 'Crispy Samosa Chaat',
        desc: 'Golden crisp artisanal samosas crushed and layered with spiced chickpeas, sweet tamarind, cooling mint yogurt, and crunchy sev.',
        price: 299,
        image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/food-spread.png',
        badges: ['veg', 'popular'],
        allergens: ['dairy', 'gluten'],
        calories: '380 kcal',
        prepTime: '8-10 min'
      },
      {
        id: 's2',
        name: 'Tandoori Malai Paneer Tikka',
        desc: 'Handcrafted cottage cheese cubes marinated in rich clotted cream, saffron, and crushed green cardamom, flame-roasted in clay tandoor.',
        price: 449,
        image: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/steak.png',
        badges: ['veg', 'chef'],
        allergens: ['dairy'],
        calories: '420 kcal',
        prepTime: '12-15 min'
      },
      {
        id: 's3',
        name: 'Indo-Chinese Chilli Chicken Dry',
        desc: 'Crispy bite-sized tender chicken tossed with bell peppers, green chilies, spring scallions, and dark soy garlic glaze.',
        price: 499,
        image: 'https://images.unsplash.com/photo-1525755662778-989d0524087e?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/food-spread.png',
        badges: ['nonveg', 'spicy', 'popular'],
        allergens: ['soy'],
        calories: '460 kcal',
        prepTime: '12 min'
      },
      {
        id: 's4',
        name: 'Golden Onion & Kale Bhaji',
        desc: 'Shredded Spanish onions and tender kale crisped in spiced gram flour batter, dusted with chaat masala, served with raw mango chutney.',
        price: 279,
        image: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/pasta.png',
        badges: ['veg', 'vegan'],
        allergens: [],
        calories: '290 kcal',
        prepTime: '8 min'
      }
    ]
  },
  mains: {
    label: 'Curries & Clay Oven Mains',
    icon: '🍛',
    items: [
      {
        id: 'm1',
        name: 'Old Delhi Butter Chicken',
        desc: 'Charred tandoori chicken simmered in an indulgent, slow-reduced San Marzano tomato satin gravy with churned butter and dried fenugreek.',
        price: 649,
        image: 'https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/steak.png',
        badges: ['nonveg', 'popular', 'chef'],
        allergens: ['dairy', 'nuts'],
        calories: '610 kcal',
        prepTime: '15-18 min'
      },
      {
        id: 'm2',
        name: 'Nawabi Dum Lamb Biryani',
        desc: 'Aged fragrant Basmati rice sealed in a clay handi with tender fall-off-the-bone lamb, whole spices, saffron milk, and caramelized shallots.',
        price: 799,
        image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/pasta.png',
        badges: ['nonveg', 'popular'],
        allergens: ['dairy'],
        calories: '740 kcal',
        prepTime: '18 min'
      },
      {
        id: 'm3',
        name: 'Lasooni Palak Paneer',
        desc: 'Velvety organic farm spinach puree tempered with golden garlic flakes, cumin, and tender artisanal paneer chunks.',
        price: 529,
        image: 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/food-spread.png',
        badges: ['veg'],
        allergens: ['dairy'],
        calories: '410 kcal',
        prepTime: '12-14 min'
      },
      {
        id: 'm4',
        name: '24-Hour Slow-Cooked Dal Makhani',
        desc: 'Whole black urad lentils slow-simmered over smoldering coals for 24 hours with vine-ripened tomatoes, finished with white butter.',
        price: 469,
        image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/food-spread.png',
        badges: ['veg', 'popular', 'chef'],
        allergens: ['dairy'],
        calories: '450 kcal',
        prepTime: '10 min'
      },
      {
        id: 'm5',
        name: 'Coastal Goan Kingfish Curry',
        desc: 'Fresh Kingfish steaks gently poached in a rich coconut milk gravy infused with tart kokum, Kashmiri chilies, and ground coriander.',
        price: 749,
        image: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/steak.png',
        badges: ['nonveg', 'spicy'],
        allergens: ['fish'],
        calories: '530 kcal',
        prepTime: '16 min'
      },
      {
        id: 'm6',
        name: 'Truffle & Garlic Butter Naan',
        desc: 'Tandoor-baked airy leavened flatbread glazed with aromatic roasted garlic butter and a touch of black summer truffle oil.',
        price: 149,
        image: 'https://images.unsplash.com/photo-1601050690117-94f5f6fa8bd7?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/pasta.png',
        badges: ['veg', 'popular'],
        allergens: ['gluten', 'dairy'],
        calories: '240 kcal',
        prepTime: '6 min'
      }
    ]
  },
  desserts: {
    label: 'Artisanal Desserts',
    icon: '🍮',
    items: [
      {
        id: 'd1',
        name: 'Hot Saffron Gulab Jamun',
        desc: 'Warm melt-in-mouth milk dumplings infused with Persian saffron and green cardamom syrup, garnished with 24k edible gold leaf.',
        price: 249,
        image: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/dessert.png',
        badges: ['veg', 'popular'],
        allergens: ['dairy', 'gluten'],
        calories: '320 kcal',
        prepTime: '5 min'
      },
      {
        id: 'd2',
        name: 'Pistachio Kesar Rasmalai',
        desc: 'Delicate poached cottage cheese discs steeped in cold reduced saffron cream with crushed Iranian pistachios and rose petals.',
        price: 289,
        image: 'https://images.unsplash.com/photo-1541781774459-bb2af2f05b55?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/dessert.png',
        badges: ['veg', 'chef'],
        allergens: ['dairy', 'nuts'],
        calories: '310 kcal',
        prepTime: '5 min'
      },
      {
        id: 'd3',
        name: 'Ratnagiri Alphonso Mango Kulfi',
        desc: 'Traditional dense pot-set ice cream churned with ripe Ratnagiri Alphonso mango pulp, condensed whole milk, and almond slivers.',
        price: 229,
        image: 'https://images.unsplash.com/photo-1505394033641-40c6ad1178d7?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/dessert.png',
        badges: ['veg'],
        allergens: ['dairy', 'nuts'],
        calories: '280 kcal',
        prepTime: '5 min'
      }
    ]
  },
  drinks: {
    label: 'Beverages & Mocktails',
    icon: '🥂',
    items: [
      {
        id: 'r1',
        name: 'Royal Saffron Mango Lassi',
        desc: 'Velvety smooth organic yogurt blended with sweet Alphonso mango purée, hints of rose water, and crushed cardamom.',
        price: 199,
        image: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/cocktail.png',
        badges: ['veg', 'popular'],
        allergens: ['dairy'],
        calories: '220 kcal',
        prepTime: '4 min'
      },
      {
        id: 'r2',
        name: 'Artisan Smoked Masala Chai',
        desc: 'Slow-brewed Assam tea leaves steeped with fresh buffalo milk, crushed ginger, green cardamom, cloves, and cinnamon.',
        price: 129,
        image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/cocktail.png',
        badges: ['veg'],
        allergens: ['dairy'],
        calories: '140 kcal',
        prepTime: '6 min'
      },
      {
        id: 'r3',
        name: 'Sparkling Spiced Jal-Jeera Fizz',
        desc: 'An invigorating effervescent cooler infused with roasted cumin, fresh garden mint, Himalayan black salt, and sparkling soda.',
        price: 169,
        image: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/cocktail.png',
        badges: ['veg', 'vegan'],
        allergens: [],
        calories: '45 kcal',
        prepTime: '3 min'
      },
      {
        id: 'r4',
        name: 'The Royal Passionfruit Mojito (Zero-Proof)',
        desc: 'Muddled fresh Persian mint sprigs, tangy passionfruit pulp, freshly squeezed lime, and chilled club soda on crushed ice.',
        price: 249,
        image: 'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=800&q=80',
        fallback: 'assets/cocktail.png',
        badges: ['veg', 'popular', 'chef'],
        allergens: [],
        calories: '110 kcal',
        prepTime: '4 min'
      }
    ]
  }
};

// Official & standardized dietary badges
const BADGE_DEFS = {
  veg:     { label: 'Veg',      symbol: '🟢', class: 'badge-veg', bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981', border: '#10b981' },
  nonveg:  { label: 'Non-Veg',  symbol: '🔴', class: 'badge-nonveg', bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: '#ef4444' },
  vegan:   { label: 'Vegan',    symbol: '🌱', class: 'badge-vegan', bg: 'rgba(52, 211, 153, 0.15)', color: '#34d399', border: '#34d399' },
  spicy:   { label: 'Spicy',    symbol: '🌶️', class: 'badge-spicy', bg: 'rgba(249, 115, 22, 0.15)', color: '#f97316', border: '#f97316' },
  popular: { label: 'Bestseller', symbol: '⭐', class: 'badge-popular', bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', border: '#f59e0b' },
  chef:    { label: "Chef's Pick", symbol: '👑', class: 'badge-chef', bg: 'rgba(168, 85, 247, 0.15)', color: '#a855f7', border: '#a855f7' }
};

if (typeof module !== 'undefined') module.exports = { MENU_DATA, BADGE_DEFS };
