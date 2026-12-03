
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
            "calendar_categories": {
                  Row: {
                    "color": string,"created_at": string,"family_id": string,"id": string,"key": string | null,"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color": string,"created_at"?: string,"family_id": string,"id"?: string,"key"?: string | null,"name": string,"sort"?: number
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"family_id"?: string,"id"?: string,"key"?: string | null,"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_categories_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_event_comments": {
                  Row: {
                    "author_member_id": string | null,"body": string,"created_at": string,"event_id": string,"family_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_member_id"?: string | null,"body": string,"created_at"?: string,"event_id": string,"family_id": string,"id"?: string
                  }
                  Update: {
                    "author_member_id"?: string | null,"body"?: string,"created_at"?: string,"event_id"?: string,"family_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_event_comments_author_member_id_fkey"
      columns: ["author_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_event_comments_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_event_comments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_event_members": {
                  Row: {
                    "event_id": string,"family_id": string,"member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"family_id": string,"member_id": string
                  }
                  Update: {
                    "event_id"?: string,"family_id"?: string,"member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_event_members_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_event_members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_event_members_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_events": {
                  Row: {
                    "all_day": boolean,"category_id": string | null,"color": string | null,"created_at": string,"created_by": string | null,"description": string | null,"dropoff_member_id": string | null,"ends_at": string,"external_uid": string | null,"family_id": string,"id": string,"location": string | null,"pickup_member_id": string | null,"recurrence_date": string | null,"recurrence_exceptions": (string)[],"recurrence_parent_id": string | null,"recurrence_rule": string | null,"recurrence_until": string | null,"reminder_minutes": (number)[],"source": string,"starts_at": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"category_id"?: string | null,"color"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"dropoff_member_id"?: string | null,"ends_at": string,"external_uid"?: string | null,"family_id": string,"id"?: string,"location"?: string | null,"pickup_member_id"?: string | null,"recurrence_date"?: string | null,"recurrence_exceptions"?: (string)[],"recurrence_parent_id"?: string | null,"recurrence_rule"?: string | null,"recurrence_until"?: string | null,"reminder_minutes"?: (number)[],"source"?: string,"starts_at": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "all_day"?: boolean,"category_id"?: string | null,"color"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"dropoff_member_id"?: string | null,"ends_at"?: string,"external_uid"?: string | null,"family_id"?: string,"id"?: string,"location"?: string | null,"pickup_member_id"?: string | null,"recurrence_date"?: string | null,"recurrence_exceptions"?: (string)[],"recurrence_parent_id"?: string | null,"recurrence_rule"?: string | null,"recurrence_until"?: string | null,"reminder_minutes"?: (number)[],"source"?: string,"starts_at"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_events_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "calendar_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_dropoff_member_id_fkey"
      columns: ["dropoff_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_pickup_member_id_fkey"
      columns: ["pickup_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_recurrence_parent_id_fkey"
      columns: ["recurrence_parent_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_layouts": {
                  Row: {
                    "family_id": string,"tiles": NonNullable<Json>,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "family_id": string,"tiles"?: NonNullable<Json>,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "family_id"?: string,"tiles"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_layouts_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"families": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"latitude": number | null,"locale": string,"location_name": string | null,"longitude": number | null,"name": string,"state_code": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"latitude"?: number | null,"locale"?: string,"location_name"?: string | null,"longitude"?: number | null,"name": string,"state_code"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"latitude"?: number | null,"locale"?: string,"location_name"?: string | null,"longitude"?: number | null,"name"?: string,"state_code"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"family_invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"code": string,"created_at": string,"created_by": string | null,"expires_at": string,"family_id": string,"id": string,"member_id": string | null,"role": Database["public"]['Enums']["family_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"family_id": string,"id"?: string,"member_id"?: string | null,"role"?: Database["public"]['Enums']["family_role"]
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"family_id"?: string,"id"?: string,"member_id"?: string | null,"role"?: Database["public"]['Enums']["family_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_invitations_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "family_invitations_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"family_members": {
                  Row: {
                    "birthday": string | null,"color": string,"created_at": string,"display_name": string,"family_id": string,"id": string,"is_active": boolean,"role": Database["public"]['Enums']["family_role"],"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "birthday"?: string | null,"color"?: string,"created_at"?: string,"display_name": string,"family_id": string,"id"?: string,"is_active"?: boolean,"role"?: Database["public"]['Enums']["family_role"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "birthday"?: string | null,"color"?: string,"created_at"?: string,"display_name"?: string,"family_id"?: string,"id"?: string,"is_active"?: boolean,"role"?: Database["public"]['Enums']["family_role"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"family_role_permissions": {
                  Row: {
                    "access": Database["public"]['Enums']["access_level"],"family_id": string,"module": Database["public"]['Enums']["app_module"],"role": Database["public"]['Enums']["family_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "access": Database["public"]['Enums']["access_level"],"family_id": string,"module": Database["public"]['Enums']["app_module"],"role": Database["public"]['Enums']["family_role"]
                  }
                  Update: {
                    "access"?: Database["public"]['Enums']["access_level"],"family_id"?: string,"module"?: Database["public"]['Enums']["app_module"],"role"?: Database["public"]['Enums']["family_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_role_permissions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"member_permission_overrides": {
                  Row: {
                    "access": Database["public"]['Enums']["access_level"],"family_id": string,"member_id": string,"module": Database["public"]['Enums']["app_module"]
                  }
                  ComputedFields: never
                  Insert: {
                    "access": Database["public"]['Enums']["access_level"],"family_id": string,"member_id": string,"module": Database["public"]['Enums']["app_module"]
                  }
                  Update: {
                    "access"?: Database["public"]['Enums']["access_level"],"family_id"?: string,"member_id"?: string,"module"?: Database["public"]['Enums']["app_module"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_permission_overrides_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_permission_overrides_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "active_family_id": string | null,"created_at": string,"display_name": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_family_id"?: string | null,"created_at"?: string,"display_name"?: string,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "active_family_id"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_active_family_fk"
      columns: ["active_family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"rooms": {
                  Row: {
                    "created_at": string,"family_id": string,"icon": string,"id": string,"name": string,"notes": string | null,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"family_id": string,"icon"?: string,"id"?: string,"name": string,"notes"?: string | null,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"family_id"?: string,"icon"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rooms_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"task_assignments": {
                  Row: {
                    "family_id": string,"member_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "family_id": string,"member_id": string,"task_id": string
                  }
                  Update: {
                    "family_id"?: string,"member_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_assignments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignments_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_completions": {
                  Row: {
                    "completed_at": string,"due_date": string | null,"family_id": string,"id": string,"member_id": string | null,"points": number,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"due_date"?: string | null,"family_id": string,"id"?: string,"member_id"?: string | null,"points"?: number,"task_id": string
                  }
                  Update: {
                    "completed_at"?: string,"due_date"?: string | null,"family_id"?: string,"id"?: string,"member_id"?: string | null,"points"?: number,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_completions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_completions_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_completions_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "completed_at": string | null,"completed_by": string | null,"created_at": string,"created_by": string | null,"description": string | null,"due_date": string | null,"family_id": string,"id": string,"kind": Database["public"]['Enums']["task_kind"],"points": number,"priority": Database["public"]['Enums']["task_priority"],"recurrence_rule": string | null,"reminder_minutes": (number)[],"room_id": string | null,"source_event_id": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_date"?: string | null,"family_id": string,"id"?: string,"kind"?: Database["public"]['Enums']["task_kind"],"points"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"recurrence_rule"?: string | null,"reminder_minutes"?: (number)[],"room_id"?: string | null,"source_event_id"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_date"?: string | null,"family_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["task_kind"],"points"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"recurrence_rule"?: string | null,"reminder_minutes"?: (number)[],"room_id"?: string | null,"source_event_id"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_source_event_id_fkey"
      columns: ["source_event_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_code": string,"p_display_name": string }; Returns: string
                           },
"complete_task":
{ Args: { "p_next_due"?: string,"p_task_id": string }; Returns: undefined
                           },
"create_family":
{ Args: { "p_color"?: string,"p_display_name": string,"p_name": string }; Returns: string
                           },
"current_member_id":
{ Args: { "p_family_id": string }; Returns: string
                           },
"default_access":
{ Args: { "p_module": Database["public"]['Enums']["app_module"],"p_role": Database["public"]['Enums']["family_role"] }; Returns: Database["public"]['Enums']["access_level"]
                           },
"family_role_of_current_user":
{ Args: { "p_family_id": string }; Returns: Database["public"]['Enums']["family_role"]
                           },
"has_module_access":
{ Args: { "p_family_id": string,"p_min": Database["public"]['Enums']["access_level"],"p_module": Database["public"]['Enums']["app_module"] }; Returns: boolean
                           },
"is_family_admin":
{ Args: { "p_family_id": string }; Returns: boolean
                           },
"is_family_member":
{ Args: { "p_family_id": string }; Returns: boolean
                           },
"leave_family":
{ Args: { "p_family_id": string }; Returns: undefined
                           },
"module_access":
{ Args: { "p_family_id": string,"p_module": Database["public"]['Enums']["app_module"] }; Returns: Database["public"]['Enums']["access_level"]
                           },
"my_permissions":
{ Args: { "p_family_id": string }; Returns: {
              "access": Database["public"]['Enums']["access_level"],"module": Database["public"]['Enums']["app_module"]
            }[]
                           },
"reopen_task":
{ Args: { "p_task_id": string }; Returns: undefined
                           },
"seed_family_defaults":
{ Args: { "p_family_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "access_level": "none"|"read"|"write","app_module": "dashboard"|"calendar"|"meals"|"shopping"|"household"|"finance"|"trips"|"family"|"documents"|"ai"|"settings","family_role": "admin"|"parent"|"child"|"caregiver","task_kind": "task"|"cleaning"|"plants"|"maintenance"|"project","task_priority": "low"|"normal"|"high","task_status": "open"|"done"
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
            "access_level": ["none", "read", "write"],"app_module": ["dashboard", "calendar", "meals", "shopping", "household", "finance", "trips", "family", "documents", "ai", "settings"],"family_role": ["admin", "parent", "child", "caregiver"],"task_kind": ["task", "cleaning", "plants", "maintenance", "project"],"task_priority": ["low", "normal", "high"],"task_status": ["open", "done"]
          }
        }
} as const
