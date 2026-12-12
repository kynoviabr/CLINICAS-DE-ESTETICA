import LgpdPanel from '@/components/patient/LgpdPanel';
import { BrandButton } from '@/components/ui/brand-button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Edit } from 'lucide-react';

import { formatCpf } from '@/lib/patients/validation';





import type { PatientView } from '../patientView';
import { formatDateOnly } from '@/lib/dateOnly';

/** Ficha do paciente > aba "data". */
export function DataTab({ v }: { v: PatientView }) {
  const {
    id, role, patient, openEditPatient,
  } = v;
  return (
    <>
      <Card className="shadow-card">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>Informações Pessoais</CardTitle>
          <BrandButton size="sm" variant="outline" onClick={openEditPatient}>
            <Edit className="w-4 h-4" />
            Editar dados
          </BrandButton>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {[
              ['Nome', patient.full_name],
              ['E-mail', patient.email],
              ['Telefone', patient.phone],
              ['CPF', patient.cpf ? formatCpf(patient.cpf) : null],
              ['Nascimento', formatDateOnly(patient.date_of_birth)],
              ['Gênero', patient.gender === 'female' ? 'Feminino' : patient.gender === 'male' ? 'Masculino' : patient.gender],
              ['CEP', patient.zip_code],
              ['Endereço', [patient.address, patient.address_number, patient.address_complement].filter(Boolean).join(', ') || null],
              ['Cidade/UF', [patient.city, patient.state].filter(Boolean).join(' / ') || null],
            ].map(([label, value], i) => (
              <div key={i}>
                <dt className="text-muted-foreground text-xs uppercase tracking-wider">{label}</dt>
                <dd className="font-medium text-foreground mt-0.5">{value || '—'}</dd>
              </div>
            ))}
          </dl>

        </CardContent>
      </Card>
              <div className="mt-4">
        <LgpdPanel patientId={id!} patientName={patient.full_name} isAdmin={role === 'admin'} anonymized={!!(patient as { anonymized_at?: string | null }).anonymized_at} />
      </div>
    </>
  );
}
