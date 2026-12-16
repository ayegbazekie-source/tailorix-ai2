# Tailorix AI Supabase setup

1. Open the SQL Editor in the Supabase project used by the frontend.
2. Run `schema.sql` from this folder. It creates `public.deconstructions`, owner-scoped row-level security policies, and the public `garment-uploads` bucket with per-user upload folders.
3. In Cloudflare Pages, configure these build-time variables:
   - `VITE_API_URL`: the Tailorix Intelligence Worker base URL.
   - `VITE_SUPABASE_URL`: the Supabase project URL.
   - `VITE_SUPABASE_ANON_KEY`: the Supabase publishable/anon key.
4. Redeploy the Pages project after changing environment variables. Vite embeds `VITE_*` variables during the build.

The frontend uploads images under `<authenticated-user-id>/<generated-file-name>`. The bucket is public so the backend can fetch the image URL for vision analysis. Database reads and inserts are restricted to the authenticated owner by RLS.
