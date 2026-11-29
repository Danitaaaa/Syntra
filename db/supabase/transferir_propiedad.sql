-- Supabase (SQL Editor): el propietario deja a otro integrante como propietario y sale del proyecto.
-- gestionar_miembro no lo permite (no da de alta propietarios ni da de baja al propietario),
-- por eso va en una función aparte y todo en un solo paso: el proyecto nunca queda sin propietario.
create or replace function public.transferir_propiedad(p_id uuid, p_mail text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_nuevo text := lower(trim(p_mail));
  v_yo text := public.mi_mail();
begin
  if public.rol_en(p_id) is distinct from 'propietario' then raise exception 'SIN_PERMISO'; end if;
  if v_nuevo = v_yo then raise exception 'SIN_PERMISO'; end if;

  -- El nuevo propietario tiene que ser integrante activo que ya se unió (no una invitación pendiente).
  update public.miembros_remotos set rol = 'propietario'
   where id_remoto = p_id and mail = v_nuevo and activo and unido_en is not null;
  if not found then raise exception 'NO_INVITADO'; end if;

  -- El propietario anterior queda como editor dado de baja y suelta sus bloqueos.
  update public.miembros_remotos set rol = 'editor', activo = false
   where id_remoto = p_id and mail = v_yo;
  delete from public.bloqueos where id_remoto = p_id and mail = v_yo;
end $$;

grant execute on function public.transferir_propiedad(uuid, text) to authenticated;
