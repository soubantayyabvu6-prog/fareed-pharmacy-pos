-- Fareed Pharmacy POS — Supabase PostgreSQL Schema
-- Copy and paste this entire script into the Supabase SQL Editor and click "Run".

create table if not exists public.categories (
  id text primary key,
  name text not null,
  icon text not null default 'Pill',
  display_order integer not null default 1,
  is_active boolean not null default true,
  is_default boolean not null default false
);

create table if not exists public.products (
  id text primary key,
  code text not null unique,
  barcode text not null default '',
  name text not null,
  category_id text not null references public.categories(id) on update cascade,
  unit text not null default 'Strip',
  pack_size text not null default '',
  sale_rate numeric(12,2) not null default 0,
  stock_qty numeric(12,2),
  picture_url text not null default '',
  is_active boolean not null default true,
  generic_name text not null default '',
  used_for text not null default '',
  shelf_location text not null default '',
  supplier_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_products_barcode on public.products (barcode);
create index if not exists idx_products_category on public.products (category_id);

create table if not exists public.customers (
  id text primary key,
  code text not null,
  name text not null,
  phone text not null default '',
  credit_limit numeric(12,2) not null default 0,
  default_discount_pct numeric(6,2) not null default 0,
  receivable numeric(12,2) not null default 0
);

create table if not exists public.pos_users (
  id text primary key,
  code text not null,
  name text not null,
  username text not null unique,
  role text not null default 'Cashier',
  password_hash text not null,
  is_active boolean not null default true
);

create table if not exists public.receipts (
  id text primary key,
  receipt_no text not null unique,
  alt_invoice_no text not null default '',
  alt_invoice_date text not null default '',
  date_time timestamptz not null default now(),
  type text not null default 'Sale',
  customer_id text not null default 'cust-walkin',
  customer_name text not null default 'Walk-in Customer',
  salesperson_id text not null default '',
  salesperson_name text not null default '',
  gross_total numeric(12,2) not null default 0,
  customer_discount numeric(12,2) not null default 0,
  receipt_discount_enabled boolean not null default false,
  receipt_discount numeric(12,2) not null default 0,
  receipt_discount_mode text not null default 'pkr',
  receipt_discount_pct numeric(6,2) not null default 0,
  net_gross_total numeric(12,2) not null default 0,
  adjustment numeric(12,2) not null default 0,
  sales_tax numeric(12,2) not null default 0,
  net_total numeric(12,2) not null default 0,
  payment_mode text not null default 'Cash',
  card_terminal text not null default '',
  cash_received numeric(12,2) not null default 0,
  change_given numeric(12,2) not null default 0,
  card_amount numeric(12,2) not null default 0,
  comments text not null default '',
  status text not null default 'Saved',
  original_receipt_no text not null default '',
  void_reason text not null default '',
  voided_by text,
  voided_at text,
  edited_by text,
  edited_at text,
  rate_edited_by_admin boolean not null default false,
  receipt_format text not null default 'Primary Receipt'
);

create index if not exists idx_receipts_datetime on public.receipts (date_time desc);
create index if not exists idx_receipts_status on public.receipts (status);

create table if not exists public.receipt_lines (
  id text primary key,
  parent_receipt_id text not null references public.receipts(id) on delete cascade,
  receipt_no text not null default '',
  sr_no integer not null default 1,
  product_id text not null,
  product_code text not null default '',
  product_name text not null default '',
  unit text not null default '',
  rate numeric(12,2) not null default 0,
  original_rate numeric(12,2) not null default 0,
  rate_overridden boolean not null default false,
  qty numeric(12,2) not null default 1,
  unit_discount numeric(12,2) not null default 0,
  discount_pct numeric(6,2) not null default 0,
  line_total numeric(12,2) not null default 0,
  is_return boolean not null default false,
  return_reason text not null default '',
  picture_url text
);

create index if not exists idx_receipt_lines_parent on public.receipt_lines (parent_receipt_id);

create table if not exists public.store_settings (
  id text primary key,
  shop_name text not null default 'Fareed Pharmacy',
  address text not null default '',
  phone text not null default '',
  header_text text not null default '',
  footer_text text not null default '',
  tax_pct numeric(6,2) not null default 0,
  hold_limit integer not null default 18,
  copies integer not null default 1,
  date_format text not null default 'DD/Mon/YYYY',
  currency text not null default 'PKR',
  rounding text not null default 'none'
);

create table if not exists public.receipt_sequences (
  stamp text primary key,
  seq integer not null default 0
);

-- Enable Row Level Security (RLS)
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.pos_users enable row level security;
alter table public.receipts enable row level security;
alter table public.receipt_lines enable row level security;
alter table public.store_settings enable row level security;
alter table public.receipt_sequences enable row level security;

-- Single-counter POS policies (works out of the box with Supabase anon key)
drop policy if exists "pos_all_categories" on public.categories;
create policy "pos_all_categories" on public.categories for all using (true) with check (true);

drop policy if exists "pos_all_products" on public.products;
create policy "pos_all_products" on public.products for all using (true) with check (true);

drop policy if exists "pos_all_customers" on public.customers;
create policy "pos_all_customers" on public.customers for all using (true) with check (true);

drop policy if exists "pos_all_pos_users" on public.pos_users;
create policy "pos_all_pos_users" on public.pos_users for all using (true) with check (true);

drop policy if exists "pos_all_receipts" on public.receipts;
create policy "pos_all_receipts" on public.receipts for all using (true) with check (true);

drop policy if exists "pos_all_receipt_lines" on public.receipt_lines;
create policy "pos_all_receipt_lines" on public.receipt_lines for all using (true) with check (true);

drop policy if exists "pos_all_store_settings" on public.store_settings;
create policy "pos_all_store_settings" on public.store_settings for all using (true) with check (true);

drop policy if exists "pos_all_receipt_sequences" on public.receipt_sequences;
create policy "pos_all_receipt_sequences" on public.receipt_sequences for all using (true) with check (true);
