export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string;
  role: 'customer' | 'transporter' | 'employee' | 'business_owner' | 'admin';
  full_name?: string;
  current_business_id?: number;
  avatar?: string;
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
  | 'cancelled';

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

export interface DeliveryIncident {
  id: number;
  delivery_id: number;
  reported_by?: number | null;
  reporter_role?: string | null;
  incident_type: string;
  status: 'reported' | 'reviewing' | 'resolved' | 'disputed' | string;
  vehicle_condition_percent?: number | null;
  cargo_condition_percent?: number | null;
  description?: string | null;
  location?: string | null;
  police_reference?: string | null;
  insurer_reference?: string | null;
  evidence_photos?: string[] | null;
  resolution_notes?: string | null;
  created_at?: string;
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

  /** Kept as optional aliases so older screens keep compiling. */
  pickup_address?: string;
  delivery_address?: string;
  latitude?: number;
  longitude?: number;
  estimated_delivery?: string;

  pickup_latitude?: number | null;
  pickup_longitude?: number | null;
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
