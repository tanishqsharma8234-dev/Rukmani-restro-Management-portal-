/**
 * Verified Hotel Source of Truth — Rukmani Restro & Hotel (100% English)
 * Active Room Categories: Deluxe (Non-AC) & Executive (AC)
 */

export interface RoomHotspot {
  id: string;
  yaw: number;
  pitch: number;
  title: string;
  detail: string;
  tag: "Comfort" | "Climate" | "Amenity" | "Service";
}

export interface RoomCategoryData {
  slug: "deluxe-non-ac" | "executive-ac" | "monthly-pg";
  name: string;
  shortName: string;
  categoryTier: string;
  /** NULL for Monthly Room (PG) — price intentionally blank; owner-managed rental. */
  pricePerNight: number | null;
  capacity: number;
  climate: "Non-AC" | "Air-Conditioned";
  tagline: string;
  narrative: string;
  morningNote: string;
  amenities: string[];
  accentHex: string;
  slotKeys: [string, string, string];
  hotspots: RoomHotspot[];
}

export const HOTEL = {
  name: "Rukmani Restro & Hotel",
  shortName: "Rukmani",
  monogram: "RUKMANI",
  tagline: "The Aravalli Gateway",
  owner: "Mahesh Kumar Saini",
  rating: 4.6,
  reviewCount: 210,
  totalRooms: 18,
  phoneDisplay: "+91 95095 49729",
  phoneHref: "tel:+919509549729",
  email: "hello@hotelrukmani.com",
  website: "https://hotelrukmani.com",
  mapsUrl: "https://maps.app.goo.gl/JVkLVhto8Guy2BLk8",
  address: {
    line1: "Janak Vihar, Apex University, SA 11.12",
    locality: "Achrol",
    region: "Rajasthan",
    postalCode: "303002",
    country: "India",
    full: "Janak Vihar, Apex University, SA 11.12, Achrol, Rajasthan 303002, India",
    plusCode: "4XV6+8M Achrol, Rajasthan",
    corridor:
      "Delhi–Jaipur Highway corridor, beside Apex University & the Aravalli ranges, a short drive from Amer Fort",
  },
  timings: {
    checkIn: "2:00 PM",
    checkOut: "12:00 PM",
    roomService: "24-hour room service",
  },
} as const;

export const ROOM_CATEGORIES: RoomCategoryData[] = [
  {
    slug: "deluxe-non-ac",
    name: "Executive Non-AC Room",
    shortName: "Executive Non-AC",
    categoryTier: "Essential Comfort",
    pricePerNight: 1350,
    capacity: 2,
    climate: "Non-AC",
    tagline: "Honest comfort and unhurried rest along the Aravalli corridor",
    narrative:
      "Designed for travellers, families visiting Apex University, and highway guests seeking clean, restful simplicity without excess. Every Deluxe room pairs crisp linen with complimentary breakfast, Wi-Fi, and round-the-clock room service.",
    morningNote:
      "Quiet mornings with natural ventilation, hot tea from 24-hour room service, and complimentary breakfast downstairs.",
    amenities: [
      "Free Wi-Fi",
      "Complimentary breakfast",
      "24-hour room service",
      "Toiletry kit",
      "En-suite bathroom",
    ],
    accentHex: "#a67b2c",
    slotKeys: ["deluxe-main", "deluxe-angle-2", "deluxe-bath"],
    hotspots: [
      {
        id: "bed",
        yaw: -18,
        pitch: -6,
        title: "Double Bed & Fresh Linen",
        detail: "Comfortable double bed prepared for up to 2 guests.",
        tag: "Comfort",
      },
      {
        id: "ventilation",
        yaw: 48,
        pitch: 14,
        title: "Natural Ventilation & Fan",
        detail: "Non-AC category designed for breezy, budget-conscious stays.",
        tag: "Climate",
      },
      {
        id: "bath",
        yaw: -115,
        pitch: -4,
        title: "En-suite Washroom & Toiletry Kit",
        detail: "Private bathroom stocked with a complimentary toiletry kit.",
        tag: "Amenity",
      },
      {
        id: "service",
        yaw: 130,
        pitch: -8,
        title: "24-Hour In-Room Dining",
        detail: "Order directly from Rukmani Restro at any hour.",
        tag: "Service",
      },
    ],
  },
  {
    slug: "executive-ac",
    name: "Executive AC Room",
    shortName: "Executive AC",
    categoryTier: "Air-Conditioned Comfort",
    pricePerNight: 1950,
    capacity: 2,
    climate: "Air-Conditioned",
    tagline: "Cool, composed sanctuary after the Rajasthan sun",
    narrative:
      "Step off the Delhi–Jaipur highway into cool, climate-controlled calm. Executive AC rooms balance restful sleep with dependable Wi-Fi, natural daylight, and attentive 24-hour room service — ideal for families, university visitors, business stopovers, and Jaipur weekenders.",
    morningNote:
      "Cool stillness after a day at Amer Fort, followed by complimentary hot breakfast at Rukmani Restro.",
    amenities: [
      "Air-conditioning",
      "Free Wi-Fi",
      "Complimentary breakfast",
      "24-hour room service",
      "Toiletry kit",
      "En-suite bathroom",
    ],
    accentHex: "#b88a38",
    slotKeys: ["executive-main", "executive-angle-2", "executive-bath"],
    hotspots: [
      {
        id: "bed",
        yaw: -12,
        pitch: -6,
        title: "Queen Bed & Warm Lighting",
        detail: "Restful air-conditioned double accommodation for up to 2 guests.",
        tag: "Comfort",
      },
      {
        id: "ac",
        yaw: 35,
        pitch: 22,
        title: "Split Air-Conditioning",
        detail: "Individual climate control for Rajasthan summers and afternoons.",
        tag: "Climate",
      },
      {
        id: "wifi",
        yaw: 88,
        pitch: -5,
        title: "High-Speed Wi-Fi & Seating",
        detail: "Complimentary Wi-Fi throughout the room and property.",
        tag: "Amenity",
      },
      {
        id: "bath",
        yaw: -122,
        pitch: -4,
        title: "En-suite Bathroom & Toiletries",
        detail: "Supplied with fresh towels and complimentary toiletry kit.",
        tag: "Amenity",
      },
    ],
  },
  {
    slug: "monthly-pg",
    name: "Monthly Room (PG)",
    shortName: "Monthly Room",
    categoryTier: "Long-Stay Monthly Rental",
    pricePerNight: null, // Intentionally blank — the owner manages monthly rentals separately.
    capacity: 2,
    climate: "Non-AC",
    tagline: "Furnished monthly stays arranged directly with the owner",
    narrative:
      "Select rooms are offered on a monthly rental basis for long-stay guests. Rental terms and pricing are arranged personally with the owner — no nightly tariff applies, and monthly amounts never enter automated daily revenue or tariff calculations.",
    morningNote: "Long-stay comfort with housekeeping and in-room dining on call.",
    amenities: [
      "Free Wi-Fi",
      "Housekeeping on schedule",
      "24-hour room service",
      "En-suite bathroom",
      "Monthly rental arranged with owner",
    ],
    accentHex: "#6b5c4d",
    slotKeys: ["deluxe-main", "deluxe-angle-2", "deluxe-bath"],
    hotspots: [],
  },
];

export const VERIFIED_AMENITIES = [
  { title: "Free Wi-Fi", detail: "Property-wide wireless connectivity for work and travel.", icon: "wifi" },
  { title: "Complimentary Breakfast", detail: "Morning breakfast included with direct room stays.", icon: "coffee" },
  { title: "Swimming Pool", detail: "Refreshing on-site pool to unwind under the Rajasthan sky.", icon: "waves" },
  { title: "Multi-Cuisine Restaurant", detail: "Fresh vegetarian and multi-cuisine dishes served daily.", icon: "utensils" },
  { title: "24-Hour Room Service", detail: "Round-the-clock dining delivered straight to your room.", icon: "bell" },
  { title: "Free On-Site Parking", detail: "Convenient highway-accessible parking for cars and tour vehicles.", icon: "car" },
  { title: "Air-Conditioned Rooms", detail: "Available in our Executive (AC) Room category.", icon: "wind" },
  { title: "Celebration Space (20–30 Guests)", detail: "Intimate venue for birthdays, family dinners, and small gatherings.", icon: "sparkles" },
  { title: "Business Centre", detail: "Practical support for academic visitors and business travellers.", icon: "briefcase" },
  { title: "Fitness Centre", detail: "On-site fitness facility listed among guest amenities.", icon: "dumbbell" },
  { title: "Laundry Service", detail: "Guest laundry assistance for multi-day Rajasthan itineraries.", icon: "shirt" },
  { title: "Kid-Friendly & Select Kitchens", detail: "Welcoming for families, with kitchenettes in select rooms.", icon: "users" },
] as const;

export const SIGNATURE_SERVICES = [
  {
    title: "Rukmani Multi-Cuisine Restro",
    subtitle: "Dine-in · Highway Stopover · QR Table Ordering",
    description:
      "From comforting North Indian platters and tandoor breads to Chinese favourites and evening tea, our kitchen serves both resident guests and travellers along the Delhi–Jaipur highway.",
    ctaLabel: "Explore Restaurant",
    ctaHref: "/restaurant",
  },
  {
    title: "Celebration Space (20–30 Guests)",
    subtitle: "Intimate Gatherings · Family Milestones",
    description:
      "Host warm birthday dinners, university celebrations, and family get-togethers for 20 to 30 guests with custom multi-cuisine catering handled directly by our kitchen.",
    ctaLabel: "Enquire for Events",
    ctaHref: "/contact",
  },
  {
    title: "Sightseeing Tours — Amer Fort & Jaipur",
    subtitle: "Local Guidance · Curated Day Trips",
    description:
      "Positioned in Achrol near the Aravalli hills and a short drive from historic Amer Fort, our front desk arranges local sightseeing vehicles across Jaipur’s forts and bazaars.",
    ctaLabel: "Plan Sightseeing",
    ctaHref: "/facilities",
  },
  {
    title: "Airport & Station Pickup",
    subtitle: "Pre-Arranged Transfers",
    description:
      "Travelling into Jaipur International Airport or railway station? Share your arrival details when booking and reception will coordinate a pickup transfer.",
    ctaLabel: "Request Transfer",
    ctaHref: "/contact",
  },
] as const;

/* Verified testimonials from hotelrukmani.com */
export const GUEST_TESTIMONIALS = [
  {
    name: "Rohit Gupta",
    origin: "Ajmer",
    quote:
      "Clean rooms, polite staff, and delicious food right on the highway near Apex University. Everything felt effortless from check-in to morning breakfast.",
    source: "Guest Review · hotelrukmani.com",
  },
  {
    name: "Ravi Sharma",
    origin: "Delhi",
    quote:
      "An ideal stop coming from Delhi towards Jaipur and Amer Fort. Peaceful Aravalli surroundings, comfortable AC room, and prompt 24-hour room service.",
    source: "Guest Review · hotelrukmani.com",
  },
  {
    name: "Savita Bansal",
    origin: "Tonk",
    quote:
      "Warm family-friendly atmosphere and genuinely attentive hospitality. The restaurant meals were fresh and reasonably priced.",
    source: "Guest Review · hotelrukmani.com",
  },
  {
    name: "Varun Dutta",
    origin: "Chandigarh",
    quote:
      "Great value for money with parking, Wi-Fi, and pool access. Having the restaurant downstairs made our two-night stay very convenient.",
    source: "Guest Review · hotelrukmani.com",
  },
] as const;

export interface SampleMenuItem {
  id: string;
  category:
    | "Starters"
    | "Main Course"
    | "Breads & Rice"
    | "Tandoor & Chinese"
    | "Beverages & Desserts";
  name: string;
  description: string;
  samplePrice: number;
  isVeg: boolean;
  popular?: boolean;
}

export const SAMPLE_MENU_ITEMS: SampleMenuItem[] = [
  {
    id: "paneer-tikka",
    category: "Starters",
    name: "Achari Paneer Tikka",
    description:
      "Cottage cheese cubes marinated in Rajasthani pickling spices, roasted in a clay tandoor.",
    samplePrice: 240,
    isVeg: true,
    popular: true,
  },
  {
    id: "hara-bhara-kebab",
    category: "Starters",
    name: "Hara Bhara Kebab",
    description:
      "Crisp spinach, green pea, and spiced potato medallions served with mint chutney.",
    samplePrice: 190,
    isVeg: true,
  },
  {
    id: "crispy-corn",
    category: "Tandoor & Chinese",
    name: "Crispy Chilli Corn",
    description:
      "Golden sweet corn tossed with bell peppers, spring onion, and cracked pepper.",
    samplePrice: 180,
    isVeg: true,
  },
  {
    id: "veg-hakka-noodles",
    category: "Tandoor & Chinese",
    name: "Wok-Tossed Hakka Noodles",
    description: "Julienne vegetables, garlic, and light soy tossed over high flame.",
    samplePrice: 170,
    isVeg: true,
  },
  {
    id: "dal-tadka",
    category: "Main Course",
    name: "Yellow Dal Tadka",
    description:
      "Slow-simmered yellow lentils tempered with clarified butter, roasted cumin, and red chilli.",
    samplePrice: 180,
    isVeg: true,
    popular: true,
  },
  {
    id: "paneer-butter-masala",
    category: "Main Course",
    name: "Paneer Butter Masala",
    description:
      "Soft cottage cheese simmered in velvety tomato, cashew, and fenugreek gravy.",
    samplePrice: 250,
    isVeg: true,
    popular: true,
  },
  {
    id: "sev-tamatar",
    category: "Main Course",
    name: "Rajasthani Sev Tamatar",
    description:
      "Regional favourite — tangy spiced tomato curry topped with crisp gram-flour sev.",
    samplePrice: 195,
    isVeg: true,
    popular: true,
  },
  {
    id: "mix-veg",
    category: "Main Course",
    name: "Seasonal Garden Vegetables",
    description: "Fresh seasonal vegetables cooked in aromatic onion-tomato masala.",
    samplePrice: 190,
    isVeg: true,
  },
  {
    id: "butter-naan",
    category: "Breads & Rice",
    name: "Tandoori Butter Naan / Roti Basket",
    description: "Freshly baked clay-oven bread brushed with butter.",
    samplePrice: 55,
    isVeg: true,
  },
  {
    id: "jeera-rice",
    category: "Breads & Rice",
    name: "Steamed Basmati Cumin Rice",
    description: "Fragrant long-grain basmati rice tempered with whole cumin.",
    samplePrice: 130,
    isVeg: true,
  },
  {
    id: "masala-chai",
    category: "Beverages & Desserts",
    name: "Ginger & Cardamom Masala Tea",
    description: "Freshly brewed spiced milk tea — signature highway refresher.",
    samplePrice: 45,
    isVeg: true,
    popular: true,
  },
  {
    id: "gulab-jamun",
    category: "Beverages & Desserts",
    name: "Warm Gulab Jamun (2 pcs)",
    description: "Soft milk-solid dumplings steeped in cardamom-saffron syrup.",
    samplePrice: 80,
    isVeg: true,
  },
];

export function getRoomBySlug(slug: string): RoomCategoryData | undefined {
  return ROOM_CATEGORIES.find((r) => r.slug === slug);
}
