import Link from "next/link";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="rounded-xl border border-slate-300 bg-white p-5">
    <h2 className="text-base font-bold text-slate-900">{title}</h2>
    <div className="mt-3 space-y-2 text-sm leading-6 text-slate-700">{children}</div>
  </section>
);

export default function TutorialProjetosPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-600">ARCOS · Ajuda</div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Tutorial de utilização do módulo Projetos</h1>
          <p className="mt-1 text-sm text-slate-500">Guia rápido para consultar, atualizar e acompanhar os projetos.</p>
        </div>
        <Link href="/projetos" className="rounded-lg border border-slate-400 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">Voltar aos projetos</Link>
      </div>

      <Section title="1. Consultar a carteira de projetos">
        <ul className="list-disc space-y-1 pl-5">
          <li>A página inicial apresenta a lista de projetos a que tem acesso.</li>
          <li>Use a pesquisa para localizar por código, designação, coordenador ou dono de obra.</li>
          <li>Use os filtros de estado, fase, coordenador e entidade onde o processo se encontra para reduzir a lista.</li>
          <li>Em Colunas, escolha que informação pretende ver na tabela. A preferência fica guardada neste navegador.</li>
          <li>Selecione um projeto para abrir a respetiva ficha e consultar ou editar os seus dados.</li>
        </ul>
      </Section>

      <Section title="2. Criar ou importar um projeto">
        <ul className="list-disc space-y-1 pl-5">
          <li>Para criar manualmente, use Novo Projeto e preencha os dados principais, incluindo código, designação, coordenador e data de início.</li>
          <li>Associe um requerente existente ou introduza os dados de um novo requerente.</li>
          <li>Para importar, utilize a opção de importação Excel e selecione o ficheiro no formato de projeto suportado.</li>
          <li>A importação utiliza o código do projeto para identificar o registo. Ao reimportar, alguns dados auxiliares são atualizados a partir do ficheiro; reveja sempre a ficha depois da operação.</li>
          <li>Os responsáveis definidos para as fases são preservados quando o projeto é reimportado.</li>
        </ul>
      </Section>

      <Section title="3. Trabalhar na ficha do projeto">
        <ul className="list-disc space-y-1 pl-5">
          <li>Na ficha, confirme os dados gerais, estado, fase atual, coordenador e informação do requerente.</li>
          <li>Na área de planeamento, acompanhe fases e prazos contratuais, trabalhos/especialidades, aprovações e tarefas.</li>
          <li>Associe responsáveis internos ou contactos externos aos elementos aplicáveis e mantenha datas e estados atualizados.</li>
          <li>Registe comunicações, ocorrências e outros elementos de acompanhamento na área correspondente.</li>
          <li>Depois de alterar dados, confirme que a informação ficou guardada antes de sair da ficha.</li>
        </ul>
      </Section>

      <Section title="4. Acompanhar prazos e pendências">
        <ul className="list-disc space-y-1 pl-5">
          <li>Atualize a fase atual do projeto sempre que houver mudança de etapa.</li>
          <li>Preencha datas de início, fim e eventuais prorrogações para que as previsões de entrega sejam coerentes.</li>
          <li>Consulte os indicadores e a vista de gestão para acompanhar a carteira, os prazos e os pontos que exigem atenção.</li>
          <li>Use os filtros da lista para identificar rapidamente projetos por estado, fase ou coordenador.</li>
        </ul>
      </Section>

      <Section title="5. Bloqueios & Decisões">
        <p>Use esta aba para registar e acompanhar situações que impedem o avanço normal do projeto ou decisões que ainda precisam de ser tomadas. O objetivo é dar visibilidade ao que está a travar o trabalho, ao impacto no projeto, a quem deve atuar e à próxima ação para resolver a situação.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Bloqueio / Impedimento:</strong> uma situação concreta que impede ou condiciona a execução, por exemplo, informação em falta, uma validação externa por receber, uma incompatibilidade técnica ou a impossibilidade de avançar para a etapa seguinte.</li>
          <li><strong>Decisão pendente:</strong> uma escolha ou orientação necessária para prosseguir, por exemplo, uma definição a obter do Dono de Obra, uma opção técnica por aprovar ou uma orientação de uma entidade.</li>
          <li><strong>Título e descrição:</strong> identifique o assunto de forma clara e explique o que aconteceu, o que falta ou que decisão é necessária.</li>
          <li><strong>Impacto no projeto:</strong> indique as consequências conhecidas, nomeadamente em prazo, custo ou entregáveis. Se ainda não houver impacto quantificável, descreva o risco ou a dependência.</li>
          <li><strong>Responsável pela resolução:</strong> atribua a alguém da equipa interna que ficará encarregado de acompanhar a resolução. Se ainda não estiver definido, deixe como “Por atribuir”.</li>
          <li><strong>Data limite:</strong> registe a data pretendida para resolver o assunto ou obter a decisão.</li>
          <li><strong>Plano de recuperação / Próxima ação:</strong> descreva o passo concreto para desbloquear a situação, incluindo o contacto, validação ou ação a realizar.</li>
        </ul>
        <p><strong>Acompanhar o estado:</strong> os registos podem passar por Aberto, Em análise, Em resolução, Resolvido ou Cancelado. Enquanto estiverem ativos, aparecem na lista principal. Quando forem marcados como Resolvido ou Cancelado, passam para o Histórico, mantendo o registo para consulta.</p>
        <p><strong>Quando utilizar:</strong> registe aqui impedimentos e decisões que mereçam acompanhamento explícito. Use a aba Comunicações para guardar o histórico de emails, reuniões e outras trocas de informação; use Bloqueios & Decisões para controlar o assunto que exige atuação, o seu impacto, o responsável e a próxima ação. Uma comunicação pode originar um bloqueio ou uma decisão pendente, mas são registos com finalidades diferentes.</p>
        <p><strong>Permissões:</strong> todos os perfis com acesso ao projeto podem consultar os registos e criar uma ocorrência. A gestão do tipo e do estado está reservada a Administradores e Gestores; Colaboradores não alteram esses campos.</p>
      </Section>

      <Section title="6. Data Quality">
        <p>Administradores, Gestores e Colaboradores podem abrir Data Quality para identificar campos em falta. A página agrupa ocorrências por responsáveis e datas, permite filtrar por projeto/categoria e inclui uma ligação direta ao registo a corrigir.</p>
        <p>As regras completas estão descritas na própria página Data Quality. A análise não altera os dados automaticamente.</p>
      </Section>

      <Section title="7. Perfis de acesso">
        <p>O acesso ao Portal Pessoal depende do perfil atribuído a cada usuário. No módulo Arcos, os perfis determinam quais projetos podem ser consultados e quais operações de gestão estão disponíveis.</p>
        <div className="overflow-x-auto rounded-lg border border-slate-300">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="border-b border-slate-300 px-3 py-3">Perfil</th>
                <th className="border-b border-slate-300 px-3 py-3">Projetos (Arcos)</th>
                <th className="border-b border-slate-300 px-3 py-3">Gestão e administração</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <th className="px-3 py-3 align-top font-semibold text-slate-900">Administrador</th>
                <td className="px-3 py-3 align-top">Acesso a todos os projetos, com consulta e edição.</td>
                <td className="px-3 py-3 align-top">Acesso completo, incluindo Data Quality, Contactos externos, gestão de usuários e Configuração.</td>
              </tr>
              <tr>
                <th className="px-3 py-3 align-top font-semibold text-slate-900">Gestor</th>
                <td className="px-3 py-3 align-top">Acesso a todos os projetos, mesmo sem associação individual, com consulta e edição.</td>
                <td className="px-3 py-3 align-top">Acesso a Data Quality e Contactos externos. Pode aceder à área Contas para eliminar contas não administrativas, mas não à Configuração administrativa.</td>
              </tr>
              <tr>
                <th className="px-3 py-3 align-top font-semibold text-slate-900">Colaborador</th>
                <td className="px-3 py-3 align-top">Apenas aos projetos que lhe forem atribuídos, com acesso de consulta e edição no âmbito do projeto.</td>
                <td className="px-3 py-3 align-top">Pode consultar todos os projetos e aceder a Data Quality. Não gere usuários, atribuições ou Contactos externos.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p><strong>Nota:</strong> O Gestor recebe acesso ao módulo Projetos por padrão. O Administrador pode conceder-lhe acesso adicional a cada módulo pessoal na tela Configuração → Gestão de usuário. O Colaborador pode consultar todos os projetos, mantendo as restrições de alteração definidas para o seu perfil.</p>
      </Section>

      <Section title="8. Usuários e Contactos externos: qual é a diferença?">
        <p><strong>Usuários</strong> são as pessoas que têm uma conta de acesso ao Portal Pessoal. Cada usuário tem email e credenciais próprias, um perfil (Administrador, Gestor ou Colaborador) e permissões que determinam as áreas e operações a que pode aceder. A gestão de usuários permite convidar pessoas, definir o perfil, ativar ou desativar a conta e, conforme as permissões, gerir o acesso.</p>
        <p><strong>Contactos externos</strong> são pessoas ou entidades registadas num diretório de apoio aos projetos, que não precisam de ter uma conta no Portal. O registo inclui nome, email e, opcionalmente, empresa. Os contactos ativos ficam disponíveis nos campos de Responsável dos projetos e podem receber emails individuais enviados pelo coordenador.</p>
        <div className="rounded-lg border border-slate-300 bg-slate-100 p-3">
          <p><strong>Em resumo:</strong> criar um usuário concede uma identidade de acesso ao Portal, sujeita a um perfil e às respetivas permissões. Criar um contacto externo apenas disponibiliza os seus dados para associação e comunicação no contexto dos projetos; não cria credenciais nem concede acesso ao Portal.</p>
        </div>
        <p>Uma mesma pessoa pode, se necessário, existir nas duas listas: como usuário, para entrar no Portal, e como contacto externo, para ser selecionada como responsável ou destinatária de comunicações num projeto.</p>
      </Section>

      <Section title="9. Boas práticas">
        <ul className="list-disc space-y-1 pl-5">
          <li>Mantenha o código e a designação do projeto consistentes.</li>
          <li>Atualize o estado e a fase atual quando ocorrerem alterações relevantes.</li>
          <li>Associe sempre um responsável aos elementos aplicáveis.</li>
          <li>Preencha as datas correspondentes ao estado real do trabalho.</li>
          <li>Após importar um Excel, reveja a ficha e execute a análise Data Quality, quando tiver acesso.</li>
          <li>Utilize apenas os dados e projetos a que o seu perfil permite aceder.</li>
        </ul>
      </Section>

      <div className="flex flex-wrap gap-3">
        <Link href="/projetos" className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">Abrir lista de projetos</Link>
        <Link href="/projetos/data-quality" className="rounded-lg border border-slate-400 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">Abrir Data Quality</Link>
      </div>
    </div>
  );
}
