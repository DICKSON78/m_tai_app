export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string;
  role: 'customer' | 'transporter' | 'employee' | 'business_owner' | 'admin';
  full_name?: string;
  current_business_id?: number;
  avatar?: string;
  /** Every role this account holds (role = the one in use). */
  available_roles?: string[];
}

export interface Product {
  id: number;
  name: string;
  description?: string;
  unit?: string;
  price: number;
  selling_price?: number;
  compare_at_price?: number;
  sku?: string;
  barcode?: string;
  quantity: number;
  in_stock?: boolean;
  /** Average stars 1-5 and number of ratings (shop lists, product detail). */
  rating?: number;
  rating_count?: number;
  images?: { id: number; url: string }[];
  image_url?: string | null;
  category?: { id: number; name: string };
  business?: { id: number; name: string; business_name?: string; code?: string };
  is_active: boolean;
}

export interface Shop {
  id: number;
  business_name: string;
  name?: string;
  business_code?: string;
  code?: string;
  business_type?: string;
  business_category?: string;
  region?: string;
  district?: string;
  ward?: string;
  logo?: string | null;
  logo_url?: string | null;
  products_count?: number;
  products?: Product[];
}

export interface Order {
  id: number;
  order_number: string;
  status: string;
  stock_status?: 'pending' | 'available' | 'partially_available' | 'out_of_stock';
  total: number;
  items_count?: number;
  created_at: string;
  customer?: User;
  business?: { id: number; name: string };
  delivery?: Delivery;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type DeliveryStatus =
  | 'pending'
  | 'accepted'
  | 'in_transit'
  | 'delivered'
  | 'cancelled'
  | 'transferred';

export interface DeliveryBusiness {
  id: number;
  business_name?: string;
  name?: string;
}

export interface DeliveryCustomer {
  id: number;
  full_name?: string;
  name?: string;
  avatar?: string;
  phone?: string;
  user_id?: number;
}

export type IncidentType = 'accident' | 'breakdown' | 'theft' | 'other';
export type CargoStatus = 'safe' | 'damaged' | 'missing' | 'unknown';
export type IncidentStatus =
  | 'submitted'
  | 'under_review'
  | 'more_info_required'
  | 'approved_for_shifting'
  | 'not_approved'
  | 'in_progress'
  | 'resolved'
  | 'disputed';

export interface IncidentEvidence {
  id: number;
  url: string;
  original_name?: string | null;
  mime_type?: string | null;
  uploaded_at?: string | null;
}

export interface IncidentUpdate {
  id: number;
  action: string;
  note?: string | null;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  user?: { id: number; name: string; role: string } | null;
  created_at?: string | null;
}

export interface DeliveryIncident {
  id: number;
  reference_no?: string | null;
  delivery_id: number;
  reported_by?: number | null;
  reporter_role?: string | null;
  incident_type: IncidentType | string;
  status: IncidentStatus | string;
  vehicle_condition_percent?: number | null;
  cargo_condition_percent?: number | null;
  cargo_status?: CargoStatus | string | null;
  vehicle_identifier?: string | null;
  description?: string | null;
  location?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  police_reference?: string | null;
  insurer_reference?: string | null;
  resolution_notes?: string | null;
  evidence?: IncidentEvidence[];
  updates?: IncidentUpdate[];
  can_respond?: boolean;
  created_at?: string;
  latest_update?: { action: string; note?: string | null; created_at?: string | null } | null;
  delivery?: { id: number; pickup_location?: string; destination?: string; status?: string; leg_number?: number } | null;
}

export interface Delivery {
  id: number;
  business_id?: number;
  order_id?: number | null;
  customer_id?: number;
  goods_category?: string;
  item_description?: string;
  quantity?: number;

  /** Real API field names. */
  pickup_location?: string;
  destination?: string;
  offered_price?: number | string;
  /** Cargo photo (first product of the order) or the shop logo. */
  cover_image?: string | null;

  /** Kept as optional aliases so older screens keep compiling. */
  pickup_address?: string;
  delivery_address?: string;
  latitude?: number;
  longitude?: number;
  estimated_delivery?: string;

  pickup_latitude?: number | null;
  pickup_longitude?: number | null;
  destination_latitude?: number | string | null;
  destination_longitude?: number | string | null;
  transporter_id?: number | null;
  offered_at?: string | null;
  accepted_at?: string | null;
  offer_expires_at?: string | null;
  auto_dispatched?: boolean;
  rejected?: boolean;
  rejected_reason?: string | null;
  counter_price?: number | string | null;
  counter_status?: string | null;
  completion_code?: string | null;
  completion_code_expires_at?: string | null;
  completion_code_used_at?: string | null;
  completion_confirmed_by?: number | null;
  /** True when the receiver holds an unused, unexpired completion code. */
  has_active_completion_code?: boolean;
  parent_delivery_id?: number | null;
  incident_id?: number | null;
  leg_number?: number;
  transferred_at?: string | null;
  loading_cost?: number | string | null;
  loading_cost_verified_at?: string | null;
  loading_cost_disputed?: boolean;
  vehicle_type?: string | null;
  /** small / medium / large / bulk — how big the customer said the load is */
  load_size?: string | null;
  distance_km?: number | string | null;
  rating?: number | null;
  rating_comment?: string | null;

  status: DeliveryStatus | string;
  created_at?: string;
  updated_at?: string;
  order?: Order;
  business?: DeliveryBusiness;
  customer?: DeliveryCustomer;
  transporter?: User;
}

export interface TransporterProfile {
  id?: number;
  name?: string;
  email?: string;
  phone?: string;
  avatar?: string;
  vehicle_type?: string | null;
  vehicle_plate?: string | null;
  plate_number?: string | null;
  region?: string | null;
  is_online?: boolean;
  is_available?: boolean;
  is_active?: boolean;
  rating?: number;
  latitude?: number | null;
  longitude?: number | null;
  transporter?: TransporterProfile;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}
