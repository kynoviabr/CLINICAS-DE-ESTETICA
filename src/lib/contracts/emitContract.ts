import { format } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { generateContractPDF } from '@/lib/contractPDF';
import { renderContractTemplate, type ContractTemplateData } from '@/lib/contractTemplateRenderer';
import { buildLetterhead, documentFooter } from '@/lib/documents/letterhead';
import { loadClinicLetterhead } from '@/hooks/useClinicLetterhead';
import { describeDueDates, describePaymentMethods } from '@/lib/documents/contractPayment';
import { buildContractPaymentNotes, upsertContractFinancialForecast } from '@/lib/contractFinance';
import { contractIssuanceKey, replacementNoteHtml } from '@/lib/contracts/reissue';
import { advanceDetailsText, withAdvance, type CreditDeposit } from '@/lib/finance/deposit';
import { nameWithUnits, type UnitFields } from '@/lib/proposals/units';
import { formatCpf, formatPatientAddress } from '@/lib/patients/validation';
import { paymentConditionLabels, type PaymentCondition, type PaymentConfig, type PaymentMethod } from '@/components/contracts/ContractPaymentConfigurator';
import type { Json } from '@/integrations/supabase/types';

export async function computeSHA256(text: string) {
  const hashBuffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface EmitContractInput {
  clinicId: string;
  userId: string;
  proposalId: string;
  /** null = o próprio paciente paga. */
  payerId: string | null;
  paymentMethods: PaymentMethod[];
  paymentConfig: PaymentConfig;
  paymentDetails: Partial<Record<PaymentMethod, string>>;
  paymentCondition: PaymentCondition;
  /** Sinais pagos que entram como adiantamento. */
  deposits?: CreditDeposit[];
}

/**
 * Gera o contrato completo a partir da proposta: texto do modelo + papel timbrado, PDF guardado,
 * código de integridade e registro em "Aguardando confirmação". É o mesmo resultado da tela de Contratos,
 * para a equipe poder gerar de qualquer lugar (CRM, ficha do paciente) e já enviar para assinar.
 */
export async function emitContractFromProposal(input: EmitContractInput): Promise<{ id: string; contractNumber: string }> {
  const { clinicId, userId, proposalId, payerId, paymentMethods, paymentConfig, paymentDetails, paymentCondition } = input;
  const deposits = input.deposits ?? [];
  const now = new Date();
  const formattedDate = format(now, 'dd/MM/yyyy');
  const contractNumber = `CT-${format(now, 'yyyyMMdd')}-${Math.floor(1000 + Math.random() * 9000)}`;

  const { data: proposal, error: proposalError } = await supabase
    .from('proposals')
    .select('id, proposal_number, patient_id, final_amount, patients(full_name, cpf, date_of_birth, payer_id, is_self_payer, address, address_number, address_complement, city, state, zip_code)')
    .eq('clinic_id', clinicId).eq('id', proposalId).single();
  if (proposalError || !proposal) throw new Error('Proposta não encontrada.');
  const patient = proposal.patients;

  const { data: payer } = payerId
    ? await supabase.from('payers').select('name, cpf, birth_date').eq('id', payerId).single()
    : { data: null };
  const { data: clinic } = await supabase.from('clinics').select('name, address, city, state, phone, email').eq('id', clinicId).single();
  const { data: cnpjSetting } = await supabase.from('clinic_settings').select('value').eq('clinic_id', clinicId).eq('key', 'cnpj').maybeSingle();

  const { data: items, error: itemsError } = await supabase
    .from('proposal_items').select('quantity, units_per_session, unit_label, treatments(name, num_sessions)').eq('proposal_id', proposal.id);
  if (itemsError) throw itemsError;
  const typedItems = (items || []) as Array<UnitFields & { quantity: number; treatments?: { name?: string | null; num_sessions?: number | null } | null }>;
  const treatmentNames = typedItems.map((i) => i.treatments?.name && nameWithUnits(i.treatments.name, i, i.quantity * (i.treatments.num_sessions || 1))).filter(Boolean).join(', ');
  const totalSessions = typedItems.reduce((t, i) => t + i.quantity * (i.treatments?.num_sessions || 1), 0);

  const { data: anamnesis } = await supabase.from('patient_anamneses').select('id').eq('patient_id', proposal.patient_id).order('created_at', { ascending: false }).limit(1).maybeSingle();
  const { data: template, error: templateError } = await supabase
    .from('contract_templates').select('*').eq('clinic_id', clinicId).eq('status', 'active').single();
  if (templateError || !template) {
    throw new Error('Nenhum modelo de contrato ativo encontrado para a clínica. Acesse Configurações > Contrato padrão para ativar um modelo.');
  }

  const paymentTermsText = [
    buildContractPaymentNotes(paymentMethods, paymentConfig, paymentDetails, paymentConditionLabels[paymentCondition]),
    ...(deposits.length ? [`${advanceDetailsText(deposits)}. Abatido do valor total.`] : []),
  ].join('\n');

  const renderData: ContractTemplateData = {
    clinic: {
      name: clinic?.name || '',
      cnpj: typeof cnpjSetting?.value === 'string' ? cnpjSetting.value : '',
      address: clinic?.address || '', city: clinic?.city || '', state: clinic?.state || '',
      phone: clinic?.phone || '', email: clinic?.email || '',
    },
    patient: {
      name: patient?.full_name || '',
      cpf: patient?.cpf ? formatCpf(patient.cpf) : '',
      birth_date: patient?.date_of_birth || '',
      address: formatPatientAddress(patient ?? {}),
    },
    payer: payer ? { name: payer.name || '', cpf: payer.cpf || '', birth_date: payer.birth_date || '' } : undefined,
    contract: { number: contractNumber, date: formattedDate, start_date: formattedDate, end_date: '' },
    treatments: { summary: treatmentNames || 'Tratamento estético', total_sessions: totalSessions },
    payment: withAdvance({
      total_value: new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(proposal.final_amount)),
      condition: paymentConditionLabels[paymentCondition],
      methods: describePaymentMethods(paymentMethods, paymentConfig),
      installments: paymentMethods.reduce((acc: number, m: PaymentMethod) => acc + (Number(paymentConfig[m]?.installments) || 1), 0),
      due_dates: describeDueDates(paymentMethods, paymentConfig, formattedDate),
    }, Number(proposal.final_amount || 0), deposits, template.content_html || ''),
    proposal: { number: proposal.proposal_number },
    anamnesis: { number: anamnesis?.id ? anamnesis.id.substring(0, 8).toUpperCase() : '' },
  };

  const rendered = renderContractTemplate(template.content_html, renderData);
  if (rendered.missingRequired.length > 0 || rendered.unknownPlaceholders.length > 0) {
    throw new Error(`Erros no modelo: Ausentes [${rendered.missingRequired.join(', ')}]. Desconhecidos [${rendered.unknownPlaceholders.join(', ')}]. Corrija no Contrato Padrão.`);
  }

  // Reemissão: contratos anteriores desta proposta e o que este substitui.
  const { data: previous, error: previousError } = await supabase.from('contracts')
    .select('id, contract_number, reissued_at, replaced_by_contract_id, created_at')
    .eq('clinic_id', clinicId).eq('proposal_id', proposal.id).order('created_at', { ascending: false });
  if (previousError) throw previousError;
  const replaced = (previous || []).find((r) => r.reissued_at && !r.replaced_by_contract_id) || null;
  const issuanceKey = contractIssuanceKey(proposal.id, (previous || []).length);

  const letterhead = await loadClinicLetterhead(clinicId);
  const html = buildLetterhead(letterhead) + (replaced ? replacementNoteHtml(replaced.contract_number || '') : '') + rendered.html
    + documentFooter(`${letterhead.name} · Contrato ${contractNumber} · Modelo v${template.version}`);

  const pdfPath = `${clinicId}/${proposal.patient_id}/${contractNumber}.pdf`;
  const documentHash = await computeSHA256(html);
  const pdf = await generateContractPDF(html);
  const { error: uploadError } = await supabase.storage.from('contracts').upload(pdfPath, pdf, { contentType: 'application/pdf', upsert: false });
  if (uploadError) throw uploadError;

  const { data: contract, error: insertError } = await supabase.from('contracts').insert({
    clinic_id: clinicId,
    patient_id: proposal.patient_id,
    payer_id: payerId,
    proposal_id: proposal.id,
    contract_number: contractNumber,
    issuance_key: issuanceKey,
    status: 'active',
    process_status: 'pending_confirmation',
    notes: paymentTermsText,
    template_html: html,
    contract_template_id: template.id,
    contract_template_version: template.version,
    template_snapshot_html: html,
    contract_data_snapshot: renderData as unknown as Json,
    generated_at: now.toISOString(),
    generated_by: userId,
    document_hash: documentHash,
    pdf_storage_path: pdfPath,
    signed_pdf_url: pdfPath,
    created_by: userId,
    replaces_contract_id: replaced?.id ?? null,
  }).select('id').single();
  if (insertError) {
    await supabase.storage.from('contracts').remove([pdfPath]);
    throw insertError;
  }

  await upsertContractFinancialForecast(contract.id);
  if (deposits.length) {
    const { error: depError } = await supabase.rpc('deposit_apply_to_contract', { p_contract_id: contract.id, p_deposit_ids: deposits.map((d) => d.id) });
    if (depError) throw new Error(`Contrato gerado, mas o sinal não foi abatido: ${depError.message}`);
  }
  return { id: contract.id, contractNumber };
}
