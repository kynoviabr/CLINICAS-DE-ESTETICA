# Plano — Sistema mais simples para a empreendedora

> Escopo: sistema das clínicas. Conversado em 08–09/12/2026. Ainda não implementado.

## Por quê
A cliente típica atende sozinha, pelo WhatsApp, sem recepção nem comercial. Hoje o sistema exige passos e dados antes da hora (lead → cadastro → paciente → anamnese…) e trava envios. Objetivo: **nada trava a equipe; o que faltar a paciente preenche no próprio link; o funil anda sozinho.**

## 1. Tirar as travas
- **Uma pessoa, uma ficha.** Lead e paciente viram a mesma ficha; "lead" é só a etapa. Agendar com nome + telefone cria a pessoa.
- **Pedir o dado na hora em que é usado.** Anamnese, proposta e contrato podem ser enviados sempre; o que faltar a paciente preenche no link.
- **Avisar em vez de bloquear.** Bloqueio só no que é legal/financeiro (contrato assinado, sinal pago).
- **Link novo não cancela o anterior** (caso Karine, 07/12: o link enviado foi desativado por outro gerado e não enviado). Todos valem o prazo; o primeiro uso encerra os demais. Mensagem certa: "já usado" × "venceu" × "substituído".

## 2. Confirmação nos links (só WhatsApp)
| Link | Confirmação |
|---|---|
| Anamnese, proposta, portal, alteração de contrato | **WhatsApp** + "Li e concordo" |
| Contrato | **WhatsApp + CPF** + "Li e concordo" |
- Campo "Confirme seu WhatsApp — o mesmo número que recebeu esta mensagem", **máscara** `(13) 99658-8258`, teclado numérico; aceita com/sem 55 e com/sem o 9 (compara os últimos 8 dígitos). CPF com máscara `000.000.000-00`; se não houver no cadastro, o digitado passa a valer.
- Nome **não é digitado** (vem do cadastro e aparece no documento).
- Nenhum pedaço do número aparece na tela. 5 erros bloqueiam o link.
- Registro da assinatura: número confirmado, CPF (contrato), data/hora, aparelho e link enviado.
- Substitui: data de nascimento / 3 primeiros dígitos do CPF / nome digitado. Acaba a trava "cadastre a data de nascimento" e "envie o cadastro primeiro".

## 3. CRM simples e automático
Etapas: **Novo Contato → Conversa Inicial → Agendamento → Agendado → Contrato Fechado → Perdido**.

| Etapa | Entra sozinho quando… |
|---|---|
| Novo Contato | 1ª mensagem no WhatsApp ou cadastro manual (grava a origem/campanha) |
| Conversa Inicial | A pessoa respondeu |
| Agendamento | Pediu horário, recebeu opções/link de cadastro ou pedido de sinal |
| Agendado | Avaliação/atendimento marcado. Selos: **compareceu**, **proposta enviada** |
| Contrato Fechado | Contrato assinado, proposta aprovada com pagamento ou 1º pagamento (avulsa) |
| Perdido | 7 dias sem resposta (Conversa/Agendamento), 30 dias após proposta, falta sem remarcar em 7 dias ou proposta recusada. Grava o motivo |

- O sistema **só avança** o cartão; a dona arrasta para qualquer lado. Perdido que volta a escrever → Conversa Inicial.
- Nada bloqueia: anamnese, proposta e contrato em qualquer etapa. Quem já chega e marca vai direto para Agendado.
- **Painel por campanha/origem:** novos → conversaram → em agendamento → agendados (compareceram) → fechados (R$) · perdidos.
- Agendado, Contrato Fechado e Perdido funcionam sem a Aura; Novo Contato, Conversa Inicial e origem dependem da Aura.

### Automático em cada etapa (cada item liga/desliga e tem texto editável; envio sozinho depende da Aura)
- **Novo Contato:** boas-vindas + pergunta de interesse; aviso no sino.
- **Conversa Inicial:** Aura tira dúvidas (tratamentos cadastrados); retomada em 24 h; Perdido em 7 dias.
- **Agendamento:** horários livres reais; link de cadastro; pedido de sinal; retomada em 24 h.
- **Agendado:** confirmação ao marcar; anamnese automática; lembrete 24 h antes; aviso à dona se não confirmou até 4 h antes; após avaliação, "enviar proposta?"; lembrete da proposta em 2 dias; falta → mensagem para remarcar.
- **Contrato Fechado:** boas-vindas com portal e cópia do contrato; lembrete antes de cada sessão; manutenção/renovação; aniversário.
- **Perdido:** retomada única após 30 dias (desligada por padrão).

## 4. Prontuário da paciente
Aba **Prontuário**, aberta por padrão na ficha da paciente.
- **Alerta no topo:** alergias, medicamentos, gestação, contraindicações (da última anamnese) ou "Anamnese pendente · Enviar link".
- **Anotar:** campo livre + modelo opcional de procedimento (produto, lote, quantidade, região). Grava data, hora e autor; não se apaga, corrige-se com nova anotação. Pode ligar a uma sessão.
- **Linha do tempo:** anotações, sessões, evolução, anamneses e fotos, com links para a anamnese completa e a galeria do dia; atalhos "Todas as fotos", "Anamneses", "Antes e depois".
- "Notas e Observações" + "Evolução" passam a ser as anotações do Prontuário.
- Só a Dra/profissionais veem as anotações clínicas; cada abertura fica no registro de acessos (LGPD). Pensado para celular.

## 5. Pós-sessão: agradecimento e cuidados
- Botão **"Concluir e enviar cuidados"** ao final da sessão (modal do agendamento e Prontuário). Conclui o atendimento e abre a mensagem pronta.
- **Cuidados por tratamento:** campo "Cuidados pós-procedimento" no cadastro do tratamento, com **modelos prontos** por tipo (toxina, preenchimento, peeling, laser/luz, bioestimulador, limpeza de pele, depilação, corporal) que a Dra revisa e edita. Sem texto cadastrado, vai só o agradecimento.
- Mensagem: "Obrigada pela visita hoje, [Nome]! 💚 Cuidados para os próximos dias após [tratamento]: … Qualquer reação diferente, fale com a gente por aqui." + data da próxima sessão, se houver.
- Opcional, desligado por padrão: lembrete em 48 h "Como você está?".
- Sem Aura: abre o WhatsApp com o texto pronto (1 toque). Com Aura: envia sozinho.
- Grava no Prontuário "Cuidados enviados em dd/MM/yyyy HH:mm".
- Textos de cuidados são orientação geral da clínica; a responsabilidade pelo conteúdo é da Dra (aviso na tela de cadastro).

## 7. Base de marketing
- Toda pessoa (contato ou paciente) entra automaticamente na **base de marketing** da clínica, com origem, tratamentos feitos, última visita, aniversário e etapa do funil.
- **Consentimento (LGPD):** novo aceite "Quero receber novidades e promoções" (separado do uso de imagem, que já existe), pedido no cadastro/links e com **descadastro em 1 toque** ("Responda SAIR"). Sem consentimento: só mensagens de atendimento (lembrete, cuidados, pesquisa), nunca promoção.
- **Segmentos prontos:** fez tratamento X, sem visita há 60/90 dias, aniversariantes do mês, avaliou e não fechou, perdidos por motivo, por campanha de origem.
- **Usos:** campanha pela Aura para um segmento, lista para público personalizado da Meta (exportar CSV só de quem consentiu), e a tela Retorno que já existe.

## 8. Pesquisa de satisfação pós-tratamento (opcional)
- Já existe a tela "Avaliações pós-sessão" (`session_feedback`: nota, atendimento, espera). Evoluir para:
- **Envio automático X dias após o procedimento** (X por tratamento; padrão 7 dias; toxina 15, preenchimento 15, bioestimulador 30), por link com confirmação de WhatsApp.
- **Perguntas (até 4 + aberta):**
  1. Como você está se sentindo depois do procedimento? (1–5)
  2. Quanto o resultado atendeu sua expectativa? (1–5)
  3. Como foi o atendimento da equipe? (1–5)
  4. Você indicaria a clínica para uma amiga? (0–10)
  5. Quer contar algo mais? (texto livre, opcional)
- **Nota baixa ou relato de reação** → aviso imediato para a Dra no sino e no Prontuário (para ligar para a paciente).
- **Nota alta (9–10)** → mensagem opcional pedindo avaliação no Google / indicação (link de indicação que já existe).
- Resposta grava no Prontuário e no painel de Avaliações (média por tratamento e por profissional).

## 9. Retorno virtual (videochamada)
- Botão **"Convidar para retorno virtual"** na ficha/Prontuário e, opcional, envio automático X dias após o procedimento (pode ir junto com a pesquisa).
- Mensagem: "Olá, [Nome]! A Dra [nome] quer saber como você está após o [tratamento]. Escolha um horário para um retorno por vídeo de 15 minutos, sem custo:" + link.
- **Agendamento pelo link:** a paciente escolhe horário livre na agenda da Dra (tipo novo **"Retorno virtual"**, 15 ou 20 min, configurável).
- **Vídeo:** link de sala gerado na hora (Google Meet ou Jitsi, sem instalar nada), enviado na confirmação e no lembrete 1 h antes. Integração com Google Meet exige conectar a conta Google da clínica; Jitsi funciona sem conta.
- Após a chamada: anotação no Prontuário (com o modelo de reavaliação) e, se for o caso, "enviar proposta".
- Conta como atendimento no funil (selo "retorno virtual"), sem cobrança por padrão.

## 6. Aura — implantação acelerada
- **Fase A (semanas):** confirmação, lembrete 24 h, anamnese ao agendar, sinal, cuidados pós-sessão, retorno/aniversário — usando os links que já existem.
- **Fase B:** atender novos contatos, oferecer horários reais, marcar (autor "integração"), passar para a dona quando não souber, retomadas.
- **Fase C:** dúvidas de preço/tratamentos e envio de proposta para aprovação da dona.
- Implantação guiada em 15 min (WhatsApp, 5 tratamentos, horários) e mensagens prontas ligadas por padrão. Piloto: clínica Dra. Rafaela Erasmo, medindo confirmações e faltas.

## Ordem sugerida
1. Tirar travas + confirmação por WhatsApp + link que não morre (itens 1 e 2).
2. Pós-sessão com cuidados (item 5) — rápido e muito visível para a paciente.
3. Prontuário (item 4).
4. CRM automático + painel por campanha (item 3), começando pelas etapas que não dependem da Aura.
5. Pesquisa de satisfação (item 8) e base de marketing (item 7).
6. Retorno virtual (item 9).
7. Aura fases A → B → C (item 6), em paralelo a partir do passo 2.

## Decisões fechadas
- CRM continua, mas simples, automático e não obrigatório.
- Compareceu e proposta enviada são selos, não etapas.
- Perdido: 7 dias sem resposta; 30 dias após proposta.
- Confirmação: só WhatsApp; contrato WhatsApp + CPF; nome não é digitado.

## Decisões fechadas em 09/12/2026 ("Aceitar todas" — valem as recomendações)
| # | Decisão | Decisão |
|---|---|---|
| P1 | Anotação do prontuário: livre ou com campos? | Livre + modelo opcional de procedimento (produto, lote, quantidade, região) |
| P2 | Pós-sessão: enviar sozinho ao concluir ou a Dra toca para enviar? | A Dra toca ("Concluir e enviar cuidados"); com Aura, opção de automático |
| P3 | Modelos de cuidados prontos vêm ligados? | Vêm preenchidos, mas a Dra revisa antes do 1º envio |
| P4 | Ordem de execução | A sugerida acima |
| P5 | Base de marketing: pedir consentimento de promoções em todos os links ou só no cadastro? | No cadastro e no 1º link que a pessoa abrir (uma vez só) |
| P6 | Pesquisa: dias após o procedimento | Padrão 7; por tratamento (toxina/preenchimento 15, bioestimulador 30) |
| P7 | Retorno virtual: Google Meet ou Jitsi? | Jitsi no começo (sem conta, sem custo); Meet como opção depois |
| P8 | Retorno virtual: automático ou só quando a clínica clica? | Só quando a clínica clica; automático como opção |
