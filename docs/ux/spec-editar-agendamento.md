# Especificação — Editar agendamento e registro de autor

Fase 1 do plano de UX/CX (decisões D3, D4 e D9). Escopo: sistema das clínicas.

## Problema
- Para trocar o tratamento, o tipo ou a duração de um agendamento, a clínica precisa cancelar e marcar de novo, e perde o histórico.
- Nenhum agendamento grava quem marcou nem de onde veio (equipe, paciente pelo link, integração).

## 1. Editar agendamento

### Onde
Modal do agendamento → coluna de ações → botão **Editar** (ícone de lápis), ao lado de "Remarcar agendamento".

### O que dá para mudar
| Campo | Regra |
|---|---|
| Tratamento | Lista de tratamentos ativos da clínica. |
| Tipo | Avaliação, Sessão ou Avulsa. |
| Duração | 5 a 480 minutos, de 5 em 5. O início fica igual; o fim é recalculado. Ao trocar o tratamento, sugere a duração dele (avaliação: 30 min). |
| Observação | Texto livre, até 2.000 caracteres. |

**Não muda aqui:** data e hora (usa **Remarcar**), profissional (usa **Reatribuir profissional**), status (usa os botões de status).

### Quem pode
| Papel | Pode |
|---|---|
| Admin, recepção | Todos os campos. |
| Profissional | Só a observação, e só dos próprios agendamentos. Os outros campos aparecem travados. |
| Vendas, paciente, anônimo | Nada (botão não aparece; o banco recusa). |

### Quando não pode
Agendamento **concluído, cancelado, falta ou remarcado**: botão não aparece e o banco recusa ("Este agendamento já foi encerrado e não pode ser editado.").

### Conflito de horário
Se a nova duração fizer o agendamento encostar em outro da mesma profissional (não cancelado), o banco recusa com: "A nova duração choca com outro agendamento desta profissional (HH:mm–HH:mm)."

### Histórico
Toda edição grava um registro com: quem, quando e cada campo que mudou (antes → depois). Aparece no modal, em **Histórico**, recolhido por padrão: "06/12/2026 14:32 · Ana (recepção) mudou a duração de 30 min para 60 min".

### Tela
- Janela "Editar agendamento", com os 4 campos, rótulos visíveis e obrigatórios marcados (tratamento e tipo).
- Botão "Salvar alterações" travado enquanto salva (sem duplo envio) e enquanto nada mudou.
- Erros do banco aparecem na própria janela, acima dos botões.
- Ao salvar: aviso "Agendamento atualizado", a agenda recarrega e o bloco muda de tamanho.

## 2. Registro de autor

- Todo agendamento novo grava **quem criou** (`created_by`) e **por onde** (`created_via`):
  - `equipe` — alguém logado no sistema;
  - `paciente` — pela página pública (agendamento online / link);
  - `integracao` — por servidor (ex.: Aura, importações);
- Quem já existe fica sem autor (não dá para descobrir); a tela mostra "Origem não registrada".
- No modal, abaixo do status: "Marcado por Ana (recepção) em 04/12/2026 22:05" ou "Marcado pela paciente (agendamento online)" ou "Marcado por integração".

## 3. Banco (resumo técnico)
- `appointments.created_via text` + gatilho que preenche `created_by`/`created_via` na criação.
- Tabela `appointment_changes` (clínica, agendamento, quem, quando, `changes jsonb`), leitura só para a equipe da clínica, escrita só pela função.
- Função `update_appointment_details(...)`: `security definer`, `search_path = ''`, execução só para `authenticated`; confere clínica, papel, status e conflito.
- Testes de banco: papel certo, profissional (só observação/só os próprios), outra clínica, anônimo, agendamento encerrado, conflito.

## Fora do escopo
- Editar data/hora, profissional ou status pela nova janela.
- Desfazer uma edição.
