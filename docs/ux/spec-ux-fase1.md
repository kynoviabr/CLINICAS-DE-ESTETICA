# Especificação — UX Fase 1 (base de navegação e estados)

Origem: docs/ux/modernizacao-ux-cx.md §3 (decisões D5, D6 e D7 já fechadas).
Escopo: só o sistema das clínicas (não a Aura).

## 1. Estados de tela (PageState)

**Hoje:** das 29 páginas da clínica, 19 mostram só o texto "Carregando" e só 2 tratam erro. Quando algo falha, a tela fica vazia ou quebrada.

**Proposta:** criar o componente `src/components/ui/page-state.tsx` com quatro estados:
- **Carregando:** esqueleto no formato da página (lista, cartões ou tabela).
- **Vazio:** ícone, frase curta e, quando fizer sentido, um botão de ação (ex.: "Nenhum paciente ainda" + "Cadastrar paciente").
- **Erro:** "Não foi possível carregar." e um botão "Tentar de novo", que chama o `refetch` da consulta.
- **Sem permissão:** "Você não tem acesso a esta área." e um link para Meu dia.

O componente será aplicado às 29 páginas da clínica, uma por uma. Os textos de vazio de cada página ficam num só arquivo, `src/lib/ux/emptyStates.ts`.

## 2. Textos e nomes de status

**Hoje:** alguns status aparecem crus para o usuário, no formato salvo no banco. Exemplo: no `LeadDrawerDialog`, `proposal.status`, `contract.process_status` e `appointment.status` aparecem assim.

**Proposta:**
- Criar `src/lib/ux/statusLabels.ts`, com o nome em português e a cor (por token, nunca hex) de cada status: agendamento, proposta, contrato, parcela, lead e anamnese.
- Criar um componente `StatusBadge` que lê esse mapa. Os badges que hoje são feitos à mão em cada página passam a usar o componente.
- Revisar os textos com estas regras:
  - botões dizem o que fazem ("Salvar paciente", não "OK");
  - erros dizem o que fazer;
  - datas no formato dd/MM/yyyy, hora em 24h, valores em R$.
- Um teste unitário garante que todo status conhecido tem nome em português.

## 3. Busca global (⌘K / Ctrl+K)

- Atalho de teclado, mais um botão de busca no topo (também no celular).
- **Biblioteca:** `cmdk`, que já é a base do `Command` do shadcn.
- **O que a busca encontra:**
  - **Pacientes:** por nome, telefone ou CPF. Abre a ficha do paciente.
  - **Leads:** só para administrador, recepção e vendas (D6). Abre o lead no CRM.
  - **Agendamentos de hoje e de amanhã:** abre o agendamento.
  - **Páginas do menu:** "ir para Financeiro" e afins, respeitando o que cada perfil pode ver.
  - **Ações rápidas:** "Novo agendamento", "Novo paciente", "Novo lead", conforme o perfil.
- **Banco:** a nova função `global_search(p_query text, p_limit int default 8)` faz a busca:
  - exige pelo menos 2 caracteres;
  - usa `search_path = ''`, SECURITY DEFINER e só pode ser executada por authenticated;
  - filtra pela clínica de quem está logado e pelo perfil (leads fora para os perfis sem acesso);
  - devolve `kind`, `id`, `title`, `subtitle` e `url`.
- Durante a digitação, a busca espera 250 ms antes de consultar. Nada é guardado no localStorage, nem o histórico de buscas.

## 4. Sino de avisos a partir do banco

- **Hoje:** o `NotificationBell` lê a tabela `notifications`.
- **Proposta:** a nova função `clinic_alerts()` calcula os avisos na hora (D7):

| Aviso | Quem vê | Ação ao clicar |
|---|---|---|
| Confirmações pendentes de amanhã | admin, recepção | Agenda de amanhã, filtro "não confirmados" |
| Faltas para remarcar (últimos 7 dias) | admin, recepção | Lista de faltas |
| Parcelas vencidas | admin, financeiro | Financeiro › A receber › Vencidas |
| Estoque baixo | admin, estoque | Estoque filtrado |
| Novos contatos no CRM (lead "novo" sem resposta) | admin, recepção, vendas | CRM, coluna Novo |

- Cada aviso mostra a quantidade e um texto curto, por exemplo "3 confirmações pendentes para amanhã".
- O número no sino é a soma dos avisos. A contagem é atualizada a cada 60 s e quando a janela volta ao foco.
- Os avisos da tabela `notifications` que já existem continuam aparecendo abaixo, numa seção "Mensagens".
- Não há "marcar como lido": o aviso some sozinho quando a pendência é resolvida.

## 5. Menu agrupado

Hoje o menu tem 20 itens soltos. A proposta é agrupá-los em 4 seções recolhíveis (D5), sem remover nenhum item. **Meu dia** fica fixo no topo e passa a aparecer no menu.

| Seção | Itens |
|---|---|
| (topo) | Meu dia, Dashboard |
| Atendimento | Agenda, Pacientes, Sessões, Evolução, Fotos, Avaliações, Retorno, Tratamentos |
| Vendas | CRM, Conversas, Propostas, Contratos, Metas |
| Gestão | Financeiro, Despesas, Estoque, Relatórios |
| Sistema | Automações, Configurações |

- Seções sem nenhum item visível para o perfil não aparecem.
- Quais seções ficam abertas ou fechadas é guardado no localStorage. Não é dado de paciente.
- A seção da página atual abre sozinha.

## 6. Configurações agrupadas

Hoje há 20 abas numa fila só. A proposta é uma navegação lateral (no celular, uma lista) com 5 grupos:

| Grupo | Abas |
|---|---|
| Clínica | Geral, Branding, Parâmetros, Pacientes APP |
| Equipe e acesso | Profissionais, Equipe (acessos internos), Cargos, Conselhos, Grupos e permissões, Segurança e Acesso |
| Atendimento | Tratamentos, Categorias, Insumos e produtos, Anamnese, Atendimento |
| Vendas | CRM Kanban, Metas, Contrato Padrão, Pagamentos |
| Integrações | WhatsApp |

- A aba aberta passa a ficar na URL (`?aba=crm`), para que dê para compartilhar o link.
- Um campo de filtro no topo procura as abas pelo nome.

## 7. Parte técnica

- **Uma migração nova** com `global_search` e `clinic_alerts`. Nenhuma tabela nova.
- **Testes de banco** (`tests/db/uxFase1.test.sql`), com quatro casos para cada função:
  - perfil certo vê;
  - perfil errado não vê leads nem avisos de outra área;
  - outra clínica devolve 0 linhas;
  - anon não pode executar.
- **Testes unitários:** `statusLabels`, os grupos do menu por perfil e a ordem dos avisos.
- **Instalar** `cmdk`.
- **Checagens:** typecheck, vitest, eslint e build.

## 8. Decisões (fechadas em 09/12/2026 — todas pela recomendação)

| # | Pergunta | Decisão |
|---|---|---|
| F1 | Avisos do sino calculados na hora ou guardados em tabela? | Na hora (`clinic_alerts()`), sem tabela nova e sempre corretos |
| F2 | A busca inclui CPF? | Sim, só com o número completo (11 dígitos), para não expor dados por pedaços |
| F3 | Leads na busca para o perfil profissional? | Não (segue D6) |
| F4 | Menu: Meu dia como página inicial de todos? | Não nesta fase. Só fica fixo no topo do menu |
| F5 | Ordem de entrega | Menu e Configurações → estados e textos → busca → sino, num único PR |
| F6 | Cores hex que sobram em 17 arquivos | Trocar por tokens só nos arquivos tocados nesta fase; o restante vai para a Fase 2 |
