// ============================================================
//  VELVET TABLE — Menu Data
// ============================================================

let MENU_DATA = {
  starters: {
    label: 'Starters',
    icon: '🥗',
    items: [
      {
        id: 's1', name: 'Samosa Chaat',
        desc: 'Crispy samosas topped with tangy tamarind chutney, yogurt, and fresh cilantro.',
        price: 899, image: 'assets/food-spread.png', badges: ['veg', 'popular'], allergens: ['dairy', 'gluten']
      },
      {
        id: 's2', name: 'Paneer Tikka',
        desc: 'Cubes of paneer marinated in yogurt and spices, grilled to perfection.',
        price: 1299, image: 'assets/steak.png', badges: ['veg', 'popular'], allergens: ['dairy']
      },
      {
        id: 's3', name: 'Chilli Chicken',
        desc: 'Spicy Indo-Chinese style crispy chicken tossed with peppers and onions.',
        price: 1449, image: 'assets/food-spread.png', badges: ['spicy'], allergens: ['soy']
      },
      {
        id: 's4', name: 'Onion Bhaji',
        desc: 'Crispy onion fritters spiced with cumin and coriander, served with mint chutney.',
        price: 749, image: 'assets/pasta.png', badges: ['veg'], allergens: []
      }
    ]
  },
  mains: {
    label: 'Mains',
    icon: '🍛',
    items: [
      {
        id: 'm1', name: 'Butter Chicken',
        desc: 'Tender chicken simmered in a rich, creamy tomato and butter gravy.',
        price: 2499, image: 'assets/steak.png', badges: ['popular'], allergens: ['dairy']
      },
      {
        id: 'm2', name: 'Lamb Biryani',
        desc: 'Fragrant basmati rice layered with slow-cooked marinated lamb and saffron.',
        price: 3199, image: 'assets/pasta.png', badges: ['popular'], allergens: ['dairy']
      },
      {
        id: 'm3', name: 'Palak Paneer',
        desc: 'Fresh spinach purée cooked with garlic, spices, and soft paneer cubes.',
        price: 2299, image: 'assets/food-spread.png', badges: ['veg'], allergens: ['dairy']
      },
      {
        id: 'm4', name: 'Dal Makhani',
        desc: 'Slow-cooked black lentils and kidney beans enriched with cream and butter.',
        price: 1899, image: 'assets/food-spread.png', badges: ['veg'], allergens: ['dairy']
      },
      {
        id: 'm5', name: 'Garlic Naan',
        desc: 'Soft, fluffy tandoor-baked flatbread brushed with garlic and coriander butter.',
        price: 349, image: 'assets/pasta.png', badges: ['veg'], allergens: ['gluten', 'dairy']
      },
      {
        id: 'm6', name: 'Goan Fish Curry',
        desc: 'Fresh fish chunks simmered in a tangy, spicy coconut-based curry.',
        price: 2899, image: 'assets/steak.png', badges: ['spicy'], allergens: ['fish', 'nuts']
      }
    ]
  },
  desserts: {
    label: 'Desserts',
    icon: '🍮',
    items: [
      {
        id: 'd1', name: 'Gulab Jamun',
        desc: 'Warm, soft milk dumplings soaked in cardamom and rose water syrup.',
        price: 549, image: 'assets/dessert.png', badges: ['popular'], allergens: ['dairy', 'gluten']
      },
      {
        id: 'd2', name: 'Rasmalai',
        desc: 'Spongy cottage cheese discs soaked in sweetened, thickened saffron milk.',
        price: 679, image: 'assets/dessert.png', badges: ['veg'], allergens: ['dairy', 'nuts']
      },
      {
        id: 'd3', name: 'Mango Kulfi',
        desc: 'Traditional Indian ice cream made with Alphonso mangoes and pistachios.',
        price: 649, image: 'assets/dessert.png', badges: [], allergens: ['dairy', 'nuts']
      }
    ]
  },
  drinks: {
    label: 'Drinks',
    icon: '🥂',
    items: [
      {
        id: 'r1', name: 'Mango Lassi',
        desc: 'Sweet and creamy yogurt-based drink blended with ripe mangoes.',
        price: 499, image: 'assets/cocktail.png', badges: ['popular', 'veg'], allergens: ['dairy']
      },
      {
        id: 'r2', name: 'Masala Chai',
        desc: 'Traditional spiced Indian tea brewed with milk and aromatic spices.',
        price: 229, image: 'assets/cocktail.png', badges: ['veg'], allergens: ['dairy']
      },
      {
        id: 'r3', name: 'Thums Up',
        desc: 'Iconic Indian cola with a strong, fizzy taste.',
        price: 199, image: 'assets/cocktail.png', badges: ['veg'], allergens: []
      },
      {
        id: 'r4', name: 'Jal Jeera',
        desc: 'Refreshing cumin and mint-flavored chilled water.',
        price: 249, image: 'assets/cocktail.png', badges: ['veg'], allergens: []
      },
      {
        id: 'r5', name: 'Fresh Lime Soda',
        desc: 'Freshly squeezed sweet and salted lime soda.',
        price: 279, image: 'assets/cocktail.png', badges: ['veg'], allergens: []
      }
    ]
  }
};

// Badge definitions
const BADGE_DEFS = {
  popular: { label: '⭐ Popular', class: 'popular-badge' },
  spicy:   { label: '🌶 Spicy',   class: 'spicy-badge' },
  veg:     { label: '🌿 Veg',     class: 'veg-badge' }
};

if (typeof module !== 'undefined') module.exports = { MENU_DATA, BADGE_DEFS };
