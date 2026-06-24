-- Enable PostGIS for location-based queries
create extension if not exists postgis;

-- Therapists table
create table therapists (
  id uuid default gen_random_uuid() primary key,
  telegram_id bigint unique not null,
  telegram_username text,
  name text not null,
  gender text check (gender in ('male', 'female')) not null,
  profile_pic_url text,
  bio text,
  -- Pricing in multiple currencies
  price_usd numeric(10,2),
  price_inr numeric(10,2),
  price_eur numeric(10,2),
  price_gbp numeric(10,2),
  price_aed numeric(10,2),
  price_sgd numeric(10,2),
  price_myr numeric(10,2),
  price_thb numeric(10,2),
  price_jpy numeric(10,2),
  price_aud numeric(10,2),
  price_cad numeric(10,2),
  price_chf numeric(10,2),
  price_hkd numeric(10,2),
  price_sar numeric(10,2),
  price_qar numeric(10,2),
  price_kwd numeric(10,2),
  price_brl numeric(10,2),
  price_mxn numeric(10,2),
  price_php numeric(10,2),
  price_idr numeric(10,2),
  -- Live location (updated regularly)
  location geography(Point, 4326),
  location_updated_at timestamptz,
  is_available boolean default true,
  is_verified boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Index for fast geo queries
create index therapists_location_idx on therapists using gist(location);
create index therapists_gender_idx on therapists(gender);
create index therapists_available_idx on therapists(is_available);

-- Function to find nearby therapists with gender filter
create or replace function find_nearby_therapists(
  user_lat double precision,
  user_lng double precision,
  gender_filter text default null,
  page_offset int default 0,
  page_limit int default 20
)
returns table (
  id uuid,
  telegram_id bigint,
  telegram_username text,
  name text,
  gender text,
  profile_pic_url text,
  bio text,
  price_usd numeric,
  price_inr numeric,
  price_eur numeric,
  price_gbp numeric,
  price_aed numeric,
  price_sgd numeric,
  price_myr numeric,
  price_thb numeric,
  price_jpy numeric,
  price_aud numeric,
  price_cad numeric,
  price_chf numeric,
  price_hkd numeric,
  price_sar numeric,
  price_qar numeric,
  price_kwd numeric,
  price_brl numeric,
  price_mxn numeric,
  price_php numeric,
  price_idr numeric,
  distance_km double precision,
  is_available boolean
)
language sql
as $$
  select
    t.id,
    t.telegram_id,
    t.telegram_username,
    t.name,
    t.gender,
    t.profile_pic_url,
    t.bio,
    t.price_usd,
    t.price_inr,
    t.price_eur,
    t.price_gbp,
    t.price_aed,
    t.price_sgd,
    t.price_myr,
    t.price_thb,
    t.price_jpy,
    t.price_aud,
    t.price_cad,
    t.price_chf,
    t.price_hkd,
    t.price_sar,
    t.price_qar,
    t.price_kwd,
    t.price_brl,
    t.price_mxn,
    t.price_php,
    t.price_idr,
    round((st_distance(
      t.location::geography,
      st_point(user_lng, user_lat)::geography
    ) / 1000)::numeric, 2)::double precision as distance_km,
    t.is_available
  from therapists t
  where
    t.is_available = true
    and t.location is not null
    and t.location_updated_at > now() - interval '2 hours'
    and (gender_filter is null or t.gender = gender_filter)
  order by t.location <-> st_point(user_lng, user_lat)::geography
  limit page_limit
  offset page_offset;
$$;

-- RLS policies
alter table therapists enable row level security;

-- Anyone can read available therapists (bot handles auth)
create policy "Public read therapists"
  on therapists for select
  using (true);

-- Only service role can insert/update (bot uses service key)
create policy "Service role full access"
  on therapists for all
  using (auth.role() = 'service_role');
