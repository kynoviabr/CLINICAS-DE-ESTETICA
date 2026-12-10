import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Heart, Loader2, Star } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { supabase } from '@/integrations/supabase/client';
import { BrandButton } from '@/components/ui/brand-button';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { SURVEY_QUESTIONS } from '@/lib/survey/survey';
import { referralUrl } from '@/lib/referral/referral';
import { cn } from '@/lib/utils';

type View = { state: 'open' | 'answered' | 'expired' | 'invalid'; first_name?: string; treatment_name?: string | null; clinic_name?: string; logo_url?: string | null };
type Result = { low: boolean; promoter?: boolean; google_review_url?: string | null; referral_code?: string | null };
type Key = (typeof SURVEY_QUESTIONS)[number]['key'];

/** Pesquisa de satisfação (sem login, feita para o celular). Uma resposta por link. */
export default function PublicSurveyPage() {
  const { token = '' } = useParams<{ token: string }>();
  const [view, setView] = useState<View | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [answers, setAnswers] = useState<Partial<Record<Key, number>>>({});
  const [comment, setComment] = useState('');
  const [reaction, setReaction] = useState(false);
  const [reactionText, setReactionText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  useDocumentTitle(view?.clinic_name ? `Pesquisa · ${view.clinic_name}` : 'Pesquisa');

  const load = () => {
    setLoadError(false);
    supabase.rpc('survey_public_get', { p_token: token }).then(({ data, error: e }) => {
      if (e) setLoadError(true); else setView(data as unknown as View);
    });
  };
  useEffect(load, [token]);

  const complete = SURVEY_QUESTIONS.every((q) => answers[q.key] !== undefined);

  const submit = async () => {
    if (!complete) { setError('Responda as 4 notas para enviar.'); return; }
    setBusy(true); setError('');
    const { data, error: e } = await supabase.rpc('survey_public_answer', {
      p_token: token, p_feeling: answers.feeling!, p_result: answers.result!, p_service: answers.service!, p_nps: answers.nps!,
      p_comment: comment.trim() || null, p_had_reaction: reaction, p_reaction_text: reaction ? reactionText.trim() || null : null,
    });
    setBusy(false);
    if (e) { setError(e.message?.includes('já foi respondida') ? 'Esta pesquisa já foi respondida.' : 'Não foi possível enviar. Tente de novo.'); return; }
    setResult(data as unknown as Result);
  };

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-bg-page px-4 py-8">
      <main className="mx-auto max-w-md space-y-5 rounded-2xl bg-background p-5 shadow-card">
        {view?.clinic_name && (
          <header className="flex items-center gap-3">
            {view.logo_url && <img src={view.logo_url} alt="" className="h-10 w-10 rounded-full object-cover" />}
            <p className="font-heading text-base font-semibold text-foreground">{view.clinic_name}</p>
          </header>
        )}
        {children}
      </main>
    </div>
  );

  if (loadError) return shell(
    <div className="space-y-3 text-center">
      <p className="text-sm text-foreground">Não foi possível abrir a pesquisa.</p>
      <BrandButton onClick={load}>Tentar de novo</BrandButton>
    </div>,
  );
  if (!view) return shell(<div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-label="Carregando" /></div>);
  if (view.state === 'invalid') return shell(<p className="text-center text-sm text-foreground">Este link não é válido. Se precisar, fale com a clínica pelo WhatsApp.</p>);
  if (view.state === 'expired') return shell(<p className="text-center text-sm text-foreground">Este link venceu. Obrigada mesmo assim! Se quiser contar algo, fale com a clínica pelo WhatsApp.</p>);
  if (view.state === 'answered' && !result) return shell(
    <div className="space-y-2 text-center"><CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden="true" /><p className="text-sm text-foreground">Obrigada! Sua resposta já foi recebida.</p></div>,
  );

  if (result) {
    if (result.low) return shell(
      <div className="space-y-2 text-center">
        <Heart className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
        <p className="text-base font-semibold text-foreground">Obrigada por contar.</p>
        <p className="text-sm text-muted-foreground">A Dra vai falar com você em breve.</p>
      </div>,
    );
    const referral = result.referral_code ? referralUrl(window.location.origin, result.referral_code) : null;
    return shell(
      <div className="space-y-4 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden="true" />
        <p className="text-base font-semibold text-foreground">Obrigada pela resposta!</p>
        {result.promoter && (result.google_review_url || referral) && (
          <>
            <p className="text-sm text-muted-foreground">Que bom! Quer ajudar outras pessoas a conhecer a clínica?</p>
            <div className="flex flex-col gap-2">
              {result.google_review_url && (
                <Button asChild size="lg"><a href={result.google_review_url} target="_blank" rel="noopener noreferrer"><Star className="mr-2 h-4 w-4" />Avaliar no Google</a></Button>
              )}
              {referral && (
                <Button asChild size="lg" variant="outline"><a href={referral} target="_blank" rel="noopener noreferrer">Indicar uma amiga</a></Button>
              )}
            </div>
          </>
        )}
      </div>,
    );
  }

  return shell(
    <>
      <div>
        <h1 className="font-heading text-lg font-semibold text-foreground">Oi{view.first_name ? `, ${view.first_name}` : ''}! Como você está?</h1>
        <p className="text-sm text-muted-foreground">
          {view.treatment_name ? `Sobre o seu ${view.treatment_name}. ` : ''}Leva 1 minuto.
        </p>
      </div>
      {SURVEY_QUESTIONS.map((q, qi) => (
        <fieldset key={q.key} className="space-y-2">
          <legend className="text-sm font-medium text-foreground">{qi + 1}. {q.label}</legend>
          <div className={cn('grid gap-1.5', q.max === 10 ? 'grid-cols-6 sm:grid-cols-11' : 'grid-cols-5')}>
            {Array.from({ length: q.max - q.min + 1 }, (_, i) => q.min + i).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={answers[q.key] === n}
                onClick={() => setAnswers((a) => ({ ...a, [q.key]: n }))}
                className={cn('h-11 rounded-lg border text-sm font-semibold transition-colors',
                  answers[q.key] === n ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground hover:bg-secondary')}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>{q.max === 10 ? 'Nada provável' : 'Muito ruim'}</span><span>{q.max === 10 ? 'Com certeza' : 'Ótimo'}</span>
          </div>
        </fieldset>
      ))}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <Checkbox id="reaction" checked={reaction} onCheckedChange={(v) => setReaction(v === true)} />
          <Label htmlFor="reaction" className="text-sm">Tive alguma reação (inchaço fora do normal, dor, manchas…)</Label>
        </div>
        {reaction && (
          <Textarea aria-label="Conte o que aconteceu" placeholder="Conte o que aconteceu" maxLength={1000} rows={3} value={reactionText} onChange={(e) => setReactionText(e.target.value)} />
        )}
      </div>
      <div className="space-y-1">
        <Label htmlFor="comment" className="text-sm">5. Quer contar algo mais? (opcional)</Label>
        <Textarea id="comment" maxLength={1000} rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <BrandButton className="w-full" onClick={submit} disabled={busy}>
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Enviar resposta
      </BrandButton>
    </>,
  );
}
