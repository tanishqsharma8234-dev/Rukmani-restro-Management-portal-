export type StaffRole =
  | "owner"
  | "management"
  | "reception"
  | "kitchen"
  | "housekeeping";

export type BookingStatus = "confirmed" | "cancelled" | "completed" | "no_show";
export type PaymentStatus = "unpaid" | "partially_paid" | "paid" | "refunded";
export type BookingSource = "website" | "walk_in" | "phone" | "external";

export type StayStatus = "checked_in" | "checked_out";
export type HousekeepingStatus = "clean" | "cleaning" | "dirty";

/**
 * Room category slugs.
 * "deluxe-non-ac" and "executive-ac" are the public, guest-bookable categories
 * (Website 1 + portal). "monthly-pg" is STAFF-PORTAL-ONLY — it is never
 * bookable on the public website and carries no nightly tariff (the owner
 * manages monthly rentals separately).
 */
export type RoomCategorySlug = "deluxe-non-ac" | "executive-ac" | "monthly-pg";

/**
 * Derived automatically — never manually typed by staff.
 * GREEN = available, BLUE = occupied, RED = cleaning, YELLOW = reserved
 */
export type DerivedRoomStatus =
  | "available"
  | "occupied"
  | "cleaning"
  | "cleaning_in_progress"
  | "maintenance"
  | "reserved";

export type OrderStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "preparing"
  | "ready"
  | "served"
  | "billed"
  | "cancelled";

export type TableType = "restaurant" | "room";
export type BillPaymentMode = "cash" | "upi" | "card" | "room_charge";
export type FeedbackStatus = "new" | "read" | "replied";

export interface StaffProfile {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  /** scrypt hash of the staff PIN — plaintext PINs are never stored or transmitted. */
  pinHash: string;
  pinSalt: string;
  isActive: boolean;
}

export interface RoomCategoryRecord {
  id: string;
  slug: RoomCategorySlug;
  name: string;
  shortName: string;
  /** Nightly tariff. NULL for Monthly Room (PG) — the owner manages the monthly
   *  rental separately; the price must stay blank everywhere (never ₹0). */
  pricePerNight: number | null;
  capacity: number;
  climate: "Non-AC" | "Air-Conditioned";
  amenities: string[];
  isActive: boolean;
}

export interface RoomRecord {
  id: string;
  number: string; // Floor 1: 101-104 · Floor 2: 201-205 · Floor 3: 301-309
  categorySlug: RoomCategorySlug;
  floor: number;
  housekeeping: HousekeepingStatus;
  housekeepingUpdatedAt: string;
  /** Set when staff report a maintenance issue — room is blocked until resolved. */
  maintenanceIssue?: string;
  maintenanceReportedAt?: string;
  maintenanceReportedBy?: string;
  /** Monthly Room (PG) only: the long-stay resident's name, set by the owner
   *  in Settings → Room Configuration. Preserved (not deleted) if the room
   *  later changes to a regular category, so re-activating PG restores it. */
  residentName?: string;
  /** Monthly Room (PG) only: owner-managed occupancy flag. PG residents are
   *  long-stay occupants, NOT daily hotel guests — no stay/booking/bill
   *  records are created for them. Honoured only while categorySlug is
   *  "monthly-pg"; cleared when the room returns to a regular category. */
  pgOccupied?: boolean;
  isActive: boolean;
}

export interface BookingRecord {
  id: string;
  reference: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  categorySlug: RoomCategorySlug;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  guests: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  advancePaid: number;
  source: BookingSource;
  specialRequests?: string;
  assignedRoomNumber?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StayRecord {
  id: string;
  roomNumber: string;
  categorySlug: RoomCategorySlug;
  bookingId?: string;
  bookingReference?: string;
  guestName: string;
  guestPhone: string;
  idProofNote?: string;
  guests: number;
  /** NULL for Monthly Room (PG) stays — no nightly rate is ever assumed. */
  ratePerNight: number | null;
  checkInAt: string;
  expectedCheckoutDate: string; // YYYY-MM-DD
  actualCheckoutAt?: string;
  status: StayStatus;
  advancePaid: number;
  remarks?: string;
}

export type MenuCategoryName =
  | "Starters"
  | "Main Course"
  | "Breads & Rice"
  | "Tandoor & Chinese"
  | "Beverages & Desserts";

export interface MenuItemRecord {
  id: string;
  category: MenuCategoryName;
  name: string;
  description: string;
  price: number;
  isVeg: boolean;
  isAvailable: boolean;
  popular?: boolean;
}

export interface TableRecord {
  code: string; // "T1".."T8" or "R101".."R104", "R201".."R205", "R301".."R309"
  label: string; // "Table 1" or "Room 101"
  type: TableType;
  roomNumber?: string;
  isActive: boolean;
}

export interface OrderItemRecord {
  id: string;
  itemId: string;
  itemName: string;
  unitPrice: number;
  qty: number;
  note?: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string; // e.g. "ORD-1042"
  tableCode: string;
  tableLabel: string;
  tableType: TableType;
  status: OrderStatus;
  items: OrderItemRecord[];
  customerName?: string;
  customerNote?: string;
  subtotal: number;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  kitchenStartedAt?: string;
  readyAt?: string;
  servedAt?: string;
  billedAt?: string;
  billId?: string;
  /** Idempotency key from the customer's device — prevents duplicate orders
   *  from double-taps / retries (deduped server-side within a time window). */
  clientToken?: string;
}

export interface OrderTimerState {
  /** Server epoch ms when "Start Preparing" was pressed. null until started. */
  startedAt: number | null;
  /** Final preparation duration in ms once the order is completed. */
  durationMs: number | null;
}

/** orderId → live timer state (temporary in-memory session, never persisted). */
export type OrderTimerMap = Record<string, OrderTimerState>;

export interface BillLineItem {
  description: string;
  hsnSac: string;
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface BillRecord {
  id: string;
  invoiceNumber: string; // e.g. "INV-2026-0001"
  billType: "restaurant" | "stay_checkout";
  customerName: string;
  customerPhone?: string;
  customerGstin?: string;
  roomNumber?: string;
  tableCode?: string;
  orderIds: string[];
  stayId?: string;
  bookingId?: string;
  lines: BillLineItem[];
  subtotal: number;
  cgst: number;
  sgst: number;
  tax: number;
  advanceDeducted: number;
  total: number;
  netPayable: number;
  paymentMode: BillPaymentMode;
  paymentStatus: PaymentStatus;
  createdAt: string;
}

export interface FeedbackRecord {
  id: string;
  guestName: string;
  rating: number;
  message: string;
  status: FeedbackStatus;
  staffReplyNote?: string;
  createdAt: string;
}

export interface TallyExportRecord {
  id: string;
  dateFrom: string;
  dateTo: string;
  format: "xml" | "csv";
  fileName: string;
  billCount: number;
  totalAmount: number;
  generatedBy: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorName: string;
  actorRole: StaffRole | "guest";
  action: string;
  entity: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface DerivedRoomBoardItem {
  room: RoomRecord;
  category: RoomCategoryRecord;
  derivedStatus: DerivedRoomStatus;
  activeStay?: StayRecord;
  reservedBooking?: BookingRecord;
  /** Monthly Room (PG) occupied without a hotel stay: the resident's name,
   *  surfaced so every board can show the actual occupant. */
  pgOccupantName?: string;
  unbilledRoomOrdersTotal: number;
}

export interface PmsState {
  /** Schema version for idempotent in-store migrations (rooms/categories). */
  schemaVersion?: number;
  categories: RoomCategoryRecord[];
  rooms: RoomRecord[];
  bookings: BookingRecord[];
  stays: StayRecord[];
  menuItems: MenuItemRecord[];
  tables: TableRecord[];
  orders: OrderRecord[];
  bills: BillRecord[];
  feedback: FeedbackRecord[];
  tallyExports: TallyExportRecord[];
  auditLogs: AuditLogRecord[];
}
