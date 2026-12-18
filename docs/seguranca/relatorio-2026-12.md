# Relatório de segurança — dezembro de 2026

Revisão completa do Kynovia Estética (site, banco Supabase, funções do servidor, Git e dependências).
Legenda: ✅ já estava protegido · 🔧 corrigido nesta revisão · ⚠️ pendente (precisa de decisão ou plano)

| # | Item pedido | Situação | O que foi visto / feito |
|---|---|---|---|
| 1 | Autenticação de verdade | ✅ | Login do Supabase Auth (senhas com hash bcrypt no servidor), duas etapas (MFA) para admin, sessão com troca de token a cada uso. |
| 2 | Esconder chaves de API | ✅ | O navegador só recebe a chave pública (publishable). Chaves secretas ficam só nas funções do servidor. Nenhuma chave secreta no código. |
| 3 | Proteger o banco | ✅ | Todas as tabelas com RLS; nenhuma política aberta ao público; views com `security_invoker`; funções com `search_path` fixo. Teste sem login: zero linhas em pacientes, agenda, contratos, propostas, leads. |
| 4 | Forçar HTTPS | 🔧 | A Vercel já redireciona para HTTPS. Adicionado HSTS (navegador passa a recusar HTTP por 2 anos). |
| 5 | Hash das senhas | ✅ | Feito pelo Supabase Auth (bcrypt). O app nunca guarda senha. |
| 6 | Validar formulários no servidor | ✅ / ⚠️ | Links públicos (anamnese, proposta, contrato, sinal) validam no banco. **Produção aceita senha de 6 caracteres sem regra**; homologação exige 8 com maiúscula, minúscula e número. Ver pendência A. |
| 7 | Proteção contra XSS | 🔧 | Biblioteca de limpeza (DOMPurify) atualizada (tinha falha conhecida). Prévia de contrato, modelo de contrato e geração de PDF agora sempre limpam o HTML (tira scripts e eventos). |
| 8 | Registrar e monitorar atividade suspeita | ✅ | Sentry para erros; registro de acesso a prontuário/fotos (LGPD); log de login do Supabase; links públicos bloqueiam após 5 tentativas erradas. |
| 9 | Trancar rotas de admin | ✅ | Tela bloqueia por papel e permissão; o banco e as funções conferem "é admin desta clínica" antes de convidar equipe, resetar MFA, automações. |
| 10 | Consultas parametrizadas | ✅ | Todo acesso passa pelo cliente Supabase/RPC (parâmetros separados). Teste de injeção (`'; drop table…`) foi tratado como texto. |
| 11 | Conferir variáveis de ambiente | 🔧 | Só variáveis públicas com prefixo `VITE_`. `.gitignore` não bloqueava `.env`: corrigido. |
| 12 | Limite de requisições | ✅ / ⚠️ | Login, e-mail e códigos têm limite no Supabase; links públicos travam após tentativas erradas. Não há limite geral no site (ver pendência C). |
| 13 | Restringir CORS | ✅ (aceito) | Funções respondem a qualquer origem, mas exigem token no cabeçalho (não usam cookie), então outro site não consegue agir em nome do usuário. Mantido para não quebrar o app iOS/Android. |
| 14 | Cabeçalhos de segurança | 🔧 | Adicionados: HSTS, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` e CSP mínima (não pode ser embutido em outro site, sem `<object>`, sem troca de `base`). |
| 15 | Cookies de sessão | ✅ (não se aplica) | O app não usa cookie de sessão; o token vai no cabeçalho `Authorization`. |
| 16 | Proteção CSRF | ✅ (não se aplica) | Sem cookie de sessão não há CSRF: outro site não tem como enviar o token. |
| 17 | Link de redefinir senha expira | ✅ | Expira em 1 hora e só pode ser usado uma vez. |
| 18 | Tipo e tamanho de upload | 🔧 | Tamanhos já limitados (2 MB logo, 15 MB fotos, 25 MB documentos). **Tipos estavam livres** em contratos, documentos, anamneses e arquivos do paciente, e logo/fotos aceitavam SVG. Agora: só PDF, PNG, JPEG, WEBP (e HEIC nas fotos). |
| 19 | Preços e pagamentos | ✅ | Páginas públicas não recebem valor do navegador; valores vêm do banco. Não há cobrança online com cartão no app. |
| 20 | Modo debug em produção | ✅ | Sem source maps, sem `console.log` no código, Sentry só com DSN configurado. |
| 21 | Dependências vulneráveis | 🔧 / ⚠️ | `npm audit fix` aplicado; DOMPurify 3.5.1 e React Router 6.30.6. Restam: React Router (correção só na versão 7) e ExcelJS (falhas em *ler* zip; o app só *gera* planilhas). Ver pendência D. |
| 22 | Pacotes sem uso | ✅ | Nenhum: os 4 apontados pelo depcheck são usados (app nativo e CSS). |
| 23 | Arquivos expostos | ✅ | Pasta `public` só tem ícones e `robots.txt`; nenhum `.env`, backup ou planilha publicada. |
| 24 | Segredo vazado no histórico do Git | ✅ | 483 commits varridos. Só há chaves públicas (anon/publishable) num `.env` antigo. Nenhuma chave secreta, token ou senha. |
| 25 | Revogar e trocar chaves comprometidas | ✅ | Nada comprometido; nenhuma troca necessária. |
| 26 | Revisão completa | 🔧 | Achado extra: a tela de duas etapas redirecionava para qualquer endereço do link (`?next=`), o que permitiria mandar a pessoa para um site falso depois do login. Corrigido: só aceita caminhos do próprio app. Funções de gatilho e a consulta de consentimento deixaram de ser chamáveis por visitantes. |

## Testes feitos

- Visitante sem login (homologação): pacientes, agenda, clínicas, contratos, propostas, leads e papéis → 0 linhas; prontuário → recusado; lista de arquivos de contratos → vazia; rotina interna da agenda → 401; token falso de anamnese com tentativa de injeção → "inválido".
- Testes automáticos novos: redirecionamento seguro, limpeza de HTML, permissões das funções e tipos de arquivo no banco.
- Verificações: tipos, 426 testes do app, lint, build, migrações e testes de banco num Postgres local.

## Pendências que dependem de você

- **A. Senha em produção:** subir o mínimo de 6 para 8 caracteres com maiúscula, minúscula e número (igual à homologação). Vale para senhas novas; as atuais continuam funcionando.
- **B. Bloquear senhas vazadas (Have I Been Pwned):** recurso do plano Pro do Supabase.
- **C. Limite geral de requisições / CAPTCHA no login:** regra de firewall da Vercel e CAPTCHA do Supabase. Exige escolher o serviço (Turnstile ou hCaptcha).
- **D. React Router 7:** migração de versão maior, para um PR próprio.
