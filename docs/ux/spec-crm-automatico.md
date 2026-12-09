# Especificação — CRM simples e automático

Plano: `docs/ux/plano-simplificacao.md`, item 3. Escopo: sistema das clínicas.

## Problema
- Hoje as etapas são **Novo Lead → Contato Iniciado → Agendado → Proposta → Fechado → Perdido**, e a dona precisa **arrastar o cartão** na maior parte das mudanças.
- As mudanças automáticas que já existem estão **espalhadas pelas telas** (agenda, propostas, Meu dia, CRM): se a ação acontece por outro caminho (link da paciente, Aura, aceite pelo WhatsApp), o cartão não anda.
- Ninguém marca "Perdido" na hora: o funil fica cheio de cartões parados.
- Não há visão de **qual campanha/origem traz paciente que fecha**.

## 1. Etapas novas
| Etapa (código) | Nome na tela | Entra sozinho quando… |
|---|---|---|
| `new_lead` | **Novo Contato** | 1ª mensagem no WhatsApp (Aura), cadastro manual, indicação ou agendamento online sem paciente |
| `contacted` | **Conversa Inicial** | A pessoa respondeu no WhatsApp, ou a equipe registrou um contato |
| `scheduling` *(nova)* | **Agendamento** | Recebeu link de cadastro, link de agendamento ou pedido de sinal |
| `scheduled` | **Agendado** | Avaliação ou atendimento marcado (por qualquer caminho) |
| `closed_won` | **Contrato Fechado** | Contrato assinado, proposta aceita com pagamento, ou 1º pagamento de atendimento avulso |
| `closed_lost` | **Perdido** | Regras de tempo (seção 3) ou a dona marcou, sempre com motivo |

- A etapa **Proposta** (`proposal_sent`) deixa de ser coluna: vira **selo** no cartão de Agendado ("Proposta enviada · R$ 2.400"). Cartões que hoje estão em Proposta passam para **Agendado** com o selo (migração).
- Selos no cartão de Agendado: **Compareceu** (avaliação concluída), **Proposta enviada**, **Faltou**.
- Etapas personalizadas da clínica (Configurações → Etapas do CRM) continuam funcionando entre as etapas do sistema; as 6 etapas acima são fixas (não podem ser apagadas, só renomeadas).

## 2. Regras de movimento
- O sistema **só avança** o cartão (nunca volta sozinho), com uma exceção: **Perdido que volta a escrever → Conversa Inicial**.
- A dona arrasta para qualquer lado, sempre. Arrastar para Perdido pede o motivo (como hoje).
- **Nada bloqueia:** anamnese, proposta e contrato funcionam em qualquer etapa. Quem já chega marcando vai direto para Agendado.
- Toda mudança grava **quem/o quê moveu** no histórico do lead (já existe o histórico de etapas): "Movido pelo sistema: avaliação marcada em 10/12/2026".
- As regras ficam **no banco** (gatilhos), não nas telas: valem para agenda, link da paciente, Aura, aceite por WhatsApp e aceite presencial. As atualizações espalhadas nas telas são removidas.

### Eventos que movem (todos no banco)
| Evento | Vai para | Onde acontece hoje |
|---|---|---|
| Lead criado | Novo Contato | cadastro manual, WhatsApp, indicação |
| Mensagem recebida do lead | Conversa Inicial (se estava em Novo Contato ou Perdido) | conversas do WhatsApp |
| Contato registrado pela equipe | Conversa Inicial | CRM → registrar contato |
| Link de cadastro / agendamento / sinal enviado | Agendamento | links do lead |
| Agendamento criado para o lead | Agendado | agenda, agendamento online, Aura |
| Avaliação concluída | Agendado + selo Compareceu | agenda |
| Proposta criada para o lead | Agendado + selo Proposta enviada | propostas, CRM |
| Contrato assinado / proposta aceita com pagamento / 1º pagamento | Contrato Fechado | aceites, financeiro |
| Proposta recusada | Perdido (motivo "Recusou a proposta") | propostas |

## 3. Perdido automático (roda a cada hora)
| Situação | Depois de | Motivo gravado |
|---|---|---|
| Conversa Inicial ou Agendamento sem resposta | 7 dias sem mensagem dela | "Não respondeu" |
| Proposta enviada sem resposta | 30 dias | "Não respondeu à proposta" |
| Faltou e não remarcou | 7 dias | "Não compareceu e não remarcou" |
- Cada prazo liga/desliga e o número de dias é editável (Configurações → CRM).
- Antes de mover, o cartão mostra o aviso **"Vai para Perdido em 2 dias"** para a equipe agir.
- Lead que volta a escrever sai de Perdido para Conversa Inicial (motivo anterior fica no histórico).

## 4. Tela do CRM
- 6 colunas no computador; no celular, abas por etapa com contador.
- Cartão: nome, origem/campanha, tratamento de interesse, último contato ("há 3 dias"), selos, próxima ação.
- Cartão parado mostra **"Vai para Perdido em X dias"** em destaque.
- Filtro por origem/campanha e por responsável.

## 5. Painel por campanha/origem
- Nova aba **"Origens"** no CRM (admin e vendas).
- Período: este mês / mês passado / 90 dias / personalizado.
- Por origem (Instagram, Google, indicação, WhatsApp, campanha X…):

| Origem | Novos | Conversaram | Em agendamento | Agendados (compareceram) | Fechados (R$) | Perdidos |
|---|---|---|---|---|---|---|

- Taxa de fechamento por origem e valor fechado (soma dos contratos/propostas aceitas).
- Origem vem de `leads.source` e, quando houver, da campanha registrada pela Aura (link com código da campanha). Sem origem: "Não informada".

## 6. Automático em cada etapa (mensagens)
Cada item liga/desliga e tem texto editável. **Envio sozinho depende da Aura** (e de modelo aprovado no WhatsApp fora das 24 h); sem Aura, vira tarefa no **Meu dia** com o botão do WhatsApp pronto.

| Etapa | Automático | Nesta entrega |
|---|---|---|
| Novo Contato | Boas-vindas + pergunta de interesse; aviso no sino | Aviso no sino ✅; mensagem com Aura (fase B) |
| Conversa Inicial | Retomada em 24 h sem resposta | Tarefa no Meu dia ✅; envio pela Aura (fase B) |
| Agendamento | Retomada em 24 h; horários livres reais | Tarefa no Meu dia ✅; horários pela Aura (fase B) |
| Agendado | Confirmação ao marcar; lembrete 24 h antes (já existe); aviso à dona se não confirmou até 4 h antes; após avaliação "enviar proposta?"; lembrete da proposta em 2 dias; falta → mensagem para remarcar | Aviso 4 h ✅; "enviar proposta?" ✅; lembrete proposta e falta como tarefa ✅ |
| Contrato Fechado | Boas-vindas com portal e cópia do contrato; manutenção/renovação; aniversário | Boas-vindas como botão ✅; manutenção já existe; aniversário (fase B) |
| Perdido | Retomada única após 30 dias (desligada) | Tarefa no Meu dia ✅ |

## 7. Quem pode
| Papel | Ver CRM | Mover cartão | Painel Origens | Configurar prazos/mensagens |
|---|---|---|---|---|
| Admin | Sim | Sim | Sim | Sim |
| Vendas | Sim | Sim | Sim | Não |
| Recepção | Sim | Sim | Não | Não |
| Profissional | Não (como hoje) | Não | Não | Não |

## 8. Banco (resumo técnico)
- `leads.kanban_stage`: aceitar `scheduling`; migrar `proposal_sent`/`attended`/`negotiating` → `scheduled`.
- Selos: colunas `leads.attended_at`, `leads.proposal_sent_at`, `leads.no_show_at` (preenchidas pelos gatilhos).
- `leads.last_incoming_at` (última mensagem dela) para as regras de tempo.
- Função `private.lead_advance(p_lead_id, p_to, p_reason)` — só avança na ordem; grava no histórico com "sistema".
- Gatilhos (`search_path = ''`) em: `leads` (insert), `whatsapp_messages` (entrada), `lead_interactions` (insert), links do lead (insert), `appointments` (insert / status), `proposals` (insert / status), aceites e pagamentos.
- Tarefa agendada (pg_cron, de hora em hora) `private.crm_auto_lost()` com os prazos de `clinic_crm_settings`.
- Tabela `clinic_crm_settings` (clinic_id, prazos e liga/desliga por regra, textos) — leitura pela equipe, escrita só admin.
- Função `crm_origin_report(p_from, p_to)` — admin e vendas.
- Remover as atualizações de `kanban_stage` espalhadas no front (agenda, propostas, Meu dia, CRM) — o banco faz.
- Testes de banco: cada evento move para a etapa certa; não volta etapa; Perdido volta para Conversa com mensagem; prazos de Perdido; papéis (admin, vendas, recepção, profissional, outra clínica, anônimo) no relatório e nas configurações.

## 9. Fora do escopo
- Envio sozinho das mensagens pela Aura (fase B da Aura, outra entrega).
- Lead scoring / pontuação.
- Várias pipelines (ex.: uma por unidade).

## Decisões — fechadas em 09/12/2026 ("Aceitar todas" — valem as recomendações)
| # | Pergunta | Decisão fechada |
|---|---|---|
| C1 | Proposta deixa de ser coluna e vira selo em Agendado? | Sim (menos colunas; a proposta é parte do agendado) |
| C2 | Prazos de Perdido: 7 / 30 / 7 dias, editáveis? | Sim, ligados por padrão |
| C3 | Aviso "Vai para Perdido em X dias" no cartão? | Sim, a partir de 2 dias antes |
| C4 | Etapas personalizadas da clínica continuam? | Sim, entre as 6 fixas |
| C5 | Painel Origens para vendas também? | Sim (admin e vendas) |
| C6 | Mensagens automáticas sem Aura viram tarefa no Meu dia? | Sim |
| C7 | Lead em Perdido que agenda direto vai para Agendado? | Sim (o sistema avança de qualquer etapa) |
