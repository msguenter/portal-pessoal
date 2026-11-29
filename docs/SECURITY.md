# Segurança e gestão de acessos — Portal Pessoal

**Versão:** 1.0  
**Data:** 29 de novembro de 2026  
**Estado:** Requisitos funcionais aprovados; implementação pendente.

Este documento regista o modelo de autenticação, autorização e segurança aprovado para o Portal Pessoal. É a referência funcional para o desenvolvimento e os testes. A inclusão deste documento no repositório **não significa que os controlos descritos já estejam implementados**.

## 1. Objetivo

Permitir a utilização do Portal Pessoal por vários utilizadores, garantindo que cada pessoa acede apenas aos módulos, projetos e informações para os quais tem autorização. A segurança deve ser aplicada no frontend, backend, APIs e base de dados Supabase.

## 2. Perfis de utilizador

Existem três perfis: Administrador, Gestor e Colaborador. Não existe perfil de consulta.

### 2.1. Administrador (Adm)

Tem acesso total ao portal. Pode consultar, criar, editar e eliminar dados em todos os módulos e projetos; gerir atribuições; criar e gerir contas; definir perfis; conceder ou retirar acessos a módulos; consultar e revogar sessões de qualquer utilizador; e consultar a auditoria.

### 2.2. Gestor

Tem acesso integral ao módulo Projetos por defeito, mesmo sem associação individual a cada projeto.

Pode consultar, criar, editar e eliminar qualquer projeto e os respetivos registos; atribuir e remover Gestores e Colaboradores de qualquer projeto; e receber acesso integral a outros módulos mediante autorização individual do Administrador.

Os acessos adicionais são configurados por utilizador. Exemplo: um Gestor pode ter Projetos + Saúde e outro Projetos + Finanças. O Gestor não pode gerir contas, perfis ou permissões.

### 2.3. Colaborador

Tem acesso exclusivamente ao módulo Projetos e apenas aos projetos aos quais está atribuído.

Pode consultar e editar todos os dados desses projetos, incluindo fases, prazos, especialidades, aprovações e comunicações, e pode criar, editar e eliminar registos dentro deles.

Não pode criar ou eliminar projetos, gerir atribuições, gerir contas/perfis/permissões, consultar a lista global de utilizadores ou aceder a outros projetos/módulos.

## 3. Matriz de permissões

| Operação | Administrador | Gestor | Colaborador |
|---|---|---|---|
| Acesso a Projetos | Todos | Todos | Apenas atribuídos |
| Criar projetos | Sim | Sim | Não |
| Editar projetos | Sim | Sim | Apenas atribuídos |
| Eliminar projetos | Sim | Sim | Não |
| Criar/editar/eliminar registos no projeto | Sim | Sim | Apenas atribuídos |
| Gerir atribuições | Sim | Sim | Não |
| Gerir utilizadores | Sim | Não | Não |
| Gerir perfis e permissões | Sim | Não | Não |
| Acesso a outros módulos | Todos | Por concessão individual | Nenhum |
| Consultar auditoria | Sim | Não | Não |

O acesso adicional de um Gestor a outro módulo é sempre integral: consulta, criação, edição e eliminação.

## 4. Autenticação e criação de contas

- Cada utilizador tem credenciais próprias, através de email e palavra-passe.
- Não existe registo público.
- Apenas Administradores podem criar utilizadores.
- A criação de conta gera um convite por email para o utilizador definir a palavra-passe.
- Os convites têm validade limitada.
- A recuperação de palavra-passe é feita por email.
- Convites e operações de gestão de contas são executados no servidor.
- Chaves privilegiadas nunca podem ser expostas ao browser.

## 5. Gestão de utilizadores

Apenas o Administrador pode criar utilizadores, alterar perfis, conceder ou retirar acessos adicionais a módulos, desativar/reativar contas e eliminar definitivamente contas sem atividade.

- Utilizadores com histórico não podem ser eliminados definitivamente; apenas desativados.
- Contas desativadas perdem imediatamente o acesso.
- Registos e referências históricas são preservados.
- Alterações de perfil produzem efeitos imediatos, sem apagar atribuições ou histórico.
- Ao passar de Colaborador para Gestor, o utilizador passa a ter acesso integral a todos os projetos. O acesso a outros módulos continua dependente de concessão individual.

## 6. Atribuições a projetos

- Um projeto pode ter vários Gestores e vários Colaboradores.
- Um utilizador pode estar associado a vários projetos.
- Administradores e Gestores podem atribuir/remover utilizadores de qualquer projeto.
- Colaboradores não podem gerir atribuições.
- Gestores acedem a todos os projetos, mesmo sem atribuição individual.
- Colaboradores acedem apenas aos projetos a que estão atribuídos.

## 7. Sessões e dispositivos

- Uma sessão expira após 8 horas de inatividade.
- Depois de terminar sessão, é necessário autenticar novamente.
- São permitidas várias sessões/dispositivos em simultâneo.
- O utilizador pode consultar as próprias sessões e terminar sessões noutros dispositivos.
- O Administrador pode consultar e revogar sessões de qualquer utilizador.
- A desativação de uma conta revoga todas as sessões.
- Alterações de permissões devem provocar a revogação das sessões existentes, conforme a regra aprovada.
- O limite de inatividade deve ser aplicado efetivamente no servidor, não apenas na interface.

## 8. Proteção contra tentativas de acesso

- Bloqueio temporário após 5 tentativas consecutivas de autenticação falhadas.
- Aumento progressivo do tempo de bloqueio em caso de repetição.
- Registo das tentativas falhadas para auditoria.
- Mensagens de erro genéricas, sem revelar se um email está registado.

## 9. Autenticação de dois fatores

A autenticação de dois fatores (2FA) fica fora desta primeira implementação e poderá ser considerada futuramente.

## 10. Registo de auditoria

Implementar um registo centralizado, acessível apenas ao Administrador e sem possibilidade de edição ou eliminação através do portal.

Registar, pelo menos:
- Criação, edição e eliminação de projetos.
- Alterações de fases, prazos, especialidades, aprovações e comunicações.
- Criação, edição e eliminação de registos.
- Atribuição e remoção de utilizadores de projetos.
- Criação, alteração, desativação e reativação de contas.
- Alterações de perfis e permissões.
- Operações relevantes de autenticação e segurança.

Cada evento deve incluir, quando aplicável, o utilizador responsável, tipo de operação, entidade/registo afetado, data/hora e informação suficiente para identificar a alteração.

## 11. Segurança da base de dados e APIs

- Aplicar políticas RLS no Supabase a todas as tabelas expostas.
- Validar autorizações no servidor e na base de dados.
- Identificar o utilizador autenticado com `auth.uid()`.
- Nunca confiar apenas em menus ou botões escondidos no frontend.
- Manter chaves privilegiadas exclusivamente no servidor.
- Proteger APIs contra pedidos não autorizados.
- Confirmar operações destrutivas.
- Registar alterações sensíveis na auditoria.
- Garantir que consultas e operações relacionadas não permitem contornar as permissões.

## 12. Assistente IA

O assistente integrado no portal é exclusivamente de leitura e respeita as permissões do utilizador autenticado:

- Administrador: consulta todos os projetos e módulos.
- Gestor: consulta todos os projetos e os módulos adicionais autorizados.
- Colaborador: consulta apenas os projetos a que está atribuído.

O assistente não pode criar, editar ou eliminar dados. Todas as ferramentas internas e consultas à base de dados devem aplicar as mesmas regras de autorização; não pode existir forma de contornar permissões através de perguntas ao assistente.

## 13. Notificações internas

As notificações são apresentadas apenas dentro do portal, com estados de lida/não lida, para acontecimentos relevantes, incluindo atribuições, remoções, alterações importantes nos projetos acessíveis, convites e alterações relevantes ao estado da conta.

Não implementar notificações por email nesta fase. Os emails ficam reservados para convites e recuperação de palavra-passe.

## 14. Visibilidade dos utilizadores

- Colaboradores podem consultar os nomes dos Gestores e Colaboradores associados aos mesmos projetos.
- Não podem consultar a lista global de utilizadores.
- Não podem consultar informações de outros projetos.
- Gestores e Administradores têm visibilidade compatível com as respetivas permissões.

## 15. Estratégia de implementação e validação

1. Verificar o estado atual do código, das bases de dados Dev/Prod e das configurações da Vercel.
2. Rever o modelo atual de dados, incluindo a tabela `equipa` e as referências existentes.
3. Definir o modelo de autenticação e as relações entre contas autenticadas, perfis e projetos.
4. Implementar gestão de utilizadores e convites.
5. Implementar permissões e políticas RLS.
6. Proteger APIs e operações do backend.
7. Implementar sessões, revogação e recuperação de palavra-passe.
8. Implementar auditoria.
9. Adaptar o assistente IA às permissões.
10. Implementar notificações internas.
11. Executar testes funcionais e de segurança com contas de cada perfil.
12. Comparar Dev e Prod e preparar backup/rollback antes de qualquer publicação.

## 16. Regras de publicação

- Desenvolver e testar primeiro em Dev.
- Versionar migrações da base de dados no GitHub.
- Comparar Dev e Prod antes da publicação.
- Preparar backup e plano de rollback.
- Não publicar em Production sem autorização explícita.

---

**Este documento é a referência funcional aprovada para a implementação do modelo de segurança e gestão de acessos do Portal Pessoal.**
