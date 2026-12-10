import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { BiometricLock } from "@/components/BiometricLock";
import { PushRegistrar } from "@/components/PushRegistrar";
import { BrandingProvider } from "@/contexts/BrandingContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import ClinicLayout from "./components/layouts/ClinicLayout";
import PatientPortalLayout from "./components/layouts/PatientPortalLayout";
import NotFound from "./pages/NotFound";
import { PageLoader } from "./components/PageLoader";

const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const PublicAnamnesePage = lazy(() => import("./pages/PublicAnamnesePage"));
const PublicLeadSignupPage = lazy(() => import("./pages/PublicLeadSignupPage"));
const PublicDepositPage = lazy(() => import("./pages/PublicDepositPage"));
const PublicVerifyPage = lazy(() => import("./pages/PublicVerifyPage"));
const PublicAppointmentPage = lazy(() => import("./pages/PublicAppointmentPage"));
const PublicSurveyPage = lazy(() => import("./pages/PublicSurveyPage"));
const PublicContractPage = lazy(() => import("./pages/PublicContractPage"));
const PublicAmendmentPage = lazy(() => import("./pages/PublicAmendmentPage"));
const PortalEntryPage = lazy(() => import("./pages/PortalEntryPage"));
const MfaPage = lazy(() => import("./pages/MfaPage"));
const PublicBookingPage = lazy(() => import("./pages/PublicBookingPage"));
const PublicReferralPage = lazy(() => import("./pages/PublicReferralPage"));
const PortalBookingPage = lazy(() => import("./pages/portal/PortalBookingPage"));
const PublicProposalPage = lazy(() => import("./pages/PublicProposalPage"));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));
const NoAccessPage = lazy(() => import("./pages/NoAccessPage"));
const ClinicHome = lazy(() => import("./pages/clinic/HomePage"));
const MeuDiaPage = lazy(() => import("./pages/clinic/MeuDiaPage"));
const RetentionPage = lazy(() => import("./pages/clinic/RetentionPage"));
const CrmPage = lazy(() => import("./pages/clinic/CrmPage"));
const ConversationsPage = lazy(() => import("./pages/clinic/ConversationsPage"));
const PatientsPage = lazy(() => import("./pages/clinic/PatientsPage"));
const PatientDetailPage = lazy(() => import("./pages/clinic/PatientDetailPage"));
const TreatmentsPage = lazy(() => import("./pages/clinic/TreatmentsPage"));
const SetupPage = lazy(() => import("./pages/clinic/SetupPage"));
const NewSalePage = lazy(() => import("./pages/clinic/NewSalePage"));
const SimpleFinancePage = lazy(() => import("./pages/clinic/SimpleFinancePage"));
const StockPage = lazy(() => import("./pages/clinic/StockPage"));
const ExpensesPage = lazy(() => import("./pages/clinic/ExpensesPage"));
const AutomationsPage = lazy(() => import("./pages/clinic/AutomationsPage"));
const CashFlowPage = lazy(() => import("./pages/clinic/CashFlowPage"));
const DrePage = lazy(() => import("./pages/clinic/DrePage"));
const ReceiptsByMethodPage = lazy(() => import("./pages/clinic/ReceiptsByMethodPage"));
const ProposalsPage = lazy(() => import("./pages/clinic/ProposalsPage"));
const ContractsPage = lazy(() => import("./pages/clinic/ContractsPage"));
const FinanceContractsPage = lazy(() => import("./pages/clinic/FinanceContractsPage"));
const AppointmentsPage = lazy(() => import("./pages/clinic/AppointmentsPage"));
const SessionsPage = lazy(() => import("./pages/clinic/SessionsPage"));
const FeedbackPage = lazy(() => import("./pages/clinic/FeedbackPage"));
const EvolutionPage = lazy(() => import("./pages/clinic/EvolutionPage"));
const PhotosPage = lazy(() => import("./pages/clinic/PhotosPage"));
const ReportsPage = lazy(() => import("./pages/clinic/ReportsPage"));
const SettingsPage = lazy(() => import("./pages/clinic/SettingsPage"));
const GoalsTrackingPage = lazy(() => import("./pages/clinic/GoalsTrackingPage"));
const PortalHomePage = lazy(() => import("./pages/portal/PortalHomePage"));
const PortalContractPage = lazy(() => import("./pages/portal/PortalContractPage"));
const PortalPaymentsPage = lazy(() => import("./pages/portal/PortalPaymentsPage"));
const PortalSessionsPage = lazy(() => import("./pages/portal/PortalSessionsPage"));
const PortalEvolutionPage = lazy(() => import("./pages/portal/PortalEvolutionPage"));
const PortalPhotosPage = lazy(() => import("./pages/portal/PortalPhotosPage"));
const PortalFeedbackPage = lazy(() => import("./pages/portal/PortalFeedbackPage"));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <BrandingProvider>
            <BiometricLock />
            <PushRegistrar />
            <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Navigate to="/login" replace />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/anamnese/:token" element={<PublicAnamnesePage />} />
              <Route path="/cadastro/:token" element={<PublicLeadSignupPage />} />
              <Route path="/sinal/:token" element={<PublicDepositPage />} />
              <Route path="/verificar" element={<PublicVerifyPage />} />
              <Route path="/verificar/:code" element={<PublicVerifyPage />} />
              <Route path="/agendamento/:token" element={<PublicAppointmentPage />} />
              <Route path="/pesquisa/:token" element={<PublicSurveyPage />} />
              <Route path="/contrato/:token" element={<PublicContractPage />} />
              <Route path="/contrato-copia/:token" element={<PublicContractPage copy />} />
              <Route path="/aditivo/:token" element={<PublicAmendmentPage />} />
              <Route path="/portal/entrar/:token" element={<PortalEntryPage />} />
              <Route path="/duas-etapas" element={<MfaPage />} />
              <Route path="/agendar/:slug" element={<PublicBookingPage />} />
              <Route path="/indicar/:code" element={<PublicReferralPage />} />
              <Route path="/proposta/:id" element={<PublicProposalPage />} />
              <Route path="/p/:id" element={<PublicProposalPage />} />
              <Route path="/sem-acesso" element={
                <ProtectedRoute>
                  <NoAccessPage />
                </ProtectedRoute>
              } />
              <Route path="/onboarding" element={
                <ProtectedRoute>
                  <OnboardingPage />
                </ProtectedRoute>
              } />

              {/* Clinic internal — staff only */}
              <Route path="/clinic" element={
                <ProtectedRoute allowedRoles={['admin', 'receptionist', 'professional', 'sales']}>
                  <ClinicLayout />
                </ProtectedRoute>
              }>
                <Route index element={<ClinicHome />} />
                <Route path="meu-dia" element={<MeuDiaPage />} />
                <Route path="implantacao" element={<SetupPage />} />
                <Route path="crm" element={<CrmPage />} />
                <Route path="retorno" element={<RetentionPage />} />
                <Route path="conversas" element={<ConversationsPage />} />
                <Route path="patients" element={<PatientsPage />} />
                <Route path="patients/:id" element={<PatientDetailPage />} />
                <Route path="treatments" element={<TreatmentsPage readOnly />} />
                <Route path="vendas/nova" element={<Navigate to="/clinic/proposals?openNew=1" replace />} />
                <Route path="vendas" element={<Navigate to="/clinic/proposals" replace />} />
                <Route path="proposals" element={<ProposalsPage />} />
                <Route path="contracts" element={<ContractsPage />} />
                <Route path="payments" element={<Navigate to="/clinic/finance/contracts" replace />} />
                <Route path="financeiro" element={<SimpleFinancePage />} />
                <Route path="estoque" element={<StockPage />} />
                <Route path="despesas" element={<ExpensesPage />} />
                <Route path="financeiro/dre" element={<DrePage />} />
                <Route path="financeiro/caixa" element={<CashFlowPage />} />
                <Route path="financeiro/recebimentos" element={<ReceiptsByMethodPage />} />
                <Route path="finance/contracts" element={<FinanceContractsPage />} />
                <Route path="appointments" element={<AppointmentsPage />} />
                <Route path="sessions" element={<SessionsPage />} />
                <Route path="evolution" element={<EvolutionPage />} />
                <Route path="photos" element={<PhotosPage />} />
                <Route path="feedback" element={<FeedbackPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="automacoes" element={<AutomationsPage />} />
                <Route path="metas/acompanhamento" element={<GoalsTrackingPage />} />
                <Route path="metas/minha-meta" element={<GoalsTrackingPage />} />
                <Route path="metas/equipe" element={<GoalsTrackingPage />} />
              </Route>

              {/* Patient portal */}
              <Route path="/portal" element={
                <ProtectedRoute allowedRoles={['patient']}>
                  <PatientPortalLayout />
                </ProtectedRoute>
              }>
                <Route index element={<PortalHomePage />} />
                <Route path="agendar" element={<PortalBookingPage />} />
                <Route path="contract" element={<PortalContractPage />} />
                <Route path="payments" element={<PortalPaymentsPage />} />
                <Route path="sessions" element={<PortalSessionsPage />} />
                <Route path="evolution" element={<PortalEvolutionPage />} />
                <Route path="photos" element={<PortalPhotosPage />} />
                <Route path="feedback" element={<PortalFeedbackPage />} />
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
          </BrandingProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
