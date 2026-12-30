export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      anamnese_links: {
        Row: {
          include_general: boolean
          template_ids: string[]
          anamnese_id: string | null
          clinic_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          failed_attempts: number
          id: string
          in_person: boolean
          patient_id: string
          token_hash: string
          used_at: string | null
        }
        Insert: {
          include_general?: boolean
          template_ids?: string[]
          anamnese_id?: string | null
          clinic_id: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          failed_attempts?: number
          id?: string
          in_person?: boolean
          patient_id: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          include_general?: boolean
          template_ids?: string[]
          anamnese_id?: string | null
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          failed_attempts?: number
          id?: string
          in_person?: boolean
          patient_id?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: []
      }
      access_group_permissions: {
        Row: {
          can_view: boolean
          clinic_id: string
          created_at: string
          group_id: string
          id: string
          permission_key: string
          updated_at: string
        }
        Insert: {
          can_view?: boolean
          clinic_id: string
          created_at?: string
          group_id: string
          id?: string
          permission_key: string
          updated_at?: string
        }
        Update: {
          can_view?: boolean
          clinic_id?: string
          created_at?: string
          group_id?: string
          id?: string
          permission_key?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_group_permissions_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_group_permissions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "access_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      access_groups: {
        Row: {
          clinic_id: string
          code: string
          created_at: string
          description: string | null
          id: string
          is_system: boolean
          name: string
          status: string
          updated_at: string
        }
        Insert: {
          clinic_id: string
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_system?: boolean
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_groups_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_job_executions: {
        Row: {
          clinic_id: string | null
          created_at: string
          details: Json | null
          finished_at: string | null
          id: string
          job_name: string
          run_key: string
          started_at: string
          status: string
        }
        Insert: {
          clinic_id?: string | null
          created_at?: string
          details?: Json | null
          finished_at?: string | null
          id?: string
          job_name: string
          run_key: string
          started_at?: string
          status?: string
        }
        Update: {
          clinic_id?: string | null
          created_at?: string
          details?: Json | null
          finished_at?: string | null
          id?: string
          job_name?: string
          run_key?: string
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_job_executions_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_blocks: {
        Row: {
          clinic_id: string
          created_at: string
          created_by: string | null
          end_at: string
          id: string
          notes: string | null
          professional_id: string | null
          reason: string | null
          start_at: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          created_by?: string | null
          end_at: string
          id?: string
          notes?: string | null
          professional_id?: string | null
          reason?: string | null
          start_at: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          end_at?: string
          id?: string
          notes?: string | null
          professional_id?: string | null
          reason?: string | null
          start_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_blocks_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_reminders: {
        Row: {
          appointment_id: string
          channel: Database["public"]["Enums"]["reminder_channel"]
          clinic_id: string
          created_at: string
          error_message: string | null
          id: string
          payload: Json | null
          scheduled_for: string
          sent_at: string | null
          status: Database["public"]["Enums"]["reminder_status"]
        }
        Insert: {
          appointment_id: string
          channel?: Database["public"]["Enums"]["reminder_channel"]
          clinic_id: string
          created_at?: string
          error_message?: string | null
          id?: string
          payload?: Json | null
          scheduled_for: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["reminder_status"]
        }
        Update: {
          appointment_id?: string
          channel?: Database["public"]["Enums"]["reminder_channel"]
          clinic_id?: string
          created_at?: string
          error_message?: string | null
          id?: string
          payload?: Json | null
          scheduled_for?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["reminder_status"]
        }
        Relationships: [
          {
            foreignKeyName: "appointment_reminders_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_reminders_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_waitlist: {
        Row: {
          clinic_id: string
          contact_phone: string | null
          contact_preference: Database["public"]["Enums"]["waitlist_contact_preference"]
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          last_checked_at: string | null
          lead_id: string | null
          match_found_at: string | null
          min_duration_minutes: number
          notes: string | null
          patient_id: string | null
          preferred_periods: string[]
          preferred_professional_id: string | null
          priority: Database["public"]["Enums"]["waitlist_priority"]
          resulting_appointment_id: string | null
          status: Database["public"]["Enums"]["waitlist_status"]
          treatment_id: string | null
          updated_at: string
          window_end: string
          window_start: string
          window_type: Database["public"]["Enums"]["waitlist_window_type"]
        }
        Insert: {
          clinic_id: string
          contact_phone?: string | null
          contact_preference?: Database["public"]["Enums"]["waitlist_contact_preference"]
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          last_checked_at?: string | null
          lead_id?: string | null
          match_found_at?: string | null
          min_duration_minutes?: number
          notes?: string | null
          patient_id?: string | null
          preferred_periods?: string[]
          preferred_professional_id?: string | null
          priority?: Database["public"]["Enums"]["waitlist_priority"]
          resulting_appointment_id?: string | null
          status?: Database["public"]["Enums"]["waitlist_status"]
          treatment_id?: string | null
          updated_at?: string
          window_end: string
          window_start: string
          window_type: Database["public"]["Enums"]["waitlist_window_type"]
        }
        Update: {
          clinic_id?: string
          contact_phone?: string | null
          contact_preference?: Database["public"]["Enums"]["waitlist_contact_preference"]
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          last_checked_at?: string | null
          lead_id?: string | null
          match_found_at?: string | null
          min_duration_minutes?: number
          notes?: string | null
          patient_id?: string | null
          preferred_periods?: string[]
          preferred_professional_id?: string | null
          priority?: Database["public"]["Enums"]["waitlist_priority"]
          resulting_appointment_id?: string | null
          status?: Database["public"]["Enums"]["waitlist_status"]
          treatment_id?: string | null
          updated_at?: string
          window_end?: string
          window_start?: string
          window_type?: Database["public"]["Enums"]["waitlist_window_type"]
        }
        Relationships: [
          {
            foreignKeyName: "appointment_waitlist_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_waitlist_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_waitlist_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_waitlist_resulting_appointment_id_fkey"
            columns: ["resulting_appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_waitlist_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_whatsapp_tokens: {
        Row: {
          appointment_id: string
          clinic_id: string
          consumed_at: string | null
          consumed_command: string | null
          created_at: string
          expires_at: string
          id: string
          status: Database["public"]["Enums"]["whatsapp_command_status"]
          token: string
        }
        Insert: {
          appointment_id: string
          clinic_id: string
          consumed_at?: string | null
          consumed_command?: string | null
          created_at?: string
          expires_at: string
          id?: string
          status?: Database["public"]["Enums"]["whatsapp_command_status"]
          token: string
        }
        Update: {
          appointment_id?: string
          clinic_id?: string
          consumed_at?: string | null
          consumed_command?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          status?: Database["public"]["Enums"]["whatsapp_command_status"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_whatsapp_tokens_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_whatsapp_tokens_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      automation_runs: {
        Row: {
          appointment_id: string | null
          attempts: number
          clinic_id: string
          created_at: string
          detail: string | null
          id: string
          kind: string
          recipient_name: string | null
          status: string
          updated_at: string
        }
        Insert: {
          appointment_id?: string | null
          attempts?: number
          clinic_id: string
          created_at?: string
          detail?: string | null
          id?: string
          kind?: string
          recipient_name?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          appointment_id?: string | null
          attempts?: number
          clinic_id?: string
          created_at?: string
          detail?: string | null
          id?: string
          kind?: string
          recipient_name?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      appointment_deposits: {
        Row: {
          amount: number
          applied_at: string | null
          applied_contract_id: string | null
          appointment_id: string | null
          clinic_id: string
          confirmed_by: string | null
          created_at: string
          created_by: string | null
          credit_days: number
          due_at: string | null
          id: string
          lead_id: string | null
          note: string | null
          notice_hours: number
          paid_at: string | null
          patient_id: string | null
          payer_cpf: string | null
          payer_name: string | null
          policy_accepted: Json | null
          policy_text: string
          receipt_number: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          token_hash: string | null
          txid: string
          updated_at: string
        }
        Insert: {
          amount: number
          applied_at?: string | null
          applied_contract_id?: string | null
          appointment_id?: string | null
          clinic_id: string
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          credit_days?: number
          due_at?: string | null
          id?: string
          lead_id?: string | null
          note?: string | null
          notice_hours?: number
          paid_at?: string | null
          patient_id?: string | null
          payer_cpf?: string | null
          payer_name?: string | null
          policy_accepted?: Json | null
          policy_text: string
          receipt_number?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          token_hash?: string | null
          txid: string
          updated_at?: string
        }
        Update: {
          amount?: number
          applied_at?: string | null
          applied_contract_id?: string | null
          appointment_id?: string | null
          clinic_id?: string
          confirmed_by?: string | null
          created_at?: string
          created_by?: string | null
          credit_days?: number
          due_at?: string | null
          id?: string
          lead_id?: string | null
          note?: string | null
          notice_hours?: number
          paid_at?: string | null
          patient_id?: string | null
          payer_cpf?: string | null
          payer_name?: string | null
          policy_accepted?: Json | null
          policy_text?: string
          receipt_number?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          token_hash?: string | null
          txid?: string
          updated_at?: string
        }
        Relationships: []
      }
      appointments: {
        Row: {
          appointment_type: string
          batch_id: string | null
          cancelled_reason: string | null
          checked_in_at: string | null
          clinic_id: string
          completed_at: string | null
          confirmed_at: string | null
          confirmed_via: string | null
          contract_id: string | null
          contract_item_id: string | null
          created_at: string
          created_by: string | null
          created_via: string | null
          credit_check_required: boolean
          credit_check_status: string
          credit_decision_id: string | null
          duration_minutes: number
          end_time: string
          id: string
          is_batch: boolean
          lead_id: string | null
          no_show_reason: string | null
          notes: string | null
          patient_id: string | null
          professional_id: string | null
          rescheduled_from: string | null
          rescheduled_to: string | null
          scheduled_at: string | null
          start_time: string
          status: Database["public"]["Enums"]["appointment_status"]
          treatment_id: string | null
          updated_at: string
        }
        Insert: {
          appointment_type?: string
          batch_id?: string | null
          cancelled_reason?: string | null
          checked_in_at?: string | null
          clinic_id: string
          completed_at?: string | null
          confirmed_at?: string | null
          confirmed_via?: string | null
          contract_id?: string | null
          contract_item_id?: string | null
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          credit_check_required?: boolean
          credit_check_status?: string
          credit_decision_id?: string | null
          duration_minutes?: number
          end_time: string
          id?: string
          is_batch?: boolean
          lead_id?: string | null
          no_show_reason?: string | null
          notes?: string | null
          patient_id?: string | null
          professional_id?: string | null
          rescheduled_from?: string | null
          rescheduled_to?: string | null
          scheduled_at?: string | null
          start_time: string
          status?: Database["public"]["Enums"]["appointment_status"]
          treatment_id?: string | null
          updated_at?: string
        }
        Update: {
          appointment_type?: string
          batch_id?: string | null
          cancelled_reason?: string | null
          checked_in_at?: string | null
          clinic_id?: string
          completed_at?: string | null
          confirmed_at?: string | null
          confirmed_via?: string | null
          contract_id?: string | null
          contract_item_id?: string | null
          created_at?: string
          created_by?: string | null
          created_via?: string | null
          credit_check_required?: boolean
          credit_check_status?: string
          credit_decision_id?: string | null
          duration_minutes?: number
          end_time?: string
          id?: string
          is_batch?: boolean
          lead_id?: string | null
          no_show_reason?: string | null
          notes?: string | null
          patient_id?: string | null
          professional_id?: string | null
          rescheduled_from?: string | null
          rescheduled_to?: string | null
          scheduled_at?: string | null
          start_time?: string
          status?: Database["public"]["Enums"]["appointment_status"]
          treatment_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_rescheduled_from_fkey"
            columns: ["rescheduled_from"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_rescheduled_to_fkey"
            columns: ["rescheduled_to"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          clinic_id: string
          created_at: string
          id: string
          ip_address: unknown
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          table_name: string
          user_id: string | null
        }
        Insert: {
          action: string
          clinic_id: string
          created_at?: string
          id?: string
          ip_address?: unknown
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name: string
          user_id?: string | null
        }
        Update: {
          action?: string
          clinic_id?: string
          created_at?: string
          id?: string
          ip_address?: unknown
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      class_entities: {
        Row: {
          abbreviation: string
          clinic_id: string
          created_at: string
          description: string | null
          id: string
          linked_professionals: string | null
          name: string
          status: string
          updated_at: string
        }
        Insert: {
          abbreviation: string
          clinic_id: string
          created_at?: string
          description?: string | null
          id?: string
          linked_professionals?: string | null
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          abbreviation?: string
          clinic_id?: string
          created_at?: string
          description?: string | null
          id?: string
          linked_professionals?: string | null
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_entities_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_module_overrides: {
        Row: {
          clinic_id: string
          created_at: string
          enabled: boolean
          module_key: string
          note: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string
          enabled: boolean
          module_key: string
          note?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string
          enabled?: boolean
          module_key?: string
          note?: string | null
        }
        Relationships: []
      }
      clinic_business_hours: {
        Row: {
          clinic_id: string
          closes_at: string
          created_at: string
          day_of_week: number
          id: string
          opens_at: string
        }
        Insert: {
          clinic_id: string
          closes_at: string
          created_at?: string
          day_of_week: number
          id?: string
          opens_at: string
        }
        Update: {
          clinic_id?: string
          closes_at?: string
          created_at?: string
          day_of_week?: number
          id?: string
          opens_at?: string
        }
        Relationships: []
      }
      clinic_closures: {
        Row: {
          clinic_id: string
          closed_on: string
          created_at: string
          id: string
          reason: string | null
        }
        Insert: {
          clinic_id: string
          closed_on: string
          created_at?: string
          id?: string
          reason?: string | null
        }
        Update: {
          clinic_id?: string
          closed_on?: string
          created_at?: string
          id?: string
          reason?: string | null
        }
        Relationships: []
      }
      clinic_service_settings: {
        Row: {
          slot_minutes: number
          accepts_insurance: boolean
          booking_horizon_days: number
          buffer_minutes: number
          clinic_id: string
          evaluation_free: boolean
          evaluation_minutes: number
          evaluation_price: number | null
          faq: Json
          installments_min_value: number | null
          insurance_notes: string | null
          insurance_plans: string[]
          max_installments: number | null
          min_notice_minutes: number
          notes: string | null
          offers_evaluation: boolean
          online_booking_enabled: boolean
          referral_enabled: boolean
          referral_reward: string | null
          parking: string
          parking_notes: string | null
          payment_methods: string[]
          payment_notes: string | null
          policies: string | null
          price_display: string
          reschedule_notice_hours: number | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          slot_minutes?: number
          accepts_insurance?: boolean
          booking_horizon_days?: number
          buffer_minutes?: number
          clinic_id: string
          evaluation_free?: boolean
          evaluation_minutes?: number
          evaluation_price?: number | null
          faq?: Json
          installments_min_value?: number | null
          insurance_notes?: string | null
          insurance_plans?: string[]
          max_installments?: number | null
          min_notice_minutes?: number
          notes?: string | null
          offers_evaluation?: boolean
          online_booking_enabled?: boolean
          referral_enabled?: boolean
          referral_reward?: string | null
          parking?: string
          parking_notes?: string | null
          payment_methods?: string[]
          payment_notes?: string | null
          policies?: string | null
          price_display?: string
          reschedule_notice_hours?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          slot_minutes?: number
          accepts_insurance?: boolean
          booking_horizon_days?: number
          buffer_minutes?: number
          clinic_id?: string
          evaluation_free?: boolean
          evaluation_minutes?: number
          evaluation_price?: number | null
          faq?: Json
          installments_min_value?: number | null
          insurance_notes?: string | null
          insurance_plans?: string[]
          max_installments?: number | null
          min_notice_minutes?: number
          notes?: string | null
          offers_evaluation?: boolean
          online_booking_enabled?: boolean
          referral_enabled?: boolean
          referral_reward?: string | null
          parking?: string
          parking_notes?: string | null
          payment_methods?: string[]
          payment_notes?: string | null
          policies?: string | null
          price_display?: string
          reschedule_notice_hours?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      card_receivables: {
        Row: { auto_received: boolean; brand: string | null; deposit_account_id: string | null; card_type: string; clinic_id: string; contract_id: string | null; created_at: string; created_by: string | null; expected_date: string; fee_amount: number; fee_percent: number; gross: number; id: string; installments_count: number; kind: string; net: number; number: number; reason: string | null; received_at: string | null; sale_date: string; sale_id: string; status: string; terminal_id: string | null; terminal_name: string }
        Insert: { auto_received?: boolean; brand?: string | null; deposit_account_id?: string | null; card_type: string; clinic_id: string; contract_id?: string | null; created_at?: string; created_by?: string | null; expected_date: string; fee_amount?: number; fee_percent?: number; gross: number; id?: string; installments_count?: number; kind?: string; net: number; number?: number; reason?: string | null; received_at?: string | null; sale_date: string; sale_id: string; status?: string; terminal_id?: string | null; terminal_name: string }
        Update: { auto_received?: boolean; brand?: string | null; deposit_account_id?: string | null; card_type?: string; clinic_id?: string; contract_id?: string | null; created_at?: string; created_by?: string | null; expected_date?: string; fee_amount?: number; fee_percent?: number; gross?: number; id?: string; installments_count?: number; kind?: string; net?: number; number?: number; reason?: string | null; received_at?: string | null; sale_date?: string; sale_id?: string; status?: string; terminal_id?: string | null; terminal_name?: string }
        Relationships: []
      }
      clinic_fiscal_settings: {
        Row: {
          clinic_id: string
          enabled: boolean
          environment: string
          iss_rate: number | null
          municipal_registration: string | null
          service_code: string | null
          service_description: string
          tax_regime: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          clinic_id: string
          enabled?: boolean
          environment?: string
          iss_rate?: number | null
          municipal_registration?: string | null
          service_code?: string | null
          service_description?: string
          tax_regime?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          clinic_id?: string
          enabled?: boolean
          environment?: string
          iss_rate?: number | null
          municipal_registration?: string | null
          service_code?: string | null
          service_description?: string
          tax_regime?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      fiscal_invoices: {
        Row: {
          access_key: string | null
          amount: number
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          clinic_id: string
          competence: string
          contract_id: string | null
          created_at: string
          created_by: string | null
          description: string
          environment: string
          error_code: string | null
          error_message: string | null
          id: string
          installment_id: string | null
          iss_rate: number
          issued_at: string | null
          number: string | null
          patient_id: string | null
          provider: string
          provider_environment: string | null
          provider_invoice_id: string | null
          service_code: string
          status: string
          taker_cpf: string
          taker_name: string
          updated_at: string
        }
        Insert: {
          access_key?: string | null
          amount: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          clinic_id: string
          competence: string
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          environment: string
          error_code?: string | null
          error_message?: string | null
          id?: string
          installment_id?: string | null
          iss_rate: number
          issued_at?: string | null
          number?: string | null
          patient_id?: string | null
          provider?: string
          provider_environment?: string | null
          provider_invoice_id?: string | null
          service_code: string
          status?: string
          taker_cpf: string
          taker_name: string
          updated_at?: string
        }
        Update: {
          access_key?: string | null
          amount?: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          clinic_id?: string
          competence?: string
          contract_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          environment?: string
          error_code?: string | null
          error_message?: string | null
          id?: string
          installment_id?: string | null
          iss_rate?: number
          issued_at?: string | null
          number?: string | null
          patient_id?: string | null
          provider?: string
          provider_environment?: string | null
          provider_invoice_id?: string | null
          service_code?: string
          status?: string
          taker_cpf?: string
          taker_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      clinic_settings: {
        Row: {
          clinic_id: string
          created_at: string | null
          id: string
          key: string
          value: string
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          id?: string
          key: string
          value: string
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          id?: string
          key?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinic_settings_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_automations: {
        Row: {
          clinic_id: string
          reminder_enabled: boolean
          reminder_hours_before: number
          reminder_language: string
          reminder_template: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          clinic_id: string
          reminder_enabled?: boolean
          reminder_hours_before?: number
          reminder_language?: string
          reminder_template?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          clinic_id?: string
          reminder_enabled?: boolean
          reminder_hours_before?: number
          reminder_language?: string
          reminder_template?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      user_seen: {
        Row: { user_id: string; clinic_id: string; area: string; seen_at: string }
        Insert: { user_id: string; clinic_id: string; area: string; seen_at?: string }
        Update: { user_id?: string; clinic_id?: string; area?: string; seen_at?: string }
        Relationships: []
      }
      day_task_done: {
        Row: { user_id: string; clinic_id: string; task_key: string; done_on: string; created_at: string }
        Insert: { user_id: string; clinic_id: string; task_key: string; done_on: string; created_at?: string }
        Update: { user_id?: string; clinic_id?: string; task_key?: string; done_on?: string; created_at?: string }
        Relationships: []
      }
      satisfaction_surveys: {
        Row: {
          id: string
          clinic_id: string
          patient_id: string
          appointment_id: string
          treatment_id: string | null
          professional_id: string | null
          token_hash: string | null
          created_at: string
          due_at: string
          sent_at: string | null
          sent_by: string | null
          sent_via: string | null
          skipped_at: string | null
          cancelled_at: string | null
          answered_at: string | null
          q_feeling: number | null
          q_result: number | null
          q_service: number | null
          q_nps: number | null
          comment: string | null
          had_reaction: boolean
          reaction_text: string | null
          is_low: boolean
          handled_at: string | null
          handled_by: string | null
          handled_by_name: string | null
          handled_note: string | null
        }
        Insert: {
          id?: string
          clinic_id?: string
          patient_id?: string
          appointment_id?: string
          treatment_id?: string | null
          professional_id?: string | null
          token_hash?: string | null
          created_at?: string
          due_at?: string
          sent_at?: string | null
          sent_by?: string | null
          sent_via?: string | null
          skipped_at?: string | null
          cancelled_at?: string | null
          answered_at?: string | null
          q_feeling?: number | null
          q_result?: number | null
          q_service?: number | null
          q_nps?: number | null
          comment?: string | null
          had_reaction?: boolean
          reaction_text?: string | null
          is_low?: boolean
          handled_at?: string | null
          handled_by?: string | null
          handled_by_name?: string | null
          handled_note?: string | null
        }
        Update: {
          id?: string
          clinic_id?: string
          patient_id?: string
          appointment_id?: string
          treatment_id?: string | null
          professional_id?: string | null
          token_hash?: string | null
          created_at?: string
          due_at?: string
          sent_at?: string | null
          sent_by?: string | null
          sent_via?: string | null
          skipped_at?: string | null
          cancelled_at?: string | null
          answered_at?: string | null
          q_feeling?: number | null
          q_result?: number | null
          q_service?: number | null
          q_nps?: number | null
          comment?: string | null
          had_reaction?: boolean
          reaction_text?: string | null
          is_low?: boolean
          handled_at?: string | null
          handled_by?: string | null
          handled_by_name?: string | null
          handled_note?: string | null
        }
        Relationships: [
          { foreignKeyName: "satisfaction_surveys_patient_id_fkey"; columns: ["patient_id"]; isOneToOne: false; referencedRelation: "patients"; referencedColumns: ["id"] },
          { foreignKeyName: "satisfaction_surveys_treatment_id_fkey"; columns: ["treatment_id"]; isOneToOne: false; referencedRelation: "treatments"; referencedColumns: ["id"] },
          { foreignKeyName: "satisfaction_surveys_professional_id_fkey"; columns: ["professional_id"]; isOneToOne: false; referencedRelation: "professionals"; referencedColumns: ["id"] },
        ]
      }
      aftercare_sends: {
        Row: { id: string; clinic_id: string; patient_id: string; appointment_id: string; treatment_id: string | null; sent_by: string | null; sent_by_name: string | null; sent_at: string; channel: string; body: string; followup_at: string | null; followup_sent_at: string | null; followup_cancelled_at: string | null }
        Insert: { id?: string; clinic_id: string; patient_id: string; appointment_id: string; treatment_id?: string | null; sent_by?: string | null; sent_by_name?: string | null; sent_at?: string; channel: string; body: string; followup_at?: string | null; followup_sent_at?: string | null; followup_cancelled_at?: string | null }
        Update: { id?: string; clinic_id?: string; patient_id?: string; appointment_id?: string; treatment_id?: string | null; sent_by?: string | null; sent_by_name?: string | null; sent_at?: string; channel?: string; body?: string; followup_at?: string | null; followup_sent_at?: string | null; followup_cancelled_at?: string | null }
        Relationships: [
          { foreignKeyName: "aftercare_sends_patient_id_fkey"; columns: ["patient_id"]; isOneToOne: false; referencedRelation: "patients"; referencedColumns: ["id"] },
          { foreignKeyName: "aftercare_sends_treatment_id_fkey"; columns: ["treatment_id"]; isOneToOne: false; referencedRelation: "treatments"; referencedColumns: ["id"] },
        ]
      }
      product_lots: {
        Row: { id: string; clinic_id: string; cost_item_id: string | null; product: string; product_key: string; brand: string | null; lot: string; expiry: string | null; last_used_at: string }
        Insert: { id?: string; clinic_id: string; cost_item_id?: string | null; product: string; product_key: string; brand?: string | null; lot: string; expiry?: string | null; last_used_at?: string }
        Update: { id?: string; clinic_id?: string; cost_item_id?: string | null; product?: string; product_key?: string; brand?: string | null; lot?: string; expiry?: string | null; last_used_at?: string }
        Relationships: []
      }
      clinic_crm_settings: {
        Row: { clinic_id: string; lost_no_reply_enabled: boolean; lost_no_reply_days: number; lost_proposal_enabled: boolean; lost_proposal_days: number; lost_no_show_enabled: boolean; lost_no_show_days: number; followup_no_reply_enabled: boolean; followup_proposal_enabled: boolean; followup_no_show_enabled: boolean; followup_lost_enabled: boolean; updated_at: string; updated_by: string | null }
        Insert: { clinic_id: string; lost_no_reply_enabled?: boolean; lost_no_reply_days?: number; lost_proposal_enabled?: boolean; lost_proposal_days?: number; lost_no_show_enabled?: boolean; lost_no_show_days?: number; followup_no_reply_enabled?: boolean; followup_proposal_enabled?: boolean; followup_no_show_enabled?: boolean; followup_lost_enabled?: boolean; updated_at?: string; updated_by?: string | null }
        Update: { clinic_id?: string; lost_no_reply_enabled?: boolean; lost_no_reply_days?: number; lost_proposal_enabled?: boolean; lost_proposal_days?: number; lost_no_show_enabled?: boolean; lost_no_show_days?: number; followup_no_reply_enabled?: boolean; followup_proposal_enabled?: boolean; followup_no_show_enabled?: boolean; followup_lost_enabled?: boolean; updated_at?: string; updated_by?: string | null }
        Relationships: []
      }
      clinics: {
        Row: {
          aftercare_followup_enabled: boolean
          aftercare_followup_text: string | null
          survey_enabled: boolean
          survey_default_days: number
          survey_text: string | null
          google_review_url: string | null
          accent_color: string | null
          address: string | null
          city: string | null
          created_at: string
          custom_domain: string | null
          email: string | null
          id: string
          is_active: boolean
          logo_url: string | null
          mfa_required_all: boolean
          name: string
          phone: string | null
          plan_name: string
          primary_color: string | null
          secondary_color: string | null
          slug: string
          timezone: string
          state: string | null
          status: string
          support_whatsapp: string | null
          updated_at: string
          white_label_enabled: boolean
          zip_code: string | null
        }
        Insert: {
          aftercare_followup_enabled?: boolean
          aftercare_followup_text?: string | null
          survey_enabled?: boolean
          survey_default_days?: number
          survey_text?: string | null
          google_review_url?: string | null
          accent_color?: string | null
          address?: string | null
          city?: string | null
          created_at?: string
          custom_domain?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          mfa_required_all?: boolean
          name: string
          phone?: string | null
          plan_name?: string
          primary_color?: string | null
          secondary_color?: string | null
          slug: string
          state?: string | null
          status?: string
          support_whatsapp?: string | null
          updated_at?: string
          white_label_enabled?: boolean
          zip_code?: string | null
        }
        Update: {
          aftercare_followup_enabled?: boolean
          aftercare_followup_text?: string | null
          survey_enabled?: boolean
          survey_default_days?: number
          survey_text?: string | null
          google_review_url?: string | null
          accent_color?: string | null
          address?: string | null
          city?: string | null
          created_at?: string
          custom_domain?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          mfa_required_all?: boolean
          name?: string
          phone?: string | null
          plan_name?: string
          primary_color?: string | null
          secondary_color?: string | null
          slug?: string
          timezone?: string
          state?: string | null
          status?: string
          support_whatsapp?: string | null
          updated_at?: string
          white_label_enabled?: boolean
          zip_code?: string | null
        }
        Relationships: []
      }
      contract_amendments: {
        Row: { accepted_at: string | null; accepted_hash: string | null; accepted_ip: string | null; accepted_name: string | null; accepted_user_agent: string | null; accepted_verified_by: string | null; applied_at: string | null; changes: Json; clinic_id: string; contract_id: string; created_at: string; created_by: string | null; discarded_at: string | null; id: string; kind: string; reason: string; requires_acceptance: boolean; status: string }
        Insert: { applied_at?: string | null; changes?: Json; clinic_id: string; contract_id: string; created_at?: string; created_by?: string | null; id?: string; kind: string; reason: string; requires_acceptance?: boolean; status?: string }
        Update: { applied_at?: string | null; changes?: Json; clinic_id?: string; contract_id?: string; created_at?: string; created_by?: string | null; id?: string; kind?: string; reason?: string; requires_acceptance?: boolean; status?: string }
        Relationships: []
      }
      contract_item_adjustments: {
        Row: { amendment_id: string; clinic_id: string; contract_id: string; created_at: string; id: string; sessions_delta: number; treatment_id: string | null; treatment_name: string; value_delta: number }
        Insert: { amendment_id: string; clinic_id: string; contract_id: string; created_at?: string; id?: string; sessions_delta: number; treatment_id?: string | null; treatment_name: string; value_delta: number }
        Update: { amendment_id?: string; clinic_id?: string; contract_id?: string; created_at?: string; id?: string; sessions_delta?: number; treatment_id?: string | null; treatment_name?: string; value_delta?: number }
        Relationships: []
      }
      contract_installments: {
        Row: {
          amount: number
          card_sale_id: string | null
          clinic_id: string
          contract_id: string
          created_at: string
          due_date: string
          id: string
          installment_number: number
          installments_count: number
          notes: string | null
          paid_amount: number | null
          paid_at: string | null
          paid_by: string | null
          paid_method: string | null
          payment_method: string
          payment_method_id: string | null
          payment_plan_id: string
          status: string
          updated_at: string
        }
        Insert: {
          amount?: number
          card_sale_id?: string | null
          clinic_id: string
          contract_id: string
          created_at?: string
          due_date: string
          id?: string
          installment_number: number
          installments_count: number
          notes?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          paid_by?: string | null
          paid_method?: string | null
          payment_method: string
          payment_method_id?: string | null
          payment_plan_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          card_sale_id?: string | null
          clinic_id?: string
          contract_id?: string
          created_at?: string
          due_date?: string
          id?: string
          installment_number?: number
          installments_count?: number
          notes?: string | null
          paid_amount?: number | null
          paid_at?: string | null
          paid_by?: string | null
          paid_method?: string | null
          payment_method?: string
          payment_method_id?: string | null
          payment_plan_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_installments_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_installments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_installments_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "contract_payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_installments_payment_plan_id_fkey"
            columns: ["payment_plan_id"]
            isOneToOne: false
            referencedRelation: "contract_payment_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_payment_methods: {
        Row: {
          amount: number
          card_brand: string | null
          card_last_digits: string | null
          clinic_id: string
          contract_id: string
          created_at: string
          id: string
          installment_value: number | null
          installments_count: number
          notes: string | null
          payment_method: string
          payment_plan_id: string
          updated_at: string
        }
        Insert: {
          amount?: number
          card_brand?: string | null
          card_last_digits?: string | null
          clinic_id: string
          contract_id: string
          created_at?: string
          id?: string
          installment_value?: number | null
          installments_count?: number
          notes?: string | null
          payment_method: string
          payment_plan_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          card_brand?: string | null
          card_last_digits?: string | null
          clinic_id?: string
          contract_id?: string
          created_at?: string
          id?: string
          installment_value?: number | null
          installments_count?: number
          notes?: string | null
          payment_method?: string
          payment_plan_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_payment_methods_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_payment_methods_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_payment_methods_payment_plan_id_fkey"
            columns: ["payment_plan_id"]
            isOneToOne: false
            referencedRelation: "contract_payment_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_payment_plans: {
        Row: {
          clinic_id: string
          contract_id: string
          created_at: string
          created_by: string | null
          id: string
          patient_id: string | null
          payer_id: string | null
          prediction_status: string
          proposal_id: string | null
          source: string
          total_contract_value: number
          total_predicted_value: number
          updated_at: string
        }
        Insert: {
          clinic_id: string
          contract_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          patient_id?: string | null
          payer_id?: string | null
          prediction_status?: string
          proposal_id?: string | null
          source?: string
          total_contract_value?: number
          total_predicted_value?: number
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          contract_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          patient_id?: string | null
          payer_id?: string | null
          prediction_status?: string
          proposal_id?: string | null
          source?: string
          total_contract_value?: number
          total_predicted_value?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_payment_plans_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_payment_plans_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: true
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_payment_plans_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_payment_plans_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_payment_plans_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_templates: {
        Row: {
          activated_at: string | null
          clinic_id: string
          content_html: string
          created_at: string
          created_by: string | null
          id: string
          legal_review_notes: string | null
          legal_reviewed_at: string | null
          legal_reviewed_by: string | null
          name: string
          status: string
          title: string
          updated_at: string
          version: number
        }
        Insert: {
          activated_at?: string | null
          clinic_id: string
          content_html: string
          created_at?: string
          created_by?: string | null
          id?: string
          legal_review_notes?: string | null
          legal_reviewed_at?: string | null
          legal_reviewed_by?: string | null
          name: string
          status: string
          title: string
          updated_at?: string
          version: number
        }
        Update: {
          activated_at?: string | null
          clinic_id?: string
          content_html?: string
          created_at?: string
          created_by?: string | null
          id?: string
          legal_review_notes?: string | null
          legal_reviewed_at?: string | null
          legal_reviewed_by?: string | null
          name?: string
          status?: string
          title?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "contract_templates_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_links: {
        Row: {
          clinic_id: string
          contract_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          failed_attempts: number
          first_opened_at: string | null
          id: string
          in_person: boolean
          last_opened_at: string | null
          revoked_at: string | null
          token_hash: string
        }
        Insert: {
          clinic_id: string
          contract_id: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          failed_attempts?: number
          first_opened_at?: string | null
          id?: string
          in_person?: boolean
          last_opened_at?: string | null
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          clinic_id?: string
          contract_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          failed_attempts?: number
          first_opened_at?: string | null
          id?: string
          in_person?: boolean
          last_opened_at?: string | null
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: []
      }
      contract_refunds: {
        Row: { amendment_id: string | null; amount: number; clinic_id: string; contract_id: string; created_at: string; id: string; notes: string | null; paid_at: string | null; paid_by: string | null; paid_method: string | null; status: string }
        Insert: { amendment_id?: string | null; amount: number; clinic_id: string; contract_id: string; created_at?: string; id?: string; notes?: string | null; paid_at?: string | null; paid_by?: string | null; paid_method?: string | null; status?: string }
        Update: { amendment_id?: string | null; amount?: number; clinic_id?: string; contract_id?: string; created_at?: string; id?: string; notes?: string | null; paid_at?: string | null; paid_by?: string | null; paid_method?: string | null; status?: string }
        Relationships: []
      }
      contract_signatures: {
        Row: {
          clinic_id: string
          contract_id: string
          document_hash: string
          id: string
          ip: string | null
          link_id: string | null
          signed_at: string
          signer_name: string
          user_agent: string | null
          verified_by: string
        }
        Insert: {
          clinic_id: string
          contract_id: string
          document_hash: string
          id?: string
          ip?: string | null
          link_id?: string | null
          signed_at?: string
          signer_name: string
          user_agent?: string | null
          verified_by: string
        }
        Update: {
          clinic_id?: string
          contract_id?: string
          document_hash?: string
          id?: string
          ip?: string | null
          link_id?: string | null
          signed_at?: string
          signer_name?: string
          user_agent?: string | null
          verified_by?: string
        }
        Relationships: []
      }
      contracts: {
        Row: {
          approved_at: string | null
          clinic_id: string
          confirmation_deadline: string | null
          confirmed_at: string | null
          contract_data_snapshot: Json | null
          contract_number: string
          contract_template_id: string | null
          contract_template_version: number | null
          created_at: string
          created_by: string | null
          document_hash: string | null
          end_date: string | null
          generated_at: string | null
          generated_by: string | null
          id: string
          issuance_key: string | null
          notes: string | null
          patient_id: string
          patient_signature_url: string | null
          payer_id: string | null
          pdf_storage_path: string | null
          process_status: string
          proposal_id: string | null
          signed_at: string | null
          signed_pdf_url: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["contract_status"]
          template_html: string | null
          template_snapshot_html: string | null
          updated_at: string
          upload_confirmed: boolean
          reissue_reason: string | null
          reissued_at: string | null
          reissued_by: string | null
          replaces_contract_id: string | null
          replaced_by_contract_id: string | null
        }
        Insert: {
          approved_at?: string | null
          clinic_id: string
          confirmation_deadline?: string | null
          confirmed_at?: string | null
          contract_data_snapshot?: Json | null
          contract_number: string
          contract_template_id?: string | null
          contract_template_version?: number | null
          created_at?: string
          created_by?: string | null
          document_hash?: string | null
          end_date?: string | null
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          issuance_key?: string | null
          notes?: string | null
          patient_id: string
          patient_signature_url?: string | null
          payer_id?: string | null
          pdf_storage_path?: string | null
          process_status?: string
          proposal_id?: string | null
          signed_at?: string | null
          signed_pdf_url?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          template_html?: string | null
          template_snapshot_html?: string | null
          updated_at?: string
          upload_confirmed?: boolean
          reissue_reason?: string | null
          reissued_at?: string | null
          reissued_by?: string | null
          replaces_contract_id?: string | null
          replaced_by_contract_id?: string | null
        }
        Update: {
          approved_at?: string | null
          clinic_id?: string
          confirmation_deadline?: string | null
          confirmed_at?: string | null
          contract_data_snapshot?: Json | null
          contract_number?: string
          contract_template_id?: string | null
          contract_template_version?: number | null
          created_at?: string
          created_by?: string | null
          document_hash?: string | null
          end_date?: string | null
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          issuance_key?: string | null
          notes?: string | null
          patient_id?: string
          patient_signature_url?: string | null
          payer_id?: string | null
          pdf_storage_path?: string | null
          process_status?: string
          proposal_id?: string | null
          signed_at?: string | null
          signed_pdf_url?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["contract_status"]
          template_html?: string | null
          template_snapshot_html?: string | null
          updated_at?: string
          upload_confirmed?: boolean
          reissue_reason?: string | null
          reissued_at?: string | null
          reissued_by?: string | null
          replaces_contract_id?: string | null
          replaced_by_contract_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contracts_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_contract_template_id_fkey"
            columns: ["contract_template_id"]
            isOneToOne: false
            referencedRelation: "contract_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_items: {
        Row: {
          requires_lot: boolean
          auto_include: boolean
          brand: string | null
          auto_quantity: number
          category_ids: string[]
          clinic_id: string
          created_at: string | null
          id: string
          name: string
          status: string | null
          stock_min: number
          type: string
          unit: string | null
          unit_cost: number
        }
        Insert: {
          requires_lot?: boolean
          auto_include?: boolean
          brand?: string | null
          auto_quantity?: number
          category_ids?: string[]
          clinic_id: string
          created_at?: string | null
          id?: string
          name: string
          status?: string | null
          stock_min?: number
          type: string
          unit?: string | null
          unit_cost?: number
        }
        Update: {
          requires_lot?: boolean
          auto_include?: boolean
          brand?: string | null
          auto_quantity?: number
          category_ids?: string[]
          clinic_id?: string
          created_at?: string | null
          id?: string
          name?: string
          status?: string | null
          stock_min?: number
          type?: string
          unit?: string | null
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "cost_items_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      document_acceptances: {
        Row: {
          id: string
          clinic_id: string
          patient_id: string | null
          lead_id: string | null
          document_kind: string
          document_id: string
          method: string
          signer_name: string
          verified_by: string | null
          ip: string | null
          user_agent: string | null
          phone: string | null
          geo: Json | null
          whatsapp_message_id: string | null
          whatsapp_reply: string | null
          signature_image: string | null
          signature_image_path: string | null
          document_hash: string
          snapshot: Json | null
          verification_code: string
          staff_user_id: string | null
          source_id: string | null
          accepted_at: string
          created_at: string
        }
        Insert: {
          id?: string
          clinic_id: string
          patient_id?: string | null
          lead_id?: string | null
          document_kind: string
          document_id: string
          method?: string
          signer_name: string
          verified_by?: string | null
          ip?: string | null
          user_agent?: string | null
          phone?: string | null
          geo?: Json | null
          whatsapp_message_id?: string | null
          whatsapp_reply?: string | null
          signature_image?: string | null
          signature_image_path?: string | null
          document_hash: string
          snapshot?: Json | null
          verification_code: string
          staff_user_id?: string | null
          source_id?: string | null
          accepted_at?: string
          created_at?: string
        }
        Update: {
          id?: string
          clinic_id?: string
          patient_id?: string | null
          lead_id?: string | null
          document_kind?: string
          document_id?: string
          method?: string
          signer_name?: string
          verified_by?: string | null
          ip?: string | null
          user_agent?: string | null
          phone?: string | null
          geo?: Json | null
          whatsapp_message_id?: string | null
          whatsapp_reply?: string | null
          signature_image?: string | null
          signature_image_path?: string | null
          document_hash?: string
          snapshot?: Json | null
          verification_code?: string
          staff_user_id?: string | null
          source_id?: string | null
          accepted_at?: string
          created_at?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          clinic_id: string
          created_at: string
          document_type: string
          file_size: number | null
          file_url: string
          id: string
          mime_type: string | null
          patient_id: string | null
          title: string
          uploaded_by: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string
          document_type: string
          file_size?: number | null
          file_url: string
          id?: string
          mime_type?: string | null
          patient_id?: string | null
          title: string
          uploaded_by?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string
          document_type?: string
          file_size?: number | null
          file_url?: string
          id?: string
          mime_type?: string | null
          patient_id?: string | null
          title?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_interactions: {
        Row: {
          clinic_id: string
          created_at: string
          id: string
          lead_id: string
          notes: string | null
          performed_at: string
          performed_by: string | null
          type: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          id?: string
          lead_id: string
          notes?: string | null
          performed_at?: string
          performed_by?: string | null
          type: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          id?: string
          lead_id?: string
          notes?: string | null
          performed_at?: string
          performed_by?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_interactions_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_interactions_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_stage_history: {
        Row: {
          by_system: boolean
          changed_at: string
          changed_by: string | null
          clinic_id: string
          from_stage: string | null
          id: string
          lead_id: string
          notes: string | null
          to_stage: string
        }
        Insert: {
          by_system?: boolean
          changed_at?: string
          changed_by?: string | null
          clinic_id: string
          from_stage?: string | null
          id?: string
          lead_id: string
          notes?: string | null
          to_stage: string
        }
        Update: {
          by_system?: boolean
          changed_at?: string
          changed_by?: string | null
          clinic_id?: string
          from_stage?: string | null
          id?: string
          lead_id?: string
          notes?: string | null
          to_stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_stage_history_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_stage_history_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          supplier: string | null
          due_date: string | null
          paid_at: string | null
          payment_method: string | null
          installment_group: string | null
          installment_number: number | null
          installments_count: number | null
          amount: number
          category: string
          clinic_id: string
          created_at: string
          created_by: string | null
          description: string | null
          expense_date: string
          id: string
          paid: boolean
          recurrence_parent: string | null
          recurring: boolean
          updated_at: string
        }
        Insert: {
          supplier?: string | null
          due_date?: string | null
          paid_at?: string | null
          payment_method?: string | null
          installment_group?: string | null
          installment_number?: number | null
          installments_count?: number | null
          amount: number
          category: string
          clinic_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          expense_date: string
          id?: string
          paid?: boolean
          recurrence_parent?: string | null
          recurring?: boolean
          updated_at?: string
        }
        Update: {
          supplier?: string | null
          due_date?: string | null
          paid_at?: string | null
          payment_method?: string | null
          installment_group?: string | null
          installment_number?: number | null
          installments_count?: number | null
          amount?: number
          category?: string
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          expense_date?: string
          id?: string
          paid?: boolean
          recurrence_parent?: string | null
          recurring?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      lead_signup_links: {
        Row: {
          clinic_id: string
          created_at: string
          created_by: string | null
          created_via: string
          expires_at: string
          id: string
          lead_id: string
          token_hash: string
          used_at: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string
          created_by?: string | null
          created_via?: string
          expires_at: string
          id?: string
          lead_id: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          created_via?: string
          expires_at?: string
          id?: string
          lead_id?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: []
      }
      leads: {
        Row: {
          attended_at: string | null
          proposal_sent_at: string | null
          no_show_at: string | null
          last_incoming_at: string | null
          signup_completed_at: string | null
          signup_consent: Json | null
          signup_flags: string[]
          signup_phone: string | null
          address: string | null
          appointment_id: string | null
          assigned_to: string | null
          birth_date: string | null
          city: string | null
          clinic_id: string
          converted_at: string | null
          cpf: string | null
          created_at: string
          created_by: string | null
          credit_consent: boolean
          credit_consent_at: string | null
          deleted_at: string | null
          email: string | null
          full_name: string
          id: string
          kanban_stage: string
          last_boleto_eligible: boolean | null
          last_credit_check_at: string | null
          last_credit_risk_level: string | null
          last_interaction_at: string | null
          last_recommended_payment: string | null
          lost_reason: string | null
          lost_reason_notes: string | null
          next_action: string | null
          next_action_at: string | null
          notes: string | null
          patient_id: string | null
          phone: string | null
          priority_level: string
          proposal_id: string | null
          source: string | null
          stage_changed_at: string
          state: string | null
          treatments_of_interest: string[] | null
          updated_at: string
          zip_code: string | null
        }
        Insert: {
          attended_at?: string | null
          proposal_sent_at?: string | null
          no_show_at?: string | null
          last_incoming_at?: string | null
          signup_completed_at?: string | null
          signup_consent?: Json | null
          signup_flags?: string[]
          signup_phone?: string | null
          address?: string | null
          appointment_id?: string | null
          assigned_to?: string | null
          birth_date?: string | null
          city?: string | null
          clinic_id: string
          converted_at?: string | null
          cpf?: string | null
          created_at?: string
          created_by?: string | null
          credit_consent?: boolean
          credit_consent_at?: string | null
          deleted_at?: string | null
          email?: string | null
          full_name: string
          id?: string
          kanban_stage?: string
          last_boleto_eligible?: boolean | null
          last_credit_check_at?: string | null
          last_credit_risk_level?: string | null
          last_interaction_at?: string | null
          last_recommended_payment?: string | null
          lost_reason?: string | null
          lost_reason_notes?: string | null
          next_action?: string | null
          next_action_at?: string | null
          notes?: string | null
          patient_id?: string | null
          phone?: string | null
          priority_level?: string
          proposal_id?: string | null
          source?: string | null
          stage_changed_at?: string
          state?: string | null
          treatments_of_interest?: string[] | null
          updated_at?: string
          zip_code?: string | null
        }
        Update: {
          attended_at?: string | null
          proposal_sent_at?: string | null
          no_show_at?: string | null
          last_incoming_at?: string | null
          signup_completed_at?: string | null
          signup_consent?: Json | null
          signup_flags?: string[]
          signup_phone?: string | null
          address?: string | null
          appointment_id?: string | null
          assigned_to?: string | null
          birth_date?: string | null
          city?: string | null
          clinic_id?: string
          converted_at?: string | null
          cpf?: string | null
          created_at?: string
          created_by?: string | null
          credit_consent?: boolean
          credit_consent_at?: string | null
          deleted_at?: string | null
          email?: string | null
          full_name?: string
          id?: string
          kanban_stage?: string
          last_boleto_eligible?: boolean | null
          last_credit_check_at?: string | null
          last_credit_risk_level?: string | null
          last_interaction_at?: string | null
          last_recommended_payment?: string | null
          lost_reason?: string | null
          lost_reason_notes?: string | null
          next_action?: string | null
          next_action_at?: string | null
          notes?: string | null
          patient_id?: string | null
          phone?: string | null
          priority_level?: string
          proposal_id?: string | null
          source?: string | null
          stage_changed_at?: string
          state?: string | null
          treatments_of_interest?: string[] | null
          updated_at?: string
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          channel: string
          clinic_id: string
          created_at: string
          id: string
          message: string | null
          patient_id: string | null
          read_at: string | null
          sent_at: string | null
          status: string
          title: string
          user_id: string | null
        }
        Insert: {
          channel?: string
          clinic_id: string
          created_at?: string
          id?: string
          message?: string | null
          patient_id?: string | null
          read_at?: string | null
          sent_at?: string | null
          status?: string
          title: string
          user_id?: string | null
        }
        Update: {
          channel?: string
          clinic_id?: string
          created_at?: string
          id?: string
          message?: string | null
          patient_id?: string | null
          read_at?: string | null
          sent_at?: string | null
          status?: string
          title?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_terminal_rates: {
        Row: { brand: string; clinic_id: string; created_at: string; created_by: string | null; credit_fees: number[] | null; debit_fee: number | null; id: string; pix_fee: number | null; terminal_id: string; valid_from: string }
        Insert: { brand?: string; clinic_id: string; created_at?: string; created_by?: string | null; credit_fees?: number[] | null; debit_fee?: number | null; id?: string; pix_fee?: number | null; terminal_id: string; valid_from: string }
        Update: { brand?: string; clinic_id?: string; created_at?: string; created_by?: string | null; credit_fees?: number[] | null; debit_fee?: number | null; id?: string; pix_fee?: number | null; terminal_id?: string; valid_from?: string }
        Relationships: [
          {
            foreignKeyName: "payment_terminal_rates_terminal_id_fkey"
            columns: ["terminal_id"]
            isOneToOne: false
            referencedRelation: "payment_terminals"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_terminals: {
        Row: { active: boolean; advance_days: number; clinic_id: string; created_at: string; credit_1_fee: number; credit_2_6_fee: number; credit_7_12_fee: number; credit_mode: string; debit_days: number; debit_fee: number; deposit_account_id: string | null; kind: string; pix_days: number; id: string; name: string; updated_at: string }
        Insert: { active?: boolean; advance_days?: number; clinic_id: string; created_at?: string; credit_1_fee?: number; credit_2_6_fee?: number; credit_7_12_fee?: number; credit_mode?: string; debit_days?: number; debit_fee?: number; deposit_account_id?: string | null; kind?: string; pix_days?: number; id?: string; name: string; updated_at?: string }
        Update: { active?: boolean; advance_days?: number; clinic_id?: string; created_at?: string; credit_1_fee?: number; credit_2_6_fee?: number; credit_7_12_fee?: number; credit_mode?: string; debit_days?: number; debit_fee?: number; deposit_account_id?: string | null; kind?: string; pix_days?: number; id?: string; name?: string; updated_at?: string }
        Relationships: []
      }
      patient_anamneses: {
        Row: {
          category_id: string | null
          kind: string
          template_id: string | null
          template_name: string | null
          anamnese_number: string
          archived_at: string | null
          cancelled_at: string | null
          clinic_id: string
          created_at: string | null
          created_by: string | null
          description: string | null
          document_mime_type: string | null
          document_name: string | null
          document_uploaded_at: string | null
          document_url: string | null
          expires_at: string | null
          file_url: string | null
          filled_at: string | null
          form_data: Json | null
          id: string
          is_current: boolean
          notes: string | null
          patient_id: string
          source_type: string
          status: string
          title: string | null
          updated_at: string
          updated_by: string | null
          uploaded_at: string | null
          uploaded_by: string | null
          valid_until: string | null
          validated_at: string | null
          validated_by: string | null
          validity_days: number
        }
        Insert: {
          category_id?: string | null
          kind?: string
          template_id?: string | null
          template_name?: string | null
          anamnese_number: string
          archived_at?: string | null
          cancelled_at?: string | null
          clinic_id: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          document_mime_type?: string | null
          document_name?: string | null
          document_uploaded_at?: string | null
          document_url?: string | null
          expires_at?: string | null
          file_url?: string | null
          filled_at?: string | null
          form_data?: Json | null
          id?: string
          is_current?: boolean
          notes?: string | null
          patient_id: string
          source_type?: string
          status?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
          valid_until?: string | null
          validated_at?: string | null
          validated_by?: string | null
          validity_days?: number
        }
        Update: {
          category_id?: string | null
          kind?: string
          template_id?: string | null
          template_name?: string | null
          anamnese_number?: string
          archived_at?: string | null
          cancelled_at?: string | null
          clinic_id?: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          document_mime_type?: string | null
          document_name?: string | null
          document_uploaded_at?: string | null
          document_url?: string | null
          expires_at?: string | null
          file_url?: string | null
          filled_at?: string | null
          form_data?: Json | null
          id?: string
          is_current?: boolean
          notes?: string | null
          patient_id?: string
          source_type?: string
          status?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
          valid_until?: string | null
          validated_at?: string | null
          validated_by?: string | null
          validity_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "patient_anamneses_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_anamneses_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_metrics: {
        Row: {
          clinic_id: string
          created_at: string
          id: string
          metric_type: string
          notes: string | null
          patient_id: string
          recorded_at: string
          recorded_by: string | null
          unit: string
          value: number
        }
        Insert: {
          clinic_id: string
          created_at?: string
          id?: string
          metric_type: string
          notes?: string | null
          patient_id: string
          recorded_at?: string
          recorded_by?: string | null
          unit?: string
          value: number
        }
        Update: {
          clinic_id?: string
          created_at?: string
          id?: string
          metric_type?: string
          notes?: string | null
          patient_id?: string
          recorded_at?: string
          recorded_by?: string | null
          unit?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "patient_metrics_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_metrics_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_consents: {
        Row: { anamnese_id: string | null; clinic_id: string; created_at: string; granted: boolean; id: string; kind: string; note: string | null; patient_id: string; recorded_by: string | null; source: string }
        Insert: { anamnese_id?: string | null; clinic_id: string; created_at?: string; granted: boolean; id?: string; kind: string; note?: string | null; patient_id: string; recorded_by?: string | null; source: string }
        Update: { anamnese_id?: string | null; clinic_id?: string; created_at?: string; granted?: boolean; id?: string; kind?: string; note?: string | null; patient_id?: string; recorded_by?: string | null; source?: string }
        Relationships: []
      }
      patient_photos: {
        Row: {
          clinic_id: string
          created_at: string
          description: string | null
          id: string
          marketing_allowed: boolean
          patient_id: string
          photo_type: Database["public"]["Enums"]["photo_type"]
          photo_url: string
          session_record_id: string | null
          taken_at: string
          thumbnail_url: string | null
          treatment_id: string | null
          uploaded_by: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string
          description?: string | null
          id?: string
          marketing_allowed?: boolean
          patient_id: string
          photo_type?: Database["public"]["Enums"]["photo_type"]
          photo_url: string
          session_record_id?: string | null
          taken_at?: string
          thumbnail_url?: string | null
          treatment_id?: string | null
          uploaded_by?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string
          description?: string | null
          id?: string
          marketing_allowed?: boolean
          patient_id?: string
          photo_type?: Database["public"]["Enums"]["photo_type"]
          photo_url?: string
          session_record_id?: string | null
          taken_at?: string
          thumbnail_url?: string | null
          treatment_id?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_photos_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_photos_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_photos_session_record_id_fkey"
            columns: ["session_record_id"]
            isOneToOne: false
            referencedRelation: "session_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_photos_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_portal_access: {
        Row: {
          access_status: string
          auth_user_id: string | null
          clinic_id: string
          created_at: string
          id: string
          last_login_at: string | null
          patient_id: string
          updated_at: string
        }
        Insert: {
          access_status?: string
          auth_user_id?: string | null
          clinic_id: string
          created_at?: string
          id?: string
          last_login_at?: string | null
          patient_id: string
          updated_at?: string
        }
        Update: {
          access_status?: string
          auth_user_id?: string | null
          clinic_id?: string
          created_at?: string
          id?: string
          last_login_at?: string | null
          patient_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_portal_access_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_portal_access_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_users: {
        Row: {
          auth_user_id: string
          clinic_id: string
          created_at: string
          id: string
          patient_id: string
          status: string
          updated_at: string
        }
        Insert: {
          auth_user_id: string
          clinic_id: string
          created_at?: string
          id?: string
          patient_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          clinic_id?: string
          created_at?: string
          id?: string
          patient_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_users_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_users_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          address: string | null
          address_complement: string | null
          address_number: string | null
          anonymized_at: string | null
          avatar_url: string | null
          city: string | null
          clinic_id: string
          cpf: string | null
          created_at: string
          current_anamnese_expires_at: string | null
          current_anamnese_id: string | null
          current_anamnese_status: string | null
          date_of_birth: string | null
          dissatisfaction_flag: boolean
          dissatisfaction_level: string | null
          dissatisfaction_reason: string | null
          email: string | null
          full_name: string
          gender: string | null
          has_valid_anamnese: boolean
          id: string
          is_self_payer: boolean
          notes: string | null
          payer_id: string | null
          phone: string | null
          state: string | null
          status: Database["public"]["Enums"]["patient_status"]
          updated_at: string
          user_id: string | null
          zip_code: string | null
        }
        Insert: {
          address?: string | null
          address_complement?: string | null
          address_number?: string | null
          anonymized_at?: string | null
          avatar_url?: string | null
          city?: string | null
          clinic_id: string
          cpf?: string | null
          created_at?: string
          current_anamnese_expires_at?: string | null
          current_anamnese_id?: string | null
          current_anamnese_status?: string | null
          date_of_birth?: string | null
          dissatisfaction_flag?: boolean
          dissatisfaction_level?: string | null
          dissatisfaction_reason?: string | null
          email?: string | null
          full_name: string
          gender?: string | null
          has_valid_anamnese?: boolean
          id?: string
          is_self_payer?: boolean
          notes?: string | null
          payer_id?: string | null
          phone?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["patient_status"]
          updated_at?: string
          user_id?: string | null
          zip_code?: string | null
        }
        Update: {
          address?: string | null
          address_complement?: string | null
          address_number?: string | null
          anonymized_at?: string | null
          avatar_url?: string | null
          city?: string | null
          clinic_id?: string
          cpf?: string | null
          created_at?: string
          current_anamnese_expires_at?: string | null
          current_anamnese_id?: string | null
          current_anamnese_status?: string | null
          date_of_birth?: string | null
          dissatisfaction_flag?: boolean
          dissatisfaction_level?: string | null
          dissatisfaction_reason?: string | null
          email?: string | null
          full_name?: string
          gender?: string | null
          has_valid_anamnese?: boolean
          id?: string
          is_self_payer?: boolean
          notes?: string | null
          payer_id?: string | null
          phone?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["patient_status"]
          updated_at?: string
          user_id?: string | null
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patients_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patients_payer_id_fkey"
            columns: ["payer_id"]
            isOneToOne: false
            referencedRelation: "payers"
            referencedColumns: ["id"]
          },
        ]
      }
      payers: {
        Row: {
          birth_date: string | null
          clinic_id: string
          cpf: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          birth_date?: string | null
          clinic_id: string
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          clinic_id?: string
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payers_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          key: string
          max_users: number | null
          modules: string[]
          name: string
          sort: number
        }
        Insert: {
          key: string
          max_users?: number | null
          modules: string[]
          name: string
          sort?: number
        }
        Update: {
          key?: string
          max_users?: number | null
          modules?: string[]
          name?: string
          sort?: number
        }
        Relationships: []
      }
      professional_availability: {
        Row: {
          clinic_id: string
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          is_active: boolean
          professional_id: string
          start_time: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          day_of_week: number
          end_time: string
          id?: string
          is_active?: boolean
          professional_id: string
          start_time: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          is_active?: boolean
          professional_id?: string
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "professional_availability_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      professional_treatments: {
        Row: {
          created_at: string
          id: string
          professional_id: string
          status: string
          treatment_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          professional_id: string
          status?: string
          treatment_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          professional_id?: string
          status?: string
          treatment_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "professional_treatments_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professionals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "professional_treatments_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      professionals: {
        Row: {
          class_entity_id: string | null
          clinic_id: string
          cpf: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          phone: string | null
          registration_number: string | null
          role_id: string | null
          specialty: string | null
          status: string
          updated_at: string
          user_id: string | null
          show_name_to_clients: boolean
        }
        Insert: {
          class_entity_id?: string | null
          clinic_id: string
          cpf?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          phone?: string | null
          registration_number?: string | null
          role_id?: string | null
          specialty?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          show_name_to_clients?: boolean
        }
        Update: {
          class_entity_id?: string | null
          clinic_id?: string
          cpf?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          registration_number?: string | null
          role_id?: string | null
          specialty?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          show_name_to_clients?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "professionals_class_entity_id_fkey"
            columns: ["class_entity_id"]
            isOneToOne: false
            referencedRelation: "class_entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "professionals_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "professionals_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_items: {
        Row: {
          unit_label: string | null
          units_per_session: number | null
          created_at: string
          id: string
          proposal_id: string
          quantity: number
          subtotal: number
          treatment_id: string
          unit_price: number
        }
        Insert: {
          unit_label?: string | null
          units_per_session?: number | null
          created_at?: string
          id?: string
          proposal_id: string
          quantity?: number
          subtotal: number
          treatment_id: string
          unit_price: number
        }
        Update: {
          unit_label?: string | null
          units_per_session?: number | null
          created_at?: string
          id?: string
          proposal_id?: string
          quantity?: number
          subtotal?: number
          treatment_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "proposal_items_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_items_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      proposal_acceptances: {
        Row: {
          accepted_at: string
          clinic_id: string
          document_hash: string
          id: string
          ip: string | null
          link_id: string | null
          proposal_id: string
          signer_name: string
          snapshot: Json
          user_agent: string | null
          verified_by: string
        }
        Insert: {
          accepted_at?: string
          clinic_id: string
          document_hash: string
          id?: string
          ip?: string | null
          link_id?: string | null
          proposal_id: string
          signer_name: string
          snapshot: Json
          user_agent?: string | null
          verified_by: string
        }
        Update: {
          accepted_at?: string
          clinic_id?: string
          document_hash?: string
          id?: string
          ip?: string | null
          link_id?: string | null
          proposal_id?: string
          signer_name?: string
          snapshot?: Json
          user_agent?: string | null
          verified_by?: string
        }
        Relationships: []
      }
      proposal_links: {
        Row: {
          clinic_id: string
          created_at: string
          created_by: string | null
          expires_at: string
          failed_attempts: number
          first_opened_at: string | null
          id: string
          in_person: boolean
          last_opened_at: string | null
          open_count: number
          proposal_id: string
          revoked_at: string | null
          token_hash: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          failed_attempts?: number
          first_opened_at?: string | null
          id?: string
          in_person?: boolean
          last_opened_at?: string | null
          open_count?: number
          proposal_id: string
          revoked_at?: string | null
          token_hash: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          first_opened_at?: string | null
          id?: string
          in_person?: boolean
          last_opened_at?: string | null
          open_count?: number
          proposal_id?: string
          revoked_at?: string | null
          token_hash?: string
        }
        Relationships: []
      }
      push_devices: {
        Row: { created_at: string; id: string; last_seen_at: string; platform: string; token: string; user_id: string }
        Insert: { created_at?: string; id?: string; last_seen_at?: string; platform: string; token: string; user_id: string }
        Update: { created_at?: string; id?: string; last_seen_at?: string; platform?: string; token?: string; user_id?: string }
        Relationships: []
      }
      proposals: {
        Row: {
          clinic_id: string
          created_at: string
          created_by: string | null
          discount_amount: number | null
          discount_percent: number | null
          final_amount: number
          id: string
          notes: string | null
          patient_id: string
          proposal_number: string
          status: Database["public"]["Enums"]["proposal_status"]
          total_amount: number
          updated_at: string
          valid_until: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string
          created_by?: string | null
          discount_amount?: number | null
          discount_percent?: number | null
          final_amount?: number
          id?: string
          notes?: string | null
          patient_id: string
          proposal_number: string
          status?: Database["public"]["Enums"]["proposal_status"]
          total_amount?: number
          updated_at?: string
          valid_until?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          discount_amount?: number | null
          discount_percent?: number | null
          final_amount?: number
          id?: string
          notes?: string | null
          patient_id?: string
          proposal_number?: string
          status?: Database["public"]["Enums"]["proposal_status"]
          total_amount?: number
          updated_at?: string
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proposals_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      renewal_interactions: {
        Row: {
          clinic_id: string
          created_at: string
          id: string
          notes: string | null
          patient_id: string
          performed_at: string
          performed_by: string | null
          renewal_task_id: string
          type: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          id?: string
          notes?: string | null
          patient_id: string
          performed_at?: string
          performed_by?: string | null
          renewal_task_id: string
          type: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          patient_id?: string
          performed_at?: string
          performed_by?: string | null
          renewal_task_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "renewal_interactions_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_interactions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_interactions_renewal_task_id_fkey"
            columns: ["renewal_task_id"]
            isOneToOne: false
            referencedRelation: "renewal_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_interactions_renewal_task_id_fkey"
            columns: ["renewal_task_id"]
            isOneToOne: false
            referencedRelation: "v_renewal_tasks_active"
            referencedColumns: ["id"]
          },
        ]
      }
      renewal_tasks: {
        Row: {
          assigned_to: string | null
          clinic_id: string
          contract_id: string | null
          contract_item_id: string | null
          converted_proposal_id: string | null
          created_at: string
          discarded_reason: string | null
          discarded_reason_notes: string | null
          id: string
          last_action_at: string | null
          last_action_type: string | null
          patient_id: string
          scheduled_for: string | null
          sessions_completed: number | null
          sessions_total: number | null
          sla_red_at: string | null
          sla_yellow_at: string | null
          snooze_count: number
          snoozed_until: string | null
          status: string
          suggested_treatment_id: string | null
          suggested_treatment_rule: string | null
          suggestion_context: Json
          treatment_id: string
          trigger_session_id: string | null
          trigger_type: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          clinic_id: string
          contract_id?: string | null
          contract_item_id?: string | null
          converted_proposal_id?: string | null
          created_at?: string
          discarded_reason?: string | null
          discarded_reason_notes?: string | null
          id?: string
          last_action_at?: string | null
          last_action_type?: string | null
          patient_id: string
          scheduled_for?: string | null
          sessions_completed?: number | null
          sessions_total?: number | null
          sla_red_at?: string | null
          sla_yellow_at?: string | null
          snooze_count?: number
          snoozed_until?: string | null
          status?: string
          suggested_treatment_id?: string | null
          suggested_treatment_rule?: string | null
          suggestion_context?: Json
          treatment_id: string
          trigger_session_id?: string | null
          trigger_type: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          clinic_id?: string
          contract_id?: string | null
          contract_item_id?: string | null
          converted_proposal_id?: string | null
          created_at?: string
          discarded_reason?: string | null
          discarded_reason_notes?: string | null
          id?: string
          last_action_at?: string | null
          last_action_type?: string | null
          patient_id?: string
          scheduled_for?: string | null
          sessions_completed?: number | null
          sessions_total?: number | null
          sla_red_at?: string | null
          sla_yellow_at?: string | null
          snooze_count?: number
          snoozed_until?: string | null
          status?: string
          suggested_treatment_id?: string | null
          suggested_treatment_rule?: string | null
          suggestion_context?: Json
          treatment_id?: string
          trigger_session_id?: string | null
          trigger_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "renewal_tasks_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_converted_proposal_id_fkey"
            columns: ["converted_proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_suggested_treatment_id_fkey"
            columns: ["suggested_treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_trigger_session_id_fkey"
            columns: ["trigger_session_id"]
            isOneToOne: false
            referencedRelation: "session_records"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          clinic_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          status: string
          updated_at: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roles_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_goals: {
        Row: {
          category_id: string | null
          clinic_id: string
          created_at: string | null
          created_by: string | null
          goal_amount: number
          goal_name: string | null
          goal_type: string
          id: string
          notes: string | null
          period_end: string | null
          period_reference: string
          period_start: string | null
          period_type: string
          status: string
          team_name: string | null
          treatment_id: string | null
          user_id: string | null
        }
        Insert: {
          category_id?: string | null
          clinic_id: string
          created_at?: string | null
          created_by?: string | null
          goal_amount: number
          goal_name?: string | null
          goal_type?: string
          id?: string
          notes?: string | null
          period_end?: string | null
          period_reference: string
          period_start?: string | null
          period_type: string
          status?: string
          team_name?: string | null
          treatment_id?: string | null
          user_id?: string | null
        }
        Update: {
          category_id?: string | null
          clinic_id?: string
          created_at?: string | null
          created_by?: string | null
          goal_amount?: number
          goal_name?: string | null
          goal_type?: string
          id?: string
          notes?: string | null
          period_end?: string | null
          period_reference?: string
          period_start?: string | null
          period_type?: string
          status?: string
          team_name?: string | null
          treatment_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_goals_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "treatment_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_goals_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_goals_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      session_feedback: {
        Row: {
          clinic_id: string
          comment: string | null
          created_at: string
          id: string
          is_negative: boolean
          is_responded: boolean
          patient_id: string
          professional_id: string | null
          rating: number
          responded_at: string | null
          responded_by: string | null
          response: string | null
          service_attention: number | null
          session_record_id: string
          treatment_id: string | null
          waiting_time: number | null
        }
        Insert: {
          clinic_id: string
          comment?: string | null
          created_at?: string
          id?: string
          is_negative?: boolean
          is_responded?: boolean
          patient_id: string
          professional_id?: string | null
          rating: number
          responded_at?: string | null
          responded_by?: string | null
          response?: string | null
          service_attention?: number | null
          session_record_id: string
          treatment_id?: string | null
          waiting_time?: number | null
        }
        Update: {
          clinic_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          is_negative?: boolean
          is_responded?: boolean
          patient_id?: string
          professional_id?: string | null
          rating?: number
          responded_at?: string | null
          responded_by?: string | null
          response?: string | null
          service_attention?: number | null
          session_record_id?: string
          treatment_id?: string | null
          waiting_time?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "session_feedback_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_feedback_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_feedback_session_record_id_fkey"
            columns: ["session_record_id"]
            isOneToOne: false
            referencedRelation: "session_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_feedback_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      retention_contacts: {
        Row: { clinic_id: string; contacted_at: string; contacted_by: string | null; id: string; kind: string; patient_id: string; treatment_id: string | null }
        Insert: { clinic_id: string; contacted_at?: string; contacted_by?: string | null; id?: string; kind: string; patient_id: string; treatment_id?: string | null }
        Update: { clinic_id?: string; contacted_at?: string; contacted_by?: string | null; id?: string; kind?: string; patient_id?: string; treatment_id?: string | null }
        Relationships: []
      }
      session_records: {
        Row: {
          contract_id: string | null
          extra_reason: string | null
          is_touchup: boolean
          units_applied: number | null
          units_approved: number | null
          appointment_id: string | null
          clinic_id: string
          created_at: string
          id: string
          notes: string | null
          observations: string | null
          patient_id: string
          performed_at: string
          products_used: string | null
          professional_id: string | null
          session_number: number
          total_sessions: number
          treatment_id: string | null
          updated_at: string
        }
        Insert: {
          contract_id?: string | null
          extra_reason?: string | null
          is_touchup?: boolean
          units_applied?: number | null
          units_approved?: number | null
          appointment_id?: string | null
          clinic_id: string
          created_at?: string
          id?: string
          notes?: string | null
          observations?: string | null
          patient_id: string
          performed_at?: string
          products_used?: string | null
          professional_id?: string | null
          session_number?: number
          total_sessions?: number
          treatment_id?: string | null
          updated_at?: string
        }
        Update: {
          contract_id?: string | null
          extra_reason?: string | null
          is_touchup?: boolean
          units_applied?: number | null
          units_approved?: number | null
          appointment_id?: string | null
          clinic_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          observations?: string | null
          patient_id?: string
          performed_at?: string
          products_used?: string | null
          professional_id?: string | null
          session_number?: number
          total_sessions?: number
          treatment_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_records_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_records_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_records_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_records_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      team_invitations: {
        Row: {
          accepted_at: string | null
          cargo_name: string | null
          clinic_id: string
          created_at: string
          email: string
          expires_at: string | null
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          status: string
          updated_at: string
        }
        Insert: {
          accepted_at?: string | null
          cargo_name?: string | null
          clinic_id: string
          created_at?: string
          email: string
          expires_at?: string | null
          id?: string
          invited_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          cargo_name?: string | null
          clinic_id?: string
          created_at?: string
          email?: string
          expires_at?: string | null
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_invitations_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_catalog_areas: {
        Row: {
          description: string | null
          name: string
          notice: string | null
          sort: number
        }
        Insert: {
          description?: string | null
          name: string
          notice?: string | null
          sort?: number
        }
        Update: {
          description?: string | null
          name?: string
          notice?: string | null
          sort?: number
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          appointment_id: string | null
          clinic_id: string
          cost_item_id: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          kind: string
          lot: string | null
          notes: string | null
          quantity: number
          session_record_id: string | null
          unit_cost: number | null
        }
        Insert: {
          appointment_id?: string | null
          clinic_id: string
          cost_item_id: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          kind: string
          lot?: string | null
          notes?: string | null
          quantity: number
          session_record_id?: string | null
          unit_cost?: number | null
        }
        Update: {
          appointment_id?: string | null
          clinic_id?: string
          cost_item_id?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          kind?: string
          lot?: string | null
          notes?: string | null
          quantity?: number
          session_record_id?: string | null
          unit_cost?: number | null
        }
        Relationships: []
      }
      treatment_catalog: {
        Row: {
          category_name: string
          cost: number | null
          default_price: number | null
          description: string | null
          duration_minutes: number
          id: number
          min_price: number | null
          name: string
          num_sessions: number
          price: number
        }
        Insert: {
          category_name: string
          cost?: number | null
          default_price?: number | null
          description?: string | null
          duration_minutes: number
          id?: number
          min_price?: number | null
          name: string
          num_sessions: number
          price: number
        }
        Update: {
          category_name?: string
          cost?: number | null
          default_price?: number | null
          description?: string | null
          duration_minutes?: number
          id?: number
          min_price?: number | null
          name?: string
          num_sessions?: number
          price?: number
        }
        Relationships: []
      }
      treatment_categories: {
        Row: {
          clinic_id: string
          created_at: string | null
          description: string | null
          id: string
          name: string
          status: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          status?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "treatment_categories_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_combo_items: {
        Row: {
          combo_id: string
          created_at: string | null
          id: string
          quantity: number | null
          treatment_id: string
        }
        Insert: {
          combo_id: string
          created_at?: string | null
          id?: string
          quantity?: number | null
          treatment_id: string
        }
        Update: {
          combo_id?: string
          created_at?: string | null
          id?: string
          quantity?: number | null
          treatment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "treatment_combo_items_combo_id_fkey"
            columns: ["combo_id"]
            isOneToOne: false
            referencedRelation: "treatment_combos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_combo_items_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_combos: {
        Row: {
          active: boolean | null
          clinic_id: string
          created_at: string | null
          id: string
          name: string
          promotional_price: number | null
        }
        Insert: {
          active?: boolean | null
          clinic_id: string
          created_at?: string | null
          id?: string
          name: string
          promotional_price?: number | null
        }
        Update: {
          active?: boolean | null
          clinic_id?: string
          created_at?: string | null
          id?: string
          name?: string
          promotional_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "treatment_combos_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_cost_items: {
        Row: {
          cost_item_id: string
          created_at: string | null
          id: string
          quantity: number
          treatment_id: string
        }
        Insert: {
          cost_item_id: string
          created_at?: string | null
          id?: string
          quantity?: number
          treatment_id: string
        }
        Update: {
          cost_item_id?: string
          created_at?: string | null
          id?: string
          quantity?: number
          treatment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "treatment_cost_items_cost_item_id_fkey"
            columns: ["cost_item_id"]
            isOneToOne: false
            referencedRelation: "cost_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_cost_items_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      treatments: {
        Row: {
          unit_cost_item_id: string | null
          unit_label: string
          aftercare_text: string | null
          fiscal_service_code: string | null
          survey_days: number | null
          category: string | null
          category_id: string | null
          clinic_id: string
          cost: number | null
          created_at: string
          default_price: number | null
          description: string | null
          duration_minutes: number
          id: string
          is_active: boolean
          maintenance_days: number | null
          min_price: number | null
          name: string
          num_sessions: number
          price: number
          renewal_enabled: boolean
          renewal_trigger_days: number
          updated_at: string
          ai_bookable: boolean
          price_display: string | null
          requires_evaluation: boolean
        }
        Insert: {
          unit_cost_item_id?: string | null
          unit_label?: string
          aftercare_text?: string | null
          fiscal_service_code?: string | null
          survey_days?: number | null
          category?: string | null
          category_id?: string | null
          clinic_id: string
          cost?: number | null
          created_at?: string
          default_price?: number | null
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          maintenance_days?: number | null
          min_price?: number | null
          name: string
          num_sessions?: number
          price?: number
          renewal_enabled?: boolean
          renewal_trigger_days?: number
          updated_at?: string
          ai_bookable?: boolean
          price_display?: string | null
          requires_evaluation?: boolean
        }
        Update: {
          unit_cost_item_id?: string | null
          unit_label?: string
          aftercare_text?: string | null
          fiscal_service_code?: string | null
          survey_days?: number | null
          category?: string | null
          category_id?: string | null
          clinic_id?: string
          cost?: number | null
          created_at?: string
          default_price?: number | null
          description?: string | null
          duration_minutes?: number
          id?: string
          is_active?: boolean
          maintenance_days?: number | null
          min_price?: number | null
          name?: string
          num_sessions?: number
          price?: number
          renewal_enabled?: boolean
          renewal_trigger_days?: number
          updated_at?: string
          ai_bookable?: boolean
          price_display?: string | null
          requires_evaluation?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "treatments_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "treatment_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatments_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      user_access_groups: {
        Row: {
          clinic_id: string
          created_at: string
          group_id: string
          id: string
          is_active: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          group_id: string
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          group_id?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_access_groups_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_access_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "access_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          can_manage_stock: boolean
          clinic_id: string
          created_at: string
          id: string
          is_active: boolean
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        Insert: {
          can_manage_stock?: boolean
          clinic_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          can_manage_stock?: boolean
          clinic_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist_agent_logs: {
        Row: {
          clinic_id: string
          created_at: string
          entries_checked: number
          errors: Json | null
          finished_at: string | null
          id: string
          matches_found: number
          notifications_sent: number
          started_at: string
          status: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          entries_checked?: number
          errors?: Json | null
          finished_at?: string | null
          id?: string
          matches_found?: number
          notifications_sent?: number
          started_at?: string
          status?: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          entries_checked?: number
          errors?: Json | null
          finished_at?: string | null
          id?: string
          matches_found?: number
          notifications_sent?: number
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "waitlist_agent_logs_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist_notifications: {
        Row: {
          action_taken: string
          action_taken_at: string | null
          action_taken_by: string | null
          clinic_id: string
          created_at: string
          id: string
          matched_professional_id: string | null
          matched_slot_end: string
          matched_slot_start: string
          notification_sent_at: string
          resulting_appointment_id: string | null
          waitlist_id: string
        }
        Insert: {
          action_taken?: string
          action_taken_at?: string | null
          action_taken_by?: string | null
          clinic_id: string
          created_at?: string
          id?: string
          matched_professional_id?: string | null
          matched_slot_end: string
          matched_slot_start: string
          notification_sent_at?: string
          resulting_appointment_id?: string | null
          waitlist_id: string
        }
        Update: {
          action_taken?: string
          action_taken_at?: string | null
          action_taken_by?: string | null
          clinic_id?: string
          created_at?: string
          id?: string
          matched_professional_id?: string | null
          matched_slot_end?: string
          matched_slot_start?: string
          notification_sent_at?: string
          resulting_appointment_id?: string | null
          waitlist_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "waitlist_notifications_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waitlist_notifications_resulting_appointment_id_fkey"
            columns: ["resulting_appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waitlist_notifications_waitlist_id_fkey"
            columns: ["waitlist_id"]
            isOneToOne: false
            referencedRelation: "appointment_waitlist"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_command_logs: {
        Row: {
          appointment_id: string | null
          clinic_id: string
          created_at: string
          details: Json | null
          id: string
          incoming_text: string | null
          parsed_command: string | null
          result_status: string
          source_phone: string | null
          token_id: string | null
        }
        Insert: {
          appointment_id?: string | null
          clinic_id: string
          created_at?: string
          details?: Json | null
          id?: string
          incoming_text?: string | null
          parsed_command?: string | null
          result_status?: string
          source_phone?: string | null
          token_id?: string | null
        }
        Update: {
          appointment_id?: string | null
          clinic_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          incoming_text?: string | null
          parsed_command?: string | null
          result_status?: string
          source_phone?: string | null
          token_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_command_logs_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_command_logs_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_command_logs_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "appointment_whatsapp_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_channels: {
        Row: {
          account_id: string | null
          clinic_id: string
          connected_at: string | null
          created_at: string
          display_name: string | null
          id: string
          phone_number: string | null
          profile_id: string | null
          provider: string
          status: string
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          clinic_id: string
          connected_at?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          phone_number?: string | null
          profile_id?: string | null
          provider?: string
          status?: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          clinic_id?: string
          connected_at?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          phone_number?: string | null
          profile_id?: string | null
          provider?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      whatsapp_acceptance_requests: {
        Row: {
          accepted_at: string | null
          accepted_message_id: string | null
          acceptance_id: string | null
          clinic_id: string
          code: string
          conversation_id: string
          created_at: string
          created_by: string | null
          document_hash: string
          document_id: string
          document_kind: string
          document_label: string
          expires_at: string
          id: string
          link_url: string
          message: string
          patient_id: string | null
          reply_text: string | null
          status: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_message_id?: string | null
          acceptance_id?: string | null
          clinic_id: string
          code: string
          conversation_id: string
          created_at?: string
          created_by?: string | null
          document_hash: string
          document_id: string
          document_kind: string
          document_label: string
          expires_at?: string
          id?: string
          link_url: string
          message: string
          patient_id?: string | null
          reply_text?: string | null
          status?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_message_id?: string | null
          acceptance_id?: string | null
          clinic_id?: string
          code?: string
          conversation_id?: string
          created_at?: string
          created_by?: string | null
          document_hash?: string
          document_id?: string
          document_kind?: string
          document_label?: string
          expires_at?: string
          id?: string
          link_url?: string
          message?: string
          patient_id?: string | null
          reply_text?: string | null
          status?: string
        }
        Relationships: []
      }
      whatsapp_conversations: {
        Row: {
          account_id: string | null
          assigned_to: string | null
          clinic_id: string
          contact_key: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          external_id: string
          id: string
          last_incoming_at: string | null
          last_message_at: string | null
          last_message_direction: string | null
          last_message_preview: string | null
          lead_id: string | null
          patient_id: string | null
          unread_count: number
        }
        Insert: {
          account_id?: string | null
          assigned_to?: string | null
          clinic_id: string
          contact_key?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          external_id: string
          id?: string
          last_incoming_at?: string | null
          last_message_at?: string | null
          last_message_direction?: string | null
          last_message_preview?: string | null
          lead_id?: string | null
          patient_id?: string | null
          unread_count?: number
        }
        Update: {
          account_id?: string | null
          assigned_to?: string | null
          clinic_id?: string
          contact_key?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          external_id?: string
          id?: string
          last_incoming_at?: string | null
          last_message_at?: string | null
          last_message_direction?: string | null
          last_message_preview?: string | null
          lead_id?: string | null
          patient_id?: string | null
          unread_count?: number
        }
        Relationships: []
      }
      whatsapp_messages: {
        Row: {
          attachments: Json
          body: string | null
          clinic_id: string
          conversation_id: string
          created_at: string
          direction: string
          error: string | null
          external_id: string | null
          id: string
          sent_at: string
          sent_by: string | null
          sent_by_ai: boolean
          status: string
        }
        Insert: {
          attachments?: Json
          body?: string | null
          clinic_id: string
          conversation_id: string
          created_at?: string
          direction: string
          error?: string | null
          external_id?: string | null
          id?: string
          sent_at?: string
          sent_by?: string | null
          sent_by_ai?: boolean
          status?: string
        }
        Update: {
          attachments?: Json
          body?: string | null
          clinic_id?: string
          conversation_id?: string
          created_at?: string
          direction?: string
          error?: string | null
          external_id?: string | null
          id?: string
          sent_at?: string
          sent_by?: string | null
          sent_by_ai?: boolean
          status?: string
        }
        Relationships: []
      }
    }
    Views: {
      stock_balances: {
        Row: {
          balance: number
          clinic_id: string
          cost_item_id: string
          movements: number
        }
        Relationships: []
      }
      v_renewal_tasks_active: {
        Row: {
          assigned_to: string | null
          avg_rating: number | null
          clinic_id: string | null
          contract_id: string | null
          contract_item_id: string | null
          converted_proposal_id: string | null
          created_at: string | null
          days_since_created: number | null
          days_since_last_action: number | null
          discarded_reason: string | null
          discarded_reason_notes: string | null
          id: string | null
          last_action_at: string | null
          last_action_type: string | null
          patient_created_at: string | null
          patient_id: string | null
          patient_ltv: number | null
          patient_name: string | null
          patient_phone: string | null
          scheduled_for: string | null
          sessions_completed: number | null
          sessions_total: number | null
          sla_red_at: string | null
          sla_yellow_at: string | null
          snooze_count: number | null
          snoozed_until: string | null
          status: string | null
          suggested_treatment_id: string | null
          suggested_treatment_name: string | null
          suggested_treatment_rule: string | null
          suggestion_context: Json | null
          treatment_id: string | null
          treatment_name: string | null
          trigger_session_id: string | null
          trigger_type: string | null
          updated_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "renewal_tasks_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_converted_proposal_id_fkey"
            columns: ["converted_proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_suggested_treatment_id_fkey"
            columns: ["suggested_treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_treatment_id_fkey"
            columns: ["treatment_id"]
            isOneToOne: false
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "renewal_tasks_trigger_session_id_fkey"
            columns: ["trigger_session_id"]
            isOneToOne: false
            referencedRelation: "session_records"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      patient_list: {
        Args: { p_search?: string | null; p_status?: string | null; p_anamnese?: string | null; p_treatment_id?: string | null; p_contract_from?: string | null; p_contract_to?: string | null; p_order?: string; p_dir?: string; p_limit?: number; p_offset?: number }
        Returns: Json
      }
      day_task_toggle: { Args: { p_task_key: string; p_day: string }; Returns: boolean }
      onboarding_steps: { Args: Record<PropertyKey, never>; Returns: Json }
      whats_new: { Args: Record<PropertyKey, never>; Returns: Json }
      mark_seen: { Args: { p_area: string }; Returns: undefined }
      access_log_page: {
        Args: { p_kind?: string | null; p_user_id?: string | null; p_patient_id?: string | null; p_from?: string | null; p_to?: string | null; p_limit?: number; p_offset?: number }
        Returns: Json
      }
      day_tasks_import: { Args: { p_task_keys: string[]; p_day: string }; Returns: undefined }
      survey_prepare: { Args: { p_survey_id: string; p_channel: string }; Returns: Json }
      survey_skip: { Args: { p_survey_id: string }; Returns: undefined }
      survey_handled: { Args: { p_survey_id: string; p_note: string }; Returns: undefined }
      survey_public_get: { Args: { p_token: string }; Returns: Json }
      survey_public_answer: {
        Args: { p_token: string; p_feeling: number; p_result: number; p_service: number; p_nps: number; p_comment?: string | null; p_had_reaction?: boolean; p_reaction_text?: string | null }
        Returns: Json
      }
      survey_report: { Args: { p_from: string; p_to: string }; Returns: Json }
      global_search: {
        Args: { p_query: string; p_limit?: number }
        Returns: { kind: string; id: string; title: string; subtitle: string; url: string }[]
      }
      clinic_alerts: {
        Args: Record<PropertyKey, never>
        Returns: { code: string; total: number; url: string }[]
      }
      update_appointment_details: {
        Args: { p_appointment_id: string; p_treatment_id: string | null; p_appointment_type: string; p_duration_minutes: number; p_notes: string | null }
        Returns: Json
      }
      appointment_audit: {
        Args: { p_appointment_id: string }
        Returns: Json
      }
      register_card_sale: {
        Args: { p_brand?: string | null; p_card_type: string; p_installment_id: string; p_installments: number; p_sale_date: string; p_terminal_id: string | null }
        Returns: string
      }
      register_pix_payment: {
        Args: { p_amount: number; p_installment_id: string; p_paid_at: string; p_terminal_id: string }
        Returns: string
      }
      save_payment_terminal: {
        Args: { p_clinic_id: string; p_data: Json; p_rates?: Json | null; p_terminal_id: string | null; p_valid_from?: string | null }
        Returns: string
      }
      mark_card_receivable_received: {
        Args: { p_received_at: string; p_receivable_id: string }
        Returns: undefined
      }
      reverse_card_sale: {
        Args: { p_kind: string; p_reason: string; p_sale_id: string }
        Returns: undefined
      }
      fiscal_pending_payments: {
        Args: { p_clinic_id: string; p_start: string; p_end: string }
        Returns: {
          installment_id: string
          contract_id: string
          contract_number: string | null
          patient_id: string
          patient_name: string
          installment_number: number
          installments_count: number
          paid_at: string
          amount: number
          taker_name: string
          taker_cpf: string
          service_code: string | null
          last_error: string | null
          card_installments: number | null
        }[]
      }
      correct_installment_payment: {
        Args: { p_installment_id: string; p_reason: string }
        Returns: undefined
      }
      contract_cancellation_preview: {
        Args: { p_contract_id: string; p_fee_percent?: number | null }
        Returns: Json
      }
      propose_contract_cancellation: {
        Args: { p_contract_id: string; p_fee_percent: number; p_reason: string }
        Returns: string
      }
      mark_contract_refund_paid: {
        Args: { p_method: string; p_notes?: string | null; p_paid_at: string; p_refund_id: string }
        Returns: undefined
      }
      contract_items_summary: {
        Args: { p_contract_id: string }
        Returns: Json
      }
      propose_contract_items_amendment: {
        Args: { p_add: Json; p_contract_id: string; p_first_due: string | null; p_payment: Json | null; p_reason: string; p_remove: Json }
        Returns: string
      }
      propose_contract_payment_amendment: {
        Args: { p_contract_id: string; p_first_due: string; p_methods: Json; p_reason: string }
        Returns: string
      }
      create_amendment_link: {
        Args: { p_amendment_id: string }
        Returns: Json
      }
      discard_contract_amendment: {
        Args: { p_amendment_id: string }
        Returns: undefined
      }
      get_public_amendment: {
        Args: { p_token: string }
        Returns: Json
      }
      accept_public_amendment: {
        Args: { p_full_name: string; p_identity: string; p_token: string }
        Returns: Json
      }
      create_contract_copy_link: {
        Args: { p_contract_id: string }
        Returns: Json
      }
      get_public_contract_copy: {
        Args: { p_token: string }
        Returns: Json
      }
      amend_contract_patient_data: {
        Args: { p_changes: Json; p_contract_id: string; p_reason: string }
        Returns: string
      }
      approve_contract_review: {
        Args: { p_contract_id: string; p_reason: string }
        Returns: string
      }
      contract_cancel_for_reissue: {
        Args: { p_contract_id: string; p_reason: string }
        Returns: string
      }
      contract_reissue_check: {
        Args: { p_contract_id: string }
        Returns: Json
      }
      whatsapp_link_conversation: {
        Args: { p_conversation_id: string; p_lead_id: string | null; p_patient_id: string | null }
        Returns: undefined
      }
      whatsapp_mark_read: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      aura_create_lead_signup_link: {
        Args: { p_clinic_id: string; p_lead_id: string }
        Returns: Json
      }
      create_lead_signup_link: {
        Args: { p_lead_id: string }
        Returns: Json
      }
      lead_cpf_matches: {
        Args: { p_lead_id: string }
        Returns: Json
      }
      lead_ensure_patient: {
        Args: { p_lead_id: string }
        Returns: Json
      }
      lead_link_to_patient: {
        Args: { p_lead_id: string; p_patient_id: string }
        Returns: Json
      }
      deposit_accept_policy: {
        Args: { p_token: string }
        Returns: Json
      }
      deposit_apply_to_contract: {
        Args: { p_contract_id: string; p_deposit_ids: string[] }
        Returns: Json
      }
      deposit_confirm: {
        Args: { p_deposit_id: string; p_payer_cpf?: string; p_payer_name: string }
        Returns: Json
      }
      deposit_create: {
        Args: { p_amount: number; p_appointment_id: string }
        Returns: Json
      }
      deposit_link: {
        Args: { p_deposit_id: string }
        Returns: Json
      }
      deposit_public: {
        Args: { p_token: string }
        Returns: Json
      }
      deposit_resolve: {
        Args: { p_deposit_id: string; p_note?: string; p_outcome: string }
        Returns: Json
      }
      document_acceptance_sheet: {
        Args: { p_kind: string; p_token: string }
        Returns: Json
      }
      deposit_receipt_ack: {
        Args: { p_token: string }
        Returns: Json
      }
      mark_link_in_person: {
        Args: { p_kind: string; p_token: string }
        Returns: Json
      }
      sign_in_person: {
        Args: { p_kind: string; p_document_id: string; p_signer_name: string; p_signature_image: string }
        Returns: Json
      }
      create_whatsapp_acceptance: {
        Args: { p_kind: string; p_document_id: string; p_link_url: string }
        Returns: Json
      }
      verify_document: {
        Args: { p_code: string; p_hash?: string | null }
        Returns: Json
      }
      cancel_whatsapp_acceptance: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      lead_signup_status: {
        Args: { p_token: string }
        Returns: Json
      }
      lead_signup_submit: {
        Args: {
          p_birth_date: string
          p_consent: boolean
          p_cpf: string
          p_email?: string
          p_full_name: string
          p_phone: string
          p_token: string
        }
        Returns: Json
      }
      create_anamnese_link: {
        Args: {
          p_include_general?: boolean
          p_patient_id: string
          p_template_ids?: string[]
        }
        Returns: Json
      }
      anamnese_link_status: {
        Args: { p_token: string }
        Returns: Json
      }
      get_public_proposal: {
        Args: { p_token: string }
        Returns: Json
      }
      create_proposal_link: {
        Args: { p_proposal_id: string; p_days?: number }
        Returns: Json
      }
      accept_public_proposal: {
        Args: { p_full_name: string; p_identity: string; p_token: string }
        Returns: Json
      }
      create_contract_link: {
        Args: { p_contract_id: string; p_days?: number }
        Returns: Json
      }
      get_public_contract: {
        Args: { p_token: string }
        Returns: Json
      }
      sign_public_contract: {
        Args: { p_cpf: string; p_full_name: string; p_identity: string; p_token: string }
        Returns: Json
      }
      create_portal_link: {
        Args: { p_patient_id: string }
        Returns: Json
      }
      portal_link_status: {
        Args: { p_token: string }
        Returns: Json
      }
      create_my_anamnese_link: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_portal_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      my_mfa_policy: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      set_clinic_mfa_required_all: {
        Args: { p_clinic_id: string; p_value: boolean }
        Returns: undefined
      }
      log_patient_access: {
        Args: { p_patient_id: string; p_action: string; p_detail?: string | null }
        Returns: undefined
      }
      access_log_list: {
        Args: { p_clinic_id: string; p_patient_id?: string | null; p_user_id?: string | null; p_limit?: number }
        Returns: { id: number; created_at: string; user_id: string; user_name: string | null; patient_id: string | null; patient_name: string | null; action: string; detail: string | null }[]
      }
      set_patient_consent: {
        Args: { p_patient_id: string; p_kind: string; p_granted: boolean; p_note?: string | null }
        Returns: undefined
      }
      export_patient_data: {
        Args: { p_patient_id: string }
        Returns: Json
      }
      anonymize_patient: {
        Args: { p_patient_id: string; p_confirm: string }
        Returns: undefined
      }
      my_referral: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      public_referral_page: {
        Args: { p_code: string }
        Returns: Json
      }
      submit_referral: {
        Args: { p_code: string; p_name: string; p_phone: string }
        Returns: Json
      }
      register_push_device: {
        Args: { p_platform: string; p_token: string }
        Returns: undefined
      }
      unregister_push_device: {
        Args: { p_token: string }
        Returns: undefined
      }
      referral_list: {
        Args: { p_clinic_id: string }
        Returns: { lead_id: string; lead_name: string; lead_stage: string; created_at: string; referrer_id: string; referrer_name: string; referrer_phone: string | null; reward_given_at: string | null }[]
      }
      mark_referral_reward: {
        Args: { p_lead_id: string }
        Returns: undefined
      }
      public_booking_page: {
        Args: { p_slug: string }
        Returns: Json
      }
      retention_lists: {
        Args: { p_clinic_id: string; p_inactive_days?: number }
        Returns: { kind: string; patient_id: string; full_name: string; phone: string | null; treatment_id: string | null; treatment_name: string | null; reference_date: string; detail: string }[]
      }
      retention_results: {
        Args: { p_clinic_id: string; p_from: string; p_to: string }
        Returns: { kind: string; contacted: number; returned: number; revenue: number }[]
      }
      create_appointment_link: {
        Args: { p_appointment_id: string }
        Returns: Json
      }
      revoke_proposal_links: {
        Args: { p_proposal_id: string }
        Returns: number
      }
      anamnese_link_open:
        | { Args: { p_birth_date: string; p_token: string }; Returns: Json }
        | { Args: { p_token: string; p_whatsapp: string }; Returns: Json }
      anamnese_link_submit:
        | { Args: { p_birth_date: string; p_form_data: Json; p_token: string }; Returns: Json }
        | { Args: { p_form_data: Json; p_token: string; p_whatsapp: string }; Returns: Json }
      crm_lost_forecast: {
        Args: Record<PropertyKey, never>
        Returns: { lead_id: string; lost_at: string; reason: string }[]
      }
      crm_origin_report: {
        Args: { p_from: string; p_to: string }
        Returns: { source: string; new_count: number; talked: number; scheduling: number; scheduled: number; attended: number; won: number; won_amount: number; lost: number }[]
      }
      attendance_prefill: {
        Args: { p_appointment_id: string | null; p_patient_id?: string | null; p_treatment_id?: string | null; p_touchup?: boolean }
        Returns: Json
      }
      attendance_close: {
        Args: { p_session_id: string; p_appointment_id: string | null; p_patient_id: string | null; p_treatment_id: string | null; p_materials: Json; p_units_applied?: number | null; p_touchup?: boolean; p_extra_reason?: string | null; p_notes?: string | null }
        Returns: Json
      }
      aftercare_prepare: {
        Args: { p_appointment_id: string }
        Returns: Json
      }
      aftercare_record: {
        Args: { p_appointment_id: string; p_body: string; p_channel: string }
        Returns: string
      }
      aftercare_followup_done: {
        Args: { p_send_id: string }
        Returns: undefined
      }
      clinical_note_add: {
        Args: { p_patient_id: string; p_body: string; p_procedures?: Json; p_appointment_id?: string | null; p_corrects_id?: string | null }
        Returns: string
      }
      clinical_note_hide: {
        Args: { p_note_id: string; p_reason: string }
        Returns: undefined
      }
      patient_chart: {
        Args: { p_patient_id: string; p_before?: string | null; p_kind?: string; p_search?: string | null }
        Returns: Json
      }
      lot_recipients: {
        Args: { p_lot: string }
        Returns: { patient_id: string; patient_name: string; used_at: string; product: string; brand: string | null; expiry: string | null; note_id: string }[]
      }
      anamnese_link_info: {
        Args: { p_token: string }
        Returns: Json
      }
      ensure_recurring_expenses: {
        Args: { p_clinic_id: string; p_month: string }
        Returns: number
      }
      can_manage_stock: {
        Args: { _clinic_id: string; _user_id: string }
        Returns: boolean
      }
      set_stock_manager: {
        Args: { p_clinic_id: string; p_enabled: boolean; p_user_id: string }
        Returns: undefined
      }
      activate_contract_template: {
        Args: { p_clinic_id: string; p_template_id: string }
        Returns: undefined
      }
      auth_clinic_id: { Args: never; Returns: string }
      auth_patient_id: { Args: never; Returns: string }
      auth_user_role: { Args: never; Returns: string }
      backfill_contract_financial_forecast: {
        Args: { p_clinic_id: string; p_force?: boolean }
        Returns: Json
      }
      duplicate_contract_template: {
        Args: { p_clinic_id: string; p_source_template_id: string }
        Returns: string
      }
      get_finance_contract_forecast_detail: {
        Args: { p_contract_id: string }
        Returns: Json
      }
      get_finance_contract_sellers: {
        Args: { p_clinic_id: string }
        Returns: {
          seller_id: string
          seller_name: string
        }[]
      }
      get_finance_contracts_monthly_matrix:
        | {
            Args: {
              p_clinic_id: string
              p_contract_status?: string
              p_end_date?: string
              p_payment_method?: string
              p_reference_year?: number
              p_search?: string
              p_seller_id?: string
              p_start_date?: string
              p_treatment_id?: string
            }
            Returns: {
              approval_date: string
              apr_total: number
              aug_total: number
              boleto_total: number
              card_total: number
              cash_total: number
              contract_id: string
              contract_number: string
              contract_total: number
              dec_total: number
              divergence_reason: string
              feb_total: number
              has_financial_divergence: boolean
              jan_total: number
              jul_total: number
              jun_total: number
              mar_total: number
              may_total: number
              nov_total: number
              oct_total: number
              other_total: number
              out_of_period_total: number
              patient_cpf: string
              patient_name: string
              pix_total: number
              seller_id: string
              seller_name: string
              sep_total: number
              total_predicted: number
              treatments: string
            }[]
          }
        | {
            Args: {
              p_clinic_id: string
              p_contract_status?: string
              p_end_date?: string
              p_payment_method?: string
              p_search?: string
              p_seller_id?: string
              p_start_date?: string
              p_treatment_id?: string
            }
            Returns: {
              apr_total: number
              aug_total: number
              boleto_total: number
              card_total: number
              cash_total: number
              contract_id: string
              contract_number: string
              contract_total: number
              dec_total: number
              divergence_reason: string
              feb_total: number
              has_financial_divergence: boolean
              jan_total: number
              jul_total: number
              jun_total: number
              mar_total: number
              may_total: number
              nov_total: number
              oct_total: number
              other_total: number
              patient_cpf: string
              patient_name: string
              pix_total: number
              seller_name: string
              sep_total: number
              total_predicted: number
              treatments: string
            }[]
          }
      get_finance_contracts_prediction_summary:
        | {
            Args: {
              p_clinic_id: string
              p_contract_status?: string
              p_end_date?: string
              p_payment_method?: string
              p_reference_year?: number
              p_search?: string
              p_seller_id?: string
              p_start_date?: string
              p_treatment_id?: string
            }
            Returns: {
              average_ticket: number
              boleto_predicted: number
              card_predicted: number
              cash_predicted: number
              other_predicted: number
              pix_predicted: number
              total_contract_value: number
              total_contracts: number
              total_predicted_period: number
            }[]
          }
        | {
            Args: {
              p_clinic_id: string
              p_contract_status?: string
              p_end_date?: string
              p_payment_method?: string
              p_search?: string
              p_seller_id?: string
              p_start_date?: string
              p_treatment_id?: string
            }
            Returns: {
              average_ticket: number
              boleto_predicted: number
              card_predicted: number
              cash_predicted: number
              other_predicted: number
              pix_predicted: number
              total_contract_value: number
              total_contracts: number
              total_predicted_period: number
            }[]
          }
      get_patient_clinic_id: {
        Args: { _patient_user_id: string }
        Returns: string[]
      }
      clinic_has_module: {
        Args: { p_clinic_id: string; p_module: string }
        Returns: boolean
      }
      clinic_modules: {
        Args: { p_clinic_id: string }
        Returns: string[]
      }
      clinic_seats: {
        Args: { p_clinic_id: string }
        Returns: { used: number; max_users: number | null }[]
      }
      find_patient_duplicates: {
        Args: {
          p_clinic_id: string
          p_cpf: string | null
          p_phone: string | null
          p_exclude_id?: string | null
        }
        Returns: {
          match_type: string
          patient_id: string
          full_name: string
        }[]
      }
      setup_clinic_defaults: {
        Args: { p_clinic_id: string; p_categories: string[]; p_items?: Json | null }
        Returns: Json
      }
      my_professional_id: {
        Args: { p_clinic_id: string }
        Returns: string
      }
      get_patient_ids_for_user: {
        Args: { _user_id: string }
        Returns: string[]
      }
      get_renewal_suggestion: {
        Args: {
          p_clinic_id: string
          p_min_rating: number
          p_patient_id: string
          p_treatment_id: string
        }
        Returns: {
          suggested_rule: string
          suggested_treatment_id: string
          suggestion_context: Json
        }[]
      }
      get_user_clinic_ids: { Args: { _user_id: string }; Returns: string[] }
      has_clinic_role: {
        Args: {
          _clinic_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_menu_access: {
        Args: { _clinic_id: string; _permission_key: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_clinic_staff: {
        Args: { _clinic_id: string; _user_id: string }
        Returns: boolean
      }
      normalize_payment_method: { Args: { _value: string }; Returns: string }
      parse_brl_amount: { Args: { _value: string }; Returns: number }
      provision_initial_contract_template: {
        Args: { p_clinic_id: string }
        Returns: undefined
      }
      renewal_tasks_daily_maintenance: { Args: never; Returns: undefined }
      upsert_contract_financial_forecast: {
        Args: { p_contract_id: string; p_force?: boolean }
        Returns: Json
      }
      user_belongs_to_clinic: {
        Args: { _clinic_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "receptionist" | "professional" | "patient" | "sales"
      appointment_status:
        | "scheduled"
        | "confirmed"
        | "in_progress"
        | "completed"
        | "cancelled"
        | "no_show"
        | "rescheduled"
      contract_status: "draft" | "active" | "completed" | "cancelled"
      patient_status: "active" | "inactive" | "completed" | "pending"
      payment_method:
        | "credit_card"
        | "debit_card"
        | "pix"
        | "bank_transfer"
        | "cash"
        | "boleto"
      payment_status: "pending" | "paid" | "overdue" | "cancelled" | "refunded"
      photo_type: "before" | "during" | "after" | "progress"
      proposal_status: "draft" | "sent" | "accepted" | "rejected" | "expired"
      reminder_channel: "whatsapp" | "email" | "sms"
      reminder_status: "pending" | "sent" | "failed" | "cancelled"
      waitlist_contact_preference: "whatsapp" | "phone" | "email"
      waitlist_priority: "normal" | "high" | "urgent"
      waitlist_status:
        | "waiting"
        | "match_found"
        | "contact_attempted"
        | "scheduled"
        | "expired"
        | "cancelled_by_patient"
        | "cancelled_by_clinic"
      waitlist_window_type: "this_week" | "next_week" | "this_month" | "custom"
      whatsapp_command_status: "pending" | "confirmed" | "cancelled" | "expired"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "receptionist", "professional", "patient", "sales"],
      appointment_status: [
        "scheduled",
        "confirmed",
        "in_progress",
        "completed",
        "cancelled",
        "no_show",
        "rescheduled",
      ],
      contract_status: ["draft", "active", "completed", "cancelled"],
      patient_status: ["active", "inactive", "completed", "pending"],
      payment_method: [
        "credit_card",
        "debit_card",
        "pix",
        "bank_transfer",
        "cash",
        "boleto",
      ],
      payment_status: ["pending", "paid", "overdue", "cancelled", "refunded"],
      photo_type: ["before", "during", "after", "progress"],
      proposal_status: ["draft", "sent", "accepted", "rejected", "expired"],
      reminder_channel: ["whatsapp", "email", "sms"],
      reminder_status: ["pending", "sent", "failed", "cancelled"],
      waitlist_contact_preference: ["whatsapp", "phone", "email"],
      waitlist_priority: ["normal", "high", "urgent"],
      waitlist_status: [
        "waiting",
        "match_found",
        "contact_attempted",
        "scheduled",
        "expired",
        "cancelled_by_patient",
        "cancelled_by_clinic",
      ],
      waitlist_window_type: ["this_week", "next_week", "this_month", "custom"],
      whatsapp_command_status: ["pending", "confirmed", "cancelled", "expired"],
    },
  },
} as const
