# Tattoo Plans

Tracker personal de tatuajes: tatuador, Instagram, país/ciudad, parte del cuerpo, idea, presupuesto, cuándo hacerlo, estado, fotos de referencia, metas y un mapa de dónde ya te tatuaste.

Hecho con Vite (JS sin framework) + Supabase (login por correo, base de datos y fotos).

## Configurar

1. En tu proyecto de Supabase → **SQL Editor**, corre `supabase/migrations/20261130000000_init.sql`.
2. **Authentication → URL Configuration**: agrega la URL donde vas a abrir la app (ej. `http://localhost:5173` y tu dominio) en *Redirect URLs*.
3. Copia `.env.example` a `.env` y llena `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (Project Settings → API).
4. `npm install` y `npm run dev`.
5. Entra con tu correo (te llega un link). Para cargar tus tatuajes de Notion, edita el correo en `supabase/seed.sql` y córrelo en el SQL Editor.

## Notas

- Cada persona solo ve y edita sus propios tatuajes (Row Level Security).
- Las fotos van al bucket `tattoo-photos`. Es de lectura pública por URL (rutas con IDs aleatorios); solo tú puedes subir o borrar.
- El mapa usa `public/world.json` (Natural Earth 1:110m vía `world-atlas`), sin servicios externos.

## Deploy

`npm run build` genera `dist/`. Funciona en Vercel, Netlify o Cloudflare Pages; configura las mismas dos variables `VITE_SUPABASE_*` ahí.
