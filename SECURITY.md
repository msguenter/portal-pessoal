# Segurança do Portal Pessoal

Este documento descreve os perfis de acesso, as regras de proteção dos dados e o estado conhecido dos controlos de segurança.

## Perfis e permissões

| Perfil | Acesso |
|---|---|
| Administrador | Acesso total a todos os módulos e gestão de utilizadores, perfis e permissões. |
| Gestor | Acesso integral a todos os projetos. Pode receber acesso a outros módulos através de permissões individuais. |
| Colaborador | Acesso apenas ao módulo Projetos. Consulta todos os projetos e pode alterar apenas informação operacional autorizada. |

A gestão de utilizadores e perfis é feita em **Configuração → Administração → Utilizadores** e está reservada a Administradores.

## Permissões dos Colaboradores em Projetos

Os Colaboradores podem consultar todos os projetos, mas não podem criar ou eliminar projetos, gerir atribuições, alterar dados estruturais ou gerir a equipa.

Podem alterar exclusivamente:

- **Projeto:** fase atual, estado e datas de início/fim.
- **Fases e prazos:** datas, prazo real, prorrogações e responsável técnico. O prazo contratual não pode ser alterado.
- **Especialidades:** estado, datas, responsável técnico e notas. Não podem ativar/desativar nem reestruturar especialidades.
- **Aprovações:** estado, datas de submissão/aprovação e notas. Não podem alterar a lista de aprovações aplicáveis.
- **Comunicações e atualizações:** criar registos operacionais e atualizar data, tipo, assunto, destinatário, responsável, observações de resolução e data de resolução. Não podem eliminar registos.

Não podem alterar identificação do projeto, código, contrato, designação, morada, coordenador, dados do requerente, estrutura de fases/especialidades/aprovações, dados financeiros, equipa ou atribuições.

## Aplicação técnica dos controlos

- O Supabase Row Level Security (RLS) é a camada de autorização principal para leitura e escrita.
- Triggers no PostgreSQL validam as colunas alteradas por Colaboradores. Esconder ou desativar controlos na interface não é considerado uma medida de segurança suficiente.
- Os endpoints administrativos validam a sessão e o perfil ativo de Administrador no servidor.
- A chave administrativa do Supabase (SUPABASE_SECRET_KEY ou SUPABASE_SERVICE_ROLE_KEY) só pode existir em variáveis server-side da Vercel. Nunca usar o prefixo NEXT_PUBLIC_ para segredos.
- O perfil is_active é verificado no middleware/proxy antes de permitir o acesso à aplicação.
- Os convites usam verificação server-side de token_hash na rota /auth/confirm, evitando depender de um PKCE verifier iniciado noutro contexto de browser.

## Palavras-passe e autenticação

- A alteração direta de palavras-passe por um Administrador está disponível na gestão de utilizadores.
- A operação exige uma palavra-passe com pelo menos 12 caracteres e confirmação.
- As palavras-passe nunca são guardadas na tabela de auditoria.
- A autenticação e os convites são geridos pelo Supabase Auth.
- A autenticação de dois fatores (2FA) foi deliberadamente adiada.

## Sessões — ponto por concluir

A política acordada é terminar a sessão após 8 horas de inatividade. **A implementação atual do proxy valida a sessão e o estado ativo do perfil, mas não implementa ainda um temporizador de inatividade de 8 horas.** A gestão de utilizadores também ainda não revoga explicitamente todas as sessões existentes quando um Administrador desativa um utilizador ou altera o seu perfil/permissões. Estes dois controlos devem ser concluídos antes de se considerar a política de sessões totalmente implementada.

## Migrações e publicação

1. Aplicar alterações de schema e políticas primeiro no Supabase Dev.
2. Registar cada alteração em supabase/migrations/.
3. Testar permissões com cada perfil no ambiente Preview.
4. Promover as migrations para Supabase Production apenas como parte de uma release aprovada.
5. Nunca publicar em Production nem aplicar migrations em Production sem autorização explícita.
