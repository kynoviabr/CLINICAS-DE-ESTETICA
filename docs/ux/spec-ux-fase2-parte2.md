# Especificação: UX Fase 2, parte 2 (novidades, acessos e limpeza)

Continua a [spec da Fase 2](spec-ux-fase2.md). A parte 1 (listas paginadas e Meu dia no banco) entrou no PR 167. Esta parte entrega o resto, num PR só.

## 0. O que mudou desde a spec da Fase 2
- **Cores hex:** caíram de 28 para **17 arquivos `.tsx`** (25 ocorrências). Quase todas estão em 3 arquivos: `BrandingContext` (9), `SettingsPage` (6) e `SignaturePad` (3).
- **Meu dia no banco:** já entregue no PR 167. Sai desta parte.
- **Queda após o login (PR 168):** os dois sinos da barra lateral abriam o mesmo canal de tempo real. A lição é que todo canal novo (como o das novidades) precisa de nome único por componente.
- **"Novo lead" na busca:** o CRM ainda não abre o cadastro por `?openNew=1`. A busca já abre agendamento, paciente e proposta assim.

## 1. Novidades desde a última olhada
- **Ponto no menu:** em **Agenda** e **CRM**, quando entrou algo novo desde a última vez que a pessoa abriu a tela.
  - **Agenda:** agendamentos criados por outra pessoa, pelo link público ou pela Aura.
  - **CRM:** leads novos.
- **Faixa no topo da tela:** ao abrir Agenda ou CRM, mostra por exemplo "3 agendamentos novos desde ontem às 18:40", com o link "Ver", que filtra os novos. A faixa some ao ser fechada ou quando a pessoa sai da tela.
- **Quem vê o quê:**

  | Área | Quem vê | Observação |
  |---|---|---|
  | Agenda | admin, recepção e profissional | o profissional vê só os próprios agendamentos |
  | CRM | admin, recepção e vendas | — |

- **Atualização:** junto com o sino, a cada 60 s e quando a janela volta ao foco. Sem canal de tempo real (ver H2).
- **Primeira vez:** quem nunca abriu a tela não vê ponto. A "última olhada" começa a contar no primeiro acesso (ver H3).

## 2. Registro de acessos (LGPD)
- **Na aba que já existe (`AccessLogList`):**
  - filtro por tipo (ficha, anamnese, fotos, contratos, arquivos), por pessoa da equipe e por período;
  - paginação no banco, com a tabela padrão (`DataTable`);
  - **Exportar CSV**, só para admin. O arquivo sai com o filtro aplicado, datas no formato dd/MM/yyyy HH:mm e separador `;`, para abrir direto no Excel.
- **No Prontuário:** o link "Quem acessou", ao lado do alerta, abre essa aba já filtrada pela paciente. Só o admin vê o link.
- **Limite da exportação:** até 5.000 linhas por arquivo (ver H4).

## 3. Cores hex → tokens
- **Os 17 arquivos:** cada hex vira um token do tema (`primary`, `success`, `warning`, `destructive`, `muted`…) ou uma variável nova em `index.css`, se a cor for da marca.
- **`BrandingContext`:** as cores padrão da marca saem do código e viram variáveis de `index.css`. As cores escolhidas pela clínica continuam vindo do banco.
- **Exceções:**
  - PDFs, e-mails e a cor do traço da assinatura (`SignaturePad`, que desenha num canvas);
  - a meta `theme-color` do `index.html`.
- **Regra de lint:** o ESLint passa a dar **erro** com hex novo em `.tsx`, exceto nos arquivos da lista de exceções.

## 4. Pontas da Fase 1
- **"Novo lead" na busca:** o CRM abre o cadastro de lead com `?openNew=1`, e a busca ganha a ação "Novo lead" (admin, recepção e vendas).
- **Status crus restantes:** varrer as telas e passar a usar `StatusBadge` e `statusLabels`. Já se sabe de:
  - Contratos: o `processStatusMap` vira `statusLabels`;
  - Financeiro;
  - Meu dia, que tem um `statusLabel` próprio.
- **Lista vazia com ação:** usar `PageState kind="empty"`, com o botão de criar, em Agenda, CRM, Conversas e Avaliações. As 6 listas da tabela padrão já têm.
- **Avisos na tela inicial:** Dashboard e Meu dia mostram os mesmos avisos do sino (`clinic_alerts`), em cartões no topo. Cada cartão leva à tela do aviso.

## 5. Parte técnica
- **Migração nova:**
  - tabela `user_seen` (`user_id`, `clinic_id`, `area`, `seen_at`), com chave em (`user_id`, `clinic_id`, `area`). O RLS deixa cada pessoa ler só as próprias linhas, e a gravação é só por função;
  - funções `mark_seen(area)` e `whats_new()`, que devolve `{agenda, crm, desde}` respeitando o perfil;
  - função `access_log_list(filtros, limite, offset)`, que devolve `{total, rows}`, só para admin e para a clínica de quem chama. A exportação reusa a mesma função com limite de 5.000.
  - Todas as funções são SECURITY DEFINER, com `search_path = ''` e executáveis só por authenticated.
- **Testes de banco:** perfil certo, perfil errado, outra clínica e anon, em cada função. O profissional vê só os próprios agendamentos novos. Quem não é admin não lê o registro de acessos.
- **Testes unitários:**
  - montagem do CSV: escape de `;` e aspas, e datas no formato brasileiro;
  - texto da faixa ("1 agendamento novo" ou "3 agendamentos novos desde…");
  - regra de lint de hex (um arquivo com hex falha, uma exceção passa).
- **Checagens:** typecheck, vitest, eslint (com a regra nova), build e todos os testes de banco num banco limpo.

## 6. Decisões (fechadas em 11/12/2026, todas pela recomendação)

| # | Pergunta | Decisão |
|---|---|---|
| H1 | Um PR ou dois? | **Um PR.** As partes são pequenas e independentes, e a revisão fica num lugar só. |
| H2 | Novidades: tempo real ou consulta a cada 60 s? | **A cada 60 s**, junto com o sino. Evita mais um canal de tempo real (causa da queda do PR 168) e basta para o uso. |
| H3 | Quem nunca abriu a tela vê tudo como novo? | **Não.** Começa a contar no primeiro acesso, para não aparecer "230 novos" no primeiro dia. |
| H4 | Limite do CSV de acessos | **5.000 linhas.** Acima disso, a tela pede para filtrar por período. |
| H5 | Regra de hex: erro ou aviso? | **Erro**, depois de limpar os 17 arquivos, para não voltar a crescer. |
