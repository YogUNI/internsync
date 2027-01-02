
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "applications": {
                  Row: {
                    "created_at": string,"deadline": string | null,"id": string,"notes": string | null,"posting_id": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deadline"?: string | null,"id"?: string,"notes"?: string | null,"posting_id": string,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"deadline"?: string | null,"id"?: string,"notes"?: string | null,"posting_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "applications_posting_id_fkey"
      columns: ["posting_id"]
isOneToOne: false
      referencedRelation: "postings"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"created_at": string,"id": number,"meta": NonNullable<Json>,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"id"?: never,"meta"?: NonNullable<Json>,"user_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"id"?: never,"meta"?: NonNullable<Json>,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"consents": {
                  Row: {
                    "created_at": string,"granted": boolean,"id": string,"policy_version": string,"purpose": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted": boolean,"id"?: string,"policy_version": string,"purpose": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"granted"?: boolean,"id"?: string,"policy_version"?: string,"purpose"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"eligibility_runs": {
                  Row: {
                    "created_at": string,"engine_version": string,"id": string,"posting_id": string,"profile_snapshot": NonNullable<Json>,"result": NonNullable<Json>,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"engine_version": string,"id"?: string,"posting_id": string,"profile_snapshot": NonNullable<Json>,"result": NonNullable<Json>,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"engine_version"?: string,"id"?: string,"posting_id"?: string,"profile_snapshot"?: NonNullable<Json>,"result"?: NonNullable<Json>,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "eligibility_runs_posting_id_fkey"
      columns: ["posting_id"]
isOneToOne: false
      referencedRelation: "postings"
      referencedColumns: ["id"]
    }
                  ]
                },"extraction_corrections": {
                  Row: {
                    "created_at": string,"extraction_id": string,"field": string,"id": string,"new_value": Json | null,"old_value": Json | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"extraction_id": string,"field": string,"id"?: string,"new_value"?: Json | null,"old_value"?: Json | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"extraction_id"?: string,"field"?: string,"id"?: string,"new_value"?: Json | null,"old_value"?: Json | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "extraction_corrections_extraction_id_fkey"
      columns: ["extraction_id"]
isOneToOne: false
      referencedRelation: "extractions"
      referencedColumns: ["id"]
    }
                  ]
                },"extractions": {
                  Row: {
                    "cost_usd": number,"created_at": string,"doc_kind": string,"error_code": string | null,"id": string,"latency_ms": number | null,"pipeline_version": string,"result": Json | null,"source_ref": string | null,"source_type": string,"status": string,"text_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_usd"?: number,"created_at"?: string,"doc_kind"?: string,"error_code"?: string | null,"id"?: string,"latency_ms"?: number | null,"pipeline_version": string,"result"?: Json | null,"source_ref"?: string | null,"source_type": string,"status": string,"text_hash": string,"user_id": string
                  }
                  Update: {
                    "cost_usd"?: number,"created_at"?: string,"doc_kind"?: string,"error_code"?: string | null,"id"?: string,"latency_ms"?: number | null,"pipeline_version"?: string,"result"?: Json | null,"source_ref"?: string | null,"source_type"?: string,"status"?: string,"text_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"feedback": {
                  Row: {
                    "created_at": string,"helpful": boolean,"id": string,"note": string | null,"target_id": string,"target_type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"helpful": boolean,"id"?: string,"note"?: string | null,"target_id": string,"target_type": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"helpful"?: boolean,"id"?: string,"note"?: string | null,"target_id"?: string,"target_type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"llm_usage": {
                  Row: {
                    "cost_usd": number,"created_at": string,"id": number,"input_tokens": number,"kind": string,"model": string,"output_tokens": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_usd"?: number,"created_at"?: string,"id"?: never,"input_tokens"?: number,"kind": string,"model": string,"output_tokens"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "cost_usd"?: number,"created_at"?: string,"id"?: never,"input_tokens"?: number,"kind"?: string,"model"?: string,"output_tokens"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"opportunity_feed": {
                  Row: {
                    "company": string,"created_at": string,"deadline": string | null,"description": string,"domain": string,"duration_months": number | null,"expires_at": string | null,"id": string,"is_active": boolean,"location": string,"majors": (string)[],"min_gpa": number | null,"min_semester": number | null,"program_type": string,"required_documents": (string)[],"skills": (string)[],"slug": string,"source_platform": string,"source_type": string,"source_url": string | null,"title": string,"updated_at": string,"work_mode": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company": string,"created_at"?: string,"deadline"?: string | null,"description": string,"domain": string,"duration_months"?: number | null,"expires_at"?: string | null,"id"?: string,"is_active"?: boolean,"location"?: string,"majors"?: (string)[],"min_gpa"?: number | null,"min_semester"?: number | null,"program_type"?: string,"required_documents"?: (string)[],"skills"?: (string)[],"slug": string,"source_platform": string,"source_type": string,"source_url"?: string | null,"title": string,"updated_at"?: string,"work_mode"?: string
                  }
                  Update: {
                    "company"?: string,"created_at"?: string,"deadline"?: string | null,"description"?: string,"domain"?: string,"duration_months"?: number | null,"expires_at"?: string | null,"id"?: string,"is_active"?: boolean,"location"?: string,"majors"?: (string)[],"min_gpa"?: number | null,"min_semester"?: number | null,"program_type"?: string,"required_documents"?: (string)[],"skills"?: (string)[],"slug"?: string,"source_platform"?: string,"source_type"?: string,"source_url"?: string | null,"title"?: string,"updated_at"?: string,"work_mode"?: string
                  }
                  Relationships: [
                    
                  ]
                },"opportunity_search_cache": {
                  Row: {
                    "created_at": string,"expires_at": string,"id": string,"items": Json,"provider": string,"query_hash": string,"query_text": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at": string,"id"?: string,"items"?: Json,"provider"?: string,"query_hash": string,"query_text": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"id"?: string,"items"?: Json,"provider"?: string,"query_hash"?: string,"query_text"?: string
                  }
                  Relationships: [
                    
                  ]
                },"portfolios": {
                  Row: {
                    "accent_theme": string,"availability_label": string | null,"avatar_data_url": string | null,"bio": string,"created_at": string,"custom_blocks": Json,"display_name": string,"education": Json,"experiences": Json,"headline": string,"id": string,"is_published": boolean,"layout_config": Json,"location": string | null,"privacy_flags": Json,"projects": Json,"public_contacts": Json,"skills": (string)[],"slug": string,"template_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accent_theme"?: string,"availability_label"?: string | null,"avatar_data_url"?: string | null,"bio"?: string,"created_at"?: string,"custom_blocks"?: Json,"display_name"?: string,"education"?: Json,"experiences"?: Json,"headline"?: string,"id"?: string,"is_published"?: boolean,"layout_config"?: Json,"location"?: string | null,"privacy_flags"?: Json,"projects"?: Json,"public_contacts"?: Json,"skills"?: (string)[],"slug": string,"template_id"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "accent_theme"?: string,"availability_label"?: string | null,"avatar_data_url"?: string | null,"bio"?: string,"created_at"?: string,"custom_blocks"?: Json,"display_name"?: string,"education"?: Json,"experiences"?: Json,"headline"?: string,"id"?: string,"is_published"?: boolean,"layout_config"?: Json,"location"?: string | null,"privacy_flags"?: Json,"projects"?: Json,"public_contacts"?: Json,"skills"?: (string)[],"slug"?: string,"template_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"postings": {
                  Row: {
                    "archived": boolean,"company": string | null,"confirmed_at": string,"deadline": string | null,"extraction_id": string | null,"id": string,"job_type": string | null,"requirements": NonNullable<Json>,"source_text": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"company"?: string | null,"confirmed_at"?: string,"deadline"?: string | null,"extraction_id"?: string | null,"id"?: string,"job_type"?: string | null,"requirements": NonNullable<Json>,"source_text"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "archived"?: boolean,"company"?: string | null,"confirmed_at"?: string,"deadline"?: string | null,"extraction_id"?: string | null,"id"?: string,"job_type"?: string | null,"requirements"?: NonNullable<Json>,"source_text"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "postings_extraction_id_fkey"
      columns: ["extraction_id"]
isOneToOne: false
      referencedRelation: "extractions"
      referencedColumns: ["id"]
    }
                  ]
                },"practice_sessions": {
                  Row: {
                    "ended_at": string | null,"id": string,"posting_id": string | null,"scenario": string,"started_at": string,"style": string,"summary": Json | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ended_at"?: string | null,"id"?: string,"posting_id"?: string | null,"scenario": string,"started_at"?: string,"style"?: string,"summary"?: Json | null,"user_id": string
                  }
                  Update: {
                    "ended_at"?: string | null,"id"?: string,"posting_id"?: string | null,"scenario"?: string,"started_at"?: string,"style"?: string,"summary"?: Json | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "practice_sessions_posting_id_fkey"
      columns: ["posting_id"]
isOneToOne: false
      referencedRelation: "postings"
      referencedColumns: ["id"]
    }
                  ]
                },"practice_turns": {
                  Row: {
                    "created_at": string,"id": string,"metrics": Json | null,"role": string,"session_id": string,"text": string,"turn_index": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"metrics"?: Json | null,"role": string,"session_id": string,"text": string,"turn_index": number,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"metrics"?: Json | null,"role"?: string,"session_id"?: string,"text"?: string,"turn_index"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "practice_turns_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "practice_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"documents_owned": (string)[],"experiences": Json,"final_year": boolean,"gpa": number | null,"interests": (string)[],"program_name": string | null,"semester": number | null,"skills": (string)[],"university_name": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"documents_owned"?: (string)[],"experiences"?: Json,"final_year"?: boolean,"gpa"?: number | null,"interests"?: (string)[],"program_name"?: string | null,"semester"?: number | null,"skills"?: (string)[],"university_name"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"documents_owned"?: (string)[],"experiences"?: Json,"final_year"?: boolean,"gpa"?: number | null,"interests"?: (string)[],"program_name"?: string | null,"semester"?: number | null,"skills"?: (string)[],"university_name"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reminders": {
                  Row: {
                    "application_id": string,"error": string | null,"id": string,"kind": string,"send_on": string,"sent_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id": string,"error"?: string | null,"id"?: string,"kind": string,"send_on": string,"sent_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "application_id"?: string,"error"?: string | null,"id"?: string,"kind"?: string,"send_on"?: string,"sent_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reminders_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "applications"
      referencedColumns: ["id"]
    }
                  ]
                },"site_announcements": {
                  Row: {
                    "body": string,"created_at": string,"cta_href": string | null,"cta_label": string | null,"ends_at": string | null,"id": string,"is_active": boolean,"starts_at": string,"title": string,"tone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"cta_href"?: string | null,"cta_label"?: string | null,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"starts_at"?: string,"title": string,"tone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"cta_href"?: string | null,"cta_label"?: string | null,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"starts_at"?: string,"title"?: string,"tone"?: string,"updated_at"?: string
                  }
                  Relationships: []
                },"tasks": {
                  Row: {
                    "application_id": string,"created_at": string,"description": string | null,"due_date": string | null,"id": string,"sort_order": number,"source": string,"status": string,"template_key": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id": string,"created_at"?: string,"description"?: string | null,"due_date"?: string | null,"id"?: string,"sort_order"?: number,"source"?: string,"status"?: string,"template_key"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "application_id"?: string,"created_at"?: string,"description"?: string | null,"due_date"?: string | null,"id"?: string,"sort_order"?: number,"source"?: string,"status"?: string,"template_key"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "applications"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            get_published_portfolio_by_slug: {
              Args: {
                p_slug: string
              }
              Returns: Json | null
            }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
