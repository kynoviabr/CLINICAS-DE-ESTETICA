# Especificação — Prontuário da paciente

Plano: `docs/ux/plano-simplificacao.md`, item 4 (decisão P1). Escopo: sistema das clínicas.

## Problema
- A ficha da paciente tem 11 abas; a Dra precisa saber onde está cada coisa.
- **Notas e Observações** ficam num único texto dentro de `patients.notes`: qualquer pessoa da equipe que lê a ficha (inclusive recepção e vendas) vê as notas, e uma nota **pode ser apagada** sem rastro.
- O que foi feito em cada sessão (`session_records.notes / products_used / observations`) não aparece junto das notas, das anamneses e das fotos.
- Produto e lote usados não têm campo próprio — importante em caso de reação.

## 1. Onde
Ficha da paciente → nova aba **Prontuário**, **primeira e aberta por padrão** para admin e profissional. Recepção e vendas continuam abrindo em **Dados**.

## 2. Tela (celular primeiro)

```
┌ Alerta ───────────────────────────────────────────────┐
│ ⚠ Alergia: dipirona · Gestante: não · Usa: isotretinoína│
│ Última anamnese: 02/12/2026 · Ver completa              │
└────────────────────────────────────────────────────────┘
[ Escrever no prontuário…                         ] [Salvar]
  + Procedimento (produto, lote, quantidade, região)
  Ligar à sessão: [Hoje 14:00 · Toxina ▼]

Linha do tempo                      [Tudo ▼] [Buscar]
09/12/2026 14:32 · Dra. Paula · Anotação
   Aplicação glabela e frontal. Sem intercorrências.
   Procedimento: Botox 100U · lote AB123 · 20 U · glabela
08/12/2026 · Sessão 2/5 · Toxina · Dra. Paula
02/12/2026 · Anamnese Facial preenchida · Ver
02/12/2026 · 4 fotos (antes) · Ver galeria
```

### 2.1 Alerta no topo
- Lido da **última anamnese preenchida**: alergias, medicamentos em uso, gestação/amamentação, doenças e contraindicações marcadas como "sim" (lista de perguntas-chave por modelo de ficha, configurada no código para os modelos padrão; nas fichas personalizadas, a clínica marca quais perguntas são "alerta").
- Sem anamnese: "Anamnese pendente" + botão **Enviar link** (fluxo da etapa 1).
- Anamnese com mais de 12 meses: "Anamnese de dd/MM/yyyy — pedir atualização?".

### 2.2 Anotar
- Campo livre (até 5.000 caracteres), salvar com 1 toque; rascunho **não** fica no aparelho (sem dado de paciente no navegador).
- **Produtos usados** (opcional, recolhido, botão "+ Produto"): **produto**, **marca**, **lote**, **validade**, quantidade + unidade (U, mL, seringa, ampola) e região. Pode repetir para vários produtos. Tudo opcional menos o produto.
- **Para ser prático (não virar formulário):**
  - Produto escolhido da lista de **Insumos e produtos** já traz a **marca** cadastrada (campo `brand` que já existe).
  - **Lote e validade lembrados:** ao escolher o produto, preenche com o **último lote e validade usados na clínica** para aquele produto; a Dra só confirma ou troca.
  - **Lotes guardados por produto:** cada lote novo digitado fica na lista daquele produto ("AB123 · vence 06/2027"), para escolher com 1 toque nas próximas vezes; lote vencido não aparece.
  - **Aviso de validade:** se a validade já passou, aviso em vermelho "Produto vencido em dd/MM/yyyy" (não bloqueia, registra).
  - Validade no formato mês/ano (MM/AAAA), como vem na caixa.
  - **Pré-preenchido pelo tratamento:** ao ligar à sessão, sugere os produtos padrão do tratamento (insumos que o tratamento já tem), com quantidade padrão.
  - Opcional depois: foto da etiqueta do lote (fica para outra etapa).
- **Busca por lote:** no Prontuário e em Insumos, "Quem recebeu o lote AB123?" lista as pacientes (útil em recall ou reação).
- **Ligar à sessão** (opcional): sugere o atendimento de hoje da paciente; grava `appointment_id`.
- Gravado: data/hora, autor, texto, procedimento(s).
- **Não se apaga nem se edita.** Para corrigir: "Corrigir" cria nova anotação ligada à anterior ("Correção de 09/12 14:32"); a original fica riscada com "corrigida em …". Admin pode **ocultar** por engano grave (ex.: paciente errada) com motivo — fica no registro de acessos, nunca é apagada.

### 2.3 Linha do tempo
Mais recente primeiro. Tipos:
| Tipo | Fonte | Link |
|---|---|---|
| Anotação | nova tabela | — |
| Sessão realizada | `session_records` (notes, products_used, observations) | abre a sessão |
| Medidas/evolução | `patient_metrics` | aba Evolução (gráficos continuam lá) |
| Anamnese preenchida | `patient_anamneses` | abre a ficha completa |
| Fotos | `patient_photos` (agrupadas por dia) | galeria do dia; "Antes e depois" |
| Cuidados enviados | etapa pós-sessão (quando existir) | — |
| Notas antigas | `patients.notes` migradas | — |
- Filtro: Tudo · Anotações · Sessões · Anamneses · Fotos. Busca por texto nas anotações.
- Carrega 30 itens e "Ver mais".
- Fotos aparecem como miniaturas por link assinado (como hoje), nunca links públicos.

### 2.4 Atalhos
"Todas as fotos" · "Anamneses" · "Antes e depois" · "Nova sessão".

## 3. Quem vê e quem escreve
| Papel | Alerta | Anotações (ler) | Anotar | Ocultar |
|---|---|---|---|---|
| Admin | Sim | Sim | Sim | Sim |
| Profissional | Sim | Sim | Sim (de qualquer paciente da clínica) | Não |
| Recepção | **Só o alerta** (segurança no atendimento) | Não | Não | Não |
| Vendas, paciente, anônimo | Não | Não | Não | Não |
- Portal da paciente: **não** mostra anotações clínicas.
- **Registro de acessos (LGPD):** abrir o Prontuário grava um acesso (uma vez por paciente por pessoa a cada 30 min), aproveitando o registro que já existe; aparece na aba "Acessos" do admin.

## 4. O que acontece com as abas atuais
- **Notas e Observações:** as notas de `patients.notes` são **migradas** para anotações (data e autor originais quando existirem; senão "Nota antiga · importada em dd/MM/yyyy"). A aba some; o campo `patients.notes` deixa de ser usado (não é apagado nesta etapa).
- **Evolução:** continua como aba (gráficos de medidas); as medidas também aparecem na linha do tempo.
- **Sessões, Fotos, Anamnese:** continuam; o Prontuário só linka.
- Ordem das abas: Prontuário · Dados · Agenda · Anamnese · Fotos · Sessões · Evolução · Propostas · Contratos · WhatsApp · (Feedback) · (Acessos).

## 5. Banco (resumo técnico)
- Tabela `public.clinical_notes`: id, clinic_id, patient_id, appointment_id null, author_id, created_at, body text (≤5000), procedures jsonb (lista {product, brand, cost_item_id?, lot, expiry (mês/ano), quantity, unit, area}), corrects_id null (→ nota corrigida), hidden_at, hidden_by, hidden_reason, imported boolean.
  - RLS ligada; **sem** políticas de escrita; leitura por admin/profissional da clínica.
  - Sem UPDATE/DELETE para `authenticated` (só funções).
- Funções `security definer`, `search_path = ''`, execução só `authenticated`:
  - `clinical_note_add(p_patient_id, p_body, p_procedures, p_appointment_id, p_corrects_id)` — admin/profissional; valida clínica, tamanho, appointment da mesma paciente.
  - `clinical_note_hide(p_note_id, p_reason)` — só admin; motivo obrigatório.
  - `patient_chart(p_patient_id, p_before timestamptz, p_kind text)` — devolve alerta + 30 itens da linha do tempo já juntos; grava o acesso; recepção recebe só o alerta.
- Tabela `public.product_lots` (clinic_id, cost_item_id ou nome do produto, brand, lot, expiry, last_used_at): alimentada pelas anotações; leitura por admin/profissional; usada para sugerir lote e validade.
- Função `lot_recipients(p_lot text)` — admin/profissional; lista pacientes e datas que receberam o lote.
- Migração das notas antigas (`patients.notes` → `clinical_notes`, `imported = true`), idempotente.
- Testes de banco por função: admin, profissional, recepção (só alerta, sem escrita), vendas, outra clínica, anônimo; nota não editável/apagável; correção; ocultar sem motivo recusado; appointment de outra paciente recusado; migração idempotente.

## 6. Fora do escopo
- Assinatura digital (certificado ICP) do prontuário.
- Exportar prontuário em PDF (fica para depois; a LGPD já tem exportação de dados da paciente).
- Modelo de evolução por tratamento além do "procedimento".

## Decisões — fechadas em 09/12/2026 ("Aceitar todas" — valem as recomendações)
| # | Decisão | Decisão fechada |
|---|---|---|
| R1 | Recepção vê o alerta (alergias etc.)? | Sim, só o alerta |
| R2 | Profissional anota em qualquer paciente ou só nas que atendeu? | Qualquer paciente da clínica (clínica pequena, a Dra cobre colegas) |
| R3 | Migrar as notas antigas e tirar a aba "Notas e Observações"? | Sim |
| R4 | Admin pode ocultar anotação (nunca apagar)? | Sim, com motivo e registro |
| R5 | Produto do procedimento puxa da lista de insumos? | Sim, com opção de texto livre |
| R6 | Lembrar último lote/validade e guardar lotes por produto? | Sim |
| R7 | Busca "quem recebeu o lote X"? | Sim, para admin e profissional |
