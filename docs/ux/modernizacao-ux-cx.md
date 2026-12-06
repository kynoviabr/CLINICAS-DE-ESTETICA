# Modernização de UX/CX — Kynovia Estética

> Escopo: só o sistema das clínicas de estética. O design da Aura IA (plataforma de WhatsApp) fica fora deste documento.

Avaliação feita em 06/12/2026 lendo o código do branch `homolog`. Ainda não foi feito teste em navegador com usuários; os pontos marcados com *(conferir na tela)* precisam ser vistos rodando.

## 0. Antes de tudo: diferenças entre o pedido e o projeto real

| Pedido | Como o projeto é hoje | Recomendação |
|---|---|---|
| Next.js | **Vite + React 18 + React Router** (SPA) | Manter Vite. Migrar para Next.js agora custa semanas e não melhora a experiência de quem usa. |
| `tenant_id` + `clinica_id` em toda tabela | Isolamento por **`clinic_id`** (a clínica é o tenant), com RLS e funções `is_clinic_staff` | Manter `clinic_id` como tenant. Criar `tenant_id` só se um dia houver rede com várias clínicas. |
| Funções com `search_path` vazio | Funções usam `SET search_path = public, pg_temp` | Adotar `search_path = ''` nas funções **novas**; não alterar migrações aplicadas. |
| Busca ⌘K com cmdk | Não existe busca global; `cmdk` não está instalado | Criar (Fase 1). |

## 1. O que está bom e fica

- **Segurança no banco**: RLS em todas as tabelas de negócio, escritas sensíveis por funções `SECURITY DEFINER` com papel conferido, testes de banco (`tests/db`, 40+ arquivos) incluindo isolamento entre clínicas.
- **LGPD já tem base**: registro de acessos (`registro_acessos`), anonimização de paciente, consentimento no cadastro online, fotos com link assinado (`lib/photos/sign.ts`).
- **Tokens de cor e componentes próprios**: `BrandButton`, `BrandBadge`, `BrandStat`, `PageHeader`, `MobileFilters`, shadcn/ui, Lucide.
- **Agenda**: blocos únicos por duração, arrastar para remarcar, visões Dia/Semana/Colunas, status com texto (não só cor), intervalo configurável.
- **Fluxos públicos para o paciente**: agendamento, confirmação, anamnese, proposta, contrato com aceite, sinal por Pix — todos sem senha e por link com validade.
- **Checklist de implantação** (`OnboardingChecklist`) e sino de avisos (`NotificationBell`) já existem — base para os itens 5 e 7.
- **Mensagens mobile**: barra de abas inferior e cabeçalho fixo de 60 px.

## 2. Problemas encontrados, por tela

### Geral (todas as telas)
1. **Sem busca global.** Achar uma paciente exige ir em Pacientes e filtrar.
2. **Menu lateral com 20 itens** (Dashboard, Agenda, CRM, Retorno, Conversas, Pacientes, Propostas, Contratos, Financeiro, Despesas, Estoque, Metas, Tratamentos, Sessões, Evolução, Fotos, Avaliações, Relatórios, Automações, Configurações). Difícil de escanear; falta agrupamento (Atendimento, Vendas, Financeiro, Gestão).
3. **Estados incompletos.** Só 9 páginas usam esqueleto; várias páginas não tratam erro de carregamento (ex.: Agenda, CRM, Conversas, Caixa, DRE) — se a consulta falha, a tela fica vazia sem "Tentar de novo".
4. **Cores em hex** em 16 arquivos (26 ocorrências) e `hsl(var(...))` direto em classes — foge da regra de tokens semânticos.
5. **Tabelas sem padrão**: cada lista tem seu jeito de ordenar, paginar e mostrar ações; filtros nem sempre ficam no endereço da página.
6. **Textos técnicos na tela**: status em inglês aparecem para o usuário (ex.: "accepted", "pending_confirmation" nos cartões do CRM).
7. **Sem registro de autor**: `appointments.created_by` está vazio em **22 de 22** agendamentos de produção — não dá para saber quem marcou (recepção, profissional, paciente pelo link ou Aura).

### Agenda / modal do agendamento
8. **Não existe "Editar agendamento"** (e nunca existiu). Só dá para: remarcar (data/hora), trocar profissional, editar nota, mudar status. Não dá para trocar **tratamento, tipo (avaliação/sessão) ou duração** — a clínica precisa cancelar e marcar de novo, perdendo histórico.
9. Avaliação marcada com duração fixa de 30 min mesmo quando o tratamento tem 60 min — correto para avaliação, mas a tela não explica isso.
10. Muitos botões no mesmo peso visual (Confirmar, Remarcar, Cancelar, Não compareceu, Sessão, Lembrete, Anamnese). Falta hierarquia: 1 ação principal + menu ⋯.

### CRM
11. Cartão do lead mostra status crus do banco; etiquetas demais na mesma linha.
12. Fechar lead depende de vínculo proposta↔lead que às vezes não é gravado (corrigido no PR 148, mas a origem não foi achada).

### Pacientes / prontuário
13. Lista sem ordenação por coluna e sem paginação padronizada *(conferir na tela)*.
14. Acesso a fotos e anamnese não mostra **quem viu** para a clínica (o registro existe no banco, mas não há tela).

### Financeiro
15. Telas separadas (Financeiro, Despesas, Caixa, DRE, Recebimentos por forma) sem navegação entre si além do menu.

### Configurações
16. **21 abas** em uma linha. Precisa agrupar (Clínica, Equipe e acesso, Atendimento, Vendas e financeiro, Integrações) e mandar as secundárias para menu.

### Armazenamento local
17. `MeuDiaPage` guarda no `localStorage` a lista de tarefas marcadas como feitas (ids de lead/paciente). Não é dado clínico, mas é identificador de paciente — mover para o banco.
18. Logos da clínica usam link público (`getPublicUrl`) — aceitável (não é dado de paciente), manter.

## 3. Plano em fases

### Fase 1 — antes de lançar
- **Editar agendamento** (tratamento, tipo, duração, profissional, observação) por função do banco, com histórico do que mudou e autor gravado. Remarcar continua separado.
- **Gravar autor** em agendamentos (`created_by` + origem: recepção, paciente pelo link, integração).
- **Estados em todas as telas**: esqueleto, vazio com ação, erro com "Tentar de novo", sem permissão — componente único `<PageState>`.
- **Textos**: traduzir status crus; revisar mensagens para o paciente (acolhedor, curto).
- **Busca global ⌘K** (telas, pacientes, agendamentos, tratamentos), respeitando o papel.
- **Sino de avisos** com função única no banco (`clinic_alerts()`), usada também pela tela inicial.
- **Menu agrupado** e Configurações em grupos.

### Fase 2 — logo depois
- **Tabela padrão** (`<DataTable>`): cabeçalho fixo, ordenação na URL (e no banco quando paginado), menu ⋯, paginação "1–50 de 230". Aplicar em Pacientes, Propostas, Contratos, Despesas, Estoque, Insumos.
- **Indicador de boas notícias** (novos agendamentos) com "última olhada" no banco.
- **Tela "Quem acessou"** no prontuário (LGPD), usando o registro que já existe.
- Remover cores hex e mover `MeuDia` para o banco.

### Fase 3 — evolução
- Tempo real (Supabase Realtime) no indicador e na agenda.
- Painel financeiro unificado (Caixa + DRE + Recebíveis em abas).
- Primeiros passos com papéis (quem pode fazer cada passo).
- Direção visual completa: vidro só em camadas flutuantes e telas de entrada; pílulas nas abas.

## 4. Decisões

**Status: fechadas em 06/12/2026** ("Aceitar todas" — valem as recomendações abaixo).

| # | Decisão | Decisão fechada |
|---|---|---|
| D1 | Migrar para Next.js? | **Não.** Manter Vite + React. |
| D2 | Criar `tenant_id` separado de `clinic_id`? | **Não agora.** A clínica é o tenant. |
| D3 | "Editar agendamento" pode trocar o tratamento e o tipo, ou só duração/observação? | **Pode trocar tudo, menos data/hora** (isso é Remarcar), com histórico. Bloquear edição se já está concluído/cancelado. |
| D4 | Quem pode editar agendamento? | Admin e recepção; profissional só os próprios e só observação. |
| D5 | Menu: agrupar em seções ou reduzir itens? | **Agrupar em 4 seções recolhíveis**, mantendo todos os itens. |
| D6 | Busca ⌘K: incluir leads do CRM? | **Sim**, para admin/recepção/vendas. |
| D7 | Sino: quais avisos na clínica na Fase 1? | Confirmações pendentes de amanhã, faltas a remarcar, parcelas vencidas, estoque abaixo do mínimo. |
| D8 | `search_path = ''` nas funções novas? | **Sim**, só nas novas. |
| D9 | Ordem: Fase 1 inteira antes de novas funcionalidades? | **Sim**, começando por Editar agendamento + autor (é o que a clínica sente hoje). |
