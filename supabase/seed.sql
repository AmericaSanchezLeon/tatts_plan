-- Carga los tatuajes que venían de Notion a tu cuenta.
-- 1) Entra primero a la app con tu correo (eso crea tu usuario).
-- 2) Cambia TU_CORREO abajo y corre esto en Supabase → SQL Editor.
do $$
declare uid uuid := (select id from auth.users where email = 'TU_CORREO');
begin
  if uid is null then raise exception 'No existe ese usuario: entra primero a la app con ese correo'; end if;
  insert into public.tattoos (owner, artist, country, city, part, idea, status, currency, notes) values
    (uid, 'Ryuji', 'Japón', 'Kioto', 'Blast over brazo derecho', 'Dizzy eyes', 'hecho', 'JPY', 'Mandar mensaje a ver cuándo tiene espacio'),
    (uid, 'Lipne', 'Austria', 'Viena', '', 'George Miyazaki', 'hecho', 'EUR', null),
    (uid, 'Jojovil', 'Canadá', 'Vancouver', '', 'Caritas de michis', 'idea', 'CAD', null),
    (uid, 'Santiago Sama', 'España', 'Madrid', 'Blastover toda la pierna izquierda', '', 'idea', 'EUR', null),
    (uid, 'Alfred Almaraz', 'México', 'CDMX', 'Pierna derecha', 'Terminar tentáculos de pulpo glitch verde/morado abrazando el barco', 'hecho', 'MXN', null),
    (uid, 'Jenn tattoo', 'México', 'CDMX', 'Pecho', 'Linework para remarcar las letras del pecho', 'hecho', 'MXN', null),
    (uid, 'Alfred Almaraz', 'México', 'CDMX', 'Pantorrilla derecha', 'Línea en la pierna que una la flor del pie con la frase del muslo', 'hecho', 'MXN', null),
    (uid, 'Veneno ink', '', '', 'Cover up moño espalda', 'Estrella con halo CMYK', 'espera', 'MXN', null),
    (uid, 'Riccie otom', '', '', 'Espalda', 'Fix back', 'idea', 'MXN', null),
    (uid, 'Liblikas tattoo', '', '', 'Pierna', '', 'idea', 'MXN', null);
end $$;
