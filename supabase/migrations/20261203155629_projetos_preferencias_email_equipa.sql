-- Preferências de envio dos relatórios ARCOS por pessoa.
-- A equipa interna mantém o comportamento atual por omissão; contactos externos
-- ficam desmarcados até serem explicitamente incluídos pelo Administrador/Gestor.
alter table public.equipa
  add column if not exists enviar_mail_diario boolean not null default true,
  add column if not exists enviar_mail_avulso boolean not null default true;

alter table public.projeto_contactos_externos
  add column if not exists enviar_mail_diario boolean not null default false,
  add column if not exists enviar_mail_avulso boolean not null default false;

comment on column public.equipa.enviar_mail_diario is 'Inclui esta pessoa nos relatórios ARCOS automáticos.';
comment on column public.equipa.enviar_mail_avulso is 'Inclui esta pessoa nos envios manuais ARCOS.';
comment on column public.projeto_contactos_externos.enviar_mail_diario is 'Inclui este contacto externo nos relatórios ARCOS automáticos.';
comment on column public.projeto_contactos_externos.enviar_mail_avulso is 'Inclui este contacto externo nos envios manuais ARCOS.';
