import fs from "fs";
import path from "path";
import crypto from "crypto";
import { ROOM_CATEGORIES, SAMPLE_MENU_ITEMS, HOTEL } from "./hotel-data";
import {
  clearOrderTimer,
  startOrderTimer,
  stopOrderTimer,
} from "./order-timers";
import type {
  AuditLogRecord,
  BillLineItem,
  BillPaymentMode,
  BillRecord,
  BookingRecord,
  BookingSource,
  BookingStatus,
  DerivedRoomBoardItem,
  DerivedRoomStatus,
  FeedbackRecord,
  FeedbackStatus,
  HousekeepingStatus,
  MenuCategoryName,
  MenuItemRecord,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  PaymentStatus,
  PmsState,
  RoomCategoryRecord,
  RoomCategorySlug,
  RoomRecord,
  StaffRole,
  StayRecord,
  TableRecord,
  TallyExportRecord,
} from "./pms-types";

const DATA_DIR = path.join(process.cwd(), "data");
// Vercel serverless filesystems are read-only except /tmp — when running on
// Vercel without an explicit PMS_DATA_FILE, fall back to /tmp so demo writes
// work for the lifetime of a warm instance (Supabase wiring replaces this).
const STATE_FILE =
  process.env.PMS_DATA_FILE ||
  (process.env.VERCEL
    ? path.join("/tmp", "pms-state.json")
    : path.join(DATA_DIR, "pms-state.json"));
// Always mkdir the directory that ACTUALLY contains the state file — using
// DATA_DIR here would still fail on Vercel's read-only bundle even when the
// file itself lives in writable /tmp.
const STATE_DIR = path.dirname(STATE_FILE);

function todayIsoDate(): string {
  return new Date().toISOString().split("T")[0];
}

function addDaysIso(baseDate: string, days: number): string {
  const d = new Date(`${baseDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

function mutableCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString("hex")}`;
}

/**
 * Owner-specified initial room → category layout (2026-12-06). Used by the
 * fresh seed AND the one-time schema v4 migration. After that, categories are
 * owner-editable from Settings → Room Configuration and are NEVER force-set
 * by code again. Monthly Room (PG) starts with zero rooms by design.
 */
const INITIAL_ROOM_LAYOUT: {
  number: string;
  floor: number;
  categorySlug: RoomCategorySlug;
}[] = [
  { number: "101", floor: 1, categorySlug: "executive-ac" },
  { number: "102", floor: 1, categorySlug: "executive-ac" },
  { number: "103", floor: 1, categorySlug: "deluxe-non-ac" },
  { number: "104", floor: 1, categorySlug: "executive-ac" },
  { number: "201", floor: 2, categorySlug: "executive-ac" },
  { number: "202", floor: 2, categorySlug: "executive-ac" },
  { number: "203", floor: 2, categorySlug: "executive-ac" },
  { number: "204", floor: 2, categorySlug: "executive-ac" },
  { number: "205", floor: 2, categorySlug: "executive-ac" },
  { number: "301", floor: 3, categorySlug: "deluxe-non-ac" },
  { number: "302", floor: 3, categorySlug: "deluxe-non-ac" },
  { number: "303", floor: 3, categorySlug: "deluxe-non-ac" },
  { number: "304", floor: 3, categorySlug: "deluxe-non-ac" },
  { number: "305", floor: 3, categorySlug: "deluxe-non-ac" },
  { number: "306", floor: 3, categorySlug: "deluxe-non-ac" },
  { number: "307", floor: 3, categorySlug: "executive-ac" },
  { number: "308", floor: 3, categorySlug: "deluxe-non-ac" },
  { number: "309", floor: 3, categorySlug: "executive-ac" },
];

function createInitialSeedState(): PmsState {
  const today = todayIsoDate();
  const tomorrow = addDaysIso(today, 1);
  const twoDaysOut = addDaysIso(today, 2);
  const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

  const categories: RoomCategoryRecord[] = ROOM_CATEGORIES.map((c, idx) => ({
    id: `cat-${idx + 1}`,
    slug: c.slug,
    name: c.name,
    shortName: c.shortName,
    pricePerNight: c.pricePerNight,
    capacity: c.capacity,
    climate: c.climate,
    amenities: [...c.amenities],
    isActive: true,
  }));

  // Owner-specified initial layout — 18 rooms across 3 floors (2026-12-06):
  //   Floor 1: 101 AC · 102 AC · 103 Non-AC · 104 AC
  //   Floor 2: 201-205 all AC
  //   Floor 3: 301-306 Non-AC · 307 AC · 308 Non-AC · 309 AC
  // Monthly Room (PG) is a CONFIGURABLE category — no room is permanently
  // assigned. The Owner re-categorises any room from Settings → Room
  // Configuration; the layout below is only the initial state.
  const rooms: RoomRecord[] = INITIAL_ROOM_LAYOUT.map((r) => ({
    id: `room-${r.number}`,
    number: r.number,
    categorySlug: r.categorySlug,
    floor: r.floor,
    // Room 301 starts dirty (RED) after a morning checkout so staff can test 1-click "Mark as Clean"
    housekeeping: r.number === "301" ? "dirty" : "clean",
    housekeepingUpdatedAt: minsAgo(35),
    isActive: true,
  }));

  const bookings: BookingRecord[] = [
    {
      id: "bkg-seed-1",
      reference: "RUK-8F42A1",
      guestName: "Neha & Karthik Menon",
      guestPhone: "+91 98112 44090",
      guestEmail: "neha.menon@example.com",
      categorySlug: "executive-ac",
      checkIn: today,
      checkOut: twoDaysOut,
      guests: 2,
      status: "confirmed",
      paymentStatus: "unpaid",
      advancePaid: 0,
      source: "website",
      specialRequests: "Visiting daughter at Apex University — quiet upper floor if available.",
      createdAt: minsAgo(180),
      updatedAt: minsAgo(180),
    },
    {
      id: "bkg-seed-2",
      reference: "RUK-3C91B7",
      guestName: "Sandeep Choudhary",
      guestPhone: "+91 94142 77318",
      categorySlug: "deluxe-non-ac",
      checkIn: today,
      checkOut: tomorrow,
      guests: 2,
      status: "confirmed",
      paymentStatus: "partially_paid",
      advancePaid: 500,
      source: "phone",
      specialRequests: "Arriving around 6:30 PM from Delhi highway.",
      createdAt: minsAgo(240),
      updatedAt: minsAgo(240),
    },
    {
      id: "bkg-seed-3",
      reference: "RUK-5A19D4",
      guestName: "Vikram Rathore",
      guestPhone: "+91 98290 44112",
      categorySlug: "deluxe-non-ac",
      checkIn: today,
      checkOut: tomorrow,
      guests: 2,
      status: "confirmed",
      paymentStatus: "partially_paid",
      advancePaid: 1000,
      source: "website",
      assignedRoomNumber: "303",
      createdAt: minsAgo(320),
      updatedAt: minsAgo(140),
    },
  ];

  const stays: StayRecord[] = [
    {
      id: "stay-seed-1",
      roomNumber: "303",
      categorySlug: "deluxe-non-ac",
      bookingId: "bkg-seed-3",
      bookingReference: "RUK-5A19D4",
      guestName: "Vikram Rathore",
      guestPhone: "+91 98290 44112",
      idProofNote: "Aadhaar ending 4812 verified",
      guests: 2,
      ratePerNight: 1350,
      checkInAt: minsAgo(140),
      expectedCheckoutDate: tomorrow,
      status: "checked_in",
      advancePaid: 1000,
      remarks: "Apex University guest · Complimentary breakfast included",
    },
    {
      id: "stay-seed-2",
      roomNumber: "103",
      categorySlug: "deluxe-non-ac",
      guestName: "Rajesh Verma",
      guestPhone: "+91 94140 88210",
      idProofNote: "Driving Licence RJ-14 verified",
      guests: 1,
      ratePerNight: 1350,
      checkInAt: minsAgo(210),
      expectedCheckoutDate: tomorrow,
      status: "checked_in",
      advancePaid: 0,
      remarks: "Walk-in highway stopover",
    },
  ];

  const menuItems: MenuItemRecord[] = SAMPLE_MENU_ITEMS.map((m) => ({
    id: m.id,
    category: m.category,
    name: m.name,
    description: m.description,
    price: m.samplePrice,
    isVeg: m.isVeg,
    isAvailable: true,
    popular: m.popular,
  }));

  const tables: TableRecord[] = [
    // 16 restaurant tables (owner directive: expanded from 8).
    ...Array.from({ length: 16 }, (_, i) => ({
      code: `T${i + 1}`,
      label: `Table ${i + 1}`,
      type: "restaurant" as const,
      isActive: true,
    })),
    ...rooms.map((r) => ({
      code: `R${r.number}`,
      label: `Room ${r.number}`,
      type: "room" as const,
      roomNumber: r.number,
      isActive: true,
    })),
  ];

  const orders: OrderRecord[] = [
    {
      id: "ord-seed-1",
      orderNumber: "ORD-1041",
      tableCode: "T3",
      tableLabel: "Table 3",
      tableType: "restaurant",
      status: "pending",
      customerName: "Ankit Sharma",
      customerNote: "Less spicy gravy please, extra lemon wedges",
      items: [
        {
          id: "oi-1",
          itemId: "paneer-butter-masala",
          itemName: "Paneer Butter Masala",
          unitPrice: 250,
          qty: 1,
        },
        {
          id: "oi-2",
          itemId: "butter-naan",
          itemName: "Tandoori Butter Naan / Roti Basket",
          unitPrice: 55,
          qty: 3,
        },
        {
          id: "oi-3",
          itemId: "masala-chai",
          itemName: "Ginger & Cardamom Masala Tea",
          unitPrice: 45,
          qty: 2,
        },
      ],
      subtotal: 250 + 165 + 90,
      createdAt: minsAgo(4),
      updatedAt: minsAgo(4),
    },
    {
      id: "ord-seed-2",
      orderNumber: "ORD-1040",
      tableCode: "R303",
      tableLabel: "Room 303",
      tableType: "room",
      status: "approved",
      customerName: "Vikram Rathore",
      customerNote: "Deliver to Room 303 with 2 plates",
      items: [
        {
          id: "oi-4",
          itemId: "sev-tamatar",
          itemName: "Rajasthani Sev Tamatar",
          unitPrice: 195,
          qty: 1,
        },
        {
          id: "oi-5",
          itemId: "butter-naan",
          itemName: "Tandoori Butter Naan / Roti Basket",
          unitPrice: 55,
          qty: 2,
        },
      ],
      subtotal: 195 + 110,
      createdAt: minsAgo(11),
      updatedAt: minsAgo(9),
      approvedAt: minsAgo(9),
    },
    {
      id: "ord-seed-3",
      orderNumber: "ORD-1039",
      tableCode: "T1",
      tableLabel: "Table 1",
      tableType: "restaurant",
      status: "preparing",
      items: [
        {
          id: "oi-6",
          itemId: "paneer-tikka",
          itemName: "Achari Paneer Tikka",
          unitPrice: 240,
          qty: 1,
        },
        {
          id: "oi-7",
          itemId: "veg-hakka-noodles",
          itemName: "Wok-Tossed Hakka Noodles",
          unitPrice: 170,
          qty: 1,
        },
      ],
      subtotal: 410,
      createdAt: minsAgo(18),
      updatedAt: minsAgo(14),
      approvedAt: minsAgo(16),
      kitchenStartedAt: minsAgo(14),
    },
    {
      id: "ord-seed-4",
      orderNumber: "ORD-1038",
      tableCode: "T5",
      tableLabel: "Table 5",
      tableType: "restaurant",
      status: "billed",
      items: [
        {
          id: "oi-8",
          itemId: "dal-tadka",
          itemName: "Yellow Dal Tadka",
          unitPrice: 180,
          qty: 1,
        },
        {
          id: "oi-9",
          itemId: "paneer-butter-masala",
          itemName: "Paneer Butter Masala",
          unitPrice: 250,
          qty: 1,
        },
        {
          id: "oi-10",
          itemId: "butter-naan",
          itemName: "Tandoori Butter Naan / Roti Basket",
          unitPrice: 55,
          qty: 4,
        },
      ],
      subtotal: 650,
      createdAt: minsAgo(95),
      updatedAt: minsAgo(55),
      approvedAt: minsAgo(93),
      kitchenStartedAt: minsAgo(90),
      readyAt: minsAgo(74),
      servedAt: minsAgo(70),
      billedAt: minsAgo(55),
      billId: "bill-seed-1",
    },
  ];

  const bills: BillRecord[] = [
    {
      id: "bill-seed-1",
      invoiceNumber: "INV-2026-0001",
      billType: "restaurant",
      customerName: "Walk-in Guest (Table 5)",
      tableCode: "T5",
      orderIds: ["ord-seed-4"],
      lines: [
        { description: "Yellow Dal Tadka", hsnSac: "996331", qty: 1, unitPrice: 180, amount: 180 },
        {
          description: "Paneer Butter Masala",
          hsnSac: "996331",
          qty: 1,
          unitPrice: 250,
          amount: 250,
        },
        {
          description: "Tandoori Butter Naan / Roti Basket",
          hsnSac: "996331",
          qty: 4,
          unitPrice: 55,
          amount: 220,
        },
      ],
      subtotal: 650,
      cgst: 16.25,
      sgst: 16.25,
      tax: 32.5,
      advanceDeducted: 0,
      total: 682.5,
      netPayable: 682.5,
      paymentMode: "upi",
      paymentStatus: "paid",
      createdAt: minsAgo(55),
    },
  ];

  const feedback: FeedbackRecord[] = [
    {
      id: "fb-seed-1",
      guestName: "Dr. Meenakshi Joshi",
      rating: 5,
      message:
        "Very clean Executive AC room and warm hospitality while attending an academic seminar at Apex University. Garlic naan and dal tadka were fresh and quick.",
      status: "new",
      createdAt: minsAgo(300),
    },
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: "aud-1",
      actorName: "Front Desk — Reception",
      actorRole: "reception",
      action: "CHECK_OUT",
      entity: "room",
      entityId: "301",
      summary: "Checked out Room 301 — automatically flagged RED for housekeeping.",
      createdAt: minsAgo(35),
    },
    {
      id: "aud-2",
      actorName: "Front Desk — Reception",
      actorRole: "reception",
      action: "BILL_PAID",
      entity: "bill",
      entityId: "INV-2026-0001",
      summary: "Settled Table 5 restaurant bill (₹682.50 via UPI).",
      createdAt: minsAgo(55),
    },
  ];

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    categories,
    rooms,
    bookings,
    stays,
    menuItems,
    tables,
    orders,
    bills,
    feedback,
    tallyExports: [],
    auditLogs,
  };
}


const CURRENT_SCHEMA_VERSION = 5;

/**
 * Legacy room-number map (schema < 3): old continuous 101-118 numbering →
 * the corrected three-floor layout. Deluxe Non-AC rooms (old 101-109) keep
 * their category; Executive AC rooms (old 110-118) move to 301-309.
 */
const LEGACY_ROOM_MAP: Record<string, string> = {
  "101": "101", "102": "102", "103": "103", "104": "104",
  "105": "201", "106": "202", "107": "203", "108": "204", "109": "205",
  "110": "301", "111": "302", "112": "303", "113": "304", "114": "305",
  "115": "306", "116": "307", "117": "308", "118": "309",
};

function monthlyCategoryRecord(): RoomCategoryRecord {
  return {
    id: "cat-monthly-pg",
    slug: "monthly-pg",
    name: "Monthly Room (PG)",
    shortName: "Monthly Room",
    pricePerNight: null, // Intentionally blank — owner-managed rental.
    capacity: 2,
    climate: "Non-AC",
    amenities: [
      "Free Wi-Fi",
      "Housekeeping on schedule",
      "24-hour room service",
      "En-suite bathroom",
      "Monthly rental arranged with owner",
    ],
    isActive: true,
  };
}

/**
 * Idempotent in-store migration. Brings any older/shared state file to the
 * current schema: corrected 18-room numbering, the staff-only Monthly Room
 * (PG) category, and remapped room references across stays, bookings, tables,
 * orders, bills and audit logs. Existing records are preserved, never dropped.
 */
function migrateStateSchema(state: PmsState): { state: PmsState; changed: boolean } {
  let changed = false;

  // 1. Ensure the Monthly Room (PG) category exists (staff portal only).
  if (!state.categories.some((c) => c.slug === "monthly-pg")) {
    state.categories.push(monthlyCategoryRecord());
    changed = true;
  }

  // 1b. Align category display names with the owner's three-category scheme
  // (slugs stay stable for data compatibility with the public website).
  const EXPECTED_NAMES: Record<string, { name: string; shortName: string }> = {
    "deluxe-non-ac": { name: "Executive Non-AC Room", shortName: "Executive Non-AC" },
    "executive-ac": { name: "Executive AC Room", shortName: "Executive AC" },
  };
  for (const cat of state.categories) {
    const expected = EXPECTED_NAMES[cat.slug];
    if (expected && (cat.name !== expected.name || cat.shortName !== expected.shortName)) {
      cat.name = expected.name;
      cat.shortName = expected.shortName;
      changed = true;
    }
  }

  // 2. Renumber legacy rooms (presence of 110-118 or absence of 201 = legacy).
  const hasLegacyRooms = state.rooms.some((r) => LEGACY_ROOM_MAP[r.number] && r.number !== LEGACY_ROOM_MAP[r.number]);
  const missingNewLayout = !state.rooms.some((r) => r.number === "201");

  if (hasLegacyRooms || missingNewLayout) {
    const remapNumber = (num: string) => LEGACY_ROOM_MAP[num] ?? num;

    for (const room of state.rooms) {
      const next = LEGACY_ROOM_MAP[room.number];
      if (next) {
        room.number = next;
        room.id = `room-${next}`;
        room.floor = next.startsWith("1") ? 1 : next.startsWith("2") ? 2 : 3;
        changed = true;
      }
    }
    for (const stay of state.stays) {
      const next = remapNumber(stay.roomNumber);
      if (next !== stay.roomNumber) { stay.roomNumber = next; changed = true; }
    }
    for (const bkg of state.bookings) {
      if (bkg.assignedRoomNumber) {
        const next = remapNumber(bkg.assignedRoomNumber);
        if (next !== bkg.assignedRoomNumber) { bkg.assignedRoomNumber = next; changed = true; }
      }
    }
    for (const table of state.tables) {
      if (table.type === "room" && table.roomNumber) {
        const next = remapNumber(table.roomNumber);
        if (next !== table.roomNumber) {
          table.roomNumber = next;
          table.code = `R${next}`;
          table.label = `Room ${next}`;
          changed = true;
        }
      }
    }
    for (const order of state.orders) {
      if (order.tableType === "room" && /^R\d+$/.test(order.tableCode)) {
        const next = remapNumber(order.tableCode.slice(1));
        if (next !== order.tableCode.slice(1)) {
          order.tableCode = `R${next}`;
          order.tableLabel = `Room ${next}`;
          changed = true;
        }
      }
    }
    for (const bill of state.bills) {
      if (bill.roomNumber) {
        const next = remapNumber(bill.roomNumber);
        if (next !== bill.roomNumber) { bill.roomNumber = next; changed = true; }
      }
    }
    for (const log of state.auditLogs) {
      if (log.entity === "room" && LEGACY_ROOM_MAP[log.entityId]) {
        log.entityId = LEGACY_ROOM_MAP[log.entityId];
        changed = true;
      }
    }
  }

  // 3. Schema v4 — ONE-TIME application of the owner-specified initial
  //    category layout. Runs only while upgrading from schema < 4, so
  //    categories edited later from Settings are never overridden.
  //    Only room.categorySlug / room.floor are touched — bookings, stays,
  //    housekeeping and maintenance records are deliberately left intact.
  if ((state.schemaVersion ?? 0) < 4) {
    for (const spec of INITIAL_ROOM_LAYOUT) {
      const room = state.rooms.find((r) => r.number === spec.number);
      if (room) {
        if (room.categorySlug !== spec.categorySlug || room.floor !== spec.floor) {
          room.categorySlug = spec.categorySlug;
          room.floor = spec.floor;
          changed = true;
        }
      }
    }
  }

  // 3. Expand restaurant tables to T1–T16 (schema v5). Idempotent — only
  //    missing codes are inserted; existing tables/orders are untouched.
  for (let i = 1; i <= 16; i++) {
    const code = `T${i}`;
    if (!state.tables.some((t) => t.code === code)) {
      state.tables.push({
        code,
        label: `Table ${i}`,
        type: "restaurant",
        isActive: true,
      });
      changed = true;
    }
  }

  // 4. Ensure every room has its R<code> QR target (room-service ordering).
  for (const room of state.rooms) {
    const code = `R${room.number}`;
    if (!state.tables.some((t) => t.code === code)) {
      state.tables.push({
        code,
        label: `Room ${room.number}`,
        type: "room",
        roomNumber: room.number,
        isActive: true,
      });
      changed = true;
    }
  }

  if ((state.schemaVersion ?? 0) < CURRENT_SCHEMA_VERSION) {
    state.schemaVersion = CURRENT_SCHEMA_VERSION;
    changed = true;
  }

  return { state, changed };
}

export function readPmsStateFromFile(): PmsState {
  // When Supabase cloud state is configured, the local file is only a
  // backup — a missing/corrupt file must NEVER resurrect demo guests, so
  // fall back to the clean cloud seed (real rooms/menu, zero operations).
  const fallbackSeed = (): PmsState =>
    cloudStateConfigured() ? createCloudSeedState() : createInitialSeedState();
  try {
    if (!fs.existsSync(STATE_DIR)) {
      fs.mkdirSync(STATE_DIR, { recursive: true });
    }
    if (!fs.existsSync(STATE_FILE)) {
      const seed = fallbackSeed();
      try {
        fs.writeFileSync(STATE_FILE, JSON.stringify(seed, null, 2), "utf8");
      } catch {
        // read-only fs (serverless) — in-memory seed is enough
      }
      return seed;
    }
    const raw = fs.readFileSync(STATE_FILE, "utf8");
    const parsed = JSON.parse(raw) as PmsState;
    const { state: migrated, changed } = migrateStateSchema(mutableCopy(parsed));
    if (changed) {
      writePmsStateToFile(migrated);
    }
    return migrated;
  } catch {
    const seed = fallbackSeed();
    try {
      fs.mkdirSync(STATE_DIR, { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(seed, null, 2), "utf8");
    } catch {
      // ignore read-only fs fallback
    }
    return seed;
  }
}

export function writePmsStateToFile(state: PmsState): void {
  if (!fs.existsSync(STATE_DIR)) {
    fs.mkdirSync(STATE_DIR, { recursive: true });
  }
  const tmp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(tmp, STATE_FILE);
}

// ─── Cloud persistence engine (Supabase is the single source of truth) ─────
// When SUPABASE_URL + SUPABASE_SECRET_KEY are configured AND reachable, the
// entire PMS state lives in ONE pms_state row (JSONB) guarded by an
// optimistic-concurrency `version` column. Every mutation runs through
// withPmsStateTxn: fresh read → existing validated business logic →
// version-checked write, retried on conflict. Refresh, cold starts, and
// multiple staff members all read the same record, so demo seed data can
// never resurrect and no update is ever silently lost.
// If Supabase is unreachable the engine degrades to the local file store
// (with a 30s cool-down) instead of failing staff operations.

const SUPA_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
const SUPA_KEY = (process.env.SUPABASE_SECRET_KEY || "").trim();

export function cloudStateConfigured(): boolean {
  return Boolean(SUPA_URL && SUPA_KEY);
}

let memCache: PmsState | null = null;
let memVersion = 0;
let memDirty = false;
let memLoadedAt = 0;
let cloudDownUntil = 0;
// Monotonic change counter — bumped by every local write and by every
// cloud refresh that observes a NEW version (i.e. another staff member's
// action). The realtime events stream watches this fingerprint.
let changeSeq = 0;

function cloudActive(): boolean {
  return cloudStateConfigured() && Date.now() >= cloudDownUntil;
}

function markCloudDown(): void {
  cloudDownUntil = Date.now() + 30_000;
}

function supaHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    apikey: SUPA_KEY,
    Authorization: `Bearer ${SUPA_KEY}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

/**
 * First-ever cloud boot seed: the real configuration (rooms, categories,
 * tables, menu) but ZERO demo operations — no fabricated guests, bookings,
 * stays, orders, or bills ever enter the cloud store.
 */
function createCloudSeedState(): PmsState {
  const seed = createInitialSeedState();
  const now = new Date().toISOString();
  return {
    ...seed,
    rooms: seed.rooms.map((r) => {
      const clean = { ...r, housekeeping: "clean" as const, housekeepingUpdatedAt: now };
      delete clean.maintenanceIssue;
      delete clean.maintenanceReportedAt;
      delete clean.maintenanceReportedBy;
      return clean;
    }),
    bookings: [],
    stays: [],
    orders: [],
    bills: [],
    feedback: [],
    tallyExports: [],
    auditLogs: [],
  };
}

async function loadFromCloud(): Promise<{ state: PmsState; version: number } | null> {
  try {
    const res = await fetch(`${SUPA_URL}/rest/v1/pms_state?id=eq.1&select=data,version`, {
      headers: supaHeaders(),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[pms-cloud] load failed:", res.status);
      markCloudDown();
      return null;
    }
    const rows = (await res.json()) as { data: PmsState; version: number }[];
    if (!rows.length) {
      // First boot: seed clean state (racing instances converge via the PK).
      const seed = createCloudSeedState();
      const ins = await fetch(`${SUPA_URL}/rest/v1/pms_state`, {
        method: "POST",
        headers: supaHeaders({ Prefer: "return=representation" }),
        body: JSON.stringify({ id: 1, data: seed }),
        signal: AbortSignal.timeout(8000),
      });
      if (!ins.ok) {
        if (ins.status === 409) return loadFromCloud();
        console.error("[pms-cloud] seed insert failed:", ins.status);
        markCloudDown();
        return null;
      }
      const created = (await ins.json()) as { data: PmsState; version: number }[];
      return { state: created[0].data, version: created[0].version };
    }
    const { state: migrated, changed } = migrateStateSchema(mutableCopy(rows[0].data));
    let version = Number(rows[0].version);
    if (changed) {
      const ok = await persistToCloud(migrated, version);
      if (ok) version += 1;
    }
    return { state: migrated, version };
  } catch (err) {
    console.error("[pms-cloud] load error:", err instanceof Error ? err.message : err);
    markCloudDown();
    return null;
  }
}

/** Version-checked write. true = persisted; false = version conflict (retry). */
async function persistToCloud(state: PmsState, expectedVersion: number): Promise<boolean> {
  try {
    const res = await fetch(
      `${SUPA_URL}/rest/v1/pms_state?id=eq.1&version=eq.${expectedVersion}`,
      {
        method: "PATCH",
        headers: supaHeaders({ Prefer: "return=representation" }),
        body: JSON.stringify({
          data: state,
          version: expectedVersion + 1,
          updated_at: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) {
      console.error("[pms-cloud] persist failed:", res.status);
      markCloudDown();
      // Degraded: accept the in-memory/file state so staff can keep working.
      return true;
    }
    const rows = (await res.json()) as unknown[];
    return rows.length === 1;
  } catch (err) {
    console.error("[pms-cloud] persist error:", err instanceof Error ? err.message : err);
    markCloudDown();
    return true; // degraded mode — local cache/file carries the change
  }
}

/**
 * Refresh the in-process cache from the active backend when stale.
 * Every state-reading route awaits this first.
 */
export async function ensureFreshPmsState(ttlMs = 1200): Promise<void> {
  const stale = !memCache || Date.now() - memLoadedAt >= ttlMs;
  if (!stale) return;
  if (cloudActive()) {
    const loaded = await loadFromCloud();
    if (loaded) {
      if (memCache && loaded.version !== memVersion) changeSeq++; // remote change
      memCache = loaded.state;
      memVersion = loaded.version;
      memLoadedAt = Date.now();
      memDirty = false;
      return;
    }
    // cloud hiccup → fall through to file mode
  }
  const fresh = readPmsStateFromFile();
  // File mode: detect another process/instance having rewritten the file.
  if (memCache && JSON.stringify(fresh) !== JSON.stringify(memCache)) changeSeq++;
  memCache = fresh;
  memVersion = 0;
  memLoadedAt = Date.now();
  memDirty = false;
}

/**
 * Synchronous read used by all existing business logic. In cloud mode this
 * serves the cache refreshed by ensureFreshPmsState(); without a cache it
 * returns the clean cloud seed (NEVER file/demo data, which could resurrect
 * demo guests on serverless cold starts).
 */
export function readPmsState(): PmsState {
  if (memCache) return memCache;
  if (cloudStateConfigured()) return createCloudSeedState();
  memCache = readPmsStateFromFile();
  memLoadedAt = Date.now();
  return memCache;
}

/**
 * Existing business functions call this after mutating. In cloud mode it
 * updates the cache + marks dirty (the real write happens, version-checked,
 * when withPmsStateTxn persists); a best-effort file backup is always kept.
 */
export function writePmsState(state: PmsState): void {
  changeSeq++;
  if (cloudStateConfigured()) {
    memCache = state;
    memDirty = true;
  }
  try {
    writePmsStateToFile(state);
  } catch {
    // read-only fs (serverless) — the cloud write is the durable one
  }
}

/** Change fingerprint watched by the realtime events stream. */
export function pmsStateChangeSeq(): number {
  return changeSeq;
}

/** Current persisted version (for realtime change detection). */
export function pmsStateVersion(): number {
  return memVersion;
}

/**
 * Run a mutation against a FRESH state and persist it atomically.
 * Retries on optimistic-concurrency conflicts (two staff acting at once);
 * business-rule validation errors propagate immediately (no retry).
 */
export async function withPmsStateTxn<T>(fn: () => T): Promise<T> {
  for (let attempt = 0; attempt < 4; attempt++) {
    await ensureFreshPmsState(0); // force fresh read
    const result = fn(); // sync business logic; throws validation errors
    if (!memDirty) return result; // read-only path
    if (!cloudActive()) {
      // File mode: writePmsState already persisted synchronously.
      memDirty = false;
      return result;
    }
    const ok = await persistToCloud(readPmsState(), memVersion);
    if (ok) {
      memDirty = false;
      memVersion += 1;
      memLoadedAt = Date.now();
      return result;
    }
    // conflict → loop and re-run the mutation against the newest state
  }
  throw new Error("Concurrent update conflict — please retry the action.");
}

function appendAudit(
  state: PmsState,
  entry: Omit<AuditLogRecord, "id" | "createdAt">
): void {
  state.auditLogs.unshift({
    id: uid("aud"),
    createdAt: new Date().toISOString(),
    ...entry,
  });
  if (state.auditLogs.length > 200) {
    state.auditLogs.length = 200;
  }
}

/**
 * Computes derived GREEN / BLUE / RED / YELLOW status for every room (101–104, 201–205, 301–309).
 * Never manually typed:
 *   1. Active stay (`checked_in`) => BLUE (`occupied`)
 *   2. Housekeeping `dirty`       => RED (`cleaning`)
 *   3. Unchecked-in confirmed booking arriving today/tomorrow => YELLOW (`reserved`)
 *   4. Otherwise                  => GREEN (`available`)
 */
export function deriveRoomBoard(state: PmsState): DerivedRoomBoardItem[] {
  const today = todayIsoDate();
  const tomorrow = addDaysIso(today, 1);

  const activeStayByRoom = new Map<string, StayRecord>();
  for (const st of state.stays) {
    if (st.status === "checked_in") {
      activeStayByRoom.set(st.roomNumber, st);
    }
  }

  const checkedInBookingIds = new Set(
    state.stays
      .filter((s) => s.status === "checked_in" && s.bookingId)
      .map((s) => s.bookingId as string)
  );

  // Pending confirmed bookings arriving today or tomorrow that haven't checked in yet
  const pendingNearBookingsByCat: Record<string, BookingRecord[]> = {};
  for (const c of state.categories) {
    pendingNearBookingsByCat[c.slug] = [];
  }

  for (const b of state.bookings) {
    if (
      b.status === "confirmed" &&
      !checkedInBookingIds.has(b.id) &&
      b.checkIn <= tomorrow &&
      b.checkOut > today
    ) {
      pendingNearBookingsByCat[b.categorySlug]?.push(b);
    }
  }

  const catCursor: Record<string, number> = {};

  return state.rooms
    .filter((r) => r.isActive)
    .sort((a, b) => Number(a.number) - Number(b.number))
    .map((room) => {
      const category =
        state.categories.find((c) => c.slug === room.categorySlug) ?? state.categories[0];
      const activeStay = activeStayByRoom.get(room.number);

      let derivedStatus: DerivedRoomStatus = "available";
      let reservedBooking: BookingRecord | undefined;
      let pgOccupantName: string | undefined;

      if (room.maintenanceIssue) {
        derivedStatus = "maintenance";
      } else if (activeStay) {
        derivedStatus = "occupied";
      } else if (room.categorySlug === "monthly-pg" && room.pgOccupied) {
        // Monthly Room (PG): owner-managed long-stay occupancy. No stay,
        // booking, or bill is involved — the room is simply OCCUPIED by the
        // named resident until the owner marks it vacant in Settings.
        derivedStatus = "occupied";
        pgOccupantName = room.residentName;
      } else if (room.housekeeping === "dirty") {
        derivedStatus = "cleaning";
      } else if (room.housekeeping === "cleaning") {
        derivedStatus = "cleaning_in_progress";
      } else {
        const queue = pendingNearBookingsByCat[room.categorySlug] ?? [];
        const idx = catCursor[room.categorySlug] ?? 0;
        if (idx < queue.length) {
          derivedStatus = "reserved";
          reservedBooking = queue[idx];
          catCursor[room.categorySlug] = idx + 1;
        }
      }

      // Sum unbilled room-service orders for this room
      const roomTableCode = `R${room.number}`;
      const unbilledRoomOrdersTotal = state.orders
        .filter(
          (o) =>
            o.tableCode === roomTableCode &&
            !["rejected", "cancelled", "billed"].includes(o.status)
        )
        .reduce((sum, o) => sum + o.subtotal, 0);

      return {
        room,
        category,
        derivedStatus,
        activeStay,
        reservedBooking,
        pgOccupantName,
        unbilledRoomOrdersTotal,
      };
    });
}

/**
 * Overlap-proof category availability check across confirmed bookings + walk-in stays.
 */
export function checkCategoryAvailability(
  state: PmsState,
  categorySlug: RoomCategorySlug,
  checkIn: string,
  checkOut: string,
  excludeBookingId?: string
): number {
  const totalCategoryRooms = state.rooms.filter(
    (r) => r.isActive && r.categorySlug === categorySlug
  ).length;

  const checkedInBookingIds = new Set(
    state.stays
      .filter((s) => s.status === "checked_in" && s.bookingId)
      .map((s) => s.bookingId as string)
  );

  // Count overlapping confirmed bookings that haven't already become active stays
  const overlappingBookings = state.bookings.filter(
    (b) =>
      b.categorySlug === categorySlug &&
      b.status === "confirmed" &&
      b.id !== excludeBookingId &&
      !checkedInBookingIds.has(b.id) &&
      b.checkIn < checkOut &&
      b.checkOut > checkIn
  ).length;

  // Count active stays whose expected checkout extends past checkIn
  const overlappingStays = state.stays.filter(
    (s) =>
      s.categorySlug === categorySlug &&
      s.status === "checked_in" &&
      s.expectedCheckoutDate > checkIn
  ).length;

  return Math.max(0, totalCategoryRooms - overlappingBookings - overlappingStays);
}

export function createBookingInStore(input: {
  categorySlug: RoomCategorySlug;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  specialRequests?: string;
  source?: BookingSource;
  paymentStatus?: PaymentStatus;
  advancePaid?: number;
  actorName?: string;
  actorRole?: StaffRole | "guest";
}): { booking: BookingRecord; nights: number; totalTariff: number | null; categoryName: string } {
  const state = readPmsState();
  const cat = state.categories.find((c) => c.slug === input.categorySlug && c.isActive);
  if (!cat) {
    throw new Error("Selected room category is unavailable.");
  }
  if (input.guests > cat.capacity) {
    throw new Error(`${cat.name} accommodates up to ${cat.capacity} guests.`);
  }
  if (input.checkOut <= input.checkIn) {
    throw new Error("Check-out date must be after check-in date.");
  }

  const available = checkCategoryAvailability(
    state,
    input.categorySlug,
    input.checkIn,
    input.checkOut
  );
  if (available < 1) {
    throw new Error(
      `No ${cat.shortName} rooms available for ${input.checkIn} to ${input.checkOut}. Overlap prevented.`
    );
  }

  const nights = Math.max(
    1,
    Math.round(
      (new Date(`${input.checkOut}T00:00:00Z`).getTime() -
        new Date(`${input.checkIn}T00:00:00Z`).getTime()) /
        86_400_000
    )
  );

  const reference = `RUK-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const now = new Date().toISOString();

  const booking: BookingRecord = {
    id: uid("bkg"),
    reference,
    guestName: input.guestName.trim(),
    guestPhone: input.guestPhone.trim(),
    guestEmail: input.guestEmail?.trim() || undefined,
    categorySlug: input.categorySlug,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    guests: input.guests,
    status: "confirmed",
    paymentStatus:
      input.paymentStatus ?? ((input.advancePaid ?? 0) > 0 ? "partially_paid" : "unpaid"),
    advancePaid: input.advancePaid ?? 0,
    source: input.source ?? "website",
    specialRequests: input.specialRequests?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };

  state.bookings.unshift(booking);
  appendAudit(state, {
    actorName: input.actorName ?? booking.guestName,
    actorRole: input.actorRole ?? "guest",
    action: "BOOKING_CREATED",
    entity: "booking",
    entityId: booking.reference,
    summary: `Confirmed ${cat.shortName} (${input.checkIn} → ${input.checkOut}) for ${booking.guestName} via ${booking.source}.`,
  });

  writePmsState(state);
  return {
    booking,
    nights,
    // Monthly Room (PG): price stays blank — no nightly tariff is ever computed.
    totalTariff: cat.pricePerNight === null ? null : nights * cat.pricePerNight,
    categoryName: cat.name,
  };
}

export function updateBookingInStore(input: {
  bookingId: string;
  status?: BookingStatus;
  paymentStatus?: PaymentStatus;
  advancePaid?: number;
  actorName: string;
  actorRole: StaffRole;
}): BookingRecord {
  const state = readPmsState();
  const bkg = state.bookings.find((b) => b.id === input.bookingId);
  if (!bkg) throw new Error("Booking not found.");

  if (input.status) bkg.status = input.status;
  if (input.paymentStatus) bkg.paymentStatus = input.paymentStatus;
  if (typeof input.advancePaid === "number") bkg.advancePaid = input.advancePaid;
  bkg.updatedAt = new Date().toISOString();

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "BOOKING_UPDATED",
    entity: "booking",
    entityId: bkg.reference,
    summary: `Updated booking ${bkg.reference}: status=${bkg.status}, payment=${bkg.paymentStatus}.`,
  });

  writePmsState(state);
  return bkg;
}

export function checkInGuestInStore(input: {
  roomNumber: string;
  bookingId?: string;
  guestName: string;
  guestPhone: string;
  guests: number;
  expectedCheckoutDate: string;
  idProofNote?: string;
  advancePaid?: number;
  remarks?: string;
  actorName: string;
  actorRole: StaffRole;
}): StayRecord {
  const state = readPmsState();
  const room = state.rooms.find((r) => r.number === input.roomNumber && r.isActive);
  if (!room) throw new Error(`Room ${input.roomNumber} not found.`);

  const existingStay = state.stays.find(
    (s) => s.roomNumber === room.number && s.status === "checked_in"
  );
  if (existingStay) {
    throw new Error(`Room ${room.number} is already occupied by ${existingStay.guestName}.`);
  }
  if (room.maintenanceIssue) {
    throw new Error(
      `Room ${room.number} is under maintenance ("${room.maintenanceIssue}"). Resolve the issue and complete cleaning before check-in.`
    );
  }
  if (room.housekeeping === "dirty" || room.housekeeping === "cleaning") {
    throw new Error(
      `Room ${room.number} is ${room.housekeeping === "cleaning" ? "being cleaned" : "marked RED (awaiting housekeeping)"}. Mark it clean before check-in.`
    );
  }

  const cat = state.categories.find((c) => c.slug === room.categorySlug);
  if (!cat) throw new Error("Room category missing.");

  let linkedBooking: BookingRecord | undefined;
  if (input.bookingId) {
    linkedBooking = state.bookings.find((b) => b.id === input.bookingId);
    if (linkedBooking) {
      linkedBooking.assignedRoomNumber = room.number;
      linkedBooking.updatedAt = new Date().toISOString();
    }
  }

  const stay: StayRecord = {
    id: uid("stay"),
    roomNumber: room.number,
    categorySlug: room.categorySlug,
    bookingId: linkedBooking?.id,
    bookingReference: linkedBooking?.reference,
    guestName: input.guestName.trim(),
    guestPhone: input.guestPhone.trim(),
    idProofNote: input.idProofNote?.trim() || undefined,
    guests: input.guests,
    // Monthly Room (PG): rate stays blank — the owner manages the rental separately.
    ratePerNight: cat.pricePerNight,
    checkInAt: new Date().toISOString(),
    expectedCheckoutDate: input.expectedCheckoutDate,
    status: "checked_in",
    advancePaid: input.advancePaid ?? linkedBooking?.advancePaid ?? 0,
    remarks: input.remarks?.trim() || undefined,
  };

  state.stays.unshift(stay);

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "CHECK_IN",
    entity: "room",
    entityId: room.number,
    summary: `Checked in ${stay.guestName} into Room ${room.number} (${cat.shortName}). Room status → BLUE.`,
  });

  writePmsState(state);
  return stay;
}

export function setRoomHousekeepingInStore(input: {
  roomNumber: string;
  housekeeping: HousekeepingStatus;
  actorName: string;
  actorRole: StaffRole;
}): RoomRecord {
  const state = readPmsState();
  const room = state.rooms.find((r) => r.number === input.roomNumber);
  if (!room) throw new Error(`Room ${input.roomNumber} not found.`);

  room.housekeeping = input.housekeeping;
  room.housekeepingUpdatedAt = new Date().toISOString();

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action:
      input.housekeeping === "clean"
        ? "MARK_ROOM_CLEAN"
        : input.housekeeping === "cleaning"
          ? "START_ROOM_CLEANING"
          : "MARK_ROOM_DIRTY",
    entity: "room",
    entityId: room.number,
    summary:
      input.housekeeping === "clean"
        ? `Marked Room ${room.number} as CLEAN — Room status → GREEN.`
        : input.housekeeping === "cleaning"
          ? `Started cleaning Room ${room.number} — status → CLEANING IN PROGRESS.`
          : `Flagged Room ${room.number} for housekeeping — Room status → RED.`,
  });

  writePmsState(state);
  return room;
}

/** Housekeeping/management report a maintenance issue — room leaves the sellable pool. */
export function reportMaintenanceInStore(input: {
  roomNumber: string;
  issue: string;
  actorName: string;
  actorRole: StaffRole;
}): RoomRecord {
  const state = readPmsState();
  const room = state.rooms.find((r) => r.number === input.roomNumber);
  if (!room) throw new Error(`Room ${input.roomNumber} not found.`);
  const issue = input.issue.trim();
  if (!issue) throw new Error("Describe the maintenance issue before reporting.");

  room.maintenanceIssue = issue;
  room.maintenanceReportedAt = new Date().toISOString();
  room.maintenanceReportedBy = input.actorName;

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "REPORT_MAINTENANCE",
    entity: "room",
    entityId: room.number,
    summary: `Maintenance reported on Room ${room.number}: ${issue}`,
  });
  writePmsState(state);
  return room;
}

export function resolveMaintenanceInStore(input: {
  roomNumber: string;
  actorName: string;
  actorRole: StaffRole;
}): RoomRecord {
  const state = readPmsState();
  const room = state.rooms.find((r) => r.number === input.roomNumber);
  if (!room) throw new Error(`Room ${input.roomNumber} not found.`);
  if (!room.maintenanceIssue) throw new Error(`Room ${room.number} has no open maintenance issue.`);

  const resolved = room.maintenanceIssue;
  delete room.maintenanceIssue;
  delete room.maintenanceReportedAt;
  delete room.maintenanceReportedBy;
  // A room returning from maintenance always needs a cleaning pass before sale.
  room.housekeeping = "dirty";
  room.housekeepingUpdatedAt = new Date().toISOString();

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "RESOLVE_MAINTENANCE",
    entity: "room",
    entityId: room.number,
    summary: `Maintenance resolved on Room ${room.number} ("${resolved}") — flagged for cleaning.`,
  });
  writePmsState(state);
  return room;
}

function nextInvoiceNumber(state: PmsState): string {
  const year = new Date().getFullYear();
  const seq = String(state.bills.length + 1).padStart(4, "0");
  return `INV-${year}-${seq}`;
}

function nextOrderNumber(state: PmsState): string {
  return `ORD-${1038 + state.orders.length + 1}`;
}

export function createOrderInStore(input: {
  tableCode: string;
  items: { itemId: string; qty: number; note?: string }[];
  customerName?: string;
  customerNote?: string;
  autoApprove?: boolean;
  actorName?: string;
  actorRole?: StaffRole | "guest";
  clientToken?: string;
}): OrderRecord {
  const state = readPmsState();
  const normalizedCode = input.tableCode.trim().toUpperCase();
  const table = state.tables.find((t) => t.code.toUpperCase() === normalizedCode && t.isActive);
  if (!table) {
    throw new Error(`Unknown table or room code: ${input.tableCode}`);
  }
  if (!input.items.length) {
    throw new Error("Please add at least one item to place an order.");
  }

  // Idempotency: a double-tap / network retry from the same device reuses the
  // same clientToken — return the original order instead of duplicating it.
  if (input.clientToken) {
    const dupeCutoff = Date.now() - 15 * 60_000;
    const existing = state.orders.find(
      (o) =>
        o.clientToken === input.clientToken &&
        o.tableCode === table.code &&
        new Date(o.createdAt).getTime() >= dupeCutoff
    );
    if (existing) return existing;
  }

  const orderItems: OrderItemRecord[] = input.items.map((reqItem, idx) => {
    const menuItem = state.menuItems.find((m) => m.id === reqItem.itemId);
    if (!menuItem) {
      throw new Error(`Menu item ${reqItem.itemId} not found.`);
    }
    if (!menuItem.isAvailable) {
      throw new Error(`${menuItem.name} is currently out of stock.`);
    }
    return {
      id: `${uid("oi")}-${idx}`,
      itemId: menuItem.id,
      itemName: menuItem.name,
      unitPrice: menuItem.price,
      qty: Math.max(1, Math.round(reqItem.qty)),
      note: reqItem.note?.trim() || undefined,
    };
  });

  const subtotal = orderItems.reduce((s, i) => s + i.unitPrice * i.qty, 0);
  const now = new Date().toISOString();
  const status: OrderStatus = input.autoApprove ? "approved" : "pending";

  const order: OrderRecord = {
    id: uid("ord"),
    orderNumber: nextOrderNumber(state),
    tableCode: table.code,
    tableLabel: table.label,
    tableType: table.type,
    status,
    items: orderItems,
    customerName: input.customerName?.trim() || undefined,
    customerNote: input.customerNote?.trim() || undefined,
    clientToken: input.clientToken?.trim() || undefined,
    subtotal,
    createdAt: now,
    updatedAt: now,
    approvedAt: input.autoApprove ? now : undefined,
  };

  state.orders.unshift(order);

  appendAudit(state, {
    actorName: input.actorName ?? input.customerName ?? table.label,
    actorRole: input.actorRole ?? "guest",
    action: input.autoApprove ? "POS_ORDER_CREATED" : "QR_ORDER_SUBMITTED",
    entity: "order",
    entityId: order.orderNumber,
    summary: `${order.orderNumber} from ${table.label} (₹${subtotal}) — status: ${status}.`,
  });

  writePmsState(state);
  return order;
}

export function updateOrderStatusInStore(input: {
  orderId: string;
  status: OrderStatus;
  actorName: string;
  actorRole: StaffRole;
}): OrderRecord {
  const state = readPmsState();
  const order = state.orders.find((o) => o.id === input.orderId);
  if (!order) throw new Error("Order not found.");

  // Enforce strict role security: kitchen can ONLY move approved -> preparing -> ready
  if (input.actorRole === "kitchen") {
    if (!["preparing", "ready"].includes(input.status)) {
      throw new Error("Kitchen accounts can only mark orders as Preparing or Ready.");
    }
  }

  const now = new Date().toISOString();
  order.status = input.status;
  order.updatedAt = now;

  if (input.status === "approved") order.approvedAt = now;
  if (input.status === "preparing") order.kitchenStartedAt = now;
  if (input.status === "ready") order.readyAt = now;
  if (input.status === "served") order.servedAt = now;

  // Live preparation timer — temporary in-memory session state ONLY
  // (never written to pms-state.json / any database). Both the KDS and the
  // customer QR tracker read this shared server-side anchor.
  if (input.status === "preparing") startOrderTimer(order.id);
  if (input.status === "ready") stopOrderTimer(order.id);
  if (input.status === "rejected" || input.status === "cancelled") {
    clearOrderTimer(order.id);
  }

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: `ORDER_${input.status.toUpperCase()}`,
    entity: "order",
    entityId: order.orderNumber,
    summary: `${order.orderNumber} (${order.tableLabel}) marked ${input.status.toUpperCase()}.`,
  });

  writePmsState(state);
  return order;
}

/**
 * Generates a standalone Restaurant GST Bill (5% GST: 2.5% CGST + 2.5% SGST)
 * OR posts a Room-Service order to the active room folio (`room_charge`).
 */
export function settleOrderBillInStore(input: {
  orderId: string;
  paymentMode: BillPaymentMode;
  customerName?: string;
  customerPhone?: string;
  customerGstin?: string;
  actorName: string;
  actorRole: StaffRole;
}): { order: OrderRecord; bill?: BillRecord; postedToRoom?: string } {
  const state = readPmsState();
  const order = state.orders.find((o) => o.id === input.orderId);
  if (!order) throw new Error("Order not found.");
  if (order.status === "billed") throw new Error("Order is already billed.");

  if (input.paymentMode === "room_charge") {
    if (order.tableType !== "room") {
      throw new Error("Only Room Service orders (R101–R309) can be charged to a room folio.");
    }
    const roomNum = order.tableCode.replace(/^R/, "");
    const activeStay = state.stays.find(
      (s) => s.roomNumber === roomNum && s.status === "checked_in"
    );
    if (!activeStay) {
      throw new Error(
        `No checked-in guest in Room ${roomNum}. Settle via Cash, UPI, or Card instead.`
      );
    }
    // Keep order marked as 'served' so checkout automatically sweeps it into the final Stay Invoice
    order.status = "served";
    order.servedAt = order.servedAt ?? new Date().toISOString();
    order.updatedAt = new Date().toISOString();
    appendAudit(state, {
      actorName: input.actorName,
      actorRole: input.actorRole,
      action: "ORDER_POSTED_TO_ROOM",
      entity: "order",
      entityId: order.orderNumber,
      summary: `${order.orderNumber} (₹${order.subtotal}) posted to Room ${roomNum} folio (${activeStay.guestName}).`,
    });
    writePmsState(state);
    return { order, postedToRoom: roomNum };
  }

  const lines: BillLineItem[] = order.items.map((i) => ({
    description: i.itemName,
    hsnSac: "996331", // Restaurant & Food Service SAC
    qty: i.qty,
    unitPrice: i.unitPrice,
    amount: Number((i.qty * i.unitPrice).toFixed(2)),
  }));

  const subtotal = Number(lines.reduce((s, l) => s + l.amount, 0).toFixed(2));
  const cgst = Number((subtotal * 0.025).toFixed(2));
  const sgst = Number((subtotal * 0.025).toFixed(2));
  const tax = Number((cgst + sgst).toFixed(2));
  const total = Number((subtotal + tax).toFixed(2));
  const now = new Date().toISOString();

  const bill: BillRecord = {
    id: uid("bill"),
    invoiceNumber: nextInvoiceNumber(state),
    billType: "restaurant",
    customerName:
      input.customerName?.trim() ||
      order.customerName ||
      `Dine-In Guest (${order.tableLabel})`,
    customerPhone: input.customerPhone?.trim() || undefined,
    customerGstin: input.customerGstin?.trim() || undefined,
    tableCode: order.tableCode,
    orderIds: [order.id],
    lines,
    subtotal,
    cgst,
    sgst,
    tax,
    advanceDeducted: 0,
    total,
    netPayable: total,
    paymentMode: input.paymentMode,
    paymentStatus: "paid",
    createdAt: now,
  };

  order.status = "billed";
  order.billedAt = now;
  order.billId = bill.id;
  order.updatedAt = now;

  state.bills.unshift(bill);

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "RESTAURANT_BILL_PAID",
    entity: "bill",
    entityId: bill.invoiceNumber,
    summary: `Generated ${bill.invoiceNumber} for ${order.tableLabel}: ₹${total} paid via ${input.paymentMode.toUpperCase()}.`,
  });

  writePmsState(state);
  return { order, bill };
}

/**
 * Checks out an active room stay:
 *   1. Calculates nights × room rate + all unbilled room-service orders for that room
 *   2. Computes GST (12% SAC 996311 on room tariff if > ₹1,000, 5% SAC 996331 on food — or clean itemised split)
 *   3. Deducts advance paid
 *   4. Marks stay `checked_out`, linked booking `completed`, all room orders `billed`
 *   5. Automatically turns room `dirty` (RED — Checkout / Cleaning Required)!
 */
export function checkOutStayInStore(input: {
  stayId: string;
  nightsOverride?: number;
  paymentMode: Exclude<BillPaymentMode, "room_charge">;
  customerGstin?: string;
  actorName: string;
  actorRole: StaffRole;
}): { stay: StayRecord; bill: BillRecord | null } {
  const state = readPmsState();
  const stay = state.stays.find((s) => s.id === input.stayId && s.status === "checked_in");
  if (!stay) throw new Error("Active stay not found or already checked out.");

  const cat = state.categories.find((c) => c.slug === stay.categorySlug);
  const isMonthlyRoom = stay.ratePerNight === null || cat?.slug === "monthly-pg";
  const checkInDate = stay.checkInAt.split("T")[0];
  const calcNights = Math.max(
    1,
    input.nightsOverride ??
      Math.round(
        (new Date(`${stay.expectedCheckoutDate}T00:00:00Z`).getTime() -
          new Date(`${checkInDate}T00:00:00Z`).getTime()) /
          86_400_000
      )
  );

  // Monthly Room (PG): NO nightly room tariff is ever auto-generated — the
  // owner settles the rental separately. Only actual room-service consumption
  // is invoiced; with no consumption the checkout completes without a bill.
  const roomAmount = isMonthlyRoom ? 0 : calcNights * (stay.ratePerNight ?? 0);
  const lines: BillLineItem[] = [];
  if (!isMonthlyRoom) {
    lines.push({
      description: `Room Tariff — ${cat?.name ?? stay.categorySlug} (Room ${stay.roomNumber}, ${calcNights} night${calcNights > 1 ? "s" : ""})`,
      hsnSac: "996311",
      qty: calcNights,
      unitPrice: stay.ratePerNight ?? 0,
      amount: roomAmount,
    });
  }

  // Sweep all unbilled room-service orders for R<roomNumber>
  const roomTableCode = `R${stay.roomNumber}`;
  const unbilledOrders = state.orders.filter(
    (o) =>
      o.tableCode === roomTableCode &&
      !["rejected", "cancelled", "billed"].includes(o.status)
  );

  let foodSubtotal = 0;
  for (const ord of unbilledOrders) {
    for (const item of ord.items) {
      const amt = item.qty * item.unitPrice;
      foodSubtotal += amt;
      lines.push({
        description: `Room Service (${ord.orderNumber}) — ${item.itemName}`,
        hsnSac: "996331",
        qty: item.qty,
        unitPrice: item.unitPrice,
        amount: amt,
      });
    }
  }

  // Monthly Room with no consumption: checkout completes with NO invoice —
  // nothing is billed, nothing is assumed, nothing distorts revenue reports.
  if (isMonthlyRoom && lines.length === 0) {
    const now0 = new Date().toISOString();
    stay.status = "checked_out";
    stay.actualCheckoutAt = now0;
    if (stay.bookingId) {
      const bkg0 = state.bookings.find((b) => b.id === stay.bookingId);
      if (bkg0) {
        bkg0.status = "completed";
        bkg0.updatedAt = now0;
      }
    }
    const room0 = state.rooms.find((r) => r.number === stay.roomNumber);
    if (room0) {
      room0.housekeeping = "dirty";
      room0.housekeepingUpdatedAt = now0;
    }
    appendAudit(state, {
      actorName: input.actorName,
      actorRole: input.actorRole,
      action: "CHECK_OUT",
      entity: "room",
      entityId: stay.roomNumber,
      summary: `Checked out ${stay.guestName} from Monthly Room ${stay.roomNumber} — no nightly tariff applied (rental managed separately by owner). Room turned RED for cleaning.`,
    });
    writePmsState(state);
    return { stay, bill: null };
  }

  // Indian Hospitality GST: 12% on room accommodation (<= ₹7,500 slab), 5% on restaurant food
  const roomTax = Number((roomAmount * 0.12).toFixed(2));
  const foodTax = Number((foodSubtotal * 0.05).toFixed(2));
  const tax = Number((roomTax + foodTax).toFixed(2));
  const cgst = Number((tax / 2).toFixed(2));
  const sgst = Number((tax - cgst).toFixed(2));

  const subtotal = Number((roomAmount + foodSubtotal).toFixed(2));
  const total = Number((subtotal + tax).toFixed(2));
  const netPayable = Math.max(0, Number((total - stay.advancePaid).toFixed(2)));
  const now = new Date().toISOString();

  const bill: BillRecord = {
    id: uid("bill"),
    invoiceNumber: nextInvoiceNumber(state),
    billType: "stay_checkout",
    customerName: stay.guestName,
    customerPhone: stay.guestPhone,
    customerGstin: input.customerGstin?.trim() || undefined,
    roomNumber: stay.roomNumber,
    stayId: stay.id,
    bookingId: stay.bookingId,
    orderIds: unbilledOrders.map((o) => o.id),
    lines,
    subtotal,
    cgst,
    sgst,
    tax,
    advanceDeducted: stay.advancePaid,
    total,
    netPayable,
    paymentMode: input.paymentMode,
    paymentStatus: "paid",
    createdAt: now,
  };

  // Mark stay checked out
  stay.status = "checked_out";
  stay.actualCheckoutAt = now;

  // Complete linked booking
  if (stay.bookingId) {
    const bkg = state.bookings.find((b) => b.id === stay.bookingId);
    if (bkg) {
      bkg.status = "completed";
      bkg.paymentStatus = "paid";
      bkg.updatedAt = now;
    }
  }

  // Mark swept room orders as billed
  for (const ord of unbilledOrders) {
    ord.status = "billed";
    ord.billedAt = now;
    ord.billId = bill.id;
    ord.updatedAt = now;
  }

  // AUTOMATICALLY turn room RED (dirty / checkout cleaning required)!
  const room = state.rooms.find((r) => r.number === stay.roomNumber);
  if (room) {
    room.housekeeping = "dirty";
    room.housekeepingUpdatedAt = now;
  }

  state.bills.unshift(bill);

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "CHECK_OUT_AND_BILLED",
    entity: "room",
    entityId: stay.roomNumber,
    summary: `Checked out ${stay.guestName} from Room ${stay.roomNumber} (${bill.invoiceNumber}, ₹${total}). Room turned RED for cleaning.`,
  });

  writePmsState(state);
  return { stay, bill };
}

export function upsertMenuItemInStore(input: {
  id?: string;
  category: MenuCategoryName;
  name: string;
  description: string;
  price: number;
  isVeg: boolean;
  isAvailable: boolean;
  popular?: boolean;
  actorName: string;
  actorRole: StaffRole;
}): MenuItemRecord {
  const state = readPmsState();
  let item = input.id ? state.menuItems.find((m) => m.id === input.id) : undefined;

  if (item) {
    item.category = input.category;
    item.name = input.name.trim();
    item.description = input.description.trim();
    item.price = Number(input.price);
    item.isVeg = input.isVeg;
    item.isAvailable = input.isAvailable;
    item.popular = input.popular;
  } else {
    item = {
      id: uid("dish"),
      category: input.category,
      name: input.name.trim(),
      description: input.description.trim(),
      price: Number(input.price),
      isVeg: input.isVeg,
      isAvailable: input.isAvailable,
      popular: input.popular,
    };
    state.menuItems.push(item);
  }

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "MENU_UPDATED",
    entity: "menu_item",
    entityId: item.id,
    summary: `Saved menu item "${item.name}" (₹${item.price}, available=${item.isAvailable}).`,
  });

  writePmsState(state);
  return item;
}

export function updateCategoryTariffInStore(input: {
  slug: RoomCategorySlug;
  pricePerNight: number;
  actorName: string;
  actorRole: StaffRole;
}): RoomCategoryRecord {
  const state = readPmsState();
  const cat = state.categories.find((c) => c.slug === input.slug);
  if (!cat) throw new Error("Category not found.");
  if (cat.slug === "monthly-pg" || cat.pricePerNight === null) {
    throw new Error(
      "Monthly Room (PG) has no nightly tariff — the rental is managed separately by the owner."
    );
  }
  cat.pricePerNight = Math.max(100, Math.round(input.pricePerNight));

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "TARIFF_UPDATED",
    entity: "room_category",
    entityId: cat.slug,
    summary: `Updated ${cat.name} tariff to ₹${cat.pricePerNight}/night.`,
  });

  writePmsState(state);
  return cat;
}

/**
 * Owner-only: change one room's configurable category (Executive AC /
 * Executive Non-AC / Monthly Room PG). ONLY `room.categorySlug` changes —
 * bookings, stays, housekeeping, maintenance flags, orders and history are
 * deliberately untouched, and the guest currently occupying the room keeps
 * their check-in category & rate. Every portal surface (live status matrix,
 * room board, check-in, dashboards) derives from this field, so the change
 * propagates everywhere on the next state poll without a page refresh.
 */
export function changeRoomCategoryInStore(input: {
  roomNumber: string;
  categorySlug: RoomCategorySlug;
  residentName?: string;
  pgOccupied?: boolean;
  actorName: string;
  actorRole: StaffRole;
}): { room: RoomRecord; previousSlug: RoomCategorySlug } {
  const state = readPmsState();
  const room = state.rooms.find((r) => r.number === input.roomNumber);
  if (!room) throw new Error(`Room ${input.roomNumber} not found.`);
  const category = state.categories.find(
    (c) => c.slug === input.categorySlug && c.isActive
  );
  if (!category) throw new Error("Unknown room category.");

  const previousSlug = room.categorySlug;
  // Resident name & occupancy are only meaningful (and only editable) for
  // Monthly PG rooms. Occupancy is owner-managed: it never creates stays,
  // bookings, bills, or rent entries.
  const nextResident =
    category.slug === "monthly-pg" && input.residentName !== undefined
      ? input.residentName.trim() || undefined
      : room.residentName;
  const nextOccupied =
    category.slug === "monthly-pg"
      ? input.pgOccupied !== undefined
        ? Boolean(input.pgOccupied)
        : Boolean(room.pgOccupied)
      : false; // leaving Monthly PG clears the PG occupancy flag
  const residentChanged = nextResident !== room.residentName;
  const occupiedChanged = nextOccupied !== Boolean(room.pgOccupied);

  if (previousSlug === category.slug && !residentChanged && !occupiedChanged) {
    return { room, previousSlug }; // no-op — nothing to persist
  }

  const prevCat = state.categories.find((c) => c.slug === previousSlug);
  room.categorySlug = category.slug;
  room.residentName = nextResident;
  room.pgOccupied = nextOccupied || undefined;

  const residentNote =
    category.slug === "monthly-pg"
      ? `${nextOccupied ? " OCCUPIED" : " VACANT"}${nextResident ? ` — Resident: ${nextResident}` : " — no resident name"}.`
      : room.residentName
        ? " Previous PG resident name retained on record (not deleted); PG occupancy cleared."
        : "";

  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "ROOM_CATEGORY_CHANGED",
    entity: "room",
    entityId: room.number,
    summary: `Changed Room ${room.number} category: ${prevCat?.shortName ?? previousSlug} → ${category.shortName}.${residentNote} Guest, booking & housekeeping records untouched.`,
  });

  writePmsState(state);
  return { room, previousSlug };
}

export function createFeedbackInStore(input: {
  guestName?: string;
  rating: number;
  message: string;
}): FeedbackRecord {
  const state = readPmsState();
  const fb: FeedbackRecord = {
    id: uid("fb"),
    guestName: input.guestName?.trim() || "Anonymous Guest",
    rating: input.rating,
    message: input.message.trim(),
    status: "new",
    createdAt: new Date().toISOString(),
  };
  state.feedback.unshift(fb);
  writePmsState(state);
  return fb;
}

export function updateFeedbackStatusInStore(input: {
  id: string;
  status: FeedbackStatus;
  staffReplyNote?: string;
  actorName: string;
  actorRole: StaffRole;
}): FeedbackRecord {
  const state = readPmsState();
  const fb = state.feedback.find((f) => f.id === input.id);
  if (!fb) throw new Error("Feedback entry not found.");
  fb.status = input.status;
  if (input.staffReplyNote !== undefined) {
    fb.staffReplyNote = input.staffReplyNote.trim() || undefined;
  }
  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "FEEDBACK_UPDATED",
    entity: "feedback",
    entityId: fb.id,
    summary: `Marked feedback from ${fb.guestName} as ${fb.status}.`,
  });
  writePmsState(state);
  return fb;
}

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Builds an offline Tally Prime Sales Voucher XML or Accountant CSV export
 * (Tally stays strictly local on the hotel PC — never exposed to the internet).
 */
export function buildTallyExportFile(input: {
  dateFrom: string;
  dateTo: string;
  format: "xml" | "csv";
  actorName: string;
  actorRole: StaffRole;
}): { fileName: string; content: string; contentType: string; record: TallyExportRecord } {
  const state = readPmsState();
  const matchingBills = state.bills.filter((b) => {
    const day = b.createdAt.split("T")[0];
    return day >= input.dateFrom && day <= input.dateTo;
  });

  const totalAmount = Number(
    matchingBills.reduce((s, b) => s + b.total, 0).toFixed(2)
  );
  const fileName =
    input.format === "xml"
      ? `rukmani-tally-vouchers-${input.dateFrom}-to-${input.dateTo}.xml`
      : `rukmani-sales-register-${input.dateFrom}-to-${input.dateTo}.csv`;

  let content = "";
  let contentType = "";

  if (input.format === "csv") {
    contentType = "text/csv; charset=utf-8";
    const header = [
      "Invoice Number",
      "Date",
      "Bill Type",
      "Customer Name",
      "Room / Table",
      "Taxable Subtotal (INR)",
      "CGST (INR)",
      "SGST (INR)",
      "Total GST (INR)",
      "Grand Total (INR)",
      "Payment Mode",
      "Payment Status",
    ].join(",");

    const rows = matchingBills.map((b) =>
      [
        b.invoiceNumber,
        b.createdAt.split("T")[0],
        b.billType,
        `"${b.customerName.replace(/"/g, '""')}"`,
        b.roomNumber ? `Room ${b.roomNumber}` : b.tableCode || "-",
        b.subtotal.toFixed(2),
        b.cgst.toFixed(2),
        b.sgst.toFixed(2),
        b.tax.toFixed(2),
        b.total.toFixed(2),
        b.paymentMode.toUpperCase(),
        b.paymentStatus.toUpperCase(),
      ].join(",")
    );
    content = [header, ...rows].join("\n");
  } else {
    contentType = "application/xml; charset=utf-8";
    const vouchersXml = matchingBills
      .map((b) => {
        const tallyDate = b.createdAt.split("T")[0].replace(/-/g, "");
        const debitLedger =
          b.paymentMode === "cash"
            ? "Cash-in-Hand"
            : b.paymentMode === "upi"
              ? "HDFC Bank - UPI Settlement"
              : "HDFC Bank - Card POS";
        const salesLedger =
          b.billType === "stay_checkout"
            ? "Room Accommodation Sales"
            : "Rukmani Restro Food Sales";

        return `      <TALLYMESSAGE xmlns:UDF="TallyUDF">
        <VOUCHER VCHTYPE="Sales" ACTION="Create" OBJVIEW="Accounting Voucher View">
          <DATE>${tallyDate}</DATE>
          <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>
          <VOUCHERNUMBER>${xmlEscape(b.invoiceNumber)}</VOUCHERNUMBER>
          <PARTYLEDGERNAME>${xmlEscape(debitLedger)}</PARTYLEDGERNAME>
          <NARRATION>${xmlEscape(`${HOTEL.name} - ${b.customerName} (${b.paymentMode.toUpperCase()})`)}</NARRATION>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${xmlEscape(debitLedger)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
            <AMOUNT>-${b.total.toFixed(2)}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>${xmlEscape(salesLedger)}</LEDGERNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <AMOUNT>${b.subtotal.toFixed(2)}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>Output CGST</LEDGERNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <AMOUNT>${b.cgst.toFixed(2)}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
          <ALLLEDGERENTRIES.LIST>
            <LEDGERNAME>Output SGST</LEDGERNAME>
            <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
            <AMOUNT>${b.sgst.toFixed(2)}</AMOUNT>
          </ALLLEDGERENTRIES.LIST>
        </VOUCHER>
      </TALLYMESSAGE>`;
      })
      .join("\n");

    content = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES>
          <SVCURRENTCOMPANY>${xmlEscape(HOTEL.name)}</SVCURRENTCOMPANY>
        </STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${vouchersXml}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;
  }

  const record: TallyExportRecord = {
    id: uid("tally"),
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    format: input.format,
    fileName,
    billCount: matchingBills.length,
    totalAmount,
    generatedBy: input.actorName,
    createdAt: new Date().toISOString(),
  };

  state.tallyExports.unshift(record);
  appendAudit(state, {
    actorName: input.actorName,
    actorRole: input.actorRole,
    action: "TALLY_EXPORT",
    entity: "tally_export",
    entityId: record.id,
    summary: `Exported ${matchingBills.length} voucher(s) (${input.format.toUpperCase()}, ₹${totalAmount}) into ${fileName}.`,
  });
  writePmsState(state);

  return { fileName, content, contentType, record };
}

/** Recent (within `withinHours`) non-billed orders for a QR table/room code.
 *  Kept in the store module so server components never call `Date.now()` in render. */
export function getActiveOrdersForTable(tableCode: string, withinHours = 6): OrderRecord[] {
  const state = readPmsState();
  const cutoff = Date.now() - withinHours * 3600_000;
  const normalized = tableCode.trim().toUpperCase();
  return state.orders.filter(
    (o) =>
      o.tableCode.toUpperCase() === normalized &&
      new Date(o.createdAt).getTime() >= cutoff &&
      o.status !== "billed"
  );
}
