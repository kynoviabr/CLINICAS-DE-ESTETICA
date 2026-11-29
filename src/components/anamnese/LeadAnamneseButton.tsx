import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { BrandButton } from '@/components/ui/brand-button';
import { useToast } from '@/hooks/use-toast';
import { SendAnamneseLink } from './SendAnamneseLink';

type Props = {
  leadId: string | null;
  patientId: string | null;
  /** Data em que a cliente terminou o cadastro online (null = ainda não preencheu). */
  signupCompletedAt?: string | null;
  clinicName?: string;
  treatmentId?: string | null;
  className?: string;
  /** Avisado quando o lead vira (ou é ligado a) uma paciente. */
  onPatient?: (patientId: string) => void;
};

/**
 * "Enviar Anamnese" para lead ou paciente. Lead com cadastro preenchido vira paciente no clique
 * (ou é ligado à paciente de mesmo CPF/telefone) e a janela da anamnese já abre.
 */
export function LeadAnamneseButton({ leadId, patientId, signupCompletedAt, clinicName, treatmentId, className, onPatient }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [converting, setConverting] = useState(false);
  const [converted, setConverted] = useState<string | null>(null);
  const currentPatient = patientId || converted;

  if (currentPatient) {
    return (
      <SendAnamneseLink
        key={currentPatient}
        patientId={currentPatient}
        clinicName={clinicName}
        treatmentId={treatmentId}
        label="Enviar Anamnese"
        size="sm"
        autoOpen={!!converted}
      />
    );
  }

  if (!leadId || !signupCompletedAt) {
    return (
      <BrandButton type="button" size="sm" variant="outline" disabled className={className}
        title={leadId ? 'Aguardando a cliente preencher o cadastro. Envie o link de cadastro primeiro.' : 'Vincule a um paciente para enviar a anamnese'}>
        <FileText className="w-4 h-4 mr-1" /> Enviar Anamnese
      </BrandButton>
    );
  }

  return (
    <BrandButton
      type="button"
      size="sm"
      variant="outline"
      className={className}
      disabled={converting}
      title="Cria o cadastro de paciente com os dados que ela preencheu e envia a anamnese"
      onClick={async () => {
        setConverting(true);
        const { data, error } = await supabase.rpc('lead_ensure_patient', { p_lead_id: leadId });
        setConverting(false);
        if (error) {
          toast({ title: 'Não foi possível preparar a anamnese', description: error.message, variant: 'destructive' });
          return;
        }
        const r = data as { patient_id: string; created: boolean };
        toast({ title: r.created ? 'Cadastro de paciente criado' : 'Ligado à paciente já cadastrada', description: 'Agora é só escolher a anamnese e enviar.' });
        setConverted(r.patient_id);
        onPatient?.(r.patient_id);
        qc.invalidateQueries({ queryKey: ['appointments'] });
        qc.invalidateQueries({ queryKey: ['crm-leads'] });
        qc.invalidateQueries({ queryKey: ['patients-list'] });
      }}
    >
      <FileText className="w-4 h-4 mr-1" /> {converting ? 'Preparando...' : 'Enviar Anamnese'}
    </BrandButton>
  );
}
