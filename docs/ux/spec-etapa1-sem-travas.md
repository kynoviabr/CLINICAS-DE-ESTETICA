# Especificação — Etapa 1: sem travas, confirmação por WhatsApp e links que não morrem

Plano: `docs/ux/plano-simplificacao.md` (itens 1 e 2). Escopo: sistema das clínicas.

## Problema
- A clínica é travada antes de enviar: anamnese para lead exige o cadastro feito antes ("Envie o link de cadastro primeiro"); anamnese para paciente exige data de nascimento cadastrada.
- A paciente confirma identidade de 3 jeitos diferentes (data de nascimento, 3 primeiros dígitos do CPF ou nada) e digita o nome; a data no celular confunde.
- Gerar um link de cadastro novo desativa o anterior, mesmo sem enviar (caso Karine, 07/12). A tela diz "venceu", o que confunde.

## 1. Confirmação única: WhatsApp (e CPF no contrato)

| Link | Pede |
|---|---|
| Anamnese | WhatsApp |
| Proposta (aprovar) | WhatsApp + "Li e concordo" |
| Contrato (assinar) | WhatsApp + CPF + "Li e concordo" |
| Alteração/cancelamento de contrato | WhatsApp + "Li e concordo" |
| Portal | WhatsApp (1ª entrada pelo link) |
| Cadastro, sinal, lembrete, cópia do contrato, agendar, indicar | Sem mudança (não confirmam identidade) |

**Campo WhatsApp**
- Rótulo "Confirme seu WhatsApp", ajuda "O mesmo número que recebeu esta mensagem".
- Máscara `(13) 99658-8258` enquanto digita; teclado numérico; aceita colar com +55, espaços e traços.
- Confere os **últimos 8 dígitos** com o telefone do cadastro (resolve 55 e o 9 da frente).
- Sem dica do número na tela: só pede e confere.
- Campo grande (fonte 18+), exemplo de formato abaixo do campo: "Exemplo: (13) 99658-8258".
- Depois de 2 erros, aparece o botão **"Preciso de ajuda"** (abre o WhatsApp da clínica com "Não consegui confirmar meu número no link").
- 5 erros → link bloqueado ("Link bloqueado por tentativas erradas. Peça um novo à clínica."). Contador por link, como hoje na anamnese.
- Erro: "Esse número não confere com o cadastro na clínica. Restam N tentativas."

**Campo CPF (só contrato)**
- Máscara `000.000.000-00`, valida dígitos verificadores na tela.
- Cadastro **com** CPF: precisa conferir. **Sem** CPF: o digitado é gravado na paciente (se não pertencer a outra paciente da clínica; se pertencer, recusa com "Este CPF já está em outro cadastro. Fale com a clínica.").

**Nome**
- Não é digitado. A tela mostra "Assinando como **[nome do cadastro]**". Se o nome estiver errado, link "Meu nome está errado" → mensagem para a clínica pelo WhatsApp.

**Sem telefone no cadastro** (raro: lead criado sem telefone): o link não pede confirmação e a equipe vê o aviso "Sem WhatsApp no cadastro: o link não pedirá confirmação" ao gerar.

**Registro de aceite/assinatura** (tabelas de aceite já existentes): grava `identity_method = 'whatsapp'` ou `'whatsapp_cpf'`, últimos 4 dígitos do número conferido, CPF (contrato), data/hora, IP, aparelho e id do link. A folha de assinatura do PDF passa a mostrar "Identidade confirmada pelo WhatsApp final 8258 (e CPF)".

## 2. Sem travas para a equipe
- **Anamnese para lead sem cadastro:** permitido. Ao gerar, o sistema cria a paciente a partir do lead (nome + telefone), reaproveitando `lead_ensure_patient` e afrouxando a exigência de cadastro preenchido. Se o lead tiver CPF igual a uma paciente existente, liga a ela (regra atual).
- **Anamnese sem data de nascimento:** permitido (a confirmação passa a ser o WhatsApp). A data de nascimento entra como pergunta da própria ficha, se a clínica quiser.
- **Proposta e contrato para lead:** mesmo caminho — cria a paciente a partir do lead ao gerar.
- Avisos, nunca bloqueios: "Sem CPF: ela informa ao assinar o contrato."
- Continuam bloqueando: contrato já assinado, proposta vencida, link usado.

## 3. Links que não morrem sozinhos
- **Cadastro do lead:** gerar link novo **não desativa** os anteriores. Todos valem 7 dias; o primeiro cadastro enviado encerra os demais.
- Conferido no código: anamnese, proposta, agendamento e portal já não desativam o anterior. Contrato só desativa em **reemissão** (o conteúdo mudou) — mantém.
- **Mensagens na página do link**, separadas:
  - Já usado: "Este link já foi usado. Obrigada!"
  - Vencido: "Este link venceu. Peça um novo à clínica pelo WhatsApp."
  - Substituído (contrato reemitido / proposta cancelada): "Este link foi substituído. Use o último que a clínica enviou."
  - Bloqueado por tentativas: como acima.

## Banco (resumo técnico)
- Função `private.phone_matches(p_stored text, p_typed text)`: só dígitos, compara os últimos 8; `search_path = ''`.
- Funções públicas dos links (`anamnese_link_open/submit`, aceite de proposta, assinatura de contrato, aditivo, portal) ganham `p_whatsapp text` (e `p_cpf` no contrato) **em novas versões** criadas em migração nova; as antigas continuam aceitando data de nascimento por 30 dias para links já enviados, depois são removidas.
- `identity_check_kind` passa a devolver `'whatsapp'`, `'whatsapp_cpf'` ou `'none'`.
- Contador de tentativas em `proposal_links`, `contract_links`, `portal_links` (anamnese já tem).
- `create_lead_signup_link` deixa de expirar os anteriores; o envio do cadastro expira os irmãos.
- Novas funções `security definer`, `search_path = ''`; as públicas executáveis por `anon` (como as atuais dos links), as da equipe só por `authenticated`.
- **Testes de banco:** número certo, número com 55/sem 9, número errado (contador), 5 erros (bloqueio), CPF certo/errado/novo/duplicado, outra clínica, anônimo sem token, link usado/vencido/substituído, dois links de cadastro válidos e o primeiro uso encerrando o outro.

## Tela (resumo)
- Componente único `<IdentityConfirm>` (WhatsApp com máscara + CPF opcional) usado em anamnese, proposta, contrato, aditivo e portal; substitui a data de nascimento e o nome em `AcceptForm` e em `PublicAnamnesePage`.
- Botões da equipe deixam de checar cadastro/data de nascimento; mostram só os avisos.
- Textos das mensagens de WhatsApp: troca "Vai pedir sua data de nascimento…" / "seu nome completo e um dado do cadastro…" por "Para sua segurança, vamos pedir para confirmar seu número de WhatsApp."

## Fora do escopo (próximas etapas)
- Unificar lead e paciente em uma ficha só (vai com o CRM automático).
- Mudanças no CRM, Prontuário, pós-sessão, pesquisa, marketing, retorno virtual e Aura.

## Decisões — fechadas em 09/12/2026 (valem as recomendações)
| # | Decisão | Decisão fechada |
|---|---|---|
| E1 | Links já enviados com data de nascimento: aceitar por quanto tempo? | 30 dias, depois só WhatsApp |
| E2 | Anamnese para lead: criar a paciente na hora de gerar o link? | Sim (ela aparece em Pacientes como "cadastro incompleto") |
| E3 | Mostrar "final 8258" na folha de assinatura do PDF? | Sim (só os 4 últimos dígitos) |
| E4 | Lead sem telefone: link sem confirmação ou bloquear? | Sem confirmação, com aviso para a equipe |
