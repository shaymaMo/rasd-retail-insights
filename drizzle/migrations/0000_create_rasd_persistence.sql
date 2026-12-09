CREATE TABLE public.stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash text NOT NULL UNIQUE,
  name text NOT NULL DEFAULT 'متجري',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.data_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'saving', 'approved')),
  mode text NOT NULL DEFAULT 'separate' CHECK (mode IN ('separate', 'workbook')),
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  capabilities jsonb,
  quality_status jsonb,
  sales_rows integer,
  inventory_rows integer,
  products_count integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz
);
CREATE INDEX data_imports_store_created_idx ON public.data_imports (store_id, created_at DESC);

CREATE TABLE public.import_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  import_id uuid NOT NULL REFERENCES public.data_imports(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_type text NOT NULL CHECK (file_type IN ('CSV', 'Excel')),
  size_bytes bigint NOT NULL,
  storage_path text NOT NULL UNIQUE,
  stored boolean NOT NULL DEFAULT false,
  used_as text CHECK (used_as IN ('sales', 'inventory', 'workbook')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX import_files_import_idx ON public.import_files (import_id);
CREATE INDEX import_files_store_idx ON public.import_files (store_id);

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  import_id uuid NOT NULL REFERENCES public.data_imports(id) ON DELETE CASCADE,
  position integer NOT NULL,
  product_key text NOT NULL,
  sku text,
  name text,
  display_name text,
  UNIQUE (import_id, product_key)
);
CREATE INDEX products_import_position_idx ON public.products (import_id, position);
CREATE INDEX products_store_idx ON public.products (store_id);

CREATE TABLE public.sales_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  import_id uuid NOT NULL REFERENCES public.data_imports(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  position integer NOT NULL,
  source_row integer NOT NULL,
  sku text,
  product_name text,
  quantity double precision NOT NULL,
  unit_price double precision NOT NULL,
  unit_cost double precision,
  line_total double precision NOT NULL,
  sale_date date NOT NULL,
  invoice_id text
);
CREATE INDEX sales_records_import_position_idx ON public.sales_records (import_id, position);
CREATE INDEX sales_records_product_idx ON public.sales_records (product_id);
CREATE INDEX sales_records_store_date_idx ON public.sales_records (store_id, sale_date);

CREATE TABLE public.inventory_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  import_id uuid NOT NULL REFERENCES public.data_imports(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  position integer NOT NULL,
  source_row integer NOT NULL,
  sku text,
  product_name text,
  stock_quantity double precision NOT NULL,
  unit_cost double precision,
  reorder_level double precision
);
CREATE INDEX inventory_records_import_position_idx ON public.inventory_records (import_id, position);
CREATE INDEX inventory_records_product_idx ON public.inventory_records (product_id);
CREATE INDEX inventory_records_store_idx ON public.inventory_records (store_id);

CREATE TABLE public.quality_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  import_id uuid NOT NULL REFERENCES public.data_imports(id) ON DELETE CASCADE,
  position integer NOT NULL,
  level text NOT NULL CHECK (level IN ('error', 'warning', 'note')),
  dataset text CHECK (dataset IN ('sales', 'inventory')),
  issue_code text,
  title text NOT NULL,
  location text,
  impact text,
  fix text
);
CREATE INDEX quality_issues_import_position_idx ON public.quality_issues (import_id, position);
CREATE INDEX quality_issues_store_idx ON public.quality_issues (store_id);

-- No sign-in yet: only the app server (service role) reaches these tables, and it
-- scopes every request to the store whose private key the browser presents.
GRANT ALL ON public.stores, public.data_imports, public.import_files, public.products,
  public.sales_records, public.inventory_records, public.quality_issues TO service_role;

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.import_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quality_issues ENABLE ROW LEVEL SECURITY;