# Especificação: UX Fase 2 (listas, novidades e limpeza)

Origem: docs/ux/modernizacao-ux-cx.md §3, Fase 2. Escopo: só o sistema das clínicas.

## 0. O que mudou desde o plano
- **"Quem acessou" já existe.** A ficha do paciente tem a aba "Registro de acessos" (`AccessLogList`), que lê ficha, anamnese, fotos, contratos e arquivos. Nesta fase ela só ganha filtros e o atalho no Prontuário (§3).
- **Achado novo:** a lista de **Pacientes busca só os 100 primeiros** (`PatientsPage`, `.limit(100)`), sem avisar. Uma clínica com mais de 100 pacientes não enxerga o resto, a não ser pela busca. Esse é o item mais urgente da fase (§1).
- **Cores hex:** sobraram em 28 arquivos de `src`.

## 1. Tabela padrão (`DataTable`)
- **Componente único** `src/components/ui/data-table.tsx`, com:
  - cabeçalho fixo ao rolar a página;
  - ordenação por coluna (clique no título; seta mostra a direção);
  - paginação "1–50 de 230", com Anterior e Próxima, 50 por página;
  - menu ⋯ por linha com as ações (Ver, Editar, Arquivar…), sem botões soltos;
  - no celular, cada linha vira cartão, com as 2–3 colunas principais e o menu ⋯;
  - estados do `PageState`: carregando, vazio com ação, erro com "Tentar de novo".
- **Estado na URL:** página, ordenação, busca e filtros ficam no endereço (`?pagina=2&ordem=nome&dir=asc&busca=ana`). Voltar e compartilhar o link mantêm a lista como estava.
- **Paginação no banco** (`range` + `count: 'exact'`) nas listas que crescem:
  - **Pacientes**, que resolve o limite de 100;
  - **Propostas;**
  - **Contratos;**
  - **Despesas.**
- **Paginação na tela** nas listas pequenas, que já vêm inteiras:
  - **Estoque;**
  - **Insumos** (Configurações).
- **Busca no banco para Pacientes:** nome, telefone e CPF completo (mesma regra da busca global), com 300 ms de espera.
- **Ordenações por lista:**
  - **Pacientes:** nome, última visita, cadastro;
  - **Propostas:** data, valor, status;
  - **Contratos:** data, número, status;
  - **Despesas:** vencimento, valor, categoria;
  - **Estoque e Insumos:** nome, saldo, mínimo.

## 2. Novidades desde a última olhada
- **Ponto no menu:** aparece em **Agenda** e em **CRM** quando entrou algo novo desde a última vez que a pessoa abriu a tela:
  - agendamentos criados por outra pessoa, pelo link de agendamento ou pela Aura;
  - leads novos.
- **Faixa no topo da tela:** ao abrir Agenda ou CRM, mostra "3 agendamentos novos desde ontem às 18:40", com o link "Ver" (filtra os novos). Some ao fechar ou ao sair da tela.
- **"Última olhada" no banco:**
  - tabela `user_seen` (`user_id`, `clinic_id`, `area`, `seen_at`), sem guardar nada no navegador;
  - `mark_seen(area)` grava;
  - `whats_new()` devolve as contagens por área, respeitando o perfil: Agenda para admin, recepção e profissional (este só os próprios); CRM para admin, recepção e vendas.
- O ponto atualiza junto com o sino, a cada 60 s e quando a janela volta ao foco.

## 3. Registro de acessos (LGPD)
- **Na aba que já existe:**
  - filtro por tipo (ficha, anamnese, fotos, contratos, arquivos) e por pessoa da equipe;
  - paginação com a tabela padrão;
  - exportar CSV (só admin), para atender um pedido da paciente.
- **No Prontuário:** link "Quem acessou" ao lado do alerta, que abre essa aba. Só admin vê.

## 4. Meu dia: "feito" no banco
- **Hoje:** as tarefas marcadas como feitas ficam no `localStorage`, com ids de lead e de paciente.
- **Nova tabela `day_task_done`** (`user_id`, `clinic_id`, `task_key`, `done_on date`): cada pessoa vê o que ela marcou.
- **Funções:** `day_task_toggle(task_key)` e `day_tasks_done(dia)`. A `task_key` continua no formato atual, por exemplo `lead:<id>`.
- **Limpeza:** marcas com mais de 30 dias são apagadas pelo cron diário que já existe.
- **Migração:** o que estiver no navegador é enviado uma vez ao banco e apagado do navegador.

## 5. Cores hex → tokens
- **28 arquivos:** cada hex vira um token do tema (`primary`, `success`, `warning`, `destructive`, `muted`…) ou uma variável nova em `index.css`, se a cor for da marca.
- **Exceções:** PDFs e e-mails (o HTML gerado precisa de cor fixa) e as cores de gráfico já centralizadas num só arquivo.
- **Regra de lint:** ESLint falha com hex novo em `.tsx`, fora das exceções.

## 6. Pontas da Fase 1
- **"Novo lead" na busca:** o CRM passa a abrir o cadastro com `?openNew=1`.
- **Status crus restantes:** varrer as telas e passar a usar `StatusBadge`. Já se sabe de Contratos (`processStatusMap` vira `statusLabels`), Propostas, Financeiro e Meu dia (que tem um `statusLabel` próprio).
- **Lista vazia com ação:** usar `PageState kind="empty"` nas 6 listas da tabela padrão e em Agenda, CRM, Conversas e Avaliações.
- **Avisos na tela inicial:** Dashboard e Meu dia mostram os mesmos avisos do sino, em cartões no topo.

## 7. Parte técnica
- **Migração nova** com:
  - as tabelas `user_seen` e `day_task_done`, com RLS: cada pessoa lê e grava só as próprias linhas, na própria clínica;
  - as funções `mark_seen`, `whats_new`, `day_task_toggle` e `day_tasks_done`, todas SECURITY DEFINER, com `search_path = ''` e executáveis só por authenticated;
  - a função `access_log_list` com filtros e paginação, só para admin.
- **Testes de banco:** perfil certo, perfil errado, outra clínica e anon. O profissional vê só os próprios agendamentos novos.
- **Testes unitários:** estado da tabela na URL, ordenação e formato "1–50 de 230".
- **Checagens:** typecheck, vitest, eslint (com a regra nova) e build.

## 8. Decisões (fechadas em 10/12/2026, todas pela recomendação)
| # | Pergunta | Decisão |
|---|---|---|
| G1 | Itens por página | 50 |
| G2 | Paginação no banco ou na tela? | No banco em Pacientes, Propostas, Contratos e Despesas; na tela em Estoque e Insumos (listas pequenas) |
| G3 | Novidades: quais áreas? | Agenda e CRM nesta fase; Conversas fica com o contador que já existe |
| G4 | Exportar o registro de acessos | Sim, CSV, só admin |
| G5 | Ordem de entrega | Pacientes (limite de 100) → tabela nas outras 5 → Meu dia no banco → novidades → acessos → hex e pontas da Fase 1. Dois PRs: (1) listas + Meu dia, (2) o resto |
| G6 | Hex em PDF e e-mail | Fica de fora (precisa de cor fixa) |
