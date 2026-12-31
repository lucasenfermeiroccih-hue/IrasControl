export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      action_plan_tasks: {
        Row: {
          completed_at: string | null
          created_at: string | null
          due_date: string | null
          id: string
          plan_id: string
          responsible_id: string | null
          status: string | null
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          due_date?: string | null
          id?: string
          plan_id: string
          responsible_id?: string | null
          status?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          due_date?: string | null
          id?: string
          plan_id?: string
          responsible_id?: string | null
          status?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "action_plan_tasks_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "action_plans_5w2h"
            referencedColumns: ["id"]
          },
        ]
      }
      action_plans_5w2h: {
        Row: {
          category: string | null
          created_at: string | null
          created_by: string | null
          hospital_id: string | null
          how: string | null
          how_much: number | null
          id: string
          linked_audit_id: string | null
          linked_infection_case_id: string | null
          linked_kanban_card_id: string | null
          priority: string | null
          responsible_id: string | null
          status: string | null
          title: string
          updated_at: string | null
          what: string | null
          when_date: string | null
          where_field: string | null
          who: string | null
          why: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string | null
          created_by?: string | null
          hospital_id?: string | null
          how?: string | null
          how_much?: number | null
          id?: string
          linked_audit_id?: string | null
          linked_infection_case_id?: string | null
          linked_kanban_card_id?: string | null
          priority?: string | null
          responsible_id?: string | null
          status?: string | null
          title: string
          updated_at?: string | null
          what?: string | null
          when_date?: string | null
          where_field?: string | null
          who?: string | null
          why?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string | null
          created_by?: string | null
          hospital_id?: string | null
          how?: string | null
          how_much?: number | null
          id?: string
          linked_audit_id?: string | null
          linked_infection_case_id?: string | null
          linked_kanban_card_id?: string | null
          priority?: string | null
          responsible_id?: string | null
          status?: string | null
          title?: string
          updated_at?: string | null
          what?: string | null
          when_date?: string | null
          where_field?: string | null
          who?: string | null
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "action_plans_5w2h_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_plans_5w2h_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "action_plans_5w2h_linked_kanban_card_id_fkey"
            columns: ["linked_kanban_card_id"]
            isOneToOne: false
            referencedRelation: "kanban_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      actions: {
        Row: {
          created_at: string
          hospital_id: string | null
          how: string
          how_much: string | null
          id: string
          infection_type: string
          status: string
          updated_at: string
          user_id: string
          what: string
          when_date: string
          where_sector: string
          who: string
          why: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id?: string | null
          how: string
          how_much?: string | null
          id?: string
          infection_type: string
          status?: string
          updated_at?: string
          user_id: string
          what: string
          when_date: string
          where_sector: string
          who: string
          why: string
        }
        Update: {
          created_at?: string
          hospital_id?: string | null
          how?: string
          how_much?: string | null
          id?: string
          infection_type?: string
          status?: string
          updated_at?: string
          user_id?: string
          what?: string
          when_date?: string
          where_sector?: string
          who?: string
          why?: string
        }
        Relationships: [
          {
            foreignKeyName: "actions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "actions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          session_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          session_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "agent_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_chat_sessions: {
        Row: {
          agent_id: string
          agent_name: string
          created_at: string
          hospital_id: string | null
          id: string
          is_active: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          agent_name: string
          created_at?: string
          hospital_id?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_id?: string
          agent_name?: string
          created_at?: string
          hospital_id?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_chat_sessions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_chat_sessions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      alertas_config: {
        Row: {
          hospital_id: string
          regras: NonNullable<Json>
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          hospital_id: string
          regras?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          hospital_id?: string
          regras?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alertas_config_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: true
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alertas_config_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: true
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      alertas_tratativas: {
        Row: {
          alerta_chave: string
          created_at: string
          gravidade: string
          hospital_id: string
          id: string
          local: string | null
          observacao: string | null
          origem: string
          paciente_id: string | null
          status: string
          tipo: string
          titulo: string
          user_id: string | null
          user_nome: string | null
        }
        ComputedFields: never
        Insert: {
          alerta_chave: string
          created_at?: string
          gravidade: string
          hospital_id: string
          id?: string
          local?: string | null
          observacao?: string | null
          origem: string
          paciente_id?: string | null
          status: string
          tipo: string
          titulo: string
          user_id?: string | null
          user_nome?: string | null
        }
        Update: {
          alerta_chave?: string
          created_at?: string
          gravidade?: string
          hospital_id?: string
          id?: string
          local?: string | null
          observacao?: string | null
          origem?: string
          paciente_id?: string | null
          status?: string
          tipo?: string
          titulo?: string
          user_id?: string | null
          user_nome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alertas_tratativas_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alertas_tratativas_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alertas_tratativas_paciente_id_fkey"
            columns: ["paciente_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          created_at: string
          description: string | null
          hospital_id: string
          id: string
          related_case_id: string | null
          related_patient_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: Database["public"]["Enums"]["alert_severity"]
          status: Database["public"]["Enums"]["alert_status"]
          title: string
          triggered_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          created_at?: string
          description?: string | null
          hospital_id: string
          id?: string
          related_case_id?: string | null
          related_patient_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: Database["public"]["Enums"]["alert_severity"]
          status?: Database["public"]["Enums"]["alert_status"]
          title: string
          triggered_by?: string | null
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          created_at?: string
          description?: string | null
          hospital_id?: string
          id?: string
          related_case_id?: string | null
          related_patient_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: Database["public"]["Enums"]["alert_severity"]
          status?: Database["public"]["Enums"]["alert_status"]
          title?: string
          triggered_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "alerts_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_related_case_id_fkey"
            columns: ["related_case_id"]
            isOneToOne: false
            referencedRelation: "infection_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_related_patient_id_fkey"
            columns: ["related_patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      antibiogram_reports: {
        Row: {
          ai_content: string | null
          created_at: string
          created_by: string | null
          filters: NonNullable<Json>
          hospital_id: string
          id: string
          period_end: string | null
          period_label: string
          period_start: string | null
          report_type: string
          resistance_rate: number | null
          summary: NonNullable<Json>
          total_exams: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_content?: string | null
          created_at?: string
          created_by?: string | null
          filters?: NonNullable<Json>
          hospital_id: string
          id?: string
          period_end?: string | null
          period_label: string
          period_start?: string | null
          report_type: string
          resistance_rate?: number | null
          summary?: NonNullable<Json>
          total_exams?: number
          updated_at?: string
        }
        Update: {
          ai_content?: string | null
          created_at?: string
          created_by?: string | null
          filters?: NonNullable<Json>
          hospital_id?: string
          id?: string
          period_end?: string | null
          period_label?: string
          period_start?: string | null
          report_type?: string
          resistance_rate?: number | null
          summary?: NonNullable<Json>
          total_exams?: number
          updated_at?: string
        }
        Relationships: []
      }
      antibiogram_results: {
        Row: {
          antibiotic: string
          created_at: string
          id: string
          lab_result_id: string
          mic_value: number | null
          notes: string | null
          sensitivity: string
          sir_category: string | null
        }
        ComputedFields: never
        Insert: {
          antibiotic: string
          created_at?: string
          id?: string
          lab_result_id: string
          mic_value?: number | null
          notes?: string | null
          sensitivity: string
          sir_category?: string | null
        }
        Update: {
          antibiotic?: string
          created_at?: string
          id?: string
          lab_result_id?: string
          mic_value?: number | null
          notes?: string | null
          sensitivity?: string
          sir_category?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "antibiogram_results_lab_result_id_fkey"
            columns: ["lab_result_id"]
            isOneToOne: false
            referencedRelation: "lab_results"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "antibiogram_results_lab_result_id_fkey"
            columns: ["lab_result_id"]
            isOneToOne: false
            referencedRelation: "vw_microbiologia_setor"
            referencedColumns: ["id"]
          },
        ]
      }
      antimicrobial_prescriptions: {
        Row: {
          created_at: string
          dose: string | null
          drug_name: string
          end_date: string | null
          frequency: string | null
          hospital_id: string
          id: string
          indication: string | null
          is_active: boolean
          patient_id: string
          prescriber_id: string | null
          route: string | null
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dose?: string | null
          drug_name: string
          end_date?: string | null
          frequency?: string | null
          hospital_id: string
          id?: string
          indication?: string | null
          is_active?: boolean
          patient_id: string
          prescriber_id?: string | null
          route?: string | null
          start_date?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          dose?: string | null
          drug_name?: string
          end_date?: string | null
          frequency?: string | null
          hospital_id?: string
          id?: string
          indication?: string | null
          is_active?: boolean
          patient_id?: string
          prescriber_id?: string | null
          route?: string | null
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "antimicrobial_prescriptions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "antimicrobial_prescriptions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "antimicrobial_prescriptions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          notify_email: boolean
          notify_push: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          notify_email?: boolean
          notify_push?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          notify_email?: boolean
          notify_push?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_items: {
        Row: {
          audit_id: string
          category: string | null
          created_at: string
          id: string
          item_order: number
          observation: string | null
          question: string
          status: Database["public"]["Enums"]["audit_item_status"]
        }
        ComputedFields: never
        Insert: {
          audit_id: string
          category?: string | null
          created_at?: string
          id?: string
          item_order?: number
          observation?: string | null
          question: string
          status?: Database["public"]["Enums"]["audit_item_status"]
        }
        Update: {
          audit_id?: string
          category?: string | null
          created_at?: string
          id?: string
          item_order?: number
          observation?: string | null
          question?: string
          status?: Database["public"]["Enums"]["audit_item_status"]
        }
        Relationships: [
          {
            foreignKeyName: "audit_items_audit_id_fkey"
            columns: ["audit_id"]
            isOneToOne: false
            referencedRelation: "audits"
            referencedColumns: ["id"]
          },
        ]
      }
      audits: {
        Row: {
          audit_date: string
          audit_type: Database["public"]["Enums"]["audit_type"]
          auditor_id: string | null
          compliance_rate: number | null
          compliant_items: number
          created_at: string
          hospital_id: string
          id: string
          observations: string | null
          photo_captions: string[]
          photo_urls: string[]
          sector: string | null
          total_items: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audit_date?: string
          audit_type: Database["public"]["Enums"]["audit_type"]
          auditor_id?: string | null
          compliance_rate?: number | null
          compliant_items?: number
          created_at?: string
          hospital_id: string
          id?: string
          observations?: string | null
          photo_captions?: string[]
          photo_urls?: string[]
          sector?: string | null
          total_items?: number
          updated_at?: string
        }
        Update: {
          audit_date?: string
          audit_type?: Database["public"]["Enums"]["audit_type"]
          auditor_id?: string | null
          compliance_rate?: number | null
          compliant_items?: number
          created_at?: string
          hospital_id?: string
          id?: string
          observations?: string | null
          photo_captions?: string[]
          photo_urls?: string[]
          sector?: string | null
          total_items?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "audits_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audits_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      case_notes: {
        Row: {
          author_id: string | null
          case_id: string
          content: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          case_id: string
          content: string
          created_at?: string
          id?: string
        }
        Update: {
          author_id?: string | null
          case_id?: string
          content?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "case_notes_case_id_fkey"
            columns: ["case_id"]
            isOneToOne: false
            referencedRelation: "infection_cases"
            referencedColumns: ["id"]
          },
        ]
      }
      ccih_kanban_columns: {
        Row: {
          created_at: string
          id: string
          position: number
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          position?: number
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          position?: number
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      ccih_kanban_tasks: {
        Row: {
          column_id: string
          created_at: string
          description: string | null
          id: string
          position: number
          recurrence: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          column_id: string
          created_at?: string
          description?: string | null
          id?: string
          position?: number
          recurrence?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          column_id?: string
          created_at?: string
          description?: string | null
          id?: string
          position?: number
          recurrence?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ccih_kanban_tasks_column_id_fkey"
            columns: ["column_id"]
            isOneToOne: false
            referencedRelation: "ccih_kanban_columns"
            referencedColumns: ["id"]
          },
        ]
      }
      correcoes_qualidade_dado: {
        Row: {
          acao: string
          estado_anterior: NonNullable<Json>
          estado_novo: Json | null
          executado_em: string
          executado_por: string
          id: string
          lote: string
          motivo: string
          registro_id: string | null
          tabela: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          estado_anterior: NonNullable<Json>
          estado_novo?: Json | null
          executado_em?: string
          executado_por?: string
          id?: string
          lote: string
          motivo: string
          registro_id?: string | null
          tabela: string
        }
        Update: {
          acao?: string
          estado_anterior?: NonNullable<Json>
          estado_novo?: Json | null
          executado_em?: string
          executado_por?: string
          id?: string
          lote?: string
          motivo?: string
          registro_id?: string | null
          tabela?: string
        }
        Relationships: []
      }
      crm_contacts: {
        Row: {
          company: string
          created_at: string
          created_by: string | null
          email: string
          hospital_id: string
          id: string
          last_contact_at: string | null
          name: string
          notes: string | null
          phone: string
          role: string
          score: number
          stage: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          company?: string
          created_at?: string
          created_by?: string | null
          email?: string
          hospital_id: string
          id?: string
          last_contact_at?: string | null
          name: string
          notes?: string | null
          phone?: string
          role?: string
          score?: number
          stage?: string
          updated_at?: string
          value?: string
        }
        Update: {
          company?: string
          created_at?: string
          created_by?: string | null
          email?: string
          hospital_id?: string
          id?: string
          last_contact_at?: string | null
          name?: string
          notes?: string | null
          phone?: string
          role?: string
          score?: number
          stage?: string
          updated_at?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_contacts_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_contacts_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      ddd_record_lines: {
        Row: {
          antimicrobiano_id: number
          apresentacao: string
          created_at: string
          ddd_padrao: number
          ddd_record_id: string
          id: string
          indicador: number | null
          mg_por_unidade: number
          nome: string
          quantidade: number
          total_g: number
          total_mg: number
          valor_ab: number | null
        }
        ComputedFields: never
        Insert: {
          antimicrobiano_id: number
          apresentacao: string
          created_at?: string
          ddd_padrao?: number
          ddd_record_id: string
          id?: string
          indicador?: number | null
          mg_por_unidade?: number
          nome: string
          quantidade?: number
          total_g?: number
          total_mg?: number
          valor_ab?: number | null
        }
        Update: {
          antimicrobiano_id?: number
          apresentacao?: string
          created_at?: string
          ddd_padrao?: number
          ddd_record_id?: string
          id?: string
          indicador?: number | null
          mg_por_unidade?: number
          nome?: string
          quantidade?: number
          total_g?: number
          total_mg?: number
          valor_ab?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ddd_record_lines_ddd_record_id_fkey"
            columns: ["ddd_record_id"]
            isOneToOne: false
            referencedRelation: "ddd_records"
            referencedColumns: ["id"]
          },
        ]
      }
      ddd_records: {
        Row: {
          ano_vigilancia: number
          compilado_utis: number
          created_at: string
          data_vigilancia: string
          hospital_id: string
          id: string
          mes_vigilancia: string
          paciente_dia: NonNullable<Json>
          profissional: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ano_vigilancia: number
          compilado_utis?: number
          created_at?: string
          data_vigilancia: string
          hospital_id: string
          id?: string
          mes_vigilancia: string
          paciente_dia?: NonNullable<Json>
          profissional: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ano_vigilancia?: number
          compilado_utis?: number
          created_at?: string
          data_vigilancia?: string
          hospital_id?: string
          id?: string
          mes_vigilancia?: string
          paciente_dia?: NonNullable<Json>
          profissional?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ddd_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ddd_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_action_plans: {
        Row: {
          completion_evidence: string | null
          created_at: string
          created_by: string | null
          cycle_id: string
          cycle_sector_id: string | null
          due_date: string | null
          effectiveness_check: string | null
          effectiveness_result: string | null
          estimated_cost: number | null
          hospital_id: string
          how: string | null
          id: string
          indicator: string | null
          priority: string
          problem_cause: string | null
          progress: number
          residual_risk: string | null
          response_id: string | null
          risk_id: string | null
          source_id: string | null
          source_module: string
          status: string
          target: string | null
          updated_at: string
          verified_at: string | null
          verified_by: string | null
          what: string
          where_text: string | null
          who_name: string | null
          who_user_id: string | null
          why: string | null
        }
        ComputedFields: never
        Insert: {
          completion_evidence?: string | null
          created_at?: string
          created_by?: string | null
          cycle_id: string
          cycle_sector_id?: string | null
          due_date?: string | null
          effectiveness_check?: string | null
          effectiveness_result?: string | null
          estimated_cost?: number | null
          hospital_id: string
          how?: string | null
          id?: string
          indicator?: string | null
          priority?: string
          problem_cause?: string | null
          progress?: number
          residual_risk?: string | null
          response_id?: string | null
          risk_id?: string | null
          source_id?: string | null
          source_module?: string
          status?: string
          target?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
          what: string
          where_text?: string | null
          who_name?: string | null
          who_user_id?: string | null
          why?: string | null
        }
        Update: {
          completion_evidence?: string | null
          created_at?: string
          created_by?: string | null
          cycle_id?: string
          cycle_sector_id?: string | null
          due_date?: string | null
          effectiveness_check?: string | null
          effectiveness_result?: string | null
          estimated_cost?: number | null
          hospital_id?: string
          how?: string | null
          id?: string
          indicator?: string | null
          priority?: string
          problem_cause?: string | null
          progress?: number
          residual_risk?: string | null
          response_id?: string | null
          risk_id?: string | null
          source_id?: string | null
          source_module?: string
          status?: string
          target?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
          what?: string
          where_text?: string | null
          who_name?: string | null
          who_user_id?: string | null
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_action_plans_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_action_plans_cycle_sector_id_fkey"
            columns: ["cycle_sector_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_sectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_action_plans_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_action_plans_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_action_plans_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_responses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_action_plans_risk_id_fkey"
            columns: ["risk_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_risks"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_action_updates: {
        Row: {
          action_id: string
          created_at: string
          created_by: string | null
          cycle_id: string
          hospital_id: string
          id: string
          note: string | null
          progress: number | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          action_id: string
          created_at?: string
          created_by?: string | null
          cycle_id: string
          hospital_id: string
          id?: string
          note?: string | null
          progress?: number | null
          status?: string | null
        }
        Update: {
          action_id?: string
          created_at?: string
          created_by?: string | null
          cycle_id?: string
          hospital_id?: string
          id?: string
          note?: string | null
          progress?: number | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_action_updates_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_action_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_action_updates_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_action_updates_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_action_updates_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          created_at: string
          cycle_id: string
          cycle_sector_id: string | null
          evidence_id: string | null
          hospital_id: string
          id: string
          kind: string
          message: string
          response_id: string | null
          risk_id: string | null
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          created_at?: string
          cycle_id: string
          cycle_sector_id?: string | null
          evidence_id?: string | null
          hospital_id: string
          id?: string
          kind: string
          message: string
          response_id?: string | null
          risk_id?: string | null
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          created_at?: string
          cycle_id?: string
          cycle_sector_id?: string | null
          evidence_id?: string | null
          hospital_id?: string
          id?: string
          kind?: string
          message?: string
          response_id?: string | null
          risk_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_alerts_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_alerts_cycle_sector_id_fkey"
            columns: ["cycle_sector_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_sectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_alerts_evidence_id_fkey"
            columns: ["evidence_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_evidences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_alerts_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_alerts_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_alerts_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_responses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_alerts_risk_id_fkey"
            columns: ["risk_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_risks"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_applicability_groups: {
        Row: {
          code: string
          description: string | null
          id: string
          rule: NonNullable<Json>
          template_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          description?: string | null
          id?: string
          rule?: NonNullable<Json>
          template_id: string
        }
        Update: {
          code?: string
          description?: string | null
          id?: string
          rule?: NonNullable<Json>
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_applicability_groups_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_audit_log: {
        Row: {
          action: string
          actor: string | null
          changed: Json | null
          created_at: string
          cycle_id: string | null
          entity: string
          entity_id: string | null
          hospital_id: string
          id: number
          previous: Json | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          changed?: Json | null
          created_at?: string
          cycle_id?: string | null
          entity: string
          entity_id?: string | null
          hospital_id: string
          id?: never
          previous?: Json | null
        }
        Update: {
          action?: string
          actor?: string | null
          changed?: Json | null
          created_at?: string
          cycle_id?: string | null
          entity?: string
          entity_id?: string | null
          hospital_id?: string
          id?: never
          previous?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_audit_log_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_audit_log_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_comments: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          cycle_id: string
          deleted_at: string | null
          entity_id: string
          entity_type: string
          hospital_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          cycle_id: string
          deleted_at?: string | null
          entity_id: string
          entity_type: string
          hospital_id: string
          id?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          cycle_id?: string
          deleted_at?: string | null
          entity_id?: string
          entity_type?: string
          hospital_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_comments_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_comments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_comments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_cycle_environments: {
        Row: {
          created_at: string
          cycle_id: string
          cycle_sector_id: string
          environment_type: string
          hospital_id: string
          id: string
          name: string
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cycle_id: string
          cycle_sector_id: string
          environment_type: string
          hospital_id: string
          id?: string
          name: string
          notes?: string | null
        }
        Update: {
          created_at?: string
          cycle_id?: string
          cycle_sector_id?: string
          environment_type?: string
          hospital_id?: string
          id?: string
          name?: string
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_cycle_environments_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_environments_cycle_sector_id_fkey"
            columns: ["cycle_sector_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_sectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_environments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_environments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_cycle_members: {
        Row: {
          created_at: string
          created_by: string | null
          cycle_id: string
          cycle_sector_id: string | null
          hospital_id: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          cycle_id: string
          cycle_sector_id?: string | null
          hospital_id: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          cycle_id?: string
          cycle_sector_id?: string | null
          hospital_id?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_cycle_members_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_members_cycle_sector_id_fkey"
            columns: ["cycle_sector_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_sectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_members_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_members_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_cycle_requirements: {
        Row: {
          applicability_code: string | null
          code: string
          criticality: string
          cycle_id: string
          domain_code: string
          domain_name: string
          domain_order: number
          evidence_required: boolean
          expected_evidence: string | null
          hospital_id: string
          how_to_verify: string | null
          id: string
          layer: string
          method: string | null
          order_index: number
          question: string
          reference: string | null
          requirement_id: string | null
          rule: NonNullable<Json>
          subdomain: string | null
          weight: number
        }
        ComputedFields: never
        Insert: {
          applicability_code?: string | null
          code: string
          criticality: string
          cycle_id: string
          domain_code: string
          domain_name: string
          domain_order?: number
          evidence_required?: boolean
          expected_evidence?: string | null
          hospital_id: string
          how_to_verify?: string | null
          id?: string
          layer?: string
          method?: string | null
          order_index?: number
          question: string
          reference?: string | null
          requirement_id?: string | null
          rule?: NonNullable<Json>
          subdomain?: string | null
          weight: number
        }
        Update: {
          applicability_code?: string | null
          code?: string
          criticality?: string
          cycle_id?: string
          domain_code?: string
          domain_name?: string
          domain_order?: number
          evidence_required?: boolean
          expected_evidence?: string | null
          hospital_id?: string
          how_to_verify?: string | null
          id?: string
          layer?: string
          method?: string | null
          order_index?: number
          question?: string
          reference?: string | null
          requirement_id?: string | null
          rule?: NonNullable<Json>
          subdomain?: string | null
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_cycle_requirements_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_requirements_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_requirements_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_requirements_requirement_id_fkey"
            columns: ["requirement_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_requirements"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_cycle_sectors: {
        Row: {
          closed_at: string | null
          code: string
          created_at: string
          cycle_id: string
          environmental_class: string | null
          hospital_id: string
          id: string
          is_pilot: boolean
          macrogroup: string | null
          name: string
          p0_ack_at: string | null
          p0_ack_by: string | null
          p0_ack_note: string | null
          scheduled_on: string | null
          sector_id: string | null
          services: string[]
          status: string
          tags: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          code: string
          created_at?: string
          cycle_id: string
          environmental_class?: string | null
          hospital_id: string
          id?: string
          is_pilot?: boolean
          macrogroup?: string | null
          name: string
          p0_ack_at?: string | null
          p0_ack_by?: string | null
          p0_ack_note?: string | null
          scheduled_on?: string | null
          sector_id?: string | null
          services?: string[]
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          code?: string
          created_at?: string
          cycle_id?: string
          environmental_class?: string | null
          hospital_id?: string
          id?: string
          is_pilot?: boolean
          macrogroup?: string | null
          name?: string
          p0_ack_at?: string | null
          p0_ack_by?: string | null
          p0_ack_note?: string | null
          scheduled_on?: string | null
          sector_id?: string | null
          services?: string[]
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_cycle_sectors_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_sectors_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_sectors_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycle_sectors_sector_id_fkey"
            columns: ["sector_id"]
            isOneToOne: false
            referencedRelation: "sectors"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_cycles: {
        Row: {
          activated_at: string | null
          closed_at: string | null
          closed_by: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          ends_on: string | null
          hospital_id: string
          id: string
          name: string
          objective: string | null
          previous_cycle_id: string | null
          sampling: NonNullable<Json>
          schedule: NonNullable<Json>
          settings: NonNullable<Json>
          shifts: string[]
          starts_on: string | null
          status: string
          template_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          closed_at?: string | null
          closed_by?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_on?: string | null
          hospital_id: string
          id?: string
          name: string
          objective?: string | null
          previous_cycle_id?: string | null
          sampling?: NonNullable<Json>
          schedule?: NonNullable<Json>
          settings?: NonNullable<Json>
          shifts?: string[]
          starts_on?: string | null
          status?: string
          template_id: string
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          closed_at?: string | null
          closed_by?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_on?: string | null
          hospital_id?: string
          id?: string
          name?: string
          objective?: string | null
          previous_cycle_id?: string | null
          sampling?: NonNullable<Json>
          schedule?: NonNullable<Json>
          settings?: NonNullable<Json>
          shifts?: string[]
          starts_on?: string | null
          status?: string
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_cycles_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycles_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycles_previous_cycle_id_fkey"
            columns: ["previous_cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_cycles_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_domains: {
        Row: {
          code: string
          id: string
          name: string
          order_index: number
          template_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          id?: string
          name: string
          order_index?: number
          template_id: string
        }
        Update: {
          code?: string
          id?: string
          name?: string
          order_index?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_domains_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_evidences: {
        Row: {
          contains_personal_data: boolean
          created_at: string
          cycle_id: string
          cycle_sector_id: string
          deleted_at: string | null
          deleted_by: string | null
          description: string | null
          file_name: string | null
          hospital_id: string
          id: string
          kind: string
          mime_type: string | null
          privacy_status: string
          response_id: string
          sha256: string | null
          size_bytes: number | null
          storage_path: string | null
          uploaded_by: string | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          contains_personal_data?: boolean
          created_at?: string
          cycle_id: string
          cycle_sector_id: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          file_name?: string | null
          hospital_id: string
          id?: string
          kind: string
          mime_type?: string | null
          privacy_status?: string
          response_id: string
          sha256?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          uploaded_by?: string | null
          url?: string | null
        }
        Update: {
          contains_personal_data?: boolean
          created_at?: string
          cycle_id?: string
          cycle_sector_id?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description?: string | null
          file_name?: string | null
          hospital_id?: string
          id?: string
          kind?: string
          mime_type?: string | null
          privacy_status?: string
          response_id?: string
          sha256?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          uploaded_by?: string | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_evidences_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_evidences_cycle_sector_id_fkey"
            columns: ["cycle_sector_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_sectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_evidences_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_evidences_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_evidences_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_responses"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_module_installations: {
        Row: {
          hospital_id: string
          id: string
          installed_at: string
          installed_by: string | null
          is_active: boolean
          settings: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          hospital_id: string
          id?: string
          installed_at?: string
          installed_by?: string | null
          is_active?: boolean
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          hospital_id?: string
          id?: string
          installed_at?: string
          installed_by?: string | null
          is_active?: boolean
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_module_installations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: true
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_module_installations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: true
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_requirements: {
        Row: {
          applicability_code: string | null
          code: string
          criticality: string
          domain_id: string
          evidence_required: boolean
          expected_evidence: string | null
          how_to_verify: string | null
          id: string
          is_active: boolean
          layer: string
          method: string | null
          order_index: number
          question: string
          reference: string | null
          rule: Json | null
          subdomain: string | null
          template_id: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          applicability_code?: string | null
          code: string
          criticality: string
          domain_id: string
          evidence_required?: boolean
          expected_evidence?: string | null
          how_to_verify?: string | null
          id?: string
          is_active?: boolean
          layer?: string
          method?: string | null
          order_index?: number
          question: string
          reference?: string | null
          rule?: Json | null
          subdomain?: string | null
          template_id: string
          weight: number
        }
        Update: {
          applicability_code?: string | null
          code?: string
          criticality?: string
          domain_id?: string
          evidence_required?: boolean
          expected_evidence?: string | null
          how_to_verify?: string | null
          id?: string
          is_active?: boolean
          layer?: string
          method?: string | null
          order_index?: number
          question?: string
          reference?: string | null
          rule?: Json | null
          subdomain?: string | null
          template_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_requirements_domain_id_fkey"
            columns: ["domain_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_domains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_requirements_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_responses: {
        Row: {
          answered_at: string | null
          answered_by: string | null
          created_at: string
          cycle_environment_id: string | null
          cycle_id: string
          cycle_requirement_id: string
          cycle_sector_id: string
          finding: string | null
          hospital_id: string
          id: string
          immediate_action: string | null
          immediate_risk: boolean
          immediate_risk_justification: string | null
          impact: number | null
          last_mutation_id: string | null
          na_justification: string | null
          npr: number | null
          priority: string | null
          probability: number | null
          review_comment: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          shift: string | null
          state: string
          status: string | null
          submitted_at: string | null
          updated_at: string
          urgency: number | null
          version: number
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          answered_by?: string | null
          created_at?: string
          cycle_environment_id?: string | null
          cycle_id: string
          cycle_requirement_id: string
          cycle_sector_id: string
          finding?: string | null
          hospital_id: string
          id?: string
          immediate_action?: string | null
          immediate_risk?: boolean
          immediate_risk_justification?: string | null
          impact?: number | null
          last_mutation_id?: string | null
          na_justification?: string | null
          npr?: never
          priority?: string | null
          probability?: number | null
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          shift?: string | null
          state?: string
          status?: string | null
          submitted_at?: string | null
          updated_at?: string
          urgency?: number | null
          version?: number
        }
        Update: {
          answered_at?: string | null
          answered_by?: string | null
          created_at?: string
          cycle_environment_id?: string | null
          cycle_id?: string
          cycle_requirement_id?: string
          cycle_sector_id?: string
          finding?: string | null
          hospital_id?: string
          id?: string
          immediate_action?: string | null
          immediate_risk?: boolean
          immediate_risk_justification?: string | null
          impact?: number | null
          last_mutation_id?: string | null
          na_justification?: string | null
          npr?: never
          priority?: string | null
          probability?: number | null
          review_comment?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          shift?: string | null
          state?: string
          status?: string | null
          submitted_at?: string | null
          updated_at?: string
          urgency?: number | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_responses_cycle_environment_id_fkey"
            columns: ["cycle_environment_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_environments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_responses_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_responses_cycle_requirement_id_fkey"
            columns: ["cycle_requirement_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_responses_cycle_sector_id_fkey"
            columns: ["cycle_sector_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_sectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_responses_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_responses_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_reviews: {
        Row: {
          comment: string | null
          created_at: string
          cycle_id: string
          decision: string
          hospital_id: string
          id: string
          justification: string | null
          new_status: string | null
          previous_status: string | null
          response_id: string
          reviewer_id: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          cycle_id: string
          decision: string
          hospital_id: string
          id?: string
          justification?: string | null
          new_status?: string | null
          previous_status?: string | null
          response_id: string
          reviewer_id?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          cycle_id?: string
          decision?: string
          hospital_id?: string
          id?: string
          justification?: string | null
          new_status?: string | null
          previous_status?: string | null
          response_id?: string
          reviewer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_reviews_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_reviews_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_reviews_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_reviews_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_responses"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_risks: {
        Row: {
          closed_at: string | null
          created_at: string
          created_by: string | null
          cycle_id: string
          cycle_requirement_id: string | null
          cycle_sector_id: string | null
          description: string | null
          due_date: string | null
          evidence_id: string | null
          hospital_id: string
          id: string
          immediate_barrier: string | null
          immediate_risk: boolean
          immediate_risk_justification: string | null
          impact: number
          npr: number | null
          owner_name: string | null
          owner_user_id: string | null
          priority: string
          probability: number
          residual_impact: number | null
          residual_npr: number | null
          residual_probability: number | null
          residual_urgency: number | null
          response_id: string | null
          status: string
          title: string
          updated_at: string
          urgency: number
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          cycle_id: string
          cycle_requirement_id?: string | null
          cycle_sector_id?: string | null
          description?: string | null
          due_date?: string | null
          evidence_id?: string | null
          hospital_id: string
          id?: string
          immediate_barrier?: string | null
          immediate_risk?: boolean
          immediate_risk_justification?: string | null
          impact: number
          npr?: never
          owner_name?: string | null
          owner_user_id?: string | null
          priority?: string
          probability: number
          residual_impact?: number | null
          residual_npr?: never
          residual_probability?: number | null
          residual_urgency?: number | null
          response_id?: string | null
          status?: string
          title: string
          updated_at?: string
          urgency: number
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          cycle_id?: string
          cycle_requirement_id?: string | null
          cycle_sector_id?: string | null
          description?: string | null
          due_date?: string | null
          evidence_id?: string | null
          hospital_id?: string
          id?: string
          immediate_barrier?: string | null
          immediate_risk?: boolean
          immediate_risk_justification?: string | null
          impact?: number
          npr?: never
          owner_name?: string | null
          owner_user_id?: string | null
          priority?: string
          probability?: number
          residual_impact?: number | null
          residual_npr?: never
          residual_probability?: number | null
          residual_urgency?: number | null
          response_id?: string | null
          status?: string
          title?: string
          updated_at?: string
          urgency?: number
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_risks_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_risks_cycle_requirement_id_fkey"
            columns: ["cycle_requirement_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_risks_cycle_sector_id_fkey"
            columns: ["cycle_sector_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_sectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_risks_evidence_id_fkey"
            columns: ["evidence_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_evidences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_risks_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_risks_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_risks_response_id_fkey"
            columns: ["response_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_responses"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_sync_mutations: {
        Row: {
          applied_at: string
          entity_id: string | null
          hospital_id: string
          kind: string
          mutation_id: string
          result: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          entity_id?: string | null
          hospital_id: string
          kind: string
          mutation_id: string
          result: NonNullable<Json>
          user_id: string
        }
        Update: {
          applied_at?: string
          entity_id?: string | null
          hospital_id?: string
          kind?: string
          mutation_id?: string
          result?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_sync_mutations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_sync_mutations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_template_sectors: {
        Row: {
          code: string
          environmental_class: string | null
          id: string
          macrogroup: string | null
          name: string
          order_index: number
          source_note: string | null
          tags: string[]
          template_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          environmental_class?: string | null
          id?: string
          macrogroup?: string | null
          name: string
          order_index?: number
          source_note?: string | null
          tags?: string[]
          template_id: string
        }
        Update: {
          code?: string
          environmental_class?: string | null
          id?: string
          macrogroup?: string | null
          name?: string
          order_index?: number
          source_note?: string | null
          tags?: string[]
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_template_sectors_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_templates: {
        Row: {
          based_on_template_id: string | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          hospital_id: string | null
          id: string
          name: string
          published_at: string | null
          published_by: string | null
          source: string | null
          status: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          based_on_template_id?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          hospital_id?: string | null
          id?: string
          name: string
          published_at?: string | null
          published_by?: string | null
          source?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Update: {
          based_on_template_id?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          hospital_id?: string | null
          id?: string
          name?: string
          published_at?: string | null
          published_by?: string | null
          source?: string | null
          status?: string
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_templates_based_on_template_id_fkey"
            columns: ["based_on_template_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_templates_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_templates_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnosis_validations: {
        Row: {
          counter_evidence: string | null
          created_at: string
          cycle_id: string
          cycle_sector_id: string
          decision: string
          hospital_id: string
          id: string
          manager_id: string | null
          p0_acknowledged: boolean
          statement: string | null
          strengths: string | null
        }
        ComputedFields: never
        Insert: {
          counter_evidence?: string | null
          created_at?: string
          cycle_id: string
          cycle_sector_id: string
          decision: string
          hospital_id: string
          id?: string
          manager_id?: string | null
          p0_acknowledged?: boolean
          statement?: string | null
          strengths?: string | null
        }
        Update: {
          counter_evidence?: string | null
          created_at?: string
          cycle_id?: string
          cycle_sector_id?: string
          decision?: string
          hospital_id?: string
          id?: string
          manager_id?: string | null
          p0_acknowledged?: boolean
          statement?: string | null
          strengths?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "diagnosis_validations_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_validations_cycle_sector_id_fkey"
            columns: ["cycle_sector_id"]
            isOneToOne: false
            referencedRelation: "diagnosis_cycle_sectors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_validations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnosis_validations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      form_templates: {
        Row: {
          campos: number
          categoria: string
          created_at: string
          created_by: string | null
          descricao: string | null
          hospital_id: string
          id: string
          nome: string
          obrigatorio: boolean
          preenchimentos: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campos?: number
          categoria?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          hospital_id: string
          id?: string
          nome: string
          obrigatorio?: boolean
          preenchimentos?: number
          status?: string
          updated_at?: string
        }
        Update: {
          campos?: number
          categoria?: string
          created_at?: string
          created_by?: string | null
          descricao?: string | null
          hospital_id?: string
          id?: string
          nome?: string
          obrigatorio?: boolean
          preenchimentos?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "form_templates_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "form_templates_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      gamificacao_config: {
        Row: {
          conquistas: Json | null
          hospital_id: string
          pontos: NonNullable<Json>
          ranking_ativo: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          conquistas?: Json | null
          hospital_id: string
          pontos?: NonNullable<Json>
          ranking_ativo?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          conquistas?: Json | null
          hospital_id?: string
          pontos?: NonNullable<Json>
          ranking_ativo?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gamificacao_config_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: true
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gamificacao_config_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: true
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hospital_logos: {
        Row: {
          created_at: string
          display_name: string | null
          display_order: number
          hospital_id: string
          id: string
          logo_type: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          display_order?: number
          hospital_id: string
          id?: string
          logo_type: string
          storage_path: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          display_order?: number
          hospital_id?: string
          id?: string
          logo_type?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "hospital_logos_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_logos_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hospital_roles: {
        Row: {
          created_at: string
          description: string | null
          hospital_id: string | null
          id: string
          is_system: boolean
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          hospital_id?: string | null
          id?: string
          is_system?: boolean
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          hospital_id?: string | null
          id?: string
          is_system?: boolean
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hospital_roles_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_roles_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hospital_tool_installations: {
        Row: {
          hospital_id: string
          id: string
          installed_at: string | null
          installed_by: string | null
          is_active: boolean | null
          tool_id: string
        }
        ComputedFields: never
        Insert: {
          hospital_id: string
          id?: string
          installed_at?: string | null
          installed_by?: string | null
          is_active?: boolean | null
          tool_id: string
        }
        Update: {
          hospital_id?: string
          id?: string
          installed_at?: string | null
          installed_by?: string | null
          is_active?: boolean | null
          tool_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hospital_tool_installations_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "marketplace_tools"
            referencedColumns: ["id"]
          },
        ]
      }
      hospital_users: {
        Row: {
          created_at: string
          hospital_id: string
          id: string
          is_active: boolean
          is_primary_admin: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id: string
          id?: string
          is_active?: boolean
          is_primary_admin?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          hospital_id?: string
          id?: string
          is_active?: boolean
          is_primary_admin?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hospital_users_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_users_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_users_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      hospitals: {
        Row: {
          address: string | null
          bed_count: number | null
          city: string | null
          cnes: string | null
          cnpj: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          id: string
          name: string
          neighborhood: string | null
          notification_settings: NonNullable<Json>
          short_name: string | null
          state: string | null
          status: Database["public"]["Enums"]["hospital_status"]
          type: string
          updated_at: string
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          bed_count?: number | null
          city?: string | null
          cnes?: string | null
          cnpj?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          name: string
          neighborhood?: string | null
          notification_settings?: NonNullable<Json>
          short_name?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["hospital_status"]
          type?: string
          updated_at?: string
          zip_code?: string | null
        }
        Update: {
          address?: string | null
          bed_count?: number | null
          city?: string | null
          cnes?: string | null
          cnpj?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          id?: string
          name?: string
          neighborhood?: string | null
          notification_settings?: NonNullable<Json>
          short_name?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["hospital_status"]
          type?: string
          updated_at?: string
          zip_code?: string | null
        }
        Relationships: []
      }
      hygiene_abc_classifications: {
        Row: {
          abc_class: string
          accumulated_pct: number | null
          calculated_at: string | null
          control_recommendation: string | null
          criticality: string | null
          hospital_id: string | null
          id: string
          individual_pct: number | null
          monthly_consumption_value: number | null
          product_id: string | null
          reference_month: string | null
        }
        ComputedFields: never
        Insert: {
          abc_class: string
          accumulated_pct?: number | null
          calculated_at?: string | null
          control_recommendation?: string | null
          criticality?: string | null
          hospital_id?: string | null
          id?: string
          individual_pct?: number | null
          monthly_consumption_value?: number | null
          product_id?: string | null
          reference_month?: string | null
        }
        Update: {
          abc_class?: string
          accumulated_pct?: number | null
          calculated_at?: string | null
          control_recommendation?: string | null
          criticality?: string | null
          hospital_id?: string | null
          id?: string
          individual_pct?: number | null
          monthly_consumption_value?: number | null
          product_id?: string | null
          reference_month?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_abc_classifications_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_abc_classifications_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_abc_classifications_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "hygiene_products"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_audit_event_items: {
        Row: {
          created_at: string | null
          deadline: string | null
          description: string
          event_id: string | null
          evidence: string | null
          id: string
          notes: string | null
          reaudit_required: boolean | null
          responsible_correction: string | null
          status: string | null
          template_item_id: string | null
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          deadline?: string | null
          description: string
          event_id?: string | null
          evidence?: string | null
          id?: string
          notes?: string | null
          reaudit_required?: boolean | null
          responsible_correction?: string | null
          status?: string | null
          template_item_id?: string | null
          weight?: number | null
        }
        Update: {
          created_at?: string | null
          deadline?: string | null
          description?: string
          event_id?: string | null
          evidence?: string | null
          id?: string
          notes?: string | null
          reaudit_required?: boolean | null
          responsible_correction?: string | null
          status?: string | null
          template_item_id?: string | null
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_audit_event_items_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "hygiene_audit_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_audit_event_items_template_item_id_fkey"
            columns: ["template_item_id"]
            isOneToOne: false
            referencedRelation: "hygiene_audit_template_items"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_audit_events: {
        Row: {
          action_plan_generated: boolean | null
          audit_date: string | null
          audit_type: string
          auditor_name: string | null
          classification: string | null
          created_at: string | null
          created_by: string | null
          hospital_id: string | null
          id: string
          notes: string | null
          score: number | null
          sector_name: string
          template_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_plan_generated?: boolean | null
          audit_date?: string | null
          audit_type: string
          auditor_name?: string | null
          classification?: string | null
          created_at?: string | null
          created_by?: string | null
          hospital_id?: string | null
          id?: string
          notes?: string | null
          score?: number | null
          sector_name: string
          template_id?: string | null
        }
        Update: {
          action_plan_generated?: boolean | null
          audit_date?: string | null
          audit_type?: string
          auditor_name?: string | null
          classification?: string | null
          created_at?: string | null
          created_by?: string | null
          hospital_id?: string | null
          id?: string
          notes?: string | null
          score?: number | null
          sector_name?: string
          template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_audit_events_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_audit_events_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_audit_events_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "hygiene_audit_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_audit_template_items: {
        Row: {
          created_at: string | null
          description: string
          id: string
          order_index: number | null
          template_id: string | null
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description: string
          id?: string
          order_index?: number | null
          template_id?: string | null
          weight?: number | null
        }
        Update: {
          created_at?: string | null
          description?: string
          id?: string
          order_index?: number | null
          template_id?: string | null
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_audit_template_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "hygiene_audit_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_audit_templates: {
        Row: {
          audit_type: string
          created_at: string | null
          hospital_id: string | null
          id: string
          is_active: boolean | null
          name: string
        }
        ComputedFields: never
        Insert: {
          audit_type: string
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          is_active?: boolean | null
          name: string
        }
        Update: {
          audit_type?: string
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_audit_templates_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_audit_templates_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_cleaning_executions: {
        Row: {
          actual_time: string | null
          cleaning_type: string
          created_at: string | null
          created_by: string | null
          execution_date: string | null
          hospital_id: string | null
          id: string
          non_completion_reason: string | null
          notes: string | null
          responsible_name: string | null
          schedule_id: string | null
          scheduled_time: string | null
          sector_name: string
          shift: string | null
          status: string | null
          supervisor_name: string | null
        }
        ComputedFields: never
        Insert: {
          actual_time?: string | null
          cleaning_type: string
          created_at?: string | null
          created_by?: string | null
          execution_date?: string | null
          hospital_id?: string | null
          id?: string
          non_completion_reason?: string | null
          notes?: string | null
          responsible_name?: string | null
          schedule_id?: string | null
          scheduled_time?: string | null
          sector_name: string
          shift?: string | null
          status?: string | null
          supervisor_name?: string | null
        }
        Update: {
          actual_time?: string | null
          cleaning_type?: string
          created_at?: string | null
          created_by?: string | null
          execution_date?: string | null
          hospital_id?: string | null
          id?: string
          non_completion_reason?: string | null
          notes?: string | null
          responsible_name?: string | null
          schedule_id?: string | null
          scheduled_time?: string | null
          sector_name?: string
          shift?: string | null
          status?: string | null
          supervisor_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_cleaning_executions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_cleaning_executions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_cleaning_executions_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "hygiene_cleaning_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_cleaning_schedules: {
        Row: {
          active: boolean | null
          cleaning_type: string
          created_at: string | null
          frequency: string
          hospital_id: string | null
          id: string
          responsible_name: string | null
          scheduled_time: string | null
          sector_name: string
          shift: string | null
          supervisor_name: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          cleaning_type: string
          created_at?: string | null
          frequency: string
          hospital_id?: string | null
          id?: string
          responsible_name?: string | null
          scheduled_time?: string | null
          sector_name: string
          shift?: string | null
          supervisor_name?: string | null
        }
        Update: {
          active?: boolean | null
          cleaning_type?: string
          created_at?: string | null
          frequency?: string
          hospital_id?: string | null
          id?: string
          responsible_name?: string | null
          scheduled_time?: string | null
          sector_name?: string
          shift?: string | null
          supervisor_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_cleaning_schedules_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_cleaning_schedules_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_consumption_records: {
        Row: {
          ano: string
          consumo_alcool_ml: number
          consumo_sabonete_ml: number
          created_at: string
          hospital_id: string
          id: string
          instancias_com_higienizacao: number
          instancias_sem_higienizacao: number
          mes: string
          paciente_dia: number
          responsavel: string
          setor: string
          total_formularios: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ano: string
          consumo_alcool_ml?: number
          consumo_sabonete_ml?: number
          created_at?: string
          hospital_id: string
          id?: string
          instancias_com_higienizacao?: number
          instancias_sem_higienizacao?: number
          mes: string
          paciente_dia?: number
          responsavel?: string
          setor: string
          total_formularios?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          ano?: string
          consumo_alcool_ml?: number
          consumo_sabonete_ml?: number
          created_at?: string
          hospital_id?: string
          id?: string
          instancias_com_higienizacao?: number
          instancias_sem_higienizacao?: number
          mes?: string
          paciente_dia?: number
          responsavel?: string
          setor?: string
          total_formularios?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_consumption_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_consumption_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_environmental_equipment: {
        Row: {
          action_status: string | null
          alcohol_dispensers_total: number | null
          alcohol_dispensers_working: number | null
          bathrooms_count: number | null
          common_bins_total: number | null
          common_bins_working: number | null
          correction_deadline: string | null
          created_at: string | null
          hospital_id: string | null
          id: string
          infectious_bins_total: number | null
          infectious_bins_working: number | null
          inspection_date: string | null
          inspector_name: string | null
          notes: string | null
          paper_dispensers_total: number | null
          paper_dispensers_working: number | null
          photo_url: string | null
          responsible_correction: string | null
          sector_name: string
          soap_dispensers_total: number | null
          soap_dispensers_working: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          action_status?: string | null
          alcohol_dispensers_total?: number | null
          alcohol_dispensers_working?: number | null
          bathrooms_count?: number | null
          common_bins_total?: number | null
          common_bins_working?: number | null
          correction_deadline?: string | null
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          infectious_bins_total?: number | null
          infectious_bins_working?: number | null
          inspection_date?: string | null
          inspector_name?: string | null
          notes?: string | null
          paper_dispensers_total?: number | null
          paper_dispensers_working?: number | null
          photo_url?: string | null
          responsible_correction?: string | null
          sector_name: string
          soap_dispensers_total?: number | null
          soap_dispensers_working?: number | null
          updated_at?: string | null
        }
        Update: {
          action_status?: string | null
          alcohol_dispensers_total?: number | null
          alcohol_dispensers_working?: number | null
          bathrooms_count?: number | null
          common_bins_total?: number | null
          common_bins_working?: number | null
          correction_deadline?: string | null
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          infectious_bins_total?: number | null
          infectious_bins_working?: number | null
          inspection_date?: string | null
          inspector_name?: string | null
          notes?: string | null
          paper_dispensers_total?: number | null
          paper_dispensers_working?: number | null
          photo_url?: string | null
          responsible_correction?: string | null
          sector_name?: string
          soap_dispensers_total?: number | null
          soap_dispensers_working?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_environmental_equipment_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_environmental_equipment_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_logistic_params: {
        Row: {
          alert_window_days: number | null
          cmm_months: number | null
          coverage_days: number | null
          created_at: string | null
          default_lead_time: number | null
          hospital_id: string | null
          id: string
          safety_days: number | null
          target_days: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          alert_window_days?: number | null
          cmm_months?: number | null
          coverage_days?: number | null
          created_at?: string | null
          default_lead_time?: number | null
          hospital_id?: string | null
          id?: string
          safety_days?: number | null
          target_days?: number | null
          updated_at?: string | null
        }
        Update: {
          alert_window_days?: number | null
          cmm_months?: number | null
          coverage_days?: number | null
          created_at?: string | null
          default_lead_time?: number | null
          hospital_id?: string | null
          id?: string
          safety_days?: number | null
          target_days?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_logistic_params_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: true
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_logistic_params_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: true
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_monthly_consumption: {
        Row: {
          created_at: string | null
          hospital_id: string | null
          id: string
          product_id: string | null
          reference_month: string
          sector_breakdown: Json | null
          total_consumed: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          product_id?: string | null
          reference_month: string
          sector_breakdown?: Json | null
          total_consumed?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          product_id?: string | null
          reference_month?: string
          sector_breakdown?: Json | null
          total_consumed?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_monthly_consumption_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_monthly_consumption_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_monthly_consumption_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "hygiene_products"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_monthly_order_items: {
        Row: {
          approver_id: string | null
          auto_justification: string | null
          cmm: number | null
          created_at: string | null
          current_stock: number | null
          id: string
          manual_justification: string | null
          order_id: string | null
          ordered_qty: number | null
          product_id: string | null
          purchase_status: string | null
          status: string | null
          technical_suggested_qty: number | null
        }
        ComputedFields: never
        Insert: {
          approver_id?: string | null
          auto_justification?: string | null
          cmm?: number | null
          created_at?: string | null
          current_stock?: number | null
          id?: string
          manual_justification?: string | null
          order_id?: string | null
          ordered_qty?: number | null
          product_id?: string | null
          purchase_status?: string | null
          status?: string | null
          technical_suggested_qty?: number | null
        }
        Update: {
          approver_id?: string | null
          auto_justification?: string | null
          cmm?: number | null
          created_at?: string | null
          current_stock?: number | null
          id?: string
          manual_justification?: string | null
          order_id?: string | null
          ordered_qty?: number | null
          product_id?: string | null
          purchase_status?: string | null
          status?: string | null
          technical_suggested_qty?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_monthly_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "hygiene_monthly_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_monthly_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "hygiene_products"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_monthly_orders: {
        Row: {
          approved_by: string | null
          created_at: string | null
          hospital_id: string | null
          id: string
          notes: string | null
          reference_month: string
          status: string | null
          submitted_by: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          notes?: string | null
          reference_month: string
          status?: string | null
          submitted_by?: string | null
          updated_at?: string | null
        }
        Update: {
          approved_by?: string | null
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          notes?: string | null
          reference_month?: string
          status?: string | null
          submitted_by?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_monthly_orders_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_monthly_orders_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_nonconformities: {
        Row: {
          closed_at: string | null
          corrective_action: string | null
          created_at: string | null
          created_by: string | null
          deadline: string | null
          description: string
          effectiveness_check: string | null
          hospital_id: string | null
          id: string
          responsible_name: string | null
          root_cause: string | null
          sector_name: string | null
          severity: string | null
          source: string
          source_id: string | null
          status: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          corrective_action?: string | null
          created_at?: string | null
          created_by?: string | null
          deadline?: string | null
          description: string
          effectiveness_check?: string | null
          hospital_id?: string | null
          id?: string
          responsible_name?: string | null
          root_cause?: string | null
          sector_name?: string | null
          severity?: string | null
          source: string
          source_id?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          closed_at?: string | null
          corrective_action?: string | null
          created_at?: string | null
          created_by?: string | null
          deadline?: string | null
          description?: string
          effectiveness_check?: string | null
          hospital_id?: string | null
          id?: string
          responsible_name?: string | null
          root_cause?: string | null
          sector_name?: string | null
          severity?: string | null
          source?: string
          source_id?: string | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_nonconformities_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_nonconformities_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_notifications: {
        Row: {
          created_at: string | null
          hospital_id: string | null
          id: string
          message: string | null
          product_id: string | null
          read: boolean | null
          sector_name: string | null
          severity: string | null
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          message?: string | null
          product_id?: string | null
          read?: boolean | null
          sector_name?: string | null
          severity?: string | null
          title: string
          type: string
        }
        Update: {
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          message?: string | null
          product_id?: string | null
          read?: boolean | null
          sector_name?: string | null
          severity?: string | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_notifications_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_notifications_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_notifications_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "hygiene_products"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_pdf_import_items: {
        Row: {
          batch: string | null
          created_at: string | null
          expiry_date: string | null
          id: string
          job_id: string | null
          match_status: string | null
          product_id: string | null
          quantity: number | null
          raw_code: string | null
          raw_product_name: string | null
          unit: string | null
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          batch?: string | null
          created_at?: string | null
          expiry_date?: string | null
          id?: string
          job_id?: string | null
          match_status?: string | null
          product_id?: string | null
          quantity?: number | null
          raw_code?: string | null
          raw_product_name?: string | null
          unit?: string | null
          unit_cost?: number | null
        }
        Update: {
          batch?: string | null
          created_at?: string | null
          expiry_date?: string | null
          id?: string
          job_id?: string | null
          match_status?: string | null
          product_id?: string | null
          quantity?: number | null
          raw_code?: string | null
          raw_product_name?: string | null
          unit?: string | null
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_pdf_import_items_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "hygiene_pdf_import_jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_pdf_import_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "hygiene_products"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_pdf_import_jobs: {
        Row: {
          approved_by: string | null
          created_at: string | null
          created_by: string | null
          document_type: string | null
          extracted_date: string | null
          extracted_document_number: string | null
          extracted_supplier: string | null
          file_name: string | null
          hospital_id: string | null
          id: string
          status: string | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          created_at?: string | null
          created_by?: string | null
          document_type?: string | null
          extracted_date?: string | null
          extracted_document_number?: string | null
          extracted_supplier?: string | null
          file_name?: string | null
          hospital_id?: string | null
          id?: string
          status?: string | null
        }
        Update: {
          approved_by?: string | null
          created_at?: string | null
          created_by?: string | null
          document_type?: string | null
          extracted_date?: string | null
          extracted_document_number?: string | null
          extracted_supplier?: string | null
          file_name?: string | null
          hospital_id?: string | null
          id?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_pdf_import_jobs_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_pdf_import_jobs_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_product_categories: {
        Row: {
          created_at: string | null
          description: string | null
          hospital_id: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          hospital_id?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          hospital_id?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_product_categories_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_product_categories_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_products: {
        Row: {
          abc_class: string | null
          category: string
          ccih_controlled: boolean | null
          cmm: number | null
          code: string
          conversion_factor: number | null
          created_at: string | null
          criticality: string | null
          current_stock: number | null
          historical_consumption: number[] | null
          hospital_id: string | null
          id: string
          input_unit: string
          lead_time_days: number | null
          main_supplier_id: string | null
          name: string
          notes: string | null
          output_unit: string
          safety_days: number | null
          status: string | null
          target_days: number | null
          unit_cost: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          abc_class?: string | null
          category: string
          ccih_controlled?: boolean | null
          cmm?: number | null
          code: string
          conversion_factor?: number | null
          created_at?: string | null
          criticality?: string | null
          current_stock?: number | null
          historical_consumption?: number[] | null
          hospital_id?: string | null
          id?: string
          input_unit?: string
          lead_time_days?: number | null
          main_supplier_id?: string | null
          name: string
          notes?: string | null
          output_unit?: string
          safety_days?: number | null
          status?: string | null
          target_days?: number | null
          unit_cost?: number | null
          updated_at?: string | null
        }
        Update: {
          abc_class?: string | null
          category?: string
          ccih_controlled?: boolean | null
          cmm?: number | null
          code?: string
          conversion_factor?: number | null
          created_at?: string | null
          criticality?: string | null
          current_stock?: number | null
          historical_consumption?: number[] | null
          hospital_id?: string | null
          id?: string
          input_unit?: string
          lead_time_days?: number | null
          main_supplier_id?: string | null
          name?: string
          notes?: string | null
          output_unit?: string
          safety_days?: number | null
          status?: string | null
          target_days?: number | null
          unit_cost?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_products_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_products_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_products_main_supplier_id_fkey"
            columns: ["main_supplier_id"]
            isOneToOne: false
            referencedRelation: "hygiene_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_resupply_snapshots: {
        Row: {
          abc_class: string | null
          cmd: number | null
          cmm: number | null
          coverage_days: number | null
          created_at: string | null
          current_stock: number | null
          days_to_order: number | null
          hospital_id: string | null
          id: string
          product_id: string | null
          reorder_point_days: number | null
          reorder_point_qty: number | null
          snapshot_date: string | null
          stock_status: string | null
          suggested_purchase: number | null
          target_stock_25d: number | null
        }
        ComputedFields: never
        Insert: {
          abc_class?: string | null
          cmd?: number | null
          cmm?: number | null
          coverage_days?: number | null
          created_at?: string | null
          current_stock?: number | null
          days_to_order?: number | null
          hospital_id?: string | null
          id?: string
          product_id?: string | null
          reorder_point_days?: number | null
          reorder_point_qty?: number | null
          snapshot_date?: string | null
          stock_status?: string | null
          suggested_purchase?: number | null
          target_stock_25d?: number | null
        }
        Update: {
          abc_class?: string | null
          cmd?: number | null
          cmm?: number | null
          coverage_days?: number | null
          created_at?: string | null
          current_stock?: number | null
          days_to_order?: number | null
          hospital_id?: string | null
          id?: string
          product_id?: string | null
          reorder_point_days?: number | null
          reorder_point_qty?: number | null
          snapshot_date?: string | null
          stock_status?: string | null
          suggested_purchase?: number | null
          target_stock_25d?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_resupply_snapshots_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_resupply_snapshots_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_resupply_snapshots_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "hygiene_products"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_sector_request_items: {
        Row: {
          created_at: string | null
          id: string
          justification: string | null
          product_id: string | null
          released_qty: number | null
          request_id: string | null
          requested_qty: number
          status: string | null
          suggested_qty: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          justification?: string | null
          product_id?: string | null
          released_qty?: number | null
          request_id?: string | null
          requested_qty: number
          status?: string | null
          suggested_qty?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          justification?: string | null
          product_id?: string | null
          released_qty?: number | null
          request_id?: string | null
          requested_qty?: number
          status?: string | null
          suggested_qty?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_sector_request_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "hygiene_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_sector_request_items_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "hygiene_sector_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_sector_requests: {
        Row: {
          created_at: string | null
          created_by: string | null
          hospital_id: string | null
          id: string
          notes: string | null
          received_by: string | null
          request_date: string | null
          requested_by: string | null
          sector_name: string
          separated_by: string | null
          shift: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          hospital_id?: string | null
          id?: string
          notes?: string | null
          received_by?: string | null
          request_date?: string | null
          requested_by?: string | null
          sector_name: string
          separated_by?: string | null
          shift?: string | null
          status?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          hospital_id?: string | null
          id?: string
          notes?: string | null
          received_by?: string | null
          request_date?: string | null
          requested_by?: string | null
          sector_name?: string
          separated_by?: string | null
          shift?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_sector_requests_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_sector_requests_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_stock_adjustments: {
        Row: {
          created_at: string | null
          hospital_id: string | null
          id: string
          new_qty: number
          notes: string | null
          previous_qty: number
          product_id: string | null
          reason: string
          responsible_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          new_qty: number
          notes?: string | null
          previous_qty: number
          product_id?: string | null
          reason: string
          responsible_id?: string | null
        }
        Update: {
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          new_qty?: number
          notes?: string | null
          previous_qty?: number
          product_id?: string | null
          reason?: string
          responsible_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_stock_adjustments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_stock_adjustments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_stock_adjustments_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "hygiene_products"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_stock_entries: {
        Row: {
          approved_by: string | null
          created_at: string | null
          created_by: string | null
          document_number: string | null
          document_type: string | null
          entry_date: string
          hospital_id: string | null
          id: string
          notes: string | null
          status: string | null
          supplier_id: string | null
          total_value: number | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          created_at?: string | null
          created_by?: string | null
          document_number?: string | null
          document_type?: string | null
          entry_date?: string
          hospital_id?: string | null
          id?: string
          notes?: string | null
          status?: string | null
          supplier_id?: string | null
          total_value?: number | null
        }
        Update: {
          approved_by?: string | null
          created_at?: string | null
          created_by?: string | null
          document_number?: string | null
          document_type?: string | null
          entry_date?: string
          hospital_id?: string | null
          id?: string
          notes?: string | null
          status?: string | null
          supplier_id?: string | null
          total_value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_stock_entries_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_stock_entries_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_stock_entries_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "hygiene_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_stock_entry_items: {
        Row: {
          batch: string | null
          created_at: string | null
          entry_id: string | null
          expiry_date: string | null
          id: string
          location_id: string | null
          product_id: string | null
          quantity: number
          status: string | null
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          batch?: string | null
          created_at?: string | null
          entry_id?: string | null
          expiry_date?: string | null
          id?: string
          location_id?: string | null
          product_id?: string | null
          quantity: number
          status?: string | null
          unit_cost?: number | null
        }
        Update: {
          batch?: string | null
          created_at?: string | null
          entry_id?: string | null
          expiry_date?: string | null
          id?: string
          location_id?: string | null
          product_id?: string | null
          quantity?: number
          status?: string | null
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_stock_entry_items_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "hygiene_stock_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_stock_entry_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "hygiene_stock_locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_stock_entry_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "hygiene_products"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_stock_locations: {
        Row: {
          created_at: string | null
          description: string | null
          hospital_id: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          hospital_id?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          hospital_id?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_stock_locations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_stock_locations_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_stock_movements: {
        Row: {
          created_at: string | null
          created_by: string | null
          hospital_id: string | null
          id: string
          movement_type: string
          notes: string | null
          product_id: string | null
          quantity: number
          reference_id: string | null
          reference_type: string | null
          sector_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          hospital_id?: string | null
          id?: string
          movement_type: string
          notes?: string | null
          product_id?: string | null
          quantity: number
          reference_id?: string | null
          reference_type?: string | null
          sector_name?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          hospital_id?: string | null
          id?: string
          movement_type?: string
          notes?: string | null
          product_id?: string | null
          quantity?: number
          reference_id?: string | null
          reference_type?: string | null
          sector_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_stock_movements_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_stock_movements_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "hygiene_products"
            referencedColumns: ["id"]
          },
        ]
      }
      hygiene_suppliers: {
        Row: {
          cnpj: string | null
          contact: string | null
          created_at: string | null
          email: string | null
          hospital_id: string | null
          id: string
          lead_time_days: number | null
          name: string
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          cnpj?: string | null
          contact?: string | null
          created_at?: string | null
          email?: string | null
          hospital_id?: string | null
          id?: string
          lead_time_days?: number | null
          name: string
          phone?: string | null
        }
        Update: {
          cnpj?: string | null
          contact?: string | null
          created_at?: string | null
          email?: string | null
          hospital_id?: string | null
          id?: string
          lead_time_days?: number | null
          name?: string
          phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hygiene_suppliers_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hygiene_suppliers_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      indicadores_records: {
        Row: {
          ano_vigilancia: number
          calculated: NonNullable<Json>
          created_at: string
          data_vigilancia: string
          hospital_id: string
          id: string
          inputs: NonNullable<Json>
          mes_vigilancia: string
          profissional: string
          setor: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ano_vigilancia?: number
          calculated?: NonNullable<Json>
          created_at?: string
          data_vigilancia?: string
          hospital_id: string
          id?: string
          inputs?: NonNullable<Json>
          mes_vigilancia?: string
          profissional?: string
          setor?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ano_vigilancia?: number
          calculated?: NonNullable<Json>
          created_at?: string
          data_vigilancia?: string
          hospital_id?: string
          id?: string
          inputs?: NonNullable<Json>
          mes_vigilancia?: string
          profissional?: string
          setor?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "indicadores_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "indicadores_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      infection_cases: {
        Row: {
          case_number: string | null
          classificacao: string | null
          confirmation_date: string | null
          created_at: string
          created_by: string | null
          detection_date: string
          device_related: boolean | null
          device_type: Database["public"]["Enums"]["device_type"] | null
          hospital_id: string
          id: string
          infection_site: string | null
          infection_type: string | null
          investigating_user_id: string | null
          investigation_data: NonNullable<Json>
          notes: string | null
          patient_id: string | null
          status: Database["public"]["Enums"]["case_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          case_number?: string | null
          classificacao?: string | null
          confirmation_date?: string | null
          created_at?: string
          created_by?: string | null
          detection_date?: string
          device_related?: boolean | null
          device_type?: Database["public"]["Enums"]["device_type"] | null
          hospital_id: string
          id?: string
          infection_site?: string | null
          infection_type?: string | null
          investigating_user_id?: string | null
          investigation_data?: NonNullable<Json>
          notes?: string | null
          patient_id?: string | null
          status?: Database["public"]["Enums"]["case_status"]
          updated_at?: string
        }
        Update: {
          case_number?: string | null
          classificacao?: string | null
          confirmation_date?: string | null
          created_at?: string
          created_by?: string | null
          detection_date?: string
          device_related?: boolean | null
          device_type?: Database["public"]["Enums"]["device_type"] | null
          hospital_id?: string
          id?: string
          infection_site?: string | null
          infection_type?: string | null
          investigating_user_id?: string | null
          investigation_data?: NonNullable<Json>
          notes?: string | null
          patient_id?: string | null
          status?: Database["public"]["Enums"]["case_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "infection_cases_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "infection_cases_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "infection_cases_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      iras_series: {
        Row: {
          created_at: string
          date: string
          id: string
          rate: number
          sector: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          rate: number
          sector: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          rate?: number
          sector?: string
        }
        Relationships: []
      }
      isc_record_indicators: {
        Row: {
          contatos_atendidos: number
          created_at: string
          id: string
          isc_confirmada: number
          isc_record_id: string
          procedimento: string
          reinternacoes: number
          retorno_ambulatorio: number
          retorno_whatsapp: number
          sitio: string | null
          total_cirurgias: number
        }
        ComputedFields: never
        Insert: {
          contatos_atendidos?: number
          created_at?: string
          id?: string
          isc_confirmada?: number
          isc_record_id: string
          procedimento: string
          reinternacoes?: number
          retorno_ambulatorio?: number
          retorno_whatsapp?: number
          sitio?: string | null
          total_cirurgias?: number
        }
        Update: {
          contatos_atendidos?: number
          created_at?: string
          id?: string
          isc_confirmada?: number
          isc_record_id?: string
          procedimento?: string
          reinternacoes?: number
          retorno_ambulatorio?: number
          retorno_whatsapp?: number
          sitio?: string | null
          total_cirurgias?: number
        }
        Relationships: [
          {
            foreignKeyName: "isc_record_indicators_isc_record_id_fkey"
            columns: ["isc_record_id"]
            isOneToOne: false
            referencedRelation: "isc_records"
            referencedColumns: ["id"]
          },
        ]
      }
      isc_records: {
        Row: {
          ano: string
          created_at: string
          data_vigilancia: string
          hospital_id: string
          id: string
          mes: string
          nome_profissional: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ano: string
          created_at?: string
          data_vigilancia: string
          hospital_id: string
          id?: string
          mes: string
          nome_profissional: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ano?: string
          created_at?: string
          data_vigilancia?: string
          hospital_id?: string
          id?: string
          mes?: string
          nome_profissional?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "isc_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "isc_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_boards: {
        Row: {
          created_at: string | null
          created_by: string | null
          description: string | null
          hospital_id: string | null
          id: string
          name: string
          type: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          hospital_id?: string | null
          id?: string
          name: string
          type?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          hospital_id?: string | null
          id?: string
          name?: string
          type?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kanban_boards_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_boards_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_card_comments: {
        Row: {
          card_id: string
          comment: string
          created_at: string | null
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          card_id: string
          comment: string
          created_at?: string | null
          id?: string
          user_id?: string | null
        }
        Update: {
          card_id?: string
          comment?: string
          created_at?: string | null
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kanban_card_comments_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "kanban_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_card_history: {
        Row: {
          card_id: string
          from_column: string | null
          id: string
          moved_at: string | null
          moved_by: string | null
          to_column: string | null
        }
        ComputedFields: never
        Insert: {
          card_id: string
          from_column?: string | null
          id?: string
          moved_at?: string | null
          moved_by?: string | null
          to_column?: string | null
        }
        Update: {
          card_id?: string
          from_column?: string | null
          id?: string
          moved_at?: string | null
          moved_by?: string | null
          to_column?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kanban_card_history_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "kanban_cards"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_cards: {
        Row: {
          assigned_to: string | null
          board_id: string
          column_id: string
          created_at: string | null
          created_by: string | null
          description: string | null
          due_date: string | null
          hospital_id: string | null
          id: string
          linked_5w2h_id: string | null
          linked_audit_id: string | null
          linked_infection_case_id: string | null
          position: number
          priority: string | null
          tags: string[] | null
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          board_id: string
          column_id: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          hospital_id?: string | null
          id?: string
          linked_5w2h_id?: string | null
          linked_audit_id?: string | null
          linked_infection_case_id?: string | null
          position?: number
          priority?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string | null
        }
        Update: {
          assigned_to?: string | null
          board_id?: string
          column_id?: string
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          hospital_id?: string | null
          id?: string
          linked_5w2h_id?: string | null
          linked_audit_id?: string | null
          linked_infection_case_id?: string | null
          position?: number
          priority?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_kanban_cards_5w2h"
            columns: ["linked_5w2h_id"]
            isOneToOne: false
            referencedRelation: "action_plans_5w2h"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_cards_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "kanban_boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_cards_column_id_fkey"
            columns: ["column_id"]
            isOneToOne: false
            referencedRelation: "kanban_columns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_cards_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_cards_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_ccih_escala: {
        Row: {
          atribuicoes: string | null
          dias_semana: number[]
          funcao: string | null
          hospital_id: string
          id: string
          plantoes: string[]
          regime: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          atribuicoes?: string | null
          dias_semana?: number[]
          funcao?: string | null
          hospital_id: string
          id?: string
          plantoes?: string[]
          regime?: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          atribuicoes?: string | null
          dias_semana?: number[]
          funcao?: string | null
          hospital_id?: string
          id?: string
          plantoes?: string[]
          regime?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_ccih_escala_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_ccih_escala_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_ccih_execucoes: {
        Row: {
          concluido_em: string | null
          concluido_por: string | null
          hospital_id: string
          id: string
          iniciado_em: string | null
          observacao: string | null
          periodo: string
          status: string
          tarefa_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          concluido_em?: string | null
          concluido_por?: string | null
          hospital_id: string
          id?: string
          iniciado_em?: string | null
          observacao?: string | null
          periodo: string
          status?: string
          tarefa_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          concluido_em?: string | null
          concluido_por?: string | null
          hospital_id?: string
          id?: string
          iniciado_em?: string | null
          observacao?: string | null
          periodo?: string
          status?: string
          tarefa_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kanban_ccih_execucoes_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_ccih_execucoes_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_ccih_execucoes_tarefa_id_fkey"
            columns: ["tarefa_id"]
            isOneToOne: false
            referencedRelation: "kanban_ccih_tarefas"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_ccih_tarefas: {
        Row: {
          alteracao: string | null
          assigned_by: string | null
          assigned_to: string
          assigned_to_ids: string[]
          ativo: boolean
          backup: string | null
          created_at: string
          description: string | null
          dias_mes: number[] | null
          dias_semana: number[] | null
          horario: string | null
          hospital_id: string
          id: string
          last_completed_at: string | null
          no_plantao: boolean
          ordem: number | null
          priority: string
          quando: string | null
          recurrence: string
          setores: string[]
          source: string
          status: string
          tempo_alvo: string | null
          tipo: string | null
          title: string
          updated_at: string
          validador: string | null
          versao: string | null
        }
        ComputedFields: never
        Insert: {
          alteracao?: string | null
          assigned_by?: string | null
          assigned_to: string
          assigned_to_ids?: string[]
          ativo?: boolean
          backup?: string | null
          created_at?: string
          description?: string | null
          dias_mes?: number[] | null
          dias_semana?: number[] | null
          horario?: string | null
          hospital_id: string
          id?: string
          last_completed_at?: string | null
          no_plantao?: boolean
          ordem?: number | null
          priority?: string
          quando?: string | null
          recurrence?: string
          setores?: string[]
          source?: string
          status?: string
          tempo_alvo?: string | null
          tipo?: string | null
          title: string
          updated_at?: string
          validador?: string | null
          versao?: string | null
        }
        Update: {
          alteracao?: string | null
          assigned_by?: string | null
          assigned_to?: string
          assigned_to_ids?: string[]
          ativo?: boolean
          backup?: string | null
          created_at?: string
          description?: string | null
          dias_mes?: number[] | null
          dias_semana?: number[] | null
          horario?: string | null
          hospital_id?: string
          id?: string
          last_completed_at?: string | null
          no_plantao?: boolean
          ordem?: number | null
          priority?: string
          quando?: string | null
          recurrence?: string
          setores?: string[]
          source?: string
          status?: string
          tempo_alvo?: string | null
          tipo?: string | null
          title?: string
          updated_at?: string
          validador?: string | null
          versao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "kanban_ccih_tarefas_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_ccih_tarefas_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_columns: {
        Row: {
          board_id: string | null
          color: string | null
          created_at: string | null
          hospital_id: string | null
          id: string
          position: number
          title: string
          user_id: string | null
          wip_limit: number | null
        }
        ComputedFields: never
        Insert: {
          board_id?: string | null
          color?: string | null
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          position?: number
          title: string
          user_id?: string | null
          wip_limit?: number | null
        }
        Update: {
          board_id?: string | null
          color?: string | null
          created_at?: string | null
          hospital_id?: string | null
          id?: string
          position?: number
          title?: string
          user_id?: string | null
          wip_limit?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "kanban_columns_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "kanban_boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_columns_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_columns_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      kanban_task_assignees: {
        Row: {
          created_at: string
          task_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_task_assignees_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "kanban_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_task_assignees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      kanban_tasks: {
        Row: {
          assigned_by: string | null
          assigned_to: string | null
          column_id: string
          created_at: string
          description: string | null
          hospital_id: string | null
          id: string
          last_completed_at: string | null
          position: number
          priority: string
          recurrence: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          assigned_to?: string | null
          column_id: string
          created_at?: string
          description?: string | null
          hospital_id?: string | null
          id?: string
          last_completed_at?: string | null
          position?: number
          priority?: string
          recurrence?: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          assigned_to?: string | null
          column_id?: string
          created_at?: string
          description?: string | null
          hospital_id?: string | null
          id?: string
          last_completed_at?: string | null
          position?: number
          priority?: string
          recurrence?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kanban_tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "kanban_tasks_column_id_fkey"
            columns: ["column_id"]
            isOneToOne: false
            referencedRelation: "kanban_columns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_tasks_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kanban_tasks_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_results: {
        Row: {
          carbapenemase: string | null
          carbapenemase_type: string | null
          collection_date: string
          created_at: string
          created_by: string | null
          esbl: string | null
          hospital_id: string
          id: string
          notes: string | null
          organism: string | null
          patient_id: string | null
          result_date: string | null
          sample_category: string | null
          sample_location_detail: string | null
          sample_location_enabled: string | null
          sample_material: string | null
          sample_type: string | null
          sector: string | null
          status: Database["public"]["Enums"]["lab_result_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          carbapenemase?: string | null
          carbapenemase_type?: string | null
          collection_date?: string
          created_at?: string
          created_by?: string | null
          esbl?: string | null
          hospital_id: string
          id?: string
          notes?: string | null
          organism?: string | null
          patient_id?: string | null
          result_date?: string | null
          sample_category?: string | null
          sample_location_detail?: string | null
          sample_location_enabled?: string | null
          sample_material?: string | null
          sample_type?: string | null
          sector?: string | null
          status?: Database["public"]["Enums"]["lab_result_status"]
          updated_at?: string
        }
        Update: {
          carbapenemase?: string | null
          carbapenemase_type?: string | null
          collection_date?: string
          created_at?: string
          created_by?: string | null
          esbl?: string | null
          hospital_id?: string
          id?: string
          notes?: string | null
          organism?: string | null
          patient_id?: string | null
          result_date?: string | null
          sample_category?: string | null
          sample_location_detail?: string | null
          sample_location_enabled?: string | null
          sample_material?: string | null
          sample_type?: string | null
          sector?: string | null
          status?: Database["public"]["Enums"]["lab_result_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lab_results_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_results_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_results_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_tools: {
        Row: {
          author: string | null
          category: string | null
          created_at: string | null
          description: string | null
          downloads: number | null
          features: Json | null
          icon_name: string | null
          id: string
          is_free: boolean | null
          name: string
          price: string | null
          rating: number | null
          recommended_for: string[] | null
          route: string
          version: string | null
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          category?: string | null
          created_at?: string | null
          description?: string | null
          downloads?: number | null
          features?: Json | null
          icon_name?: string | null
          id: string
          is_free?: boolean | null
          name: string
          price?: string | null
          rating?: number | null
          recommended_for?: string[] | null
          route: string
          version?: string | null
        }
        Update: {
          author?: string | null
          category?: string | null
          created_at?: string | null
          description?: string | null
          downloads?: number | null
          features?: Json | null
          icon_name?: string | null
          id?: string
          is_free?: boolean | null
          name?: string
          price?: string | null
          rating?: number | null
          recommended_for?: string[] | null
          route?: string
          version?: string | null
        }
        Relationships: []
      }
      maternidade_action_plans: {
        Row: {
          created_at: string
          hospital_id: string
          how: string
          id: string
          indicador: string
          status: string
          updated_at: string
          user_id: string
          what: string
          when_date: string | null
          who: string
          why: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id: string
          how?: string
          id?: string
          indicador?: string
          status?: string
          updated_at?: string
          user_id: string
          what: string
          when_date?: string | null
          who: string
          why?: string
        }
        Update: {
          created_at?: string
          hospital_id?: string
          how?: string
          id?: string
          indicador?: string
          status?: string
          updated_at?: string
          user_id?: string
          what?: string
          when_date?: string | null
          who?: string
          why?: string
        }
        Relationships: [
          {
            foreignKeyName: "maternidade_action_plans_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maternidade_action_plans_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      maternidade_busca_ativa: {
        Row: {
          ano: string
          casos_confirmados: number
          contatos_ligacoes: number
          contatos_revisao_prontuario: number
          contatos_whatsapp: number
          created_at: string
          hospital_id: string
          id: string
          mes: string
          observacoes: string
          retornos_confirmados: number
          total_cesarianas_periodo: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ano: string
          casos_confirmados?: number
          contatos_ligacoes?: number
          contatos_revisao_prontuario?: number
          contatos_whatsapp?: number
          created_at?: string
          hospital_id: string
          id?: string
          mes: string
          observacoes?: string
          retornos_confirmados?: number
          total_cesarianas_periodo?: number
          user_id: string
        }
        Update: {
          ano?: string
          casos_confirmados?: number
          contatos_ligacoes?: number
          contatos_revisao_prontuario?: number
          contatos_whatsapp?: number
          created_at?: string
          hospital_id?: string
          id?: string
          mes?: string
          observacoes?: string
          retornos_confirmados?: number
          total_cesarianas_periodo?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maternidade_busca_ativa_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maternidade_busca_ativa_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      maternidade_casos: {
        Row: {
          ano: string
          classificacao_isc: string
          comorbidades: string
          created_at: string
          data_parto: string | null
          data_reintranacao: string | null
          hospital_id: string
          id: string
          medico_prestador: string
          mes: string
          nome_paciente: string
          observacoes: string
          pre_eclampsia: boolean
          prontuario: string
          status_caso: string
          tipo: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ano: string
          classificacao_isc?: string
          comorbidades?: string
          created_at?: string
          data_parto?: string | null
          data_reintranacao?: string | null
          hospital_id: string
          id?: string
          medico_prestador?: string
          mes: string
          nome_paciente: string
          observacoes?: string
          pre_eclampsia?: boolean
          prontuario?: string
          status_caso?: string
          tipo: string
          user_id: string
        }
        Update: {
          ano?: string
          classificacao_isc?: string
          comorbidades?: string
          created_at?: string
          data_parto?: string | null
          data_reintranacao?: string | null
          hospital_id?: string
          id?: string
          medico_prestador?: string
          mes?: string
          nome_paciente?: string
          observacoes?: string
          pre_eclampsia?: boolean
          prontuario?: string
          status_caso?: string
          tipo?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maternidade_casos_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maternidade_casos_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      maternidade_educacao: {
        Row: {
          created_at: string
          data_atividade: string
          descricao: string
          facilitador: string
          hospital_id: string
          id: string
          observacoes: string
          participantes: number
          tema: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_atividade: string
          descricao?: string
          facilitador?: string
          hospital_id: string
          id?: string
          observacoes?: string
          participantes?: number
          tema: string
          user_id: string
        }
        Update: {
          created_at?: string
          data_atividade?: string
          descricao?: string
          facilitador?: string
          hospital_id?: string
          id?: string
          observacoes?: string
          participantes?: number
          tema?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maternidade_educacao_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maternidade_educacao_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      maternidade_partos: {
        Row: {
          ano: string
          cesarianas: number
          created_at: string
          data_registro: string
          hospital_id: string
          id: string
          mes: string
          nome_profissional: string
          observacoes: string
          partos_normais: number
          total_partos: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ano: string
          cesarianas?: number
          created_at?: string
          data_registro?: string
          hospital_id: string
          id?: string
          mes: string
          nome_profissional?: string
          observacoes?: string
          partos_normais?: number
          total_partos?: number
          user_id: string
        }
        Update: {
          ano?: string
          cesarianas?: number
          created_at?: string
          data_registro?: string
          hospital_id?: string
          id?: string
          mes?: string
          nome_profissional?: string
          observacoes?: string
          partos_normais?: number
          total_partos?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maternidade_partos_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maternidade_partos_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      maternidade_records: {
        Row: {
          ano: string
          busca_ativa_contatos: number
          busca_ativa_retornos: number
          cesarianas: number
          created_at: string
          data_registro: string
          dias_permanencia_total: number
          educacoes_realizadas: number
          hospital_id: string
          id: string
          infeccao_puerperal_confirmada: number
          infeccao_puerperal_suspeita: number
          investigacoes_epidemio: number
          isc_pos_cesariana: number
          leitos_obstetricos: number
          leitos_ocupados: number
          mes: string
          nome_profissional: string
          observacoes: string
          paciente_dias: number
          partos_normais: number
          profissionais_capacitados: number
          total_partos: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ano: string
          busca_ativa_contatos?: number
          busca_ativa_retornos?: number
          cesarianas?: number
          created_at?: string
          data_registro?: string
          dias_permanencia_total?: number
          educacoes_realizadas?: number
          hospital_id: string
          id?: string
          infeccao_puerperal_confirmada?: number
          infeccao_puerperal_suspeita?: number
          investigacoes_epidemio?: number
          isc_pos_cesariana?: number
          leitos_obstetricos?: number
          leitos_ocupados?: number
          mes: string
          nome_profissional: string
          observacoes?: string
          paciente_dias?: number
          partos_normais?: number
          profissionais_capacitados?: number
          total_partos?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          ano?: string
          busca_ativa_contatos?: number
          busca_ativa_retornos?: number
          cesarianas?: number
          created_at?: string
          data_registro?: string
          dias_permanencia_total?: number
          educacoes_realizadas?: number
          hospital_id?: string
          id?: string
          infeccao_puerperal_confirmada?: number
          infeccao_puerperal_suspeita?: number
          investigacoes_epidemio?: number
          isc_pos_cesariana?: number
          leitos_obstetricos?: number
          leitos_ocupados?: number
          mes?: string
          nome_profissional?: string
          observacoes?: string
          paciente_dias?: number
          partos_normais?: number
          profissionais_capacitados?: number
          total_partos?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maternidade_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maternidade_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      maternity_action_plans: {
        Row: {
          action: string
          created_at: string
          created_by: string | null
          due_date: string | null
          evidence: string | null
          hospital_id: string
          id: string
          indicator_key: string
          monthly_record_id: string | null
          priority: string
          problem: string
          responsible: string
          root_cause: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          evidence?: string | null
          hospital_id: string
          id?: string
          indicator_key: string
          monthly_record_id?: string | null
          priority?: string
          problem: string
          responsible: string
          root_cause?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          action?: string
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          evidence?: string | null
          hospital_id?: string
          id?: string
          indicator_key?: string
          monthly_record_id?: string | null
          priority?: string
          problem?: string
          responsible?: string
          root_cause?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maternity_action_plans_monthly_record_id_fkey"
            columns: ["monthly_record_id"]
            isOneToOne: false
            referencedRelation: "maternity_monthly_records"
            referencedColumns: ["id"]
          },
        ]
      }
      maternity_monthly_records: {
        Row: {
          analysis: string | null
          beds_available: number
          created_at: string
          created_by: string | null
          discharged_patients: number
          hospital_id: string
          id: string
          identified_infection_cases: number
          investigated_infection_cases: number
          month: number
          observations: string | null
          patient_days: number
          post_cesarean_ssi_cases: number
          post_discharge_contacted_patients: number
          post_discharge_eligible_patients: number
          professionals_eligible: number
          professionals_trained: number
          puerperal_infection_cases: number
          puerperal_infection_readmissions: number
          sector_id: string | null
          status: string
          sum_length_of_stay_days: number
          total_admissions: number
          total_births: number
          total_cesareans: number
          total_vaginal_births: number
          training_hours: number
          trainings_count: number
          updated_at: string
          validated_at: string | null
          validated_by: string | null
          year: number
        }
        ComputedFields: never
        Insert: {
          analysis?: string | null
          beds_available?: number
          created_at?: string
          created_by?: string | null
          discharged_patients?: number
          hospital_id: string
          id?: string
          identified_infection_cases?: number
          investigated_infection_cases?: number
          month: number
          observations?: string | null
          patient_days?: number
          post_cesarean_ssi_cases?: number
          post_discharge_contacted_patients?: number
          post_discharge_eligible_patients?: number
          professionals_eligible?: number
          professionals_trained?: number
          puerperal_infection_cases?: number
          puerperal_infection_readmissions?: number
          sector_id?: string | null
          status?: string
          sum_length_of_stay_days?: number
          total_admissions?: number
          total_births?: number
          total_cesareans?: number
          total_vaginal_births?: number
          training_hours?: number
          trainings_count?: number
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
          year: number
        }
        Update: {
          analysis?: string | null
          beds_available?: number
          created_at?: string
          created_by?: string | null
          discharged_patients?: number
          hospital_id?: string
          id?: string
          identified_infection_cases?: number
          investigated_infection_cases?: number
          month?: number
          observations?: string | null
          patient_days?: number
          post_cesarean_ssi_cases?: number
          post_discharge_contacted_patients?: number
          post_discharge_eligible_patients?: number
          professionals_eligible?: number
          professionals_trained?: number
          puerperal_infection_cases?: number
          puerperal_infection_readmissions?: number
          sector_id?: string | null
          status?: string
          sum_length_of_stay_days?: number
          total_admissions?: number
          total_births?: number
          total_cesareans?: number
          total_vaginal_births?: number
          training_hours?: number
          trainings_count?: number
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
          year?: number
        }
        Relationships: []
      }
      meeting_action_items: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          department: string | null
          description: string | null
          due_date: string | null
          evidence_required: string | null
          evidence_url: string | null
          hospital_id: string
          id: string
          meeting_id: string
          priority: string
          responsible_name: string
          status: string
          title: string
          updated_at: string
          when_text: string | null
          why: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string | null
          due_date?: string | null
          evidence_required?: string | null
          evidence_url?: string | null
          hospital_id: string
          id?: string
          meeting_id: string
          priority?: string
          responsible_name: string
          status?: string
          title: string
          updated_at?: string
          when_text?: string | null
          why?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          description?: string | null
          due_date?: string | null
          evidence_required?: string | null
          evidence_url?: string | null
          hospital_id?: string
          id?: string
          meeting_id?: string
          priority?: string
          responsible_name?: string
          status?: string
          title?: string
          updated_at?: string
          when_text?: string | null
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meeting_action_items_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_decisions: {
        Row: {
          created_at: string
          decision: string
          due_date: string | null
          id: string
          meeting_id: string
          responsible_name: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decision: string
          due_date?: string | null
          id?: string
          meeting_id: string
          responsible_name?: string | null
        }
        Update: {
          created_at?: string
          decision?: string
          due_date?: string | null
          id?: string
          meeting_id?: string
          responsible_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meeting_decisions_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      meeting_participants: {
        Row: {
          created_at: string
          email: string | null
          expected: boolean
          id: string
          institution: string | null
          meeting_id: string
          name: string
          phone: string | null
          present: boolean
          role: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          expected?: boolean
          id?: string
          institution?: string | null
          meeting_id: string
          name: string
          phone?: string | null
          present?: boolean
          role?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          expected?: boolean
          id?: string
          institution?: string | null
          meeting_id?: string
          name?: string
          phone?: string | null
          present?: boolean
          role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "meeting_participants_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          actual_end_at: string | null
          actual_start_at: string | null
          agenda: string | null
          ai_summary: string | null
          approved_at: string | null
          approved_by: string | null
          committee: string | null
          created_at: string
          created_by: string | null
          department: string | null
          end_time: string | null
          entry_other: string | null
          entry_type: string | null
          followup_actions: NonNullable<Json>
          form_code: string | null
          generated_minutes_md: string | null
          hospital_id: string
          id: string
          location: string | null
          meeting_character: string | null
          meeting_type: string
          minutes_report: string | null
          next_meeting_agenda: string | null
          next_meeting_date: string | null
          next_meeting_location: string | null
          next_meeting_time: string | null
          online_link: string | null
          president_name: string | null
          previous_pending_items: string | null
          previous_pending_status: string | null
          raw_text_input: string | null
          recording_url: string | null
          reporter_name: string | null
          scheduled_date: string | null
          sector_id: string | null
          start_time: string | null
          status: string
          theme: string | null
          title: string
          transcript_text: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_end_at?: string | null
          actual_start_at?: string | null
          agenda?: string | null
          ai_summary?: string | null
          approved_at?: string | null
          approved_by?: string | null
          committee?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          end_time?: string | null
          entry_other?: string | null
          entry_type?: string | null
          followup_actions?: NonNullable<Json>
          form_code?: string | null
          generated_minutes_md?: string | null
          hospital_id: string
          id?: string
          location?: string | null
          meeting_character?: string | null
          meeting_type?: string
          minutes_report?: string | null
          next_meeting_agenda?: string | null
          next_meeting_date?: string | null
          next_meeting_location?: string | null
          next_meeting_time?: string | null
          online_link?: string | null
          president_name?: string | null
          previous_pending_items?: string | null
          previous_pending_status?: string | null
          raw_text_input?: string | null
          recording_url?: string | null
          reporter_name?: string | null
          scheduled_date?: string | null
          sector_id?: string | null
          start_time?: string | null
          status?: string
          theme?: string | null
          title: string
          transcript_text?: string | null
          updated_at?: string
        }
        Update: {
          actual_end_at?: string | null
          actual_start_at?: string | null
          agenda?: string | null
          ai_summary?: string | null
          approved_at?: string | null
          approved_by?: string | null
          committee?: string | null
          created_at?: string
          created_by?: string | null
          department?: string | null
          end_time?: string | null
          entry_other?: string | null
          entry_type?: string | null
          followup_actions?: NonNullable<Json>
          form_code?: string | null
          generated_minutes_md?: string | null
          hospital_id?: string
          id?: string
          location?: string | null
          meeting_character?: string | null
          meeting_type?: string
          minutes_report?: string | null
          next_meeting_agenda?: string | null
          next_meeting_date?: string | null
          next_meeting_location?: string | null
          next_meeting_time?: string | null
          online_link?: string | null
          president_name?: string | null
          previous_pending_items?: string | null
          previous_pending_status?: string | null
          raw_text_input?: string | null
          recording_url?: string | null
          reporter_name?: string | null
          scheduled_date?: string | null
          sector_id?: string | null
          start_time?: string | null
          status?: string
          theme?: string | null
          title?: string
          transcript_text?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      microorganisms: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      notification_attachments: {
        Row: {
          description: string | null
          file_name: string
          file_path: string
          file_size: number | null
          file_type: string | null
          hospital_id: string
          id: string
          notification_id: string
          uploaded_at: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          file_type?: string | null
          hospital_id: string
          id?: string
          notification_id: string
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          description?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          file_type?: string | null
          hospital_id?: string
          id?: string
          notification_id?: string
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_attachments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_attachments_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_history: {
        Row: {
          action: string
          changed_by: string | null
          created_at: string
          id: string
          notification_id: string
          observacao: string | null
          snapshot: Json | null
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_by?: string | null
          created_at?: string
          id?: string
          notification_id: string
          observacao?: string | null
          snapshot?: Json | null
        }
        Update: {
          action?: string
          changed_by?: string | null
          created_at?: string
          id?: string
          notification_id?: string
          observacao?: string | null
          snapshot?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_history_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_types: {
        Row: {
          anvisa_id: string | null
          ativo: boolean
          created_at: string
          descricao: string | null
          fonte: string
          hospital_id: string | null
          icon_name: string
          id: string
          nome: string
          ordem: number
          paradigma: string
          prefixo: string
          schema: NonNullable<Json>
          visivel_para: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          anvisa_id?: string | null
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          fonte?: string
          hospital_id?: string | null
          icon_name?: string
          id: string
          nome: string
          ordem?: number
          paradigma: string
          prefixo: string
          schema?: NonNullable<Json>
          visivel_para?: NonNullable<Json>
        }
        Update: {
          anvisa_id?: string | null
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          fonte?: string
          hospital_id?: string | null
          icon_name?: string
          id?: string
          nome?: string
          ordem?: number
          paradigma?: string
          prefixo?: string
          schema?: NonNullable<Json>
          visivel_para?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "notification_types_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_types_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          ano_vigilancia: number
          calculated: NonNullable<Json>
          created_at: string
          data_evento: string
          finalized_at: string | null
          hospital_id: string
          id: string
          inputs: NonNullable<Json>
          mes_vigilancia: string | null
          microrganismo: string | null
          numero: string | null
          paciente_nome: string | null
          pdf_path: string | null
          setor: string | null
          status: string
          type_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ano_vigilancia?: number
          calculated?: NonNullable<Json>
          created_at?: string
          data_evento?: string
          finalized_at?: string | null
          hospital_id: string
          id?: string
          inputs?: NonNullable<Json>
          mes_vigilancia?: string | null
          microrganismo?: string | null
          numero?: string | null
          paciente_nome?: string | null
          pdf_path?: string | null
          setor?: string | null
          status?: string
          type_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          ano_vigilancia?: number
          calculated?: NonNullable<Json>
          created_at?: string
          data_evento?: string
          finalized_at?: string | null
          hospital_id?: string
          id?: string
          inputs?: NonNullable<Json>
          mes_vigilancia?: string | null
          microrganismo?: string | null
          numero?: string | null
          paciente_nome?: string | null
          pdf_path?: string | null
          setor?: string | null
          status?: string
          type_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "notification_types"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_audit_log: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          diff_fields: string[] | null
          hospital_id: string
          id: string
          new_data: Json | null
          old_data: Json | null
          patient_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          diff_fields?: string[] | null
          hospital_id: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          patient_id?: string | null
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          diff_fields?: string[] | null
          hospital_id?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          patient_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_audit_log_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_devices: {
        Row: {
          created_at: string
          created_by: string | null
          device_name: string | null
          device_type: Database["public"]["Enums"]["device_type"]
          id: string
          insertion_date: string
          insertion_site: string | null
          notes: string | null
          patient_id: string
          removal_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          device_name?: string | null
          device_type: Database["public"]["Enums"]["device_type"]
          id?: string
          insertion_date?: string
          insertion_site?: string | null
          notes?: string | null
          patient_id: string
          removal_date?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          device_name?: string | null
          device_type?: Database["public"]["Enums"]["device_type"]
          id?: string
          insertion_date?: string
          insertion_site?: string | null
          notes?: string | null
          patient_id?: string
          removal_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_devices_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          admission_date: string
          admission_reason: string | null
          base_diseases: string | null
          bed: string | null
          birth_date: string | null
          clinical_data: Json | null
          created_at: string
          created_by: string | null
          diagnosis: string | null
          discharge_date: string | null
          discharge_type: string | null
          full_name: string
          gender: string | null
          hospital_id: string
          icu_admission_date: string | null
          id: string
          medical_record: string | null
          notes: string | null
          origin: string | null
          sector: string | null
          source: string
          specialty: string | null
          status: Database["public"]["Enums"]["patient_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admission_date?: string
          admission_reason?: string | null
          base_diseases?: string | null
          bed?: string | null
          birth_date?: string | null
          clinical_data?: Json | null
          created_at?: string
          created_by?: string | null
          diagnosis?: string | null
          discharge_date?: string | null
          discharge_type?: string | null
          full_name: string
          gender?: string | null
          hospital_id: string
          icu_admission_date?: string | null
          id?: string
          medical_record?: string | null
          notes?: string | null
          origin?: string | null
          sector?: string | null
          source?: string
          specialty?: string | null
          status?: Database["public"]["Enums"]["patient_status"]
          updated_at?: string
        }
        Update: {
          admission_date?: string
          admission_reason?: string | null
          base_diseases?: string | null
          bed?: string | null
          birth_date?: string | null
          clinical_data?: Json | null
          created_at?: string
          created_by?: string | null
          diagnosis?: string | null
          discharge_date?: string | null
          discharge_type?: string | null
          full_name?: string
          gender?: string | null
          hospital_id?: string
          icu_admission_date?: string | null
          id?: string
          medical_record?: string | null
          notes?: string | null
          origin?: string | null
          sector?: string | null
          source?: string
          specialty?: string | null
          status?: Database["public"]["Enums"]["patient_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patients_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patients_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      permission_catalog: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          key: string
          label: string
          permission_group: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          key: string
          label: string
          permission_group: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          key?: string
          label?: string
          permission_group?: string
        }
        Relationships: []
      }
      precautions: {
        Row: {
          created_at: string
          created_by: string | null
          end_date: string | null
          id: string
          is_active: boolean
          patient_id: string
          precaution_type: string
          reason: string | null
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          id?: string
          is_active?: boolean
          patient_id: string
          precaution_type: string
          reason?: string | null
          start_date?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          id?: string
          is_active?: boolean
          patient_id?: string
          precaution_type?: string
          reason?: string | null
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "precautions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name: string
          id?: string
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      protocol_ai_questions: {
        Row: {
          answer: string | null
          created_at: string
          hospital_id: string
          id: string
          question: string
          source_protocol_ids: string[] | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          created_at?: string
          hospital_id: string
          id?: string
          question: string
          source_protocol_ids?: string[] | null
          user_id?: string | null
        }
        Update: {
          answer?: string | null
          created_at?: string
          hospital_id?: string
          id?: string
          question?: string
          source_protocol_ids?: string[] | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "protocol_ai_questions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "protocol_ai_questions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      protocol_categories: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          hospital_id: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          hospital_id: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          hospital_id?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "protocol_categories_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "protocol_categories_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      protocol_document_chunks: {
        Row: {
          chunk_index: number
          content: string
          created_at: string
          embedding: string | null
          hospital_id: string
          id: string
          page_number: number | null
          protocol_id: string
          token_count: number | null
        }
        ComputedFields: never
        Insert: {
          chunk_index: number
          content: string
          created_at?: string
          embedding?: string | null
          hospital_id: string
          id?: string
          page_number?: number | null
          protocol_id: string
          token_count?: number | null
        }
        Update: {
          chunk_index?: number
          content?: string
          created_at?: string
          embedding?: string | null
          hospital_id?: string
          id?: string
          page_number?: number | null
          protocol_id?: string
          token_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "protocol_document_chunks_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "protocol_document_chunks_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "protocol_document_chunks_protocol_id_fkey"
            columns: ["protocol_id"]
            isOneToOne: false
            referencedRelation: "protocol_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      protocol_documents: {
        Row: {
          ai_enabled: boolean
          category_id: string | null
          created_at: string
          description: string | null
          document_code: string | null
          expiration_date: string | null
          extracted_text: string | null
          extraction_error: string | null
          extraction_status: string
          file_mime_type: string | null
          file_name: string
          file_path: string
          file_size: number | null
          hospital_id: string
          id: string
          issue_date: string | null
          page_count: number | null
          protocol_type: string | null
          responsible_name: string | null
          responsible_role: string | null
          review_date: string | null
          sector: string | null
          status: string
          tags: string[] | null
          title: string
          updated_at: string
          uploaded_by: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          ai_enabled?: boolean
          category_id?: string | null
          created_at?: string
          description?: string | null
          document_code?: string | null
          expiration_date?: string | null
          extracted_text?: string | null
          extraction_error?: string | null
          extraction_status?: string
          file_mime_type?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          hospital_id: string
          id?: string
          issue_date?: string | null
          page_count?: number | null
          protocol_type?: string | null
          responsible_name?: string | null
          responsible_role?: string | null
          review_date?: string | null
          sector?: string | null
          status?: string
          tags?: string[] | null
          title: string
          updated_at?: string
          uploaded_by?: string | null
          version?: string | null
        }
        Update: {
          ai_enabled?: boolean
          category_id?: string | null
          created_at?: string
          description?: string | null
          document_code?: string | null
          expiration_date?: string | null
          extracted_text?: string | null
          extraction_error?: string | null
          extraction_status?: string
          file_mime_type?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          hospital_id?: string
          id?: string
          issue_date?: string | null
          page_count?: number | null
          protocol_type?: string | null
          responsible_name?: string | null
          responsible_role?: string | null
          review_date?: string | null
          sector?: string | null
          status?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
          uploaded_by?: string | null
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "protocol_documents_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "protocol_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "protocol_documents_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "protocol_documents_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          id: string
          permission_key: string
          role_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          permission_key: string
          role_id: string
        }
        Update: {
          created_at?: string
          id?: string
          permission_key?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_key_fkey"
            columns: ["permission_key"]
            isOneToOne: false
            referencedRelation: "permission_catalog"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "hospital_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      scih_action_plans: {
        Row: {
          created_at: string
          hospital_id: string
          how: string | null
          how_much: string | null
          id: string
          nc_id: string | null
          status: string
          updated_at: string
          what: string
          when_date: string | null
          where_sector: string | null
          who: string | null
          why: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id: string
          how?: string | null
          how_much?: string | null
          id?: string
          nc_id?: string | null
          status?: string
          updated_at?: string
          what: string
          when_date?: string | null
          where_sector?: string | null
          who?: string | null
          why?: string | null
        }
        Update: {
          created_at?: string
          hospital_id?: string
          how?: string | null
          how_much?: string | null
          id?: string
          nc_id?: string | null
          status?: string
          updated_at?: string
          what?: string
          when_date?: string | null
          where_sector?: string | null
          who?: string | null
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scih_action_plans_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scih_action_plans_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scih_action_plans_nc_id_fkey"
            columns: ["nc_id"]
            isOneToOne: false
            referencedRelation: "scih_ncs"
            referencedColumns: ["id"]
          },
        ]
      }
      scih_audit_schedules: {
        Row: {
          audit_type: string | null
          completed: boolean | null
          created_at: string
          hospital_id: string
          id: string
          planned_date: string
          responsible: string | null
          sector_key: string
        }
        ComputedFields: never
        Insert: {
          audit_type?: string | null
          completed?: boolean | null
          created_at?: string
          hospital_id: string
          id?: string
          planned_date: string
          responsible?: string | null
          sector_key: string
        }
        Update: {
          audit_type?: string | null
          completed?: boolean | null
          created_at?: string
          hospital_id?: string
          id?: string
          planned_date?: string
          responsible?: string | null
          sector_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "scih_audit_schedules_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scih_audit_schedules_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      scih_iras_indicators: {
        Row: {
          cases: number
          created_at: string
          denominator: number
          hospital_id: string
          id: string
          indicator_type: string
          observations: string | null
          period: string | null
          sector: string | null
        }
        ComputedFields: never
        Insert: {
          cases?: number
          created_at?: string
          denominator?: number
          hospital_id: string
          id?: string
          indicator_type: string
          observations?: string | null
          period?: string | null
          sector?: string | null
        }
        Update: {
          cases?: number
          created_at?: string
          denominator?: number
          hospital_id?: string
          id?: string
          indicator_type?: string
          observations?: string | null
          period?: string | null
          sector?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scih_iras_indicators_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scih_iras_indicators_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      scih_kanban_cards: {
        Row: {
          card_order: number | null
          column_id: string
          created_at: string
          deadline: string | null
          hospital_id: string
          id: string
          priority: string | null
          sector: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          card_order?: number | null
          column_id?: string
          created_at?: string
          deadline?: string | null
          hospital_id: string
          id?: string
          priority?: string | null
          sector?: string | null
          title: string
        }
        Update: {
          card_order?: number | null
          column_id?: string
          created_at?: string
          deadline?: string | null
          hospital_id?: string
          id?: string
          priority?: string | null
          sector?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "scih_kanban_cards_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scih_kanban_cards_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      scih_module_data: {
        Row: {
          data: NonNullable<Json>
          hospital_id: string
          id: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          hospital_id: string
          id?: string
          updated_at?: string | null
        }
        Update: {
          data?: NonNullable<Json>
          hospital_id?: string
          id?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      scih_nc_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          nc_id: string
          observation: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          nc_id: string
          observation?: string | null
          status: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          nc_id?: string
          observation?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "scih_nc_history_nc_id_fkey"
            columns: ["nc_id"]
            isOneToOne: false
            referencedRelation: "scih_ncs"
            referencedColumns: ["id"]
          },
        ]
      }
      scih_ncs: {
        Row: {
          audit_date: string | null
          audit_id: string | null
          created_at: string
          hospital_id: string
          id: string
          observation: string | null
          question: string
          sector_key: string
          sector_name: string
          severity: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audit_date?: string | null
          audit_id?: string | null
          created_at?: string
          hospital_id: string
          id?: string
          observation?: string | null
          question: string
          sector_key: string
          sector_name: string
          severity?: string
          status?: string
          updated_at?: string
        }
        Update: {
          audit_date?: string | null
          audit_id?: string | null
          created_at?: string
          hospital_id?: string
          id?: string
          observation?: string | null
          question?: string
          sector_key?: string
          sector_name?: string
          severity?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scih_ncs_audit_id_fkey"
            columns: ["audit_id"]
            isOneToOne: false
            referencedRelation: "scih_sector_audits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scih_ncs_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scih_ncs_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      scih_risk_items: {
        Row: {
          contingency_plan: string | null
          created_at: string
          description: string
          hospital_id: string
          id: string
          impact: number
          probability: number
          sector: string | null
        }
        ComputedFields: never
        Insert: {
          contingency_plan?: string | null
          created_at?: string
          description: string
          hospital_id: string
          id?: string
          impact: number
          probability: number
          sector?: string | null
        }
        Update: {
          contingency_plan?: string | null
          created_at?: string
          description?: string
          hospital_id?: string
          id?: string
          impact?: number
          probability?: number
          sector?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scih_risk_items_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scih_risk_items_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      scih_sector_audits: {
        Row: {
          audit_date: string
          audit_time: string | null
          audit_type: string
          auditor_id: string | null
          auditor_name: string | null
          compliance_rate: number | null
          compliant_items: number
          created_at: string
          hospital_id: string
          id: string
          na_items: number
          nc_items: number
          observations: string | null
          partial_items: number
          participants: string | null
          responsible_name: string | null
          sector_key: string
          sector_name: string
          total_items: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audit_date?: string
          audit_time?: string | null
          audit_type?: string
          auditor_id?: string | null
          auditor_name?: string | null
          compliance_rate?: number | null
          compliant_items?: number
          created_at?: string
          hospital_id: string
          id?: string
          na_items?: number
          nc_items?: number
          observations?: string | null
          partial_items?: number
          participants?: string | null
          responsible_name?: string | null
          sector_key: string
          sector_name: string
          total_items?: number
          updated_at?: string
        }
        Update: {
          audit_date?: string
          audit_time?: string | null
          audit_type?: string
          auditor_id?: string | null
          auditor_name?: string | null
          compliance_rate?: number | null
          compliant_items?: number
          created_at?: string
          hospital_id?: string
          id?: string
          na_items?: number
          nc_items?: number
          observations?: string | null
          partial_items?: number
          participants?: string | null
          responsible_name?: string | null
          sector_key?: string
          sector_name?: string
          total_items?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scih_sector_audits_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scih_sector_audits_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      scih_sector_responses: {
        Row: {
          audit_id: string
          created_at: string
          group_name: string
          id: string
          item_index: number
          observation: string | null
          question: string
          response: string | null
        }
        ComputedFields: never
        Insert: {
          audit_id: string
          created_at?: string
          group_name: string
          id?: string
          item_index: number
          observation?: string | null
          question: string
          response?: string | null
        }
        Update: {
          audit_id?: string
          created_at?: string
          group_name?: string
          id?: string
          item_index?: number
          observation?: string | null
          question?: string
          response?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scih_sector_responses_audit_id_fkey"
            columns: ["audit_id"]
            isOneToOne: false
            referencedRelation: "scih_sector_audits"
            referencedColumns: ["id"]
          },
        ]
      }
      scih_swot_items: {
        Row: {
          created_at: string
          hospital_id: string
          id: string
          quadrant: string
          sector_key: string
          text: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id: string
          id?: string
          quadrant: string
          sector_key: string
          text: string
        }
        Update: {
          created_at?: string
          hospital_id?: string
          id?: string
          quadrant?: string
          sector_key?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "scih_swot_items_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scih_swot_items_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      sector_types: {
        Row: {
          created_at: string
          hospital_id: string
          id: string
          label: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id: string
          id?: string
          label: string
          value: string
        }
        Update: {
          created_at?: string
          hospital_id?: string
          id?: string
          label?: string
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "sector_types_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sector_types_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      sectors: {
        Row: {
          bed_count: number | null
          created_at: string
          hospital_id: string
          id: string
          is_active: boolean
          name: string
          type: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bed_count?: number | null
          created_at?: string
          hospital_id: string
          id?: string
          is_active?: boolean
          name: string
          type?: string | null
          updated_at?: string
        }
        Update: {
          bed_count?: number | null
          created_at?: string
          hospital_id?: string
          id?: string
          is_active?: boolean
          name?: string
          type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sectors_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sectors_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      user_direct_permissions: {
        Row: {
          created_at: string
          granted: boolean
          granted_by: string | null
          hospital_id: string
          id: string
          permission_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted?: boolean
          granted_by?: string | null
          hospital_id: string
          id?: string
          permission_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted?: boolean
          granted_by?: string | null
          hospital_id?: string
          id?: string
          permission_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_direct_permissions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_direct_permissions_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_direct_permissions_permission_key_fkey"
            columns: ["permission_key"]
            isOneToOne: false
            referencedRelation: "permission_catalog"
            referencedColumns: ["key"]
          },
        ]
      }
      user_hospital_roles: {
        Row: {
          created_at: string
          hospital_id: string
          id: string
          is_active: boolean
          is_admin: boolean
          role_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hospital_id: string
          id?: string
          is_active?: boolean
          is_admin?: boolean
          role_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          hospital_id?: string
          id?: string
          is_active?: boolean
          is_admin?: boolean
          role_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_hospital_roles_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_hospital_roles_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_hospital_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "hospital_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          description: string | null
          hospital_id: string | null
          id: string
          is_system: boolean
          role: Database["public"]["Enums"]["app_role"]
          slug: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          hospital_id?: string | null
          id?: string
          is_system?: boolean
          role: Database["public"]["Enums"]["app_role"]
          slug?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          description?: string | null
          hospital_id?: string | null
          id?: string
          is_system?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          slug?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      hospitals_summary: {
        Row: {
          bed_count: number | null
          city: string | null
          created_at: string | null
          id: string | null
          name: string | null
          state: string | null
          status: Database["public"]["Enums"]["hospital_status"] | null
          type: string | null
        }
        ComputedFields: never
        Insert: {
          bed_count?: number | null
          city?: string | null
          created_at?: string | null
          id?: string | null
          name?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["hospital_status"] | null
          type?: string | null
        }
        Update: {
          bed_count?: number | null
          city?: string | null
          created_at?: string | null
          id?: string | null
          name?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["hospital_status"] | null
          type?: string | null
        }
        Relationships: []
      }
      managed_users_view: {
        Row: {
          email: string | null
          full_name: string | null
          hospital_id: string | null
          is_active: boolean | null
          is_admin: boolean | null
          role_id: string | null
          role_name: string | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "hospital_users_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_users_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hospital_users_user_id_profiles_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "user_hospital_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "hospital_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_indicadores_padronizados: {
        Row: {
          admissoes: number | null
          altas: number | null
          ano: number | null
          atb: number | null
          created_at: string | null
          cvc_dia: number | null
          data_vigilancia: string | null
          densidade_ipcsl: number | null
          densidade_iras: number | null
          densidade_itu_svd: number | null
          densidade_pav: number | null
          hospital_id: string | null
          hospital_nome: string | null
          id: string | null
          ipcsl: number | null
          iras: number | null
          iras_importadas: number | null
          is_duplicata: boolean | null
          itu_svd: number | null
          letalidade_global_pct: number | null
          letalidade_iras_pct: number | null
          mes: string | null
          mes_num: number | null
          obitos: number | null
          obitos_infeccao: number | null
          paciente_dia: number | null
          paciente_exposto: number | null
          pav: number | null
          periodo: string | null
          registrado_taxa_atb: number | null
          registrado_taxa_ih_campo: number | null
          registrado_taxa_saidas: number | null
          registrado_tmp: number | null
          saidas: number | null
          serie_comparavel_tmp: boolean | null
          setor: string | null
          svd_dia: number | null
          taxa_atb_por_paciente_dia: number | null
          taxa_atb_por_paciente_exposto: number | null
          taxa_ih_pct: number | null
          tmp_dias: number | null
          updated_at: string | null
          versao_calculo_atb: string | null
          versao_calculo_tmp: string | null
          versao_registro: number | null
          vm_dia: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "indicadores_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "indicadores_records_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_microbiologia_setor: {
        Row: {
          ano: number | null
          carbapenemase: string | null
          carbapenemase_confirmada: boolean | null
          carbapenemase_nao_preenchida: boolean | null
          carbapenemase_type: string | null
          collection_date: string | null
          esbl: string | null
          esbl_confirmada: boolean | null
          esbl_nao_preenchida: boolean | null
          hospital_id: string | null
          hospital_nome: string | null
          id: string | null
          marcador_mdr: boolean | null
          mes_num: number | null
          organism: string | null
          periodo: string | null
          result_date: string | null
          sample_category: string | null
          sample_material: string | null
          sample_type: string | null
          sem_paciente_vinculado: boolean | null
          setor: string | null
          setor_original: string | null
          tipo_amostra: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lab_results_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_results_hospital_id_fkey"
            columns: ["hospital_id"]
            isOneToOne: false
            referencedRelation: "hospitals_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      vw_qualidade_dado: {
        Row: {
          data_referencia: string | null
          detalhe: string | null
          hospital_id: string | null
          pendencia: string | null
          registro_id: string | null
          severidade: string | null
          tabela: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      dashboard_audit_summary: {
        Args: { p_hospital_id: string }
        Returns: Json
      }
      diagnosis_ack_alert: { Args: { p_alert: string }; Returns: undefined }
      diagnosis_allowed_mime: { Args: { p_mime: string }; Returns: boolean }
      diagnosis_can: {
        Args: {
          p_cycle?: string
          p_cycle_sector?: string
          p_hospital: string
          p_perm: string
        }
        Returns: boolean
      }
      diagnosis_can_template: {
        Args: { p_manage: boolean; p_template: string }
        Returns: boolean
      }
      diagnosis_can_view_sector: {
        Args: { p_cycle: string; p_cycle_sector: string; p_hospital: string }
        Returns: boolean
      }
      diagnosis_copy_template: {
        Args: { p_hospital: string; p_template: string }
        Returns: string
      }
      diagnosis_create_cycle: { Args: { p: Json }; Returns: string }
      diagnosis_generate_items: { Args: { p_cycle: string }; Returns: Json }
      diagnosis_hospital_people: {
        Args: { p_hospital: string }
        Returns: {
          email: string
          full_name: string
          user_id: string
        }[]
      }
      diagnosis_import_template: {
        Args: { p_hospital?: string; p_payload: Json; p_publish?: boolean }
        Returns: Json
      }
      diagnosis_install_module: {
        Args: { p_hospital: string }
        Returns: string
      }
      diagnosis_is_admin: { Args: { p_hospital: string }; Returns: boolean }
      diagnosis_is_member: { Args: { p_hospital: string }; Returns: boolean }
      diagnosis_json_text_array: { Args: { p: Json }; Returns: string[] }
      diagnosis_metrics: {
        Args: { p_cycle: string; p_filters?: Json }
        Returns: Json
      }
      diagnosis_my_access: {
        Args: { p_cycle?: string; p_hospital: string }
        Returns: Json
      }
      diagnosis_priority: {
        Args: { p_immediate: boolean; p_npr: number }
        Returns: string
      }
      diagnosis_refresh_overdue_alerts: {
        Args: { p_cycle: string }
        Returns: number
      }
      diagnosis_refresh_sector_status: {
        Args: { p_cycle_sector: string }
        Returns: undefined
      }
      diagnosis_register_evidence: { Args: { p: Json }; Returns: Json }
      diagnosis_review_batch_approve: {
        Args: { p_ids: string[] }
        Returns: Json
      }
      diagnosis_review_response: { Args: { p: Json }; Returns: Json }
      diagnosis_role_grants: { Args: { p_role: string }; Returns: string[] }
      diagnosis_rule_applies: {
        Args: {
          p_criticality: string
          p_cycle_shifts: string[]
          p_env_class: string
          p_environment_type: string
          p_macrogroup: string
          p_rule: Json
          p_sector_code: string
          p_services: string[]
          p_tags: string[]
        }
        Returns: boolean
      }
      diagnosis_rule_layer: { Args: { p_rule: Json }; Returns: string }
      diagnosis_save_response: { Args: { p: Json }; Returns: Json }
      diagnosis_set_cycle_status: {
        Args: { p_cycle: string; p_note?: string; p_status: string }
        Returns: Json
      }
      diagnosis_set_template_status: {
        Args: { p_status: string; p_template: string }
        Returns: undefined
      }
      diagnosis_storage_can: {
        Args: { p_name: string; p_write: boolean }
        Returns: boolean
      }
      diagnosis_submit_sector: {
        Args: { p_cycle_sector: string }
        Returns: Json
      }
      diagnosis_update_evidence: {
        Args: { p_action: string; p_evidence: string }
        Returns: undefined
      }
      diagnosis_validate_sector: { Args: { p: Json }; Returns: Json }
      diagnosis_via_rpc: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_calcular_indicadores: { Args: { p_inputs: Json }; Returns: Json }
      fn_setor_canonico: { Args: { p_setor: string }; Returns: string }
      gamificacao_eventos: {
        Args: {
          p_fim: string
          p_hospital: string
          p_inicio: string
          p_usuario?: string
        }
        Returns: Json
      }
      get_primary_admin_hospital_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_user_hospital_ids: { Args: { _user_id: string }; Returns: string[] }
      has_any_super_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_hospital_admin: { Args: { p_hospital_id: string }; Returns: boolean }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      match_protocol_chunks: {
        Args: {
          match_count?: number
          match_hospital_id: string
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          content: string
          id: string
          page_number: number
          protocol_id: string
          similarity: number
          title: string
        }[]
      }
      normalize_sector_name: { Args: { p_name: string }; Returns: string }
      trigger_monthly_antibiogram_reports: {
        Args: { _api_key: string; _function_url: string }
        Returns: undefined
      }
      user_has_hospital: { Args: { p_hospital_id: string }; Returns: boolean }
      user_has_permission: {
        Args: {
          target_hospital_id: string
          target_permission: string
          target_user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      alert_severity: "low" | "medium" | "high" | "critical"
      alert_status: "active" | "acknowledged" | "resolved" | "dismissed"
      app_role:
        | "super_admin"
        | "hospital_admin"
        | "nurse_ccih"
        | "doctor"
        | "lab_tech"
        | "viewer"
        | "doctor_scih"
        | "nurse_tech_scih"
        | "biologist"
        | "administrative"
        | "nurse_tech_nvh"
        | "coordinator_nvh"
      audit_item_status:
        | "compliant"
        | "non_compliant"
        | "not_applicable"
        | "not_evaluated"
      audit_type:
        | "bundles"
        | "hand_hygiene"
        | "infection_control"
        | "dispenser"
        | "cti_infrastructure"
        | "antibiogram"
        | "precaution"
        | "hand_hygiene_consumption"
        | "construction_renovation"
      case_status:
        | "open"
        | "investigating"
        | "confirmed"
        | "discarded"
        | "closed"
      device_type: "cvc" | "svu" | "vm" | "other"
      hospital_status: "active" | "inactive" | "pending"
      lab_result_status: "pending" | "partial" | "completed"
      patient_status: "active" | "discharged" | "transferred" | "deceased"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      alert_severity: ["low", "medium", "high", "critical"],
      alert_status: ["active", "acknowledged", "resolved", "dismissed"],
      app_role: [
        "super_admin",
        "hospital_admin",
        "nurse_ccih",
        "doctor",
        "lab_tech",
        "viewer",
        "doctor_scih",
        "nurse_tech_scih",
        "biologist",
        "administrative",
        "nurse_tech_nvh",
        "coordinator_nvh",
      ],
      audit_item_status: [
        "compliant",
        "non_compliant",
        "not_applicable",
        "not_evaluated",
      ],
      audit_type: [
        "bundles",
        "hand_hygiene",
        "infection_control",
        "dispenser",
        "cti_infrastructure",
        "antibiogram",
        "precaution",
        "hand_hygiene_consumption",
        "construction_renovation",
      ],
      case_status: [
        "open",
        "investigating",
        "confirmed",
        "discarded",
        "closed",
      ],
      device_type: ["cvc", "svu", "vm", "other"],
      hospital_status: ["active", "inactive", "pending"],
      lab_result_status: ["pending", "partial", "completed"],
      patient_status: ["active", "discharged", "transferred", "deceased"],
    },
  },
} as const
