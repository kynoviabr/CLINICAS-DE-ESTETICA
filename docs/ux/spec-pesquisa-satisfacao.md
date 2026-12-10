# Especificação: pesquisa de satisfação após o tratamento

Plano: `docs/ux/plano-simplificacao.md`, item 8 (decisão P6). Escopo: sistema das clínicas.

## Problema
- Hoje a avaliação só existe no Portal (`session_feedback`), depois de uma sessão registrada. Quase ninguém entra no Portal só para avaliar.
- A clínica não fica sabendo a tempo quando a paciente não está bem depois do procedimento.
- Não existe um momento natural para pedir avaliação no Google ou uma indicação.

## 1. Quando a pesquisa sai
- **Ligar e desligar:** em Configurações › Atendimento, no cartão "Pesquisa de satisfação". Vem **desligada**, porque o item é opcional.
- **Prazo:** X dias depois de um atendimento **concluído** que não seja avaliação.
  - O padrão é 7 dias.
  - Cada tratamento pode ter seu prazo, no novo campo "Pesquisa após (dias)" em Tratamentos.
  - O botão "Usar sugestão" preenche pelo tipo do modelo de cuidados: toxina 15, preenchimento 15, bioestimulador 30, os demais 7.
- **Uma por vez:** se a paciente tiver dois atendimentos no mesmo período, vai só uma pesquisa, a do mais recente.
- **Intervalo mínimo:** a mesma paciente não recebe mais de uma pesquisa a cada 30 dias.
- **Cancelamento:** a pesquisa é cancelada se o atendimento for reaberto (o mesmo gatilho dos cuidados) ou se a paciente já respondeu nesse período.
- **Horário:** o envio fica para o horário comercial (8h–20h de Brasília), como o lembrete dos cuidados.

## 2. Como chega à paciente
- **Sem Aura (hoje):**
  - No dia certo, a pesquisa entra no **Meu dia** em "Pesquisas para enviar".
  - A equipe toca **"Enviar"**, e o WhatsApp abre com o texto e o link já prontos.
  - Cada pesquisa também pode ser marcada como **"Não enviar"**.
- **Com Aura e a janela de 24 h aberta:** o envio é feito pela plataforma, com um toque.
- **Envio sozinho** só depois que o modelo `pesquisa_satisfacao` for aprovado no WhatsApp (fase B da Aura). Até lá, o envio é manual.
- **Texto padrão** (editável no cartão de Configurações):
  ```
  Oi, Karine! Já faz 15 dias da sua Toxina botulínica aqui na Clínica X. 💚
  Conta pra gente como você está? Leva 1 minuto:
  https://app.../pesquisa/abc123
  ```

## 3. A página da pesquisa (`/pesquisa/:token`)
- **Aparência:** página pública, sem login, com a marca da clínica e no formato do celular.
- **Validade:** o link vale 30 dias e aceita **uma resposta**. Depois de respondido, mostra "Obrigada! Sua resposta já foi recebida."
- **Confirmação do WhatsApp:** ver a decisão Q2.
- **Perguntas:** 4 notas em botões grandes, mais um texto livre.
  1. Como você está se sentindo depois do procedimento? (1 a 5)
  2. Quanto o resultado atendeu sua expectativa? (1 a 5)
  3. Como foi o atendimento da equipe? (1 a 5)
  4. De 0 a 10, quanto você indicaria a clínica para uma amiga? (0 a 10)
  5. Quer contar algo mais? (opcional, até 1.000 caracteres)
- **Caixa "Tive alguma reação"** (inchaço fora do normal, dor, manchas…). Quando marcada, aparece um campo "Conte o que aconteceu".
- **Fim da pesquisa:**
  - **Nota 9–10 e sem reação:** "Que bom! Quer ajudar outras pessoas a conhecer a clínica?". Aparecem até dois botões:
    - "Avaliar no Google", se a clínica cadastrou o link;
    - "Indicar uma amiga", que usa o link de indicação já existente da paciente.
  - **Nota baixa ou reação:** "Obrigada por contar. A Dra vai falar com você em breve." Sem botões de avaliação.

## 4. O que a clínica vê
- **Nota baixa** é: pergunta 1, 2 ou 3 com nota 2 ou menos, indicação 6 ou menos, ou "Tive alguma reação" marcada.
- **Com nota baixa:**
  - aparece um aviso imediato no **sino** ("1 paciente precisa de retorno"), que leva à ficha;
  - a paciente ganha a marca de insatisfação que já existe (`dissatisfaction_flag`);
  - o aviso some quando alguém marca **"Falei com a paciente"**, com uma nota curta, que vai para o Prontuário.
- **Prontuário:** novo item na linha do tempo, "Pesquisa respondida em dd/MM/yyyy", com as notas e o texto. A reação aparece em destaque.
- **Avaliações (tela atual):** passa a mostrar as pesquisas novas junto com as do Portal, com:
  - médias por tratamento e por profissional (últimos 90 dias por padrão; período escolhido na tela);
  - índice de indicação (0–10: % de 9–10 menos % de 0–6), com o número de respostas;
  - taxa de resposta (respondidas ÷ enviadas).
- **Portal:** a avaliação dentro do Portal continua como está, e suas respostas também entram no painel.

## 5. Banco (resumo técnico)
- **Colunas novas:**
  - `treatments.survey_days int`: nulo usa o padrão da clínica;
  - `clinics.survey_enabled bool default false`;
  - `clinics.survey_default_days int default 7`;
  - `clinics.survey_text text`;
  - `clinics.google_review_url text`: só `https://`, validado.
- **Tabela `satisfaction_surveys`** (RLS; a equipe lê só a própria clínica; profissional e vendas não leem os textos, ver Q4):
  - de quem e de qual atendimento: `clinic_id`, `patient_id`, `appointment_id`, `treatment_id`, `professional_id`;
  - o link: `token_hash`;
  - o envio: `due_at`, `sent_at`, `sent_by`, `sent_via` (`whatsapp_link` | `aura`), `skipped_at`, `cancelled_at`;
  - as respostas: `answered_at`, `q_feeling`, `q_result`, `q_service`, `q_nps`, `comment`, `had_reaction`, `reaction_text`, `is_low`;
  - o retorno da clínica: `handled_at`, `handled_by`, `handled_note`.
- **Gatilho no atendimento concluído:** cria a pesquisa com `due_at` calculado, seguindo as regras do §1.
- **Funções:**
  - `survey_prepare(id)`: devolve o texto e o link e grava o envio;
  - `survey_skip(id)`;
  - `survey_handled(id, nota)`;
  - `survey_public_get(token)`;
  - `survey_public_answer(token, …)`: anon, só pelo token, uma vez;
  - `survey_report(from, to)`.
  - Todas são SECURITY DEFINER, com `search_path = ''`.
  - As da equipe só podem ser executadas por authenticated, cada uma com os perfis certos. As públicas validam o token.
- **Sino:** `clinic_alerts()` ganha o código `survey_low` (admin e recepção; o profissional da pesquisa também, ver Q4).
- **Prontuário:** `patient_chart` ganha o item `survey`.
- **Testes de banco:** perfil certo, perfil errado, outra clínica, anon (só pelo token, uma resposta, token vencido) e nota baixa → sino e marca de insatisfação.

## 6. Fora deste item
- O envio sozinho, que depende do modelo aprovado na Aura (fase B).
- A base de marketing (item 7): a pesquisa é mensagem de atendimento e não precisa do consentimento de promoções.
- A ligação automática com o Google Meu Negócio. Aqui é só o link cadastrado pela clínica.

## 7. Decisões (fechadas em 10/12/2026, todas pela recomendação)
| # | Pergunta | Decisão |
|---|---|---|
| Q1 | Onde guardar as respostas novas? | Tabela nova `satisfaction_surveys`. A `session_feedback` exige uma sessão registrada; ela fica para o Portal e o painel junta as duas |
| Q2 | A página pede confirmação do WhatsApp? | **Não.** O link é único, vence em 30 dias e só mostra o primeiro nome e o tratamento. Pedir o número derruba a taxa de resposta |
| Q3 | Pesquisa ligada por padrão? | Desligada; a clínica liga em Configurações |
| Q4 | Quem vê as respostas e o aviso de nota baixa? | Admin e recepção veem tudo. O profissional vê as pesquisas dos próprios atendimentos (inclusive o aviso). Vendas não vê |
| Q5 | Pedir avaliação no Google a quem deu 9–10? | Sim, se a clínica cadastrou o link; junto vai o botão de indicação |
| Q6 | Intervalo mínimo entre pesquisas para a mesma paciente | 30 dias |
| Q7 | O que conta como nota baixa | Pergunta 1, 2 ou 3 com nota 2 ou menos, indicação 6 ou menos, ou reação marcada |
