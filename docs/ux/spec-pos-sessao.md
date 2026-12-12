# Especificação — Pós-sessão: agradecimento e cuidados

Plano: `docs/ux/plano-simplificacao.md`, item 5 (decisões P2 e P3). Escopo: sistema das clínicas.

## Problema
- Ao terminar um procedimento, a Dra tem que lembrar de mandar os cuidados e digitar (ou copiar) o texto no WhatsApp.
- Cada tratamento tem cuidados diferentes, e esse texto não fica guardado em lugar nenhum do sistema.
- Não fica registrado se os cuidados foram enviados (importante em caso de reação).

## 1. Onde aparece
- **Agenda → detalhes do atendimento:** o botão "Concluir atendimento" vira **"Concluir e enviar cuidados"** (botão principal). Ao lado fica "Só concluir", para quem não quer enviar.
- **Prontuário:** quando a paciente tem atendimento hoje ainda não concluído, aparece o mesmo botão acima da linha do tempo.
- Atendimento já concluído sem cuidados enviados: botão **"Enviar cuidados"** (mesmo fluxo, sem concluir de novo).
- Avaliação (`appointment_type = 'evaluation'`): só o agradecimento, sem cuidados.

## 2. Fluxo (1 toque + conferir)
1. A Dra toca em **"Concluir e enviar cuidados"**.
2. O atendimento é concluído (como hoje).
3. Abre uma janela com a **mensagem pronta**, editável:
   ```
   Obrigada pela visita hoje, Karine! 💚
   Cuidados para os próximos dias após Toxina botulínica:
   • Não deite nas próximas 4 horas.
   • Não massageie a região por 24 horas.
   • Evite academia e sauna por 24 horas.
   Qualquer reação diferente, fale com a gente por aqui.
   Sua próxima sessão: 23/12/2026 às 14:00.
   ```
   - Primeiro nome da paciente; nome do tratamento do atendimento.
   - "Próxima sessão" só se houver atendimento futuro marcado para a paciente.
   - Tratamento sem cuidados cadastrados: vai só o agradecimento + "Qualquer reação…".
4. Botão **"Enviar pelo WhatsApp"**:
   - **Sem Aura:** abre o WhatsApp (app ou web) com o texto pronto para o número da paciente (como os outros links do sistema).
   - **Com Aura conectada:** envia pela plataforma. Fora da janela de 24 h do WhatsApp, a mensagem vai como **modelo aprovado** (`cuidados_pos_sessao`, com nome, tratamento e texto); enquanto o modelo não estiver aprovado, o sistema cai no modo "abrir o WhatsApp".
5. Grava no Prontuário: **"Cuidados enviados em dd/MM/yyyy HH:mm"** com o texto enviado (item novo da linha do tempo).
- Paciente sem telefone: aviso "Paciente sem WhatsApp cadastrado" + botão **Copiar texto**.

## 3. Cuidados por tratamento
- Cadastro do tratamento (Tratamentos → editar): novo campo **"Cuidados pós-procedimento"** (texto, até 2.000 caracteres, uma linha por cuidado → vira lista com "•").
- Botão **"Usar modelo"** com textos prontos por tipo: toxina, preenchimento, peeling, laser/luz, bioestimulador, limpeza de pele, depilação, corporal. O modelo entra no campo para a Dra revisar e editar.
- **P3:** tratamentos existentes **não** recebem texto sozinhos. Na primeira vez que a Dra concluir um tratamento sem cuidados, a janela mostra "Este tratamento ainda não tem cuidados cadastrados · Usar modelo" — ela revisa, salva no tratamento e envia.
- Aviso fixo no campo: "Orientação geral da clínica. A responsabilidade pelo conteúdo é do profissional responsável."
- Os modelos prontos ficam no código (`src/lib/aftercare/templates.ts`), revisados em linguagem simples.

## 4. Lembrete "Como você está?" (opcional, desligado)
- Configurações → Mensagens: **"Perguntar como a paciente está 48 h depois"** (liga/desliga, texto editável).
- Ligado: ao enviar os cuidados, agenda a mensagem para 48 h depois (horário comercial: se cair fora de 8h–20h, vai às 9h do dia seguinte).
  - **Com Aura:** envia sozinho (modelo aprovado `como_voce_esta`).
  - **Sem Aura:** aparece em **Meu dia** como tarefa "Perguntar como está: Karine (toxina, 07/12)" com botão do WhatsApp.
- Cancelado se o atendimento for reaberto ou a paciente pedir para não receber mensagens.

## 5. Quem pode
| Papel | Concluir e enviar | Editar cuidados do tratamento | Ligar lembrete 48 h |
|---|---|---|---|
| Admin | Sim | Sim | Sim |
| Profissional | Sim | Não | Não |
| Recepção | Sim (conclui pela agenda) | Não | Não |
| Vendas, paciente, anônimo | Não | Não | Não |

## 6. Banco (resumo técnico)
- `treatments.aftercare_text text` (≤ 2.000) — editável só pelo admin (política existente de tratamentos).
- Tabela `public.aftercare_sends`: id, clinic_id, patient_id, appointment_id, treatment_id, sent_by, sent_at, channel (`whatsapp_link` | `aura` | `copied`), body (texto enviado), followup_at null, followup_sent_at null, followup_cancelled_at null.
  - RLS ligada; leitura por admin/profissional/recepção da clínica; sem escrita direta.
- Funções `security definer`, `search_path = ''`, só `authenticated`:
  - `aftercare_prepare(p_appointment_id)` → texto pronto (nome, tratamento, cuidados, próxima sessão), telefone e se a Aura pode enviar. Admin/profissional/recepção da clínica.
  - `aftercare_record(p_appointment_id, p_body, p_channel)` → grava o envio (uma vez por atendimento; repetir atualiza só se o canal mudou para `aura`) e agenda o lembrete se ligado.
  - Envio pela Aura: a função de servidor já existente de WhatsApp (sem nova chave no navegador).
- `patient_chart` passa a mostrar o tipo **"Cuidados enviados"**.
- Testes de banco: admin, profissional, recepção, vendas, outra clínica, anônimo; atendimento de outra clínica recusado; gravar duas vezes não duplica; lembrete agendado só com a opção ligada.

## 7. Fora do escopo
- Fotos/vídeos de cuidados anexados à mensagem.
- Cuidados diferentes por sessão do mesmo tratamento (1ª vs. manutenção).
- Pesquisa de satisfação (item 8, outra especificação).

## Decisões — fechadas em 09/12/2026 ("Aceitar todas" — valem as recomendações)
| # | Pergunta | Decisão fechada |
|---|---|---|
| S1 | Botão principal na agenda vira "Concluir e enviar cuidados" (com "Só concluir" ao lado)? | Sim |
| S2 | Recepção pode concluir e enviar? | Sim — muitas vezes é ela quem fecha o atendimento |
| S3 | Profissional pode editar os cuidados do tratamento? | Não, só admin (texto é da clínica) |
| S4 | Mensagem leva a próxima sessão? | Sim, se houver marcada |
| S5 | Lembrete 48 h | Desligado por padrão; sem Aura vira tarefa no Meu dia |
| S6 | Paciente sem telefone | Mostrar "Copiar texto" e registrar como `copied` |
